/* focus-progress.js — ⏱ 포커스 진척(레벨 · 회차 · 별 색)은 서버 값, 이 PC 는 «아직 못 올린 초» 만 (검사 sim-focus-progress.js)
   책임: 시작할 때 서버 진척을 한 번 받고(GET /v2/me/focus), 집중한 초를 미전송분(pendingSec)으로 쌓아 정해진 때 한 번에 올리고(POST …/accruals),
     별 색을 바꾼다(PATCH). 레벨 · 회차 · 별 색은 서버가 준 값 그대로 — 앱이 누적에서 다시 세지 않는다(화면의 «다음 레벨까지» 막대만 shownTotalSec()).
   상태: load = idle | loading | ready | failed — 받기는 shared/load-state.js 틀(겹친 받기는 하나 · 늦은 답 버림 · 못 받았으면 API 복귀 때 한 번 다시).
     ready 가 아니면 레벨 · 경험치 바는 비운다(깜빡이는 레벨 1 을 그리지 않는다 — D5-Q5).
     ready 가 아니면 getFocusLevel() 은 null(모름)이다 — 레벨 1 로 치지 않는다(B-1128-2). 해금 판정은 focus-level.js levelGate 한 곳이 «모름» 을 따로 가른다.
     받은 뒤 새 날 받기(refreshDay)가 실패해도 ready 로 남아 받아 둔 서버 레벨을 그대로 쓴다(서버가 준 값 · 새로 오른 것도 내린 것도 아니다) — 올리기 답이 오면 그 진척으로 바뀐다.
   올리는 곳: 보내는 순간 시크릿룸 #집중이 열린 방(deps.accrualRoom() — 방 코드 · 아니면 null)이면 그 방 endpoint, 아니면 /v2/me — 한 요청은 한 곳으로만 간다.
     서버가 방 endpoint 에서 내 집중을 쌓고 받아들인 초만 방 기록에 더하므로, 같은 초를 두 길로 보내지 않는다(옛 room-focus-sync 처럼 따로 올리지 않는다).
     «방 밖 몫»(outsideRaw — 방 밖에서 쌓은 초 · 켤 때 되살린 몫)은 늘 /v2/me 로 먼저 보낸다 — 방에 들어가도 방 기록에 섞이지 않는다(받기 전 · 보내는 중에 들어가도).
     방에 들어가는 순간 방 밖 몫이 있으면 곧바로 한 번 올린다. 나가거나 방을 옮길 때는 따로 보내지 않는다 — 남은 몫은 보내는 순간의 곳으로 간다(끝난 방으로 보내지 않게 · 서버는 그때 방에 있나만 본다).
     시크릿룸 안에서는 칸을 60초로 줄인다(ROOM_SEND_STEP_SEC — #집중 탭이 60초마다 읽는 기록이 늦지 않게 · 옛 방 올리기와 같은 1분 · 방 밖 몫은 이 칸에 세지 않는다).
   올리는 때(주기 타이머 없음 · 실패해도 혼자 다시 보내지 않는다): ① 미전송분이 600초 칸(시크릿룸 안 60초)을 넘을 때 ② 더해서 다음 레벨(3600초 경계)을 넘을 때
     ③ 시작 · 로그아웃 올리기 · 앱 끄기. 실패하면 다음 때까지 기다린다.
     집중이 잠깐 끊길 때(입력이 멈춰 집중 자세를 벗어남)는 보내지 않는다 — 쉼마다 보내면 요청이 쉼 수만큼 는다. 못 올린 초는 계정 칸에 남아 위 때에 간다.
   한 줄(busy/again): 올리는 중에 또 올릴 일이 생기면 again 만 켠다. 보낼 때 sent 를 잡고 답이 오면 pendingSec -= sent —
     그 사이 쌓인 몫은 남고, 서버가 받아 주지 않은 몫(sent - acceptedSec)은 그대로 버려진다(서버 상한이 원본).
   계정 바뀜: startFocus 가 session.onReset(reset) 을 건다 — reset 이 gen 을 올려 늦게 온 답은 아무것도 바꾸지 못한다. 쓰기는 읽은 토큰의 주인(expectOwner)과 묶인다(focus-api.js).
   실패 알림: E-FOCUS-10(받기 첫 실패 — 시작마다 한 번 · 그 뒤 못 받으면 API 복귀(shared/api-health.js) 때 load-state 가 한 번 다시 받는다 · 사용자는 내 정보 · 레벨 문의 [다시 시도]) · E-FOCUS-01(사용자가 연 창에서 다시 받다 실패) · E-FOCUS-02(올리기 실패 — 이어지면 한 번, 성공하면 풀림) · E-FOCUS-03(별 색 실패 — 이전 색으로 되돌림).
   deps: focusApi(focus-api.js createFocusApi) · focusStore(계정 칸 get/set/remove) · 오류 알림 함수(notifyError) · setServerDay(today) · addQuitListener(fn) · health(API 복귀 알림 — shared/api-health.js · TwApi.health) · createLoadState(shared/load-state.js) · note(진단 한 줄 — `[집중]`) · now 없음(시간으로 판단하는 것 없음)
   진단(note): 시작 · 진척 받기 시작 · 받음 · 못 받음(오류 code · 이름만 — 토큰 · 코드 값은 적지 않는다) · 복귀로 다시 받음 — 요청이 아예 안 나간 PC 를 제보 때 가른다(B-1128-2).
   켜는 차례가 계정 기능을 못 시작하면(app-boot) blockStart(tell) — 받기 전 상태를 failed 로 두고 [다시 시도] 는 tell() 로 그 까닭(번호)을 다시 알린다(받을 수 없으니 요청 0).
   내놓는 것: startFocus(code, me, session) · blockStart(tell) · progress() · isReady() · getFocusLevel()(모르면 null) · focusHours()(서버가 받은 누적 시간 · 999 상한 없음 · 모르면 null) · myFocusShow() · getStarColor() · setStarColor(hex) · shownTotalSec() · unsentSec() ·
     addSeconds(sec) · flushPending() · reload(userOpened) · whenReady() · refreshDay() · legacyAccrue(sec) · onChange(fn)
   ⚠️ 전역 이름은 TwFocusProgress. 만들 때는 요청 · 구독 · 타이머를 하지 않는다 — 시작은 startFocus 한 번(app-boot).
   검사: checks/sim-focus-progress.js */
(function(){
'use strict';

const PENDING_KEY = 'tw.focusPendingSec';
const SEND_STEP_SEC = 600;          // 미전송분이 이 칸을 넘을 때마다 한 번(10분)
const ROOM_SEND_STEP_SEC = 60;      // 시크릿룸 #집중 방 안에서는 1분마다(방 기록이 늦지 않게)
const LEVEL_SEC = 3600;             // 서버와 같은 식 — 1시간 = 1레벨
const DELTA_MAX = 604800;           // 서버 상한(focus-api.js LIMITS.DELTA_MAX 와 같다)
const STAR_PALETTE = Object.freeze([
  ['#ffd76a', '금'],   ['#ffe066', '레몬'],  ['#ffb86b', '살구'], ['#ff9f43', '주황'],
  ['#ff8a8a', '산호'], ['#ffa3c4', '벚꽃'],  ['#ff7ad0', '분홍'], ['#e39cff', '라일락'],
  ['#c9a0ff', '라벤더'], ['#a3adff', '달빛'], ['#8fc8ff', '하늘'], ['#7fe0f0', '물빛'],
  ['#5ff0e4', '청록'], ['#6ef0a0', '민트'],  ['#b6f36a', '연두'], ['#eef3ff', '은빛'],
]);
const starColorOk = (c) => STAR_PALETTE.some((p) => p[0] === c);

/** @param {{
 *   focusApi: { fetchProgress: Function, accrue: Function, setStarColor: Function, reset: Function },   // focus-api.js createFocusApi
 *   focusStore: { get: (key: string) => (string|null), set: (key: string, v: string) => boolean, remove: (key: string) => boolean },   // 계정 칸(shared/account-store.js)
 *   notifyError: (code: string, err?: any) => unknown,       // TwErrorCodes.notify
 *   setServerDay: (today: ({ day: string, isoWeek: string, dayEndsAt: number, endHour: (number|null) }|null)) => void,   // 서버 «오늘»(focus-total.js)
 *   addQuitListener: (fn: () => void) => void,                // 앱 끌 때(beforeunload)
 *   health: { onRecover: (fn: () => void) => unknown },       // API 복귀 알림(shared/api-health.js — 앱 한 벌 TwApi.health)
 *   createLoadState: Function,                                // 받기 틀(shared/load-state.js TwLoadState.createLoadState)
 *   note: (line: string) => unknown,                          // 진단 기록 한 줄(companion.diagNote — 200자에서 잘린다)
 *   accrualRoom: () => (string|null),                         // 지금 쌓기를 받을 시크릿룸 코드(#집중이 켜진 기능 · 시크릿룸 안) · 아니면 null
 * }} deps */
function createFocusProgress(deps){
  const focusApi = deps.focusApi;
  const focusStore = deps.focusStore;
  const notifyError = deps.notifyError;
  const setServerDay = deps.setServerDay;
  const addQuitListener = deps.addQuitListener;
  const note = deps.note;
  const health = deps.health;
  const createLoadState = deps.createLoadState;   // shared/load-state.js
  const accrualRoom = deps.accrualRoom;

  let started = false, quitBound = false;
  let gen = 0;                       // 계정이 바뀌면(reset) 올라간다 — 늦은 답은 자기 gen 과 달라 아무것도 바꾸지 못한다
  let code = null;
  let p = null;                      // 서버가 준 진척 { totalSec, level, cycle, cycleLevel, starColor }
  let pendingRaw = 0;                // 아직 못 올린 초(소수 포함) — 밖에는 정수로(unsentSec)
  let reqSeq = 0, appliedSeq = 0;    // 요청 순번 — 더 나중에 보낸 쪽의 답만 진척을 바꾼다
  let busy = false, again = false, running = null;
  let outsideRaw = 0;                // pendingRaw 중 방 밖 몫(늘 /v2/me 로) — 방 밖에서 쌓은 초 · 켤 때 되살린 몫
  let lastRoom = null;               // 앞 초의 accrualRoom() — 방에 들어가는 순간을 알아본다
  let draining = false;              // 로그아웃 · 앱 끄기 올리기 — 방 밖 몫 뒤 남은 방 몫까지 이어 보낸다
  let failShown = false;             // E-FOCUS-02 를 이미 띄웠다(이어지는 실패는 안 띄움 · 성공하면 풀림)
  let blocked = null;                // 켜는 차례가 시작을 못 했다(app-boot) — 그 까닭을 다시 알리는 함수. [다시 시도] 가 부른다
  let starBusy = false, starAgain = false, starWant = null;   // 별 색 — 보이는 값(starWant)과 서버가 확인한 값(p.starColor)
  const changeFns = [];

  function onChange(fn){ changeFns.push(fn); }
  function changed(){ changeFns.forEach((fn) => { try{ fn(); }catch(e){ console.warn('[포커스] 알림 실패', e); } }); }

  const unsent = () => Math.floor(pendingRaw);
  function savePending(){ focusStore.set(PENDING_KEY, String(unsent())); }

  /* 서버 답을 진척으로 받는다 — 앞서 보낸 요청의 늦은 답이면 버린다 */
  function adopt(prog, seq){
    if(seq < appliedSeq){
      if(p && prog.totalSec > p.totalSec){ p.totalSec = prog.totalSec; p.level = prog.level; p.cycle = prog.cycle; p.cycleLevel = prog.cycleLevel; changed(); }   // 누적은 서버에서 줄지 않는다 — 늦게 온 답이 더 크면 그 몫은 받는다
      return false;
    }
    appliedSeq = seq;
    p = { totalSec: prog.totalSec, level: prog.level, cycle: prog.cycle, cycleLevel: prog.cycleLevel, starColor: prog.starColor };
    setServerDay(prog.today);
    return true;
  }

  /* ── 받기 ── */
  function diag(line){ note('[집중] ' + line); }
  /* 서버 진척 — 받기 틀(shared/load-state.js). 요청 순번(seq)은 올리기 답과 같이 센다 — 더 나중에 보낸 쪽의 답만 진척을 바꾼다(adopt) */
  const ls = createLoadState({
    fetch: () => { const seq = ++reqSeq; return focusApi.fetchProgress(code).then((prog) => ({ prog, seq })); },
    onValue: (v, kind) => {
      adopt(v.prog, v.seq);
      if(kind === 'load' && unsent() > 0) send();   // 못 올린 몫이 남아 있으면(켜기 · 다시 받기 뒤) 올린다
    },
    onChange: () => changed(),
    health,
    notifyOnce: (e) => notifyError('E-FOCUS-10', e),    // 받기 첫 실패(켤 때 등) — 시작마다 한 번(B-1128-2)
    notifyRetry: (e) => notifyError('E-FOCUS-01', e),   // 사용자가 연 창 · [다시 시도] 의 실패
    note: (line) => diag('진척 ' + line),
  });
  const loadOf = () => (blocked ? 'failed' : ls.state());
  /* 하루가 바뀐 때(focus-total.js) — 새 날을 한 번 받는다. 받은 뒤에만(그 전엔 시작 받기가 새 날을 준다).
     실패해도 ready · 받아 둔 레벨은 그대로(load-state stale — 절전에서 깬 직후 실패로 레벨이 숨고 잠기던 것 B-1202-2 · B-1203-3) · 복귀 · 창 열기 때 다시 받는다 */
  function refreshDay(){
    if(!started) return Promise.resolve();
    return ls.refresh();
  }
  /* 내 정보 · 포커스 기록창을 열 때 — 못 받은 상태면 다시 받는다(번호 알림 있음) · 새 날 받기가 실패한 채(stale)면 번호 없이 새로 받는다 */
  function reload(userOpened){
    if(!started){
      if(blocked && userOpened === true){ try{ blocked(); }catch(_){} }   // 켜는 차례가 시작을 못 했다 — 받을 수 없으니 그 까닭을 다시 알린다(요청 0)
      return Promise.resolve(loadOf());
    }
    return userOpened === true ? ls.retry() : (ls.state() === 'ready' || ls.state() === 'loading' ? Promise.resolve(ls.state()) : ls.load('quiet'));
  }

  /* ── 올리기 ── */
  /* 줄에 서서 올린다 — 올리는 중이면 again 만 켜고 지금 도는 약속을 돌려준다 */
  function send(){
    if(!started || loadOf() !== 'ready') return Promise.resolve();
    if(busy){ again = true; return running; }
    if(unsent() < 1) return Promise.resolve();
    busy = true;
    const g = gen;
    running = (async () => {
      try{
        let wasOutside;
        do{
          again = false;
          const room = accrualRoom();
          const outside = Math.floor(outsideRaw);
          wasOutside = !!room && outside >= 1;                 // 방 안인데 방 밖 몫이 있다 — 그 몫만 /v2/me 로 먼저
          const to = wasOutside ? null : room;
          const sent = Math.min(wasOutside ? outside : unsent(), DELTA_MAX);
          if(sent < 1) break;
          const seq = ++reqSeq;
          const r = await focusApi.accrue(code, sent, to);   // 한 요청은 한 곳으로만
          if(g !== gen) return;
          if(r.status === 'ok'){
            pendingRaw = Math.max(0, pendingRaw - sent);   // 서버가 받아 준 몫이든 아니든 보낸 만큼은 뺀다 — 못 받은 몫은 버린다
            if(to === null) outsideRaw = Math.max(0, outsideRaw - sent);
            savePending();
            adopt(r.progress, seq);
            failShown = false;
            changed();
          }else if(r.status === 'failed'){
            if(!failShown){ failShown = true; notifyError('E-FOCUS-02', r.err); }
            return;   // 미전송분 그대로 · 혼자 다시 보내지 않는다
          }else return;   // stale — 계정이 바뀌는 중이거나 읽기 전
        }while(unsent() > 0 && (again || (wasOutside && (draining || roomPart() >= ROOM_SEND_STEP_SEC))));   // 방 밖 몫을 보낸 뒤 방 몫이 칸을 넘었으면 이어서
      }finally{
        if(g === gen){ busy = false; again = false; running = null; }
      }
    })();
    return running;
  }

  /* 집중한 초 더하기 — 시작 전(계정 칸이 닫힌 때)에는 쌓지 않는다. 올릴 때(위 ①②)가 되면 한 번 */
  const roomPart = () => Math.max(0, pendingRaw - outsideRaw);
  function addSeconds(sec){
    if(!started || !(sec > 0)) return;
    const here = accrualRoom();
    const entered = !!here && !lastRoom;
    if(here && lastRoom && here !== lastRoom) outsideRaw = pendingRaw;   // 시크릿룸을 바로 옮겼다 — 앞 방 몫은 새 방 기록에 섞지 않고 /v2/me 로
    lastRoom = here;
    const before = pendingRaw, beforeRoom = roomPart();
    pendingRaw += sec;
    if(!here) outsideRaw += sec;
    savePending();
    if(loadOf() !== 'ready') return;
    if(entered && Math.floor(outsideRaw) >= 1){ send(); changed(); return; }   // 방에 들어온 순간 — 방 밖 몫을 /v2/me 로 먼저
    const crossStep = here
      ? Math.floor(roomPart() / ROOM_SEND_STEP_SEC) > Math.floor(beforeRoom / ROOM_SEND_STEP_SEC)
      : Math.floor(pendingRaw / SEND_STEP_SEC) > Math.floor(before / SEND_STEP_SEC);
    const base = p.totalSec;
    const crossLevel = Math.floor((base + pendingRaw) / LEVEL_SEC) > Math.floor((base + before) / LEVEL_SEC);
    if(crossStep || crossLevel) send();
    changed();
  }
  /* API 복귀(shared/api-health.js — 0~10초 흩은 뒤) — 못 올린 몫이 있으면 한 번 올린다. 또 실패하면 몫은 그대로 · 번호도 다시 안 띄우고 다음 올리는 때(칸 넘김 · 끄기)를 기다린다 */
  function resendHeld(){
    if(!started || busy || loadOf() !== 'ready' || unsent() < 1) return;
    diag('API 복귀 — 못 올린 몫 ' + unsent() + '초 한 번 올림');
    send();
  }
  /* 받는 중이면 끝나기를 기다리고, 못 받은 상태면 한 번 더 받는다(번호 알림 없음) */
  async function settled(){
    if(ls.state() === 'loading') await ls.load();   // 받는 중이면 같은 약속을 기다린다
    if(loadOf() !== 'ready') await reload(false);
  }
  /* 진척을 읽은 주인과 묶인 쓰기(폰 키 만들기 · 끊기)가 먼저 부른다 — 받는 중이면 기다리고 못 받은 상태면 한 번 더 받는다(번호 알림 없음). 받았으면 true */
  async function whenReady(){
    if(!started) return false;
    await settled();
    return loadOf() === 'ready';
  }
  /* 로그아웃 올리기 — 끝난 뒤의 미전송분은 unsentSec() 로 본다. 못 올리면 그 값이 남는다(검문이 막는다) */
  async function flushPending(){
    if(!started) return;
    await settled();
    draining = true;
    try{ await send(); }finally{ draining = false; }
  }
  /* 0.13 첫 실행 — 옛 PC 누적의 «올리지 않은 몫» 을 한 번 올린다(first-run-013.js). 받아 주는 양은 서버가 자른다 */
  async function legacyAccrue(sec){
    if(!started) return { ok: false, reason: '시작 전' };
    const n = Math.floor(sec);
    if(!(n >= 1)) return { ok: true };
    const g = gen;
    if(running) await running.catch(() => {});
    await settled();
    if(g !== gen || loadOf() !== 'ready') return { ok: false, reason: '진척을 받지 못했다' };
    const seq = ++reqSeq;
    let off = 0;
    while(off < n){
      const part = Math.min(n - off, DELTA_MAX);
      const r = await focusApi.accrue(code, part);
      if(g !== gen) return { ok: false, reason: '계정이 바뀜' };
      if(r.status !== 'ok') return { ok: false, reason: '올리기 실패' };
      adopt(r.progress, seq);
      off += part;
    }
    changed();
    return { ok: true };
  }

  /* ── 별 색 ── */
  function getStarColor(){
    const c = starWant || (p && p.starColor);
    return starColorOk(c) ? c : STAR_PALETTE[0][0];
  }
  /* 고르면 바로 보이고(starWant) 서버에 한 줄로 쓴다. 실패하면 서버가 아는 색으로 되돌리고 번호 알림 */
  function setStarColor(hex){
    if(!started || loadOf() !== 'ready' || !starColorOk(hex)) return false;
    starWant = hex;
    if(starBusy){ starAgain = true; changed(); return true; }
    runStar();
    changed();
    return true;
  }
  async function runStar(){
    starBusy = true;
    const g = gen;
    try{
      do{
        starAgain = false;
        const want = starWant, seq = ++reqSeq;
        const r = await focusApi.setStarColor(code, want);
        if(g !== gen) return;
        if(r.status === 'ok'){
          if(!adopt(r.progress, seq) && p) p.starColor = r.progress.starColor;   // 늦게 온 답이어도 색은 이 답이 맞다(별 색 요청은 한 줄)
          if(!starAgain) starWant = null;
        }else{
          starWant = null;   // 서버가 아는 색으로 되돌린다
          if(r.status === 'failed') notifyError('E-FOCUS-03', r.err);
          starAgain = false;
        }
        changed();
      }while(starAgain);
    }finally{
      if(g === gen) starBusy = false;
    }
  }

  /* ── 읽기 ── */
  const isReady = () => loadOf() === 'ready';
  const progress = () => ({ load: loadOf(), totalSec: p ? p.totalSec : 0, level: p ? p.level : 0, cycle: p ? p.cycle : 0, cycleLevel: p ? p.cycleLevel : 0, starColor: getStarColor() });
  /* 해금 레벨 = 서버 레벨. 받기 전 · 받는 중 · 못 받음이면 null(모름) — 레벨 1 로 치지 않는다(B-1128-2 · 해금 판정은 focus-level.js levelGate) */
  const getFocusLevel = () => (loadOf() === 'ready' ? p.level : null);
  /* 서버가 받은 누적 시간(정수 시간) — 레벨과 달리 999 에서 멈추지 않아, 2회차에도 오른 것을 알 수 있다(가챠 다시 받기). 모르면 null */
  const focusHours = () => (loadOf() === 'ready' ? Math.floor(p.totalSec / LEVEL_SEC) : null);
  /* 이름표 · 배지에 그리는 «이번 바퀴» 모양 — 회차가 없으면 null */
  function myFocusShow(){
    if(loadOf() !== 'ready' || !(p.cycle > 0)) return null;
    return { cyc: p.cycle, lv: p.cycleLevel, color: getStarColor() };
  }
  /* 레벨 막대용 — 서버 누적 + 아직 못 올린 몫. 받기 전에는 null(막대를 그리지 않는다) */
  const shownTotalSec = () => (loadOf() === 'ready' ? p.totalSec + unsent() : null);

  /* ── 시작 · 비우기 ── */
  function reset(){
    gen++;
    ls.reset();
    started = false; p = null; pendingRaw = 0; outsideRaw = 0; lastRoom = null; code = null;
    busy = false; again = false; running = null;
    failShown = false; starBusy = false; starAgain = false; starWant = null; blocked = null;
    reqSeq = 0; appliedSeq = 0;
    setServerDay(null);
    focusApi.reset();
    changed();
  }

  /* 🚀 계정 확인 뒤 한 번(launcher/app-boot.js) — 계정 칸의 못 올린 몫을 읽고 서버 진척을 받는다 */
  function startFocus(userCode, me, session){
    if(started) return;
    started = true; blocked = null;
    code = userCode;
    session.onReset(reset);
    pendingRaw = Math.max(0, Math.floor(parseFloat(focusStore.get(PENDING_KEY)) || 0));
    outsideRaw = pendingRaw;   // 지난번 PC 칸의 몫 — 어느 방 몫인지 모르니 /v2/me 로
    if(!quitBound){
      quitBound = true;
      addQuitListener(() => { if(started && loadOf() === 'ready' && unsent() >= 1) send(); });   // 기다리지 않는다 — 못 보낸 몫은 계정 칸에 남아 다음 켤 때 보낸다
      health.onRecover(resendHeld);
    }
    diag('시작 — 못 올린 몫 ' + unsent() + '초');
    ls.load('start');
  }
  /* 켜는 차례(app-boot)가 계정 기능을 시작하지 못했다 — 번호는 부르는 쪽이 이미 알렸다. 레벨은 «못 불러옴» 으로 두고 [다시 시도] 는 tell() 로 그 까닭을 다시 알린다 */
  function blockStart(tell){
    if(started) return;
    blocked = tell;   // loadOf() 가 failed
    diag('시작 못 함 — 켜는 차례가 멈춤');
    changed();
  }

  return {
    startFocus, blockStart, progress, isReady, getFocusLevel, focusHours, myFocusShow, getStarColor, setStarColor, shownTotalSec,
    unsentSec: unsent, addSeconds, flushPending, reload, whenReady, refreshDay, legacyAccrue, onChange,
    STAR_PALETTE, PENDING_KEY,
  };
}

const api = { createFocusProgress, STAR_PALETTE, PENDING_KEY, SEND_STEP_SEC, ROOM_SEND_STEP_SEC, LEVEL_SEC };
if(typeof window !== 'undefined') window.TwFocusProgress = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
