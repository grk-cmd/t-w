/* chat-focus.js — 📊 시크릿룸 #집중 탭(방 전체 집중 기록 · 오늘 / 이번 주 · 사람별 순위)
   채팅창의 «#집중» 탭을 열면 방 사람들이 «이 방 기록에 올리기» 를 켜고 쌓은 집중 시간이 보인다 — 방 전체 누적, 오늘 · 이번 주, 사람별 순위.
   ★ 올리는 것은 사람마다 켠다(켠 사람만 이름과 시간이 방 사람들에게 보인다 · 끄면 그 뒤로 안 쌓이고, «내 기록 지우기» 로 지울 수 있다).
   ★ 데이터의 주인은 서버(api)다 — provider(focus/room-focus-api.js)가 { today, optedIn, rows:[{ id(사람 코드), name, today, week, total }] } 로 준다.
     오늘 · 이번 주 · 누적은 서버가 센다(각자 하루 시작 시각 경계 · 월요일 시작 — focus/day-start.js). 쌓기는 이 파일 몫이 아니다 — 내 집중 쌓기(focus-progress.js)가 방 endpoint 로 한 번에 보낸다.
   ★ 켬 표시(optedIn)도 서버 값이다. 받기 전 · 못 받았으면 «모름» — 체크칸을 눌 수 없게 그린다(꺼짐으로 치지 않는다).
   ★ 읽기는 이 탭을 보는 동안만 · 열 때 한 번 + 60초마다(POLL_MS). 채팅 탭이 아니라 «보기 상태» — 저장 · 방송 · 안 읽음이 없다.
   ★ 옛 PC 칸 tw.roomFocus.{내 id}.{방}='1'(0.13.2 베타 · Firebase 판의 켬 표시)은 migrateOptIn 이 그 방에 있을 때 한 번 PUT optedIn=true 로 옮기고 지운다.
   ⚠️ 서버 일은 provider(deps) 한 곳 — 이 파일은 firebaseAPI 를 직접 부르지 않는다.
   ⚠️ 남이 쓸 수 있는 값이다 — 이름은 화면에 넣을 때 반드시 deps.escHtml(TwSafeHtml.text) 을 거친다.
   classic script(window.TwChatFocus) — app.js 가 채팅 모듈(chat-ui.js)보다 먼저 createChatFocus(deps) 로 만든다.
   ⚠️ 채팅 모듈을 부르지 않는다 — 채팅 모듈이 onChange 로 «탭 줄 · 입력칸 안내문 다시 그리기» 를 걸어 둔다(한쪽으로만 — 순환 방지).
   검사: checks/sim-chat-focus.js */
(function(){

const FOCUS_TAB = 'focus';
const FOCUS_TAB_NAME = '집중';
const POLL_MS = 60 * 1000;            // 탭을 보는 동안 다시 읽는 간격(서버 RoomFocusController 안내와 같다)
const NAME_MAX = 20;
const METRICS = ['today', 'week', 'total'];
const METRIC_LABEL = { today: '오늘', week: '이번 주', total: '누적' };
const LEGACY_KEY_PREFIX = 'tw.roomFocus.';   // 옛 켬 표시(이 PC) — migrateOptIn 이 서버로 옮기고 지운다
/* 옛 켬 표시를 지워도 되는 서버 답 — 방이 시크릿룸이 아니거나 끝났다(옮길 곳이 없다). 방에 아직 안 잡혔으면(CHAT_NOT_IN_ROOM) 다음에 다시 */
const LEGACY_DROP_CODES = Object.freeze(['CHAT_NOT_SECRET_ROOM', 'LICENSE_SECRET_ROOM_NOT_FOUND']);

/* 서버 줄 → { roomTotal, roomToday, roomWeek, rows } — 방 합은 줄을 더한다. rows 는 정렬하지 않는다. */
function stats(rows){
  const rs = Array.isArray(rows) ? rows : [];
  let roomTotal = 0, roomToday = 0, roomWeek = 0;
  const out = [];
  rs.forEach(r => {
    if(!r || !(r.total > 0)) return;
    const name = (typeof r.name === 'string' && r.name.trim()) ? r.name.trim().slice(0, NAME_MAX) : '이름 없음';
    out.push({ id: r.id, name, today: r.today, week: r.week, total: r.total });
    roomTotal += r.total; roomToday += r.today; roomWeek += r.week;
  });
  return { roomTotal, roomToday, roomWeek, rows: out };
}
/* 순위 — 고른 기준이 큰 순 · 같으면 이름순. 그 기준이 0 인 사람은 뺀다. */
function rank(rows, metric){
  const m = METRICS.indexOf(metric) >= 0 ? metric : 'week';
  return rows.filter(r => r[m] > 0).sort((a, b) => (b[m] - a[m]) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
/* 12시간 05분 · 5분 */
function fmtDur(sec){
  const m = Math.floor(Math.max(0, +sec || 0) / 60), h = Math.floor(m / 60);
  return h > 0 ? h + '시간 ' + String(m % 60).padStart(2, '0') + '분' : m + '분';
}

/* ── 화면 조각(순수) — st = 통계 · ui = { on(true · false · null=모름), busy, metric, delAsk, failed, loading, myId } */
function viewHtml(st, ui, escHtml){
  const h = [];
  h.push('<div class="cf-total"><div class="cf-total-l">방 전체 누적</div><div class="cf-total-v">' + escHtml(fmtDur(st.roomTotal)) + '</div></div>');
  h.push('<div class="cf-cards"><div class="cf-card"><span>오늘</span><b>' + escHtml(fmtDur(st.roomToday)) + '</b></div>' +
    '<div class="cf-card"><span>이번 주</span><b>' + escHtml(fmtDur(st.roomWeek)) + '</b></div></div>');
  const known = ui.on === true || ui.on === false;
  h.push('<label class="cf-opt"><input type="checkbox" data-act="toggle"' + (ui.on === true ? ' checked' : '') + (!known || ui.busy ? ' disabled' : '') + '> 내 집중 시간을 이 방 기록에 올리기' +
    '<small>켜면 이 방 사람들에게 내 이름과 집중 시간이 보여요 · 이 방에 있는 동안 쌓이는 시간만 올라가요</small></label>');
  h.push('<div class="cf-seg">' + METRICS.map(m => '<button type="button" data-act="metric" data-m="' + escHtml(m) + '"' + (ui.metric === m ? ' class="on"' : '') + '>' + escHtml(METRIC_LABEL[m]) + '</button>').join('') + '</div>');
  if(ui.failed){
    h.push('<div class="cf-empty">집중 기록을 불러오지 못했어요<br><small>잠시 뒤 탭을 다시 열어 주세요</small></div>');
  }else if(ui.loading){
    h.push('<div class="cf-empty">집중 기록을 불러오는 중이에요…</div>');
  }else{
    const rs = rank(st.rows, ui.metric);
    if(!rs.length){
      h.push('<div class="cf-empty">아직 ' + escHtml(METRIC_LABEL[ui.metric]) + ' 기록이 없어요<br><small>위에서 켜면 지금부터 쌓여요</small></div>');
    }else{
      const top = rs[0][ui.metric] || 1;
      h.push('<div class="cf-rank">' + rs.map((r, i) =>
        '<div class="cf-row' + (r.id === ui.myId ? ' me' : '') + '"><span class="cf-no">' + (i + 1) + '</span><span class="cf-name">' + escHtml(r.name) + '</span>' +
        '<span class="cf-bar"><i style="width:' + Math.max(2, Math.round(r[ui.metric] / top * 100)) + '%"></i></span>' +
        '<span class="cf-val">' + escHtml(fmtDur(r[ui.metric])) + '</span></div>').join('') + '</div>');
    }
  }
  h.push(ui.delAsk
    ? '<div class="cf-del">내 집중 기록을 이 방에서 지울까요? 되돌릴 수 없어요' + (ui.on === true ? '<br>올리기가 켜져 있어서 지운 뒤에도 다시 쌓여요(멈추려면 위에서 끄세요)' : '') + ' <button type="button" data-act="wipeok">지우기</button><button type="button" data-act="cancel">취소</button></div>'
    : '<div class="cf-del"><button type="button" data-act="wipe">내 기록 지우기</button></div>');
  return h.join('');
}

/**
 * @param {{
 *   document: Document, escHtml: (s: string) => string, toast: (m: string) => void,
 *   getMyUserId: () => string|null, roomCode: () => string|null,
 *   roomState: { isSecretCode(code: unknown): boolean },
 *   provider: {
 *     board(room: string): Promise<{ ok: true, board: { today: string, optedIn: boolean, rows: Array<{ id: string, name: string|null, today: number, week: number, total: number }> } } | { ok: false, code: string, reason?: string, err?: unknown }>,
 *     setOptedIn(room: string, on: boolean): Promise<{ ok: true, optedIn: boolean } | { ok: false, code: string, reason?: string, err?: unknown }>,
 *     removeMine(room: string): Promise<{ ok: boolean, code?: string, reason?: string, err?: unknown }>,
 *   },
 *   storage: { getItem(k: string): string|null, removeItem(k: string): void },   // 옛 켬 표시(이 PC localStorage)를 읽고 지우는 데만
 *   setTimer: (fn: () => void, ms: number) => unknown, clearTimer: (id: unknown) => void,
 *   enabled: () => boolean,
 *   apiErrors: { notify: (err: unknown, table: object) => unknown },   // 공통 code 번호 알림(TwApiErrors.store)
 *   notifyError: (code: string, err?: unknown) => void,
 * }} deps
 */
function createChatFocus(deps){
  const doc = deps.document;
  const escHtml = deps.escHtml;
  const toast = deps.toast;
  const getMyUserId = deps.getMyUserId;
  const roomCode = deps.roomCode;
  const roomState = deps.roomState;
  const provider = deps.provider;
  const storage = deps.storage;
  const setTimer = deps.setTimer;
  const clearTimer = deps.clearTimer;
  const notifyError = deps.notifyError;
  const apiErrors = deps.apiErrors;
  const enabled = deps.enabled;   // 읽는 함수 — 서버가 방 집중 기록을 받는가(shared/server-features.js) · 아니면 탭 · 읽기 모두 없다
  const changeFns = [];
  const onChange = (fn) => { changeFns.push(fn); };
  const changed = () => changeFns.forEach(f => f());

  let rows = [];
  let optedIn = null;       // 서버 켬 표시 — null = 모름(받기 전 · 못 받음)
  let viewRoom = null;      // 지금 그린 기록의 방
  let loaded = false, loadFailed = false;
  let seq = 0;              // 읽기 순번 — 늦게 온 앞 답 · 다른 방의 답은 버린다
  let timer = null;
  let active = false;
  let busy = false;         // 켜고 끄기를 보내는 중
  let metric = 'week';
  let delAsk = false;
  let migrating = null;     // 옛 켬 표시를 옮기는 중인 방

  const $ = (id) => doc.getElementById(id);
  const available = () => !!(enabled() && roomState.isSecretCode(roomCode()) && roomCode());

  function paint(){
    const win = $('chatWindow');
    if(win) win.classList.toggle('focus-mode', active);
    const box = $('chatFocus'); if(!box) return;
    if(!active){ box.textContent = ''; return; }
    box.innerHTML = viewHtml(stats(rows), { on: optedIn, busy, metric, delAsk, failed: loadFailed, loading: !loaded && !loadFailed, myId: getMyUserId() }, escHtml);
  }
  function forget(){ rows = []; optedIn = null; loaded = false; loadFailed = false; viewRoom = null; seq++; }
  function stopPoll(){ if(timer !== null){ clearTimer(timer); timer = null; } }
  /* 한 번 읽는다 — 실패하면 «불러오지 못했어요»(있던 기록은 지우지 않는다 · 다음 차례 · 다시 열 때 또 읽는다) */
  async function load(){
    const room = roomCode(); if(!room) return;
    const my = ++seq;
    if(viewRoom !== room){ rows = []; optedIn = null; loaded = false; loadFailed = false; viewRoom = room; }
    const r = await provider.board(room);
    if(my !== seq || !active || roomCode() !== room) return;
    if(r.ok){ rows = r.board.rows; optedIn = r.board.optedIn; loaded = true; loadFailed = false; }
    else{ loadFailed = !loaded; }   // 앞서 받은 기록이 있으면 그것을 그대로 보인다(서버에서 받은 값)
    paint();
  }
  function startPoll(){
    stopPoll();
    const tick = () => { timer = setTimer(tick, POLL_MS); load(); };
    timer = setTimer(tick, POLL_MS);
  }

  /* 창이 닫히거나 시크릿룸을 벗어나면 모두 놓는다 · 방이 바뀌면 보는 중이라도 새 방으로 다시 읽는다 */
  function stop(){
    stopPoll(); forget(); delAsk = false;
    if(active){ active = false; changed(); }
    paint();
  }
  function start(){
    if(!available()){ if(active || timer !== null) stop(); return; }
    if(active && viewRoom !== roomCode()){ load(); startPoll(); }
    paint();
  }
  function open(){
    if(!available()) return;
    active = true; delAsk = false;
    paint(); changed();
    migrateOptIn().then(() => { if(active) load(); });
    startPoll();
    const inp = $('chatInput'); if(inp) setTimeout(() => inp.focus(), 0);
  }
  function close(){
    if(!active) return;
    active = false; delAsk = false;
    stopPoll(); forget();
    paint(); changed();
  }
  const isActive = () => active && available();
  const hint = () => '집중 기록 보기 · 글은 #일반 에서 써 주세요';
  /* 입력칸 Enter — #집중 탭에서는 쓸 곳이 없다. 처리했으면 true(채팅 전송 건너뜀). 친 글은 그대로 둔다. */
  function submit(){
    if(!isActive()) return false;
    toast('#집중 에서는 글을 쓸 수 없어요. #일반 에서 이야기해요');
    return true;
  }
  /* 실패 — 서버 규칙 거절이면 그 말 · 공통 code 는 공통 번호 · 그 밖은 그 자리 번호 */
  function failed(r, site){
    if(r && r.reason) toast(r.reason);
    else if(r && r.common) apiErrors.notify(r.err, {});
    else site(r && r.err);
  }

  async function toggle(on){
    const room = roomCode(); if(!room || busy || optedIn === null) return;
    busy = true; paint();
    const r = await provider.setOptedIn(room, on);
    busy = false;
    if(roomCode() !== room){ paint(); return; }
    if(r.ok) optedIn = r.optedIn;
    else failed(r, (e) => notifyError('E-CHAT-08', e));
    paint();
  }
  async function wipe(){
    const room = roomCode(); if(!room) return;
    delAsk = false;
    const r = await provider.removeMine(room);
    if(!r.ok) failed(r, (e) => notifyError('E-CHAT-07', e));
    else{ toast('내 집중 기록을 지웠어요'); if(active) load(); }
    paint();
  }

  /* 옛 켬 표시(tw.roomFocus.{내 id}.{방}) — 지금 방에 있을 때 한 번 서버로(PUT optedIn=true) 옮기고 지운다.
     방에 아직 안 잡혔거나(CHAT_NOT_IN_ROOM) 닿지 못하면 그대로 두고 다음 방 바뀜 · 탭 열기에 다시. 끝난 방 · 시크릿룸 아님은 지운다. */
  async function migrateOptIn(){
    const room = roomCode(), me = getMyUserId();
    if(!available() || !me || migrating === room) return;
    const key = LEGACY_KEY_PREFIX + me + '.' + room;
    let v = null;
    try{ v = storage.getItem(key); }catch(e){ console.warn('[집중 기록] 옛 켬 표시 읽기 실패', e); return; }
    if(v === null) return;
    if(v !== '1'){ storage.removeItem(key); return; }
    migrating = room;
    try{
      const r = await provider.setOptedIn(room, true);
      if(r.ok || LEGACY_DROP_CODES.indexOf(r.code) >= 0) storage.removeItem(key);
      if(r.ok && roomCode() === room && viewRoom === room){ optedIn = r.optedIn; paint(); }   // 탭이 먼저 읽어 «꺼짐» 을 그렸어도 옮긴 값으로
    }finally{ migrating = null; }
  }

  /* 단추 하나 — 화면 조각의 data-act 이름과 같다(검사가 직접 부른다) */
  function act(name, arg){
    if(name === 'toggle') return toggle(!!arg);
    if(name === 'metric'){ if(METRICS.indexOf(arg) >= 0){ metric = arg; paint(); } }
    else if(name === 'wipe'){ delAsk = true; paint(); }
    else if(name === 'wipeok') return wipe();
    else if(name === 'cancel'){ delAsk = false; paint(); }
  }

  function bind(){
    const box = $('chatFocus'); if(!box) return;
    box.addEventListener('mousedown', e => e.stopPropagation());
    box.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-act]'); if(!b) return;
      if(b.dataset.act === 'toggle') return;   // 체크칸은 change 로 받는다
      e.stopPropagation();
      act(b.dataset.act, b.dataset.m);
    });
    box.addEventListener('change', e => {
      const b = e.target; if(!(b && b.dataset && b.dataset.act === 'toggle')) return;
      act('toggle', b.checked);
    });
  }
  bind();

  return { start, stop, open, close, isActive, available, hint, submit, paint, onChange, act, migrateOptIn };
}

const api = Object.freeze({ FOCUS_TAB, FOCUS_TAB_NAME, POLL_MS, METRICS, LEGACY_KEY_PREFIX, LEGACY_DROP_CODES, stats, rank, fmtDur, viewHtml, createChatFocus });
if(typeof window !== 'undefined') window.TwChatFocus = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
