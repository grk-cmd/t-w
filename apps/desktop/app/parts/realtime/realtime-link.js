/*
 * realtime-link.js — realtime 서버(웹소켓) 연결 공통부. 늘 붙는 연결 하나(realtime/rt-hub.js · pv 4)가 쓴다(방 · 대화 · 사진은 그 위의 포트).
 * 책임: 열기 · hello(인증) · ready 기다리기 · 토큰 갱신 · 다시 붙기 백오프 · rid 요청과 답 짝짓기 · 쉬면 닫기 · 못 붙은 주소 잠깐 쉬기.
 *   방 · 친구처럼 «무엇을 주고받는지» 는 모른다 — 연결 위의 메시지는 hooks.onMessage 로 넘기고, 끊기면 hooks.onClosed 로 알린다.
 *   다시 붙을지 · 언제 포기할지도 부르는 쪽이 정한다(scheduleReconnect 를 부르면 그때 백오프로 붙는다).
 * Firebase 를 직접 부르지 않는다 — 토큰 · 버전은 deps 로 받는다. 아무것도 import 하지 않는다.
 *
 * deps: WebSocket, enabled() → bool, target() → 붙을 주소 | null, switchOk() → 주소가 바뀌었을 때 지금 연결을 닫아도 되나,
 *       getToken(force) → Promise<문자열 | null>, getVersion() → 문자열 | Promise,
 *       pv(통신 규약 판 — hello 에 userId 를 싣지 않는다 · 신원은 토큰뿐) ·
 *       helloExtra(hello 선택 칸 객체 — 없으면 안 싣는다) · helloFields(phase: 'open' | 'refresh') → 객체(연결마다 · 갱신마다 달라지는 칸 — 있으면 helloExtra 대신),
 *       requestKinds(rid 로 묻는 요청 t 목록) · answers({ 답 t: 요청 t }),
 *       idleCloseMs(0 이면 쉬어도 안 닫음) · busy() → 쉬면 닫기를 미룰까 · reconnectWanted() → 다시 붙기 타이머가 울렸을 때 붙을까,
 *       onApiRecover(fn) → API 가 돌아왔다는 알림에 건다(shared/api-health.js onRecover — 없으면 안 건다),
 *       hooks: { onReady(readyMsg), onMessage(m), onClosed(wasReady, fatal, closeCode, closeReason) } — fatal 'readyTimeout' 은 hello 뒤 ready 가 안 옴 · 'timeout' 은 소켓도 못 엶 · closeCode 는 웹소켓 닫힘 번호(4001 · 4004 …) | null · closeReason 은 서버가 실은 까닭(없으면 ''),
 *       now · setTimeout · clearTimeout · random · log 는 검사용(기본 전역).
 * 내보냄: createRealtimeLink(deps) → { enabled, ensureReady(ms, o), request(msg, map), send(o), close(), drop(), scheduleReconnect(o), reconnectNow(),
 *       scheduleIdle(), cancelIdle(), markAuthRetry(), markFailed(), isReady(), state() }
 *   순수: jwtExpMs(token) · LINK_TIMING
 */
export const LINK_TIMING = Object.freeze({
  CONNECT_TIMEOUT_MS: 5000,      // 재연결 한 번이 ready 를 기다리는 시간 — 입장 대기(ensureReady(ms))가 더 길면 그만큼
  REQ_TIMEOUT_MS: 4000,          // rid 요청의 답
  BACKOFF_MS: Object.freeze([1000, 2000, 4000, 8000, 15000]),
  // 백오프를 ±이 비율만큼 흩는다 — 서버가 재시작하면 모든 앱이 같은 순간 끊겨, 흩지 않으면 1 · 2 · 4초 뒤에 한꺼번에 다시 붙는다
  BACKOFF_JITTER: 0.5,
  TOKEN_LEAD_MS: 5 * 60 * 1000,  // 만료 5분 전에 새 토큰으로 hello
  TOKEN_FALLBACK_MS: 50 * 60 * 1000,
  TOKEN_MIN_MS: 60 * 1000,
  /* 갱신 hello 가 error unavailable(서버가 API 로 토큰을 확인하지 못함)이면 이 범위에서 흩어 다시 보낸다.
     서버는 옛 토큰 만료 + 5분에 끊으니 만료 5분 전 첫 갱신부터 10분 안에 여러 번 닿는다 · 모든 앱이 같은 때 API 를 두드리지 않게 흩는다 */
  REFRESH_RETRY_MS: Object.freeze([30 * 1000, 60 * 1000]),
  REFRESH_REPLY_MS: 10 * 1000,   // 갱신 hello 의 답(ready · error)을 기다리는 시간 — 넘으면 unavailable 과 같게 다시
  FAIL_COOLDOWN_MS: 60 * 1000,
});
/* ready 전 error 뒤 서버가 닫을 번호(서버 PROTOCOL 7-1 «error 를 먼저 보내는 닫힘») — 앱이 먼저 끊어도 부르는 쪽이 같은 번호로 판단하게 */
const PRE_READY_ERROR_CLOSE = Object.freeze({ auth: 4001, protocol: 4003 });

// Firebase ID 토큰의 만료 시각(ms). 못 읽으면 null.
export function jwtExpMs(token){
  try{
    const p = String(token).split('.')[1];
    const b = p.replace(/-/g, '+').replace(/_/g, '/');
    const s = b + '==='.slice((b.length + 3) % 4);
    const json = (typeof atob === 'function') ? atob(s) : Buffer.from(s, 'base64').toString('binary');
    const o = JSON.parse(json);
    return (typeof o.exp === 'number') ? o.exp * 1000 : null;
  }catch(_){ return null; }
}

export function createRealtimeLink(deps){
  const T = LINK_TIMING;
  const tSet = deps.setTimeout || ((f, ms) => setTimeout(f, ms));
  const tClear = deps.clearTimeout || ((h) => clearTimeout(h));
  const now = deps.now || (() => Date.now());
  const random = deps.random || Math.random;
  const hooks = deps.hooks || {};
  const requestKinds = deps.requestKinds || [];
  const answers = deps.answers || {};
  const idleCloseMs = deps.idleCloseMs || 0;

  let ws = null, gen = 0, opening = false, ready = false, fatal = null, closeCode = null, closeReason = '';
  let token = null, helloVer = null, forceToken = false, authRetried = false;
  /* 갱신 hello 는 한 번에 하나 — refreshing: 토큰 받기부터 답(ready · error)까지 · refreshAgain: 지난 갱신이 unavailable(API 복귀 때 바로 한 번) */
  let refreshing = false, refreshAgain = false, refreshReplyTimer = null;
  let tokenTimer = null, idleTimer = null, reconnectTimer = null, connectTimer = null, attempt = 0;
  let readyWaiters = [];
  let failAt = -Infinity, failCode = null, failUrl = null, curUrl = null;
  const reqWaiters = new Map();   // rid → { kind, done } — 답은 rid 로 짝짓는다(보낸 순서에 기대지 않는다)
  let ridSeq = 0;

  function target(){
    try{ return deps.target() || null; }catch(_){ return null; }
  }
  function enabled(){
    try{ return !!(deps.WebSocket && deps.enabled && deps.enabled() && target()); }catch(_){ return false; }
  }
  function hello(tk, phase){
    const extra = deps.helloFields ? deps.helloFields(phase) : deps.helloExtra;
    const base = { t: 'hello', pv: deps.pv, token: tk, ver: helloVer };
    return Object.assign(base, extra || {});
  }

  function sendRaw(sock, o){
    try{ sock.send(JSON.stringify(o)); return true; }catch(_){ return false; }
  }
  function send(o){
    if(!ws || !ready) return false;
    return sendRaw(ws, o);
  }

  function settleReady(result){
    const ws_ = readyWaiters; readyWaiters = [];
    for(const w of ws_){ tClear(w.timer); w.res(result); }
  }

  // ── 연결 ────────────────────────────────────────────────────────────
  async function open(waitMs){
    if(opening || ws) return;
    opening = true;
    const my = ++gen;
    fatal = null; closeCode = null; closeReason = '';
    const force = forceToken; forceToken = false;
    let tk = null, ver = null;
    try{ tk = await deps.getToken(force); }catch(_){ tk = null; }
    let verErr = null;
    try{ ver = await deps.getVersion(); }catch(e){ ver = null; verErr = e; }
    opening = false;
    if(my !== gen) return;
    // 로그인 토큰이 없으면 서버가 받아 주지 않는다.
    if(!tk){ fatal = 'auth'; closed(); return; }
    /* 앱 버전을 못 읽으면 hello 를 만들 수 없다 — 가짜 버전('0.0.0')을 보내지 않는다. 이번 시도를 실패로 끝내고(번호 없는 닫힘 = 백오프로 다시 시도) 까닭을 남긴다. */
    if(typeof ver !== 'string' || !ver){
      try{ (deps.log || console).warn('[realtime] 앱 버전을 읽지 못해 연결하지 않습니다 — 가짜 버전을 보내지 않음', verErr || ver); }catch(_){}
      fatal = 'appVersion'; closed(); return;   // 서버가 «앱이 낡았다» 고 거절한 'version' 과 다른 이름 — 로컬에서 버전을 못 읽은 것
    }
    token = tk; helloVer = ver;
    let sock;
    try{ curUrl = target(); sock = new deps.WebSocket(curUrl); }catch(_){ fatal = 'connect'; closed(); return; }
    ws = sock;
    let helloSent = false;
    /* 시간 초과 — 소켓은 열려 hello 를 보냈는데 ready 가 없으면 'readyTimeout'(서버가 느림) · 소켓도 못 열었으면 'timeout' */
    connectTimer = tSet(() => { connectTimer = null; if(my === gen && !ready){ fatal = fatal || (helloSent ? 'readyTimeout' : 'timeout'); drop(); } }, Math.max(T.CONNECT_TIMEOUT_MS, waitMs || 0));
    sock.onopen = () => { if(my === gen) helloSent = sendRaw(sock, hello(tk, 'open')); };
    sock.onmessage = (ev) => {
      if(my !== gen) return;
      let m = null;
      try{ m = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); }catch(_){ return; }
      if(m && typeof m.t === 'string') onMsg(m);
    };
    sock.onclose = (ev) => { if(my === gen){ closeCode = (ev && typeof ev.code === 'number') ? ev.code : null; closeReason = (ev && typeof ev.reason === 'string') ? ev.reason : ''; closed(); } };
    sock.onerror = () => {};
  }

  // 지금 연결을 버린다. 옛 소켓에서 늦게 오는 것은 gen 으로 걸러진다.
  function drop(){
    const s = ws;
    gen++;
    if(s){ try{ s.close(); }catch(_){} }
    closed();
  }

  function closed(){
    ws = null; opening = false;
    const wasReady = ready;
    ready = false;
    if(connectTimer){ tClear(connectTimer); connectTimer = null; }
    if(tokenTimer){ tClear(tokenTimer); tokenTimer = null; }
    if(idleTimer){ tClear(idleTimer); idleTimer = null; }
    clearRefresh();
    if(!wasReady){ failAt = now(); failCode = fatal || 'closed'; failUrl = curUrl; }
    settleReady({ ok: false, code: fatal || 'closed' });
    const pending = [...reqWaiters.values()]; reqWaiters.clear();
    for(const w of pending) w.done(null);
    if(wasReady) attempt = 0;
    try{ if(hooks.onClosed) hooks.onClosed(wasReady, fatal, closeCode, closeReason); }catch(e){ try{ (deps.log || console).warn('[realtime] 끊김 처리 실패', e); }catch(_){} }
  }

  /* o.delayMs: 백오프 대신 이 시간 뒤(서버 재시작 흩기) · o.readyWaitMs: 그 연결이 ready 를 기다릴 시간(기본 CONNECT_TIMEOUT_MS) */
  let reconnectWait = 0, reconnectAt = 0;
  function reconnectFire(){
    reconnectTimer = null;
    const waitMs = reconnectWait; reconnectWait = 0;
    let want = false;
    try{ want = !!deps.reconnectWanted(); }catch(_){ want = false; }
    if(want && !ws) open(waitMs);
  }
  function scheduleReconnect(o){
    const fixed = !!(o && typeof o.delayMs === 'number');
    /* 이미 기다리는 중이면 그대로 — 정한 기다림(서버 바쁨 등)이 지금 타이머보다 늦을 때만 다시 건다(일찍 연 시도가 또 4005 로 끝나도 부르는 쪽의 기다림과 맞게) */
    if(reconnectTimer && !(fixed && now() + Math.max(0, Math.round(o.delayMs)) > reconnectAt)) return;
    if(reconnectTimer){ tClear(reconnectTimer); reconnectTimer = null; }
    let delay;
    if(fixed) delay = Math.max(0, Math.round(o.delayMs));
    else{
      const base = T.BACKOFF_MS[Math.min(attempt, T.BACKOFF_MS.length - 1)];
      delay = Math.round(base * (1 + T.BACKOFF_JITTER * (2 * random() - 1)));
    }
    attempt++;
    reconnectWait = (o && o.readyWaitMs) || 0;
    reconnectAt = now() + delay;
    reconnectTimer = tSet(reconnectFire, delay);
  }
  /* 다시 붙기를 기다리는 중이면 기다림을 건너뛰고 지금 한 번(네트워크가 돌아옴). 기다리는 중이 아니면 아무 일 없음. */
  function reconnectNow(){
    if(!reconnectTimer) return false;
    tClear(reconnectTimer);
    reconnectFire();
    return true;
  }

  function armToken(delay, force){
    if(tokenTimer){ tClear(tokenTimer); tokenTimer = null; }
    tokenTimer = tSet(() => { tokenTimer = null; refresh(force); }, delay);
  }
  function scheduleToken(){
    const exp = jwtExpMs(token);
    armToken(exp ? Math.max(T.TOKEN_MIN_MS, exp - now() - T.TOKEN_LEAD_MS) : T.TOKEN_FALLBACK_MS, true);
  }
  /* 다시 보낼 땐 방금 받은 새 토큰을 그대로 쓴다(getToken(false)) — 30~60초마다 토큰을 새로 받지 않게 */
  function scheduleRefreshRetry(){
    refreshAgain = true;
    const [lo, hi] = T.REFRESH_RETRY_MS;
    armToken(Math.round(lo + (hi - lo) * random()), false);
  }
  function clearRefresh(){
    refreshing = false; refreshAgain = false;
    if(refreshReplyTimer){ tClear(refreshReplyTimer); refreshReplyTimer = null; }
  }
  /* 갱신 hello 를 하나 보낸다 — 이미 하나가 답을 기다리면 아무 일 없음. 다음 갱신은 답이 정한다(onMsg ready · error). */
  async function refresh(force){
    if(refreshing || !ready) return;
    refreshing = true;
    const my = gen;
    let tk = null;
    try{ tk = await deps.getToken(force); }catch(_){ tk = null; }
    if(my !== gen || !ready) return;   // 그 사이 연결이 바뀜 — closed · close 가 이미 풀었다
    if(!tk){ refreshing = false; scheduleToken(); return; }
    token = tk;
    if(!send(hello(tk, 'refresh'))){ refreshing = false; return; }
    refreshReplyTimer = tSet(() => {
      refreshReplyTimer = null;
      if(my !== gen || !refreshing) return;
      refreshing = false;
      scheduleRefreshRetry();
    }, T.REFRESH_REPLY_MS);
  }
  function refreshAnswered(){
    refreshing = false;
    if(refreshReplyTimer){ tClear(refreshReplyTimer); refreshReplyTimer = null; }
  }
  /* API 가 돌아옴 — 지난 갱신이 unavailable 이면 다음 차례를 기다리지 않고 지금 한 번(서버가 끊기 전에 닿게) */
  if(deps.onApiRecover) deps.onApiRecover(() => { if(refreshAgain) refresh(false); });

  function cancelIdle(){
    if(idleTimer){ tClear(idleTimer); idleTimer = null; }
  }
  function scheduleIdle(){
    cancelIdle();
    if(!idleCloseMs) return;
    const isBusy = () => { try{ return !!(deps.busy && deps.busy()); }catch(_){ return false; } };
    if(isBusy()) return;
    idleTimer = tSet(() => {
      idleTimer = null;
      if(!isBusy() && !reqWaiters.size) close();
    }, idleCloseMs);
  }

  function close(){
    if(reconnectTimer){ tClear(reconnectTimer); reconnectTimer = null; }
    const s = ws;
    gen++;
    ws = null; opening = false; ready = false;
    if(s){ try{ s.close(1000); }catch(_){} }
    if(connectTimer){ tClear(connectTimer); connectTimer = null; }
    if(tokenTimer){ tClear(tokenTimer); tokenTimer = null; }
    if(idleTimer){ tClear(idleTimer); idleTimer = null; }
    clearRefresh();
  }

  /* ms: ready 를 기다릴 시간(기본 CONNECT_TIMEOUT_MS). o.retry: 방금 못 붙은 주소라도(FAIL_COOLDOWN_MS 안) 다시 붙어 본다. */
  function ensureReady(ms, o){
    if(!enabled()) return Promise.resolve({ ok: false, code: 'off' });
    const want = target();
    // 다른 주소로 간다 — 부르는 쪽이 괜찮다고 할 때만 옛 연결을 닫는다(방 안이면 그 방이 끝날 때까지 그대로).
    let canSwitch = true;
    try{ canSwitch = deps.switchOk ? !!deps.switchOk() : true; }catch(_){ canSwitch = true; }
    if((ws || opening) && curUrl !== want && canSwitch) close();
    if(ready) return Promise.resolve({ ok: true });
    if(!ws && !opening && !(o && o.retry) && failUrl === want && now() - failAt < T.FAIL_COOLDOWN_MS) return Promise.resolve({ ok: false, code: failCode || 'closed' });
    return new Promise((res) => {
      const w = { res, timer: null };
      w.timer = tSet(() => {
        const i = readyWaiters.indexOf(w);
        if(i >= 0) readyWaiters.splice(i, 1);
        res({ ok: false, code: 'timeout' });
      }, ms || T.CONNECT_TIMEOUT_MS);
      readyWaiters.push(w);
      if(!ws && !opening) open(ms);
    });
  }

  function request(msg, map){
    return ensureReady().then((r) => {
      if(!r.ok) return null;
      return new Promise((res) => {
        const rid = 'q' + (++ridSeq).toString(36);
        const w = { kind: msg.t, done: null, timer: null };
        w.done = (m) => { tClear(w.timer); reqWaiters.delete(rid); res(m ? map(m) : null); scheduleIdle(); };
        w.timer = tSet(() => { reqWaiters.delete(rid); res(null); }, T.REQ_TIMEOUT_MS);
        reqWaiters.set(rid, w);
        if(!send(Object.assign({}, msg, { rid }))) w.done(null);
      });
    });
  }
  // 답 하나 → 기다리던 요청. rid 가 없는 답은 밀어 주는 메시지라 요청이 가져가지 않는다.
  function takeWaiter(rid){
    return typeof rid === 'string' ? (reqWaiters.get(rid) || null) : null;
  }

  // ── 받은 메시지 ─────────────────────────────────────────────────────
  function toHook(m){
    try{ if(hooks.onMessage) hooks.onMessage(m); }catch(e){ try{ (deps.log || console).warn('[realtime] 메시지 처리 실패', m.t, e); }catch(_){} }
  }
  function onMsg(m){
    if(m.t === 'ready'){
      if(!ready){
        ready = true; attempt = 0; authRetried = false; failAt = -Infinity;
        if(connectTimer){ tClear(connectTimer); connectTimer = null; }
        scheduleToken();
        try{ if(hooks.onReady) hooks.onReady(m); }catch(_){}
        settleReady({ ok: true });
        scheduleIdle();
      }else{
        refreshAnswered(); refreshAgain = false;   // 토큰 갱신 hello 의 답
        scheduleToken();
      }
      return;
    }
    if(m.t === 'error'){
      if(!ready && (m.code === 'auth' || m.code === 'version' || m.code === 'protocol')){
        fatal = m.code;     // 서버가 곧 끊는다 — 기다리지 않고 먼저 끊되 닫힘 번호는 서버가 실을 번호로(version 은 옛 방 서버 pv 1 몫 · 번호 없음)
        closeCode = PRE_READY_ERROR_CLOSE[m.code] || null;
        drop();
        return;
      }
      if(m.code === 'auth' && m.ref === 'hello'){   // 갱신 실패 — 만료 뒤 서버가 끊으면 재연결이 새 토큰을 받는다
        refreshAnswered(); refreshAgain = false;
        scheduleToken();
        return;
      }
      /* 서버가 API 로 새 토큰을 확인하지 못함 — 옛 토큰으로는 만료 + 5분에 끊긴다. 흩은 시간 뒤 다시 보내고, API 가 돌아오면 바로 한 번 */
      if(ready && m.code === 'unavailable' && m.ref === 'hello'){
        refreshAnswered();
        scheduleRefreshRetry();
        return;
      }
      /* rid 를 실어 보낸 요청의 오류 — 그 rid 의 요청이 오류 메시지(t:'error' · code)를 받는다. 짝이 없는 rid 는 다른 모듈(방 · 대화)의 요청일 수 있어 훅으로 넘긴다.
         ★ 짝을 «추측» 하지 않는다(같은 종류의 먼저 보낸 요청에 붙이기 없음) — 서버가 모든 오류에 rid 를 돌려준다(PROTOCOL rid). */
      if(typeof m.rid === 'string'){
        const w = reqWaiters.get(m.rid);
        if(w){ w.done(m); return; }
        toHook(m); return;
      }
      if(requestKinds.indexOf(m.ref) >= 0){   // rid 요청 종류의 오류인데 rid 가 없다 — 옛 서버 · 낡은 답. 짝을 추측하지 않고 버린다
        try{ (deps.log || console).warn('[realtime] rid 없는 오류를 버립니다(짝을 추측하지 않음) —', m.code, m.ref); }catch(_){}
        return;
      }
      toHook(m);
      return;
    }
    const kind = answers[m.t];
    if(kind){
      const w = takeWaiter(m.rid);
      if(w && w.kind === kind){ w.done(m); return; }
      if(typeof m.rid === 'string'){   // 짝 없는 rid(시간 초과로 지워진 요청의 늦은 답) — 낡은 답이라 버린다. 다른 요청에 붙이지도, 밀어 주는 메시지로 넘기지도 않는다
        try{ (deps.log || console).warn('[realtime] 짝 없는 rid 의 낡은 답을 버립니다 —', m.t, m.rid); }catch(_){}
        return;
      }
    }
    toHook(m);
  }

  return {
    enabled, ensureReady, request, send, close, drop, scheduleReconnect, reconnectNow, scheduleIdle, cancelIdle,
    // auth 로 끊긴 뒤 한 번만 새 토큰으로 다시 — 다음 open 이 getToken(true)
    markAuthRetry(){ authRetried = true; forceToken = true; },
    // 이 주소를 «방금 못 붙음» 으로 — FAIL_COOLDOWN_MS 동안 ensureReady 가 바로 실패
    markFailed(){ failAt = now(); failUrl = curUrl; },
    isReady: () => ready,
    state: () => ({ ws, ready, gen, attempt, fatal, authRetried, tokenTimer, reconnectTimer, curUrl }),
  };
}
