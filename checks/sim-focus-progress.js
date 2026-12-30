/* ═══ ⏱ sim-focus-progress.js — 포커스 진척(서버 값 · 못 올린 초 · 올리기 · 별 색) 실제로 돌려 본다 (0.13 앱 묶음 D5-2) ═══
   focus-progress.js 를 가짜 서버 경로(focusApi) · 가짜 계정 칸 · 가짜 세션 위에서 그대로 돌린다. 답은 손으로 풀어 줘서(deferred) «보내는 중» 의 모든 순간을 잡는다.
   ・1절: 시작 — GET 한 번 → loading → ready(레벨 · 회차 · 별은 서버 값) · 실패 → failed + E-FOCUS-10 한 번 · 다시 받기(창 열기) 실패 → E-FOCUS-01 한 번 · 두 번 시작해도 GET 한 번
   ・1-2절: 레벨 모름(B-1128-2) — idle · loading · failed 에서 getFocusLevel 은 null(1 이 아니다) · 진단 [집중] 줄(시작 · 받기 시작 · 받음 · 못 받음 — 오류 code · 이름만) · blockStart(켜는 차례가 멈춤 → failed · [다시 시도] 는 까닭을 다시 알림 · 요청 0)
   ・2절: 보내는 때 — 599 → 0번 · 600 → 1번 · 레벨 경계(3600)를 넘기는 순간 1번 · 켤 때 남은 몫 · 받기 전에는 안 보냄
   ・2-2절: 잠깐 쉬며 일하는 1시간 — 진짜 window-mode.js _applyActiveAppState 가 쌓아 넘긴다(집중 90초 · 쉼 20초 되풀이) · 올리기는 7번 이하(600초 칸 6 + 레벨 경계 1) · 쉼마다 보내지 않는다
   ・3절: 한 줄 — 보내는 중 1초씩 쌓기 → 남은 몫 = 쌓인 것 − 보낸 것 · busy 면 again 한 번 · acceptedSec < sent 면 나머지를 버림
   ・4절: 실패 — 미전송분 그대로 · E-FOCUS-02 한 번(이어지는 실패 · 성공하면 풀림) · 타이머 0 · 혼자 다시 보내지 않음 · API 복귀에 한 번(또 실패면 번호 없이 남김)
   ・5절: 계정 바뀜 — reset 뒤 늦은 답(GET · 올리기 · 별 색)은 아무것도 안 바꾼다 · A 로 읽고 B 로 바뀐 뒤 쓰기 → 요청 0(진짜 focus-api)
   ・6절: 별 색 — 바로 보이고 · 한 줄 · 실패하면 이전 색 + E-FOCUS-03 · 받기 전 · 팔레트 밖은 거절
   ・7절: 읽기 — 해금 레벨 = 서버 레벨 · 별 모양 · 레벨 막대용 합계(받기 전 null) · 로그아웃 올리기 · 앱 끄기 · 옛 누적 올리기
   ・7-2절: 쌓는 곳(#1099) — 시크릿룸 안이면 방 endpoint 한 곳 · 아니면 /v2/me · 한 요청은 한 곳(같은 초가 두 길로 안 감) · 곳이 바뀌면 앞 몫은 앞 곳으로 · 방 안은 60초 칸
   ・8절: 쌓는 곳 이음 — app.js 가 #집중 탭이 있는 방일 때만 방 코드를 넘긴다
   ・9절: mutation test(쉼마다 보내기를 되살리면 2-2절이 빨강) */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find((v) => v != null);
const SRC0 = {
  MOD: pick(['focus-progress.js', 'parts/focus/focus-progress.js', 'app/parts/focus/focus-progress.js']),
  LS: pick(['load-state.js', 'parts/shared/load-state.js', 'app/parts/shared/load-state.js']),   // 받기 틀 — 진짜를 넘긴다(sim-load-state 가 틀 자체를 본다)
  API: pick(['focus-api.js', 'parts/focus/focus-api.js', 'app/parts/focus/focus-api.js']),
  APP: pick(['app.js', 'parts/app.js', 'app/parts/app.js']),
  WM: pick(['window-mode.js', 'parts/launcher/window-mode.js', 'app/parts/launcher/window-mode.js']),   // 쌓는 쪽(2-2절) — 집중이 끊길 때 무엇을 부르나
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }

const flush = () => new Promise((r) => setImmediate(r));
const TODAY = { day: '2026-11-13', isoWeek: '2026-W46', dayEndsAt: 1763067600000 };
const prog = (total, o) => {
  const C = 999 * 3600;
  return Object.assign({ totalSec: total, level: Math.min(999, 1 + Math.floor(total / 3600)), cycle: Math.floor(total / C), cycleLevel: 1 + Math.floor((total % C) / 3600), starColor: '#ffd76a', today: TODAY }, o || {});
};
const loadLS = (src) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w.TwLoadState; };
const load = (src, timers) => { const w = {}; new Function('window', 'module', 'setTimeout', 'setInterval', src)(w, undefined, timers.setTimeout, timers.setInterval); return w.TwFocusProgress; };

/* 한 판 — 손으로 푸는 가짜 서버 경로 · 가짜 계정 칸 · 가짜 세션 */
function world(S, o){
  o = o || {};
  const W = { gets: [], accrues: [], patches: [], notes: [], diags: [], recoverFns: [], days: [], store: new Map(), storeWrites: 0, resets: [], quit: [], timers: 0, resetApi: 0, room: null };
  if(o.pending) W.store.set('tw.focusPendingSec', String(o.pending));
  const defer = () => { const d = {}; d.p = new Promise((res, rej) => { d.res = res; d.rej = rej; }); return d; };
  const focusApi = {
    fetchProgress: (uid) => { const d = defer(); W.gets.push(Object.assign(d, { uid })); return d.p; },
    accrue: (uid, n, room) => { const d = defer(); W.accrues.push(Object.assign(d, { uid, n, room: room === undefined ? null : room })); return d.p; },
    setStarColor: (uid, c) => { const d = defer(); W.patches.push(Object.assign(d, { uid, c })); return d.p; },
    reset: () => { W.resetApi++; },
  };
  const store = { get: (k) => (W.store.has(k) ? W.store.get(k) : null), set: (k, v) => { W.storeWrites++; W.store.set(k, String(v)); return true; }, remove: (k) => W.store.delete(k) };
  const timers = { setTimeout: () => { W.timers++; return 0; }, setInterval: () => { W.timers++; return 0; } };
  const T = load(S.MOD, timers);
  const mod = T.createFocusProgress({
    focusApi: o.focusApi ? o.focusApi(W) : focusApi, focusStore: store,
    notifyError: (c, e) => W.notes.push(c), setServerDay: (t) => W.days.push(t),
    addQuitListener: (fn) => W.quit.push(fn),
    note: (line) => W.diags.push(line),
    health: { onRecover: (fn) => { W.recoverFns.push(fn); } },
    createLoadState: loadLS(S.LS).createLoadState,
    accrualRoom: () => W.room,
  });
  const session = { onReset: (fn) => W.resets.push(fn), setInterval: () => { W.timers++; }, setTimeout: () => { W.timers++; } };
  W.T = T; W.mod = mod; W.session = session;
  W.start = (code) => mod.startFocus(code || 'uAAAAAAAA1', { userCode: code || 'uAAAAAAAA1' }, session);
  W.reset = () => W.resets.forEach((f) => f());
  W.recover = () => W.recoverFns.forEach((f) => f());   // api-health.js 복귀 알림이 부르는 때
  W.ok = async (d, v) => { d.res(v); await flush(); };
  W.up = async (total, extra) => { W.start(); await W.ok(W.gets[0], prog(total || 0, extra)); return W; };   // 시작 → ready
  W.add = (n) => { for(let i = 0; i < n; i++) mod.addSeconds(1); };
  return W;
}
const okAcc = (total, accepted) => ({ status: 'ok', progress: prog(total), acceptedSec: accepted });

/* 잠깐 쉬며 일하는 시간 — 진짜 window-mode.js _applyActiveAppState 를 1초마다 불러 쌓게 하고(집중 focusSec · 쉼 pauseSec 되풀이),
   올리기 답은 오는 대로 바로 풀어 준다. 쉼 = 입력이 멈춰 집중 창(1.5초)이 지남 — 포커싱 어플은 그대로 앞 */
async function workWithPauses(S, o){
  const W = await world(S).up(o.base);
  const t = { now: 0, last: 0 };
  let focused = 0, done = 0, total = o.base;   // focused — window-mode 가 쌓아 넘긴 초(쉼 첫 1초는 집중 창 1.5초 안이라 쌓인다)
  const w = {};
  new Function('window', 'module', 'performance', S.WM)(w, undefined, { now: () => t.now });
  const wm = w.TwWindowMode.createWindowMode({
    focusGate: { selfFront: () => false, nextGateSleep: () => false }, setFocusGateSleep: () => {},
    lectureFocus: { step: () => false },
    focusLevelMod: { _mobileOn: () => false, _mobileCountsHere: () => false, addFocusSeconds: (d) => { focused += d; W.mod.addSeconds(d); } },
    focusWindowMs: () => 1500, officeModeMod: { figureMode: () => false },
    seatStateMod: { lastActivity: () => t.last, lastAnyInput: () => t.last, setSelfAppActive: () => {}, setPenAppFocused: () => {} },
    weeklyChal: { focusTick: () => {}, setKeyPlatform: () => {} },
    focusProgressMod: () => W.mod,   // 진짜 모듈은 받지 않는다 — 쉼마다 보내기를 되살린 mutation(9절)이 부를 자리
  });
  const REG = { hasAnyRegistered: true, isFocusedAppRegistered: true };
  while(focused < o.focusTotal){
    for(let i = 0; i < o.focusSec; i++){ t.now += 1000; t.last = t.now; wm._applyActiveAppState(REG); }
    for(let i = 0; i < o.pauseSec; i++){ t.now += 1000; wm._applyActiveAppState(REG); }
    while(W.accrues.length > done){ total += W.accrues[done].n; await W.ok(W.accrues[done], okAcc(total, W.accrues[done].n)); done++; }
  }
  return { W, focused, sent: W.accrues.reduce((a, x) => a + x.n, 0) };
}

async function judge(S){
  let W, r;

  say('── 1. 시작 · 받기');
  W = world(S);
  chk(W.gets.length === 0 && W.timers === 0 && W.mod.progress().load === 'idle', '만들 때는 요청 · 타이머 0 — 시작 전 idle');
  chk(W.mod.getFocusLevel() === null && W.mod.focusHours() === null && W.mod.myFocusShow() === null && W.mod.shownTotalSec() === null && W.mod.isReady() === false, '  idle — 레벨은 null(모름 — 1 이 아니다) · 레벨 막대용 합계 null · 별 없음');
  W.mod.addSeconds(30);
  chk(W.mod.unsentSec() === 0 && W.storeWrites === 0, '  시작 전(계정 칸이 닫힌 때)에는 쌓지도 쓰지도 않는다');
  W.start();
  chk(W.gets.length === 1 && W.gets[0].uid === 'uAAAAAAAA1' && W.mod.progress().load === 'loading' && W.resets.length === 1, '시작 → GET 한 번(내 계정 코드) · loading · 세션 reset 훅 하나');
  W.start();
  chk(W.gets.length === 1 && W.resets.length === 1, '  두 번 시작해도 GET 한 번 · 훅 한 번');
  chk(W.mod.shownTotalSec() === null && W.mod.myFocusShow() === null && W.mod.getFocusLevel() === null, '  loading 동안 레벨 막대용 합계 · 레벨은 null(비워 둔다 · 레벨 1 로 치지 않는다)');
  await W.ok(W.gets[0], prog(7300));
  r = W.mod.progress();
  chk(r.load === 'ready' && r.totalSec === 7300 && r.level === 3 && W.mod.getFocusLevel() === 3 && W.mod.focusHours() === 2 && W.days.length === 1 && W.days[0].isoWeek === '2026-W46', '답 → ready · 서버 레벨 3 · 서버 날(G1)을 넘긴다');
  chk(W.notes.length === 0, '  번호 알림 0');

  W = world(S); W.start();
  W.gets[0].rej(Object.assign(new Error('x'), { code: 'NET' })); await flush();
  chk(W.mod.progress().load === 'failed' && W.notes.join() === 'E-FOCUS-10' && W.mod.shownTotalSec() === null && W.mod.isReady() === false, '★ 시작 GET 실패 → failed · E-FOCUS-10 한 번(켤 때의 실패도 드러낸다 — B-1128-2) · 합계 null');
  chk(W.mod.getFocusLevel() === null && W.mod.focusHours() === null && W.mod.myFocusShow() === null, '★ failed — 레벨은 null(모름 — 레벨 1 로 치지 않는다) · 별 없음');
  chk(W.timers === 0 && W.gets.length === 1, '  켤 때 실패해도 혼자 다시 받지 않는다(타이머 0 · GET 한 번)');
  const rl = W.mod.reload(true); await flush();
  chk(W.gets.length === 2 && W.mod.progress().load === 'loading', '창을 열면(reload) 못 받은 상태라 다시 받는다');
  W.mod.reload(true);
  chk(W.gets.length === 2, '  받는 중에 또 열어도 GET 는 하나로 합친다');
  W.gets[1].rej(new Error('y')); await flush(); await rl;
  chk(W.notes.join() === 'E-FOCUS-10,E-FOCUS-01' && W.mod.progress().load === 'failed', '★ 사용자가 연 창의 실패 → E-FOCUS-01 한 번(켤 때 번호 E-FOCUS-10 은 다시 안 띄운다)');
  W.mod.reload(true); await W.ok(W.gets[2], prog(3600)); await flush();
  chk(W.mod.progress().load === 'ready' && W.mod.getFocusLevel() === 2, '  다시 받기 성공 → ready');
  const n = W.gets.length; W.mod.reload(true);
  chk(W.gets.length === n && W.notes.length === 2, '  ready 일 때 열면 아무 요청도 안 한다');

  /* 폰 키 만들기 · 끊기(D5-5)가 «읽은 주인» 을 얻으려고 먼저 부른다 — 받는 중이면 기다리고 · 못 받은 상태면 한 번 더 받고(번호 알림 없음) · 받았으면 true */
  W = world(S);
  chk(await W.mod.whenReady() === false && W.gets.length === 0, '★ whenReady — 시작 전에는 false · 요청 0');
  W.start(); const wr = W.mod.whenReady(); await flush();
  chk(W.gets.length === 1, '  받는 중이면 같은 GET 을 기다린다(요청이 늘지 않는다)');
  await W.ok(W.gets[0], prog(0)); chk(await wr === true, '  받으면 true');
  W = world(S); W.start(); W.gets[0].rej(new Error('x')); await flush();
  const wr2 = W.mod.whenReady(); await flush();
  chk(W.gets.length === 2, '  못 받은 상태면 한 번 더 받는다'); W.gets[1].rej(new Error('y')); await flush();
  chk(await wr2 === false && W.notes.join() === 'E-FOCUS-10', '  또 실패하면 false · 번호 알림은 부른 쪽 몫(켤 때 번호 한 번뿐 — 조용한 다시 받기는 번호 없음)');

  say('── 1-2. 레벨 모름 · 진단 · 시작 못 함(B-1128-2)');
  W = world(S); W.start();
  W.gets[0].rej(Object.assign(new Error('secret-token-abc'), { code: 'NETWORK', name: 'TypeError' })); await flush();
  chk(W.diags[0] === '[집중] 시작 — 못 올린 몫 0초' && W.diags[1] === '[집중] 진척 받기 시작(start)' && W.diags[2] === '[집중] 진척 못 받음(start) code=NETWORK name=TypeError',
    '★ 진단 — 시작 · 받기 시작 · 못 받음(오류 code · 이름만) — ' + W.diags.join(' | '));
  chk(W.diags.every((l) => l.length <= 200 && !/secret|uAAAA/.test(l)), '  진단 줄은 200자 안 · 오류 글 · 계정 코드를 적지 않는다');
  W.mod.reload(true); await W.ok(W.gets[1], prog(297 * 3600));
  chk(W.diags[W.diags.length - 2] === '[집중] 진척 받기 시작(user)' && W.diags[W.diags.length - 1] === '[집중] 진척 받음(user)' && W.mod.getFocusLevel() === 298, '  다시 받기 — 받기 시작 · 받음 줄 · 서버 레벨 그대로');
  W = world(S); W.start(); W.gets[0].rej({ code: 'bad code with spaces' }); await flush();
  chk(W.diags[2] === '[집중] 진척 못 받음(start) code=- name=-', '  모양이 아닌 code · 이름은 «-» 로(값을 적지 않는다)');
  W = world(S);
  const told = []; W.mod.blockStart(() => told.push('why'));
  chk(W.mod.progress().load === 'failed' && W.mod.getFocusLevel() === null && W.diags.join() === '[집중] 시작 못 함 — 켜는 차례가 멈춤', '★ blockStart — 켜는 차례가 계정 기능을 못 시작함 → failed(«못 불러옴») · 레벨 null · 진단 한 줄');
  await W.mod.reload(true);
  chk(told.join() === 'why' && W.gets.length === 0, '  [다시 시도] → 까닭을 다시 알린다 · 받을 수 없으니 요청 0');
  await W.mod.reload(false);
  chk(told.length === 1, '  조용한 다시 받기(whenReady 등)는 알리지 않는다');
  W.start();
  chk(W.gets.length === 1 && W.mod.progress().load === 'loading', '  나중에 시작하면 평소대로 받는다');
  W.reset(); await W.mod.reload(true);
  chk(told.length === 1, '  reset 뒤에는 막힘을 잊는다');

  say('── 1-3. API 복귀 — 못 받았을 때만 한 번 다시 받기(배포 중 켬 · B-1128-2)');
  W = world(S);
  chk(W.recoverFns.length === 0, '만들 때는 복귀 알림을 구독하지 않는다');
  W.start();
  chk(W.recoverFns.length === 2, '  시작(첫 받기)에서 한 번씩 건다(다시 받기 · 못 올린 몫 올리기)');
  W.gets[0].rej(Object.assign(new Error('x'), { code: 'UNAVAILABLE' })); await flush();
  const nN = W.notes.length;
  W.recover(); await flush();
  chk(W.gets.length === 2 && W.mod.progress().load === 'loading' && W.diags.includes('[집중] 진척 복귀로 다시 받음'), '★ 켤 때 받기 실패 → API 복귀 → 진척을 한 번 다시 받는다 · 진단 줄');
  W.recover(); await flush();
  chk(W.gets.length === 2, '  받는 중에 또 복귀가 와도 요청은 늘지 않는다');
  W.gets[1].rej(new Error('y')); await flush();
  chk(W.notes.length === nN && W.timers === 0, '  복귀 다시 받기가 또 실패해도 번호 없음 · 타이머 0(다음 복귀를 기다린다)');
  W.recover(); await flush();
  chk(W.gets.length === 2, '★ 복귀로 다시 받다 실패하면 다음 복귀엔 다시 받지 않는다(실패 한 묶음에 한 번 — 끝없이 돌지 않게)');
  W.mod.reload(true); await W.ok(W.gets[2], prog(398 * 3600));
  chk(W.mod.getFocusLevel() === 399 && W.mod.isReady(), '  [다시 시도]로 받으면 서버 레벨 그대로(레벨 398 사용자 — 1 이 아니다)');
  W.recover(); await flush();
  chk(W.gets.length === 3, '★ 이미 받았으면(ready) 복귀가 와도 다시 받지 않는다');
  W = world(S); W.mod.blockStart(() => {}); W.recover(); await flush();
  chk(W.gets.length === 0, '  막힌 시작이면 복귀가 와도 요청 0');
  W = world(S); W.start(); W.gets[0].rej(new Error('x')); await flush(); W.reset(); W.recover(); await flush();
  chk(W.gets.length === 1, '  계정을 놓은 뒤(reset) 복귀가 와도 요청 0');

  say('── 2. 보내는 때');
  W = await world(S).up(0);
  W.add(599);
  chk(W.accrues.length === 0 && W.mod.unsentSec() === 599, '★ 미전송분 599초 → 요청 0');
  W.add(1);
  chk(W.accrues.length === 1 && W.accrues[0].n === 600 && W.accrues[0].uid === 'uAAAAAAAA1', '★ 600초 → 요청 1(deltaSec = 600)');
  W = await world(S).up(3500);
  W.add(99);
  chk(W.accrues.length === 0, '레벨 경계 — 서버 3500 + 미전송 99 = 3599 → 요청 0');
  W.add(1);
  chk(W.accrues.length === 1 && W.accrues[0].n === 100, '★ 3600 을 넘기는 그 초 → 요청 1(레벨업 우편이 바로 오게)');
  await W.ok(W.accrues[0], okAcc(3600, 100)); W.add(5);
  chk(W.accrues.length === 1 && W.mod.getFocusLevel() === 2, '  올린 뒤 경계 안쪽 → 더 안 보낸다 · 레벨은 서버 답으로 2');
  W = world(S, { pending: 700 }); W.start();
  chk(W.mod.unsentSec() === 700 && W.accrues.length === 0, '켤 때 — 계정 칸에 남은 700초를 읽는다 · 받기 전에는 안 보낸다');
  await W.ok(W.gets[0], prog(0));
  chk(W.accrues.length === 1 && W.accrues[0].n === 700, '★ 받은 뒤 남은 몫을 한 번 올린다(켤 때 보내기)');
  W = world(S); W.start(); W.add(5);
  W.gets[0].rej(new Error('z')); await flush(); W.add(700);
  chk(W.accrues.length === 0 && W.mod.unsentSec() === 705, '받기 못 한 상태 — 쌓기만 하고 보내지 않는다(올릴 길이 없다)');
  const fp0 = W.mod.flushPending(); await flush();
  chk(W.gets.length === 2, '  로그아웃 올리기는 먼저 받기를 한 번 더 해 본다');
  W.gets[1].rej(new Error('n')); await fp0;
  chk(W.accrues.length === 0, '  그래도 못 받으면 올릴 길이 없어 요청 0');

  say('── 2-2. 잠깐 쉬며 일하는 1시간 — 쉼마다 보내지 않는다');
  { const { W: Wh, focused, sent } = await workWithPauses(S, { base: 1000, focusSec: 90, pauseSec: 20, focusTotal: 3600 });
    const n = Wh.accrues.length;
    chk(n >= 5 && n <= 7, '★ 집중 90초 · 쉼 20초를 되풀이한 1시간 → 올리기 ' + n + '번(7번 이하 — 600초 칸 6 + 레벨 경계 1 · 쉼마다 보내지 않는다)');
    chk(focused >= 3600 && sent + Wh.mod.unsentSec() === focused && Wh.store.get('tw.focusPendingSec') === String(Wh.mod.unsentSec()), '  보낸 초 + 못 올린 초 = 쌓은 초 — 못 올린 몫은 계정 칸에 남아 다음 때에 간다'); }

  say('── 3. 한 줄 · 남은 몫');
  W = await world(S).up(0);
  W.add(600);
  W.add(5);
  chk(W.accrues.length === 1 && W.mod.unsentSec() === 605, '보내는 중 1초씩 5번 쌓기 — 요청은 그대로 1 · 합계 605');
  await W.ok(W.accrues[0], okAcc(600, 600));
  chk(W.mod.unsentSec() === 5 && W.storeWrites > 0 && W.store.get('tw.focusPendingSec') === '5', '★ 답 → 남은 몫 = 쌓은 605 − 보낸 600 = 5(계정 칸에도)');
  chk(W.mod.progress().totalSec === 600, '  진척은 답의 값');
  W = await world(S).up(0);
  W.add(600); W.add(600);
  chk(W.accrues.length === 1, '보내는 중에 또 보낼 일(다음 600초 칸) → again 만 켜고 요청은 그대로 1');
  await W.ok(W.accrues[0], okAcc(600, 600));
  chk(W.accrues.length === 2 && W.accrues[1].n === 600, '★ 끝나면 쌓인 몫(600)을 한 번 더');
  await W.ok(W.accrues[1], okAcc(1200, 600));
  chk(W.mod.unsentSec() === 0 && W.accrues.length === 2, '  그 뒤 더 안 보낸다');
  W = await world(S).up(0);
  W.add(600); W.add(5);
  await W.ok(W.accrues[0], okAcc(400, 400));
  chk(W.mod.unsentSec() === 5, '★ 서버가 400 만 받아 줌(acceptedSec 400 < sent 600) → 받지 않은 200 은 버리고 남은 몫은 보내는 중 쌓은 5');
  chk(W.mod.progress().totalSec === 400, '  진척은 서버 값 그대로(앱이 600 으로 고치지 않는다)');
  W = await world(S).up(0);
  W.add(600);
  W.mod.setStarColor('#ff8a8a');
  await W.ok(W.patches[0], { status: 'ok', progress: prog(550, { starColor: '#ff8a8a' }) });
  await W.ok(W.accrues[0], okAcc(600, 600));
  chk(W.mod.progress().totalSec === 600 && W.mod.progress().starColor === '#ff8a8a', '★ 요청 순번 — 늦게 온 올리기 답은 색을 되돌리지 못하고, 누적이 더 크면 그 몫만 받는다(누적은 서버에서 줄지 않는다)');
  chk(W.mod.unsentSec() === 0, '  그래도 보낸 몫은 뺀다(미전송분은 순번과 상관없이)');

  W = await world(S).up(0);
  W.mod.setStarColor('#ff8a8a'); W.add(600);
  await W.ok(W.accrues[0], okAcc(600, 600));
  await W.ok(W.patches[0], { status: 'ok', progress: prog(0, { starColor: '#ff8a8a' }) });
  chk(W.mod.progress().starColor === '#ff8a8a' && W.mod.progress().totalSec === 600 && W.notes.length === 0, '★ 별 색 답이 더 늦게 와 버려져도 서버가 확인한 색으로 둔다(화면이 옛 색으로 돌아오지 않는다)');

  say('── 3-2. 하루가 바뀐 때 — 새 날 한 번 받기(refreshDay)');
  W = world(S);
  W.mod.refreshDay();
  chk(W.gets.length === 0, '시작 전 — 요청 0');
  W.start(); W.mod.refreshDay();
  chk(W.gets.length === 1, '  받는 중(loading) — 새로 묻지 않는다(시작 받기가 새 날을 준다)');
  W = await world(S).up(0);
  const NEXT = { day: '2026-11-14', isoWeek: '2026-W46', dayEndsAt: TODAY.dayEndsAt + 86400000 };
  W.mod.refreshDay(); W.mod.refreshDay();
  chk(W.gets.length === 2, '★ ready 에서 부르면 GET 한 번 — 겹쳐 불러도 하나로 합친다');
  await W.ok(W.gets[1], prog(10, { today: NEXT }));
  chk(W.days[W.days.length - 1].day === '2026-11-14' && W.mod.progress().load === 'ready' && W.notes.length === 0, '  답 → 서버 날을 넘긴다 · 번호 알림 0');
  W.mod.refreshDay(); W.gets[2].rej(new Error('z')); await flush();
  chk(W.mod.progress().load === 'ready' && W.notes.length === 0 && W.gets.length === 3, '★ 실패 → ready 그대로(받아 둔 서버 값을 버리지 않는다 — B-1202-2 · B-1203-3) · 번호 0 · 되풀이 요청 0');
  W.mod.reload(true); await flush();
  chk(W.gets.length === 4 && W.mod.progress().load === 'ready', '  창을 열면(reload) 값을 보인 채 다시 받는다');
  if(W.gets[3]) W.gets[3].res(prog(20, { today: NEXT })); await flush();
  chk(W.mod.progress().load === 'ready' && W.mod.progress().totalSec === 20 && W.days[W.days.length - 1].day === '2026-11-14', '  받으면 새 값 · 새 날');
  /* 절전에서 깬 직후 — 6시를 넘겨 새 날 받기가 실패해도 레벨 297 이 그대로 보이고 기능이 잠기지 않는다 */
  const L297 = 296 * 3600;
  W = await world(S).up(L297);
  chk(W.mod.getFocusLevel() === 297, '레벨 297 로 받음');
  W.mod.refreshDay(); W.gets[1].rej(Object.assign(new Error('x'), { code: 'INTERNAL' })); await flush();
  chk(W.mod.getFocusLevel() === 297 && W.mod.isReady() === true && W.mod.focusHours() === 296 && W.mod.shownTotalSec() === L297 && W.notes.length === 0,
    '★ 새 날 받기 실패(5xx) 뒤에도 레벨 297 · 경험치 바 · 해금 레벨 그대로(null · 1 로 내리지 않는다) · 번호 0');
  chk(W.diags.some((d) => d === '[집중] 진척 새로 못 받음(day) code=INTERNAL name=Error · 앞 값 유지'), '  진단 한 줄 — 새로 못 받음 · 앞 값 유지');
  W.add(600);
  chk(W.accrues.length === 1, '  올리기는 계속된다(600초 칸)');
  await W.ok(W.accrues[0], okAcc(L297 + 600, 600));
  chk(W.mod.progress().totalSec === L297 + 600 && W.mod.getFocusLevel() === 297, '  올리기 답이 진척을 새로 준다');
  W.recover(); await flush();
  chk(W.gets.length === 3 && W.mod.getFocusLevel() === 297 && W.diags.includes('[집중] 진척 복귀로 새로 받음'), '★ API 복귀 때 값을 숨기지 않고 한 번 다시 받는다');
  W.gets[2].res(prog(L297 + 3600, { today: NEXT })); await flush();
  chk(W.mod.getFocusLevel() === 298 && W.days[W.days.length - 1].day === '2026-11-14', '  다시 받으면 새 값(298) · 새 날');
  W = await world(S).up(0);
  W.mod.refreshDay(); W.reset(); W.gets[1].res(prog(5)); await flush();
  chk(W.days[W.days.length - 1] === null, '계정이 바뀐 뒤 늦은 새 날 답은 버린다(서버 날을 다시 채우지 않는다)');

  say('── 4. 실패');
  W = await world(S).up(0);
  W.add(600);
  await W.ok(W.accrues[0], { status: 'failed', err: new Error('500') });
  chk(W.mod.unsentSec() === 600 && W.notes.join() === 'E-FOCUS-02', '★ 올리기 실패 → 미전송분 그대로 · E-FOCUS-02 한 번');
  chk(W.timers === 0 && W.accrues.length === 1, '  재시도 타이머 0 · 혼자 다시 보내지 않는다');
  W.add(600);
  chk(W.accrues.length === 2, '  다음 때(다음 600초 칸)에는 다시 보낸다');
  await W.ok(W.accrues[1], { status: 'failed', err: new Error('500') });
  chk(W.notes.length === 1 && W.mod.unsentSec() === 1200, '★ 이어지는 같은 실패는 번호를 또 안 띄운다');
  W.add(600);
  await W.ok(W.accrues[2], okAcc(1800, 1800));
  chk(W.mod.unsentSec() === 0 && W.notes.length === 1, '  성공하면 몫을 다 올리고');
  W.add(600);
  await W.ok(W.accrues[3], { status: 'failed', err: new Error('x') });
  chk(W.notes.join() === 'E-FOCUS-02,E-FOCUS-02', '  ★ 성공한 뒤의 새 실패는 다시 알린다(성공이 푼다)');
  /* API 복귀(0.14.7) — 못 올린 몫을 한 번 올린다. 또 실패하면 몫은 그대로 · 번호 다시 안 띄움 · 혼자 되풀이 안 함 */
  W = await world(S).up(0);
  W.add(600);
  await W.ok(W.accrues[0], { status: 'failed', err: new Error('503') });
  W.recover(); await flush();
  chk(W.accrues.length === 2 && W.accrues[1].n === 600, '★ API 복귀 → 못 올린 몫을 한 번 올린다');
  await W.ok(W.accrues[1], { status: 'failed', err: new Error('503') });
  chk(W.mod.unsentSec() === 600 && W.notes.length === 1 && W.timers === 0 && W.accrues.length === 2, '  또 실패하면 몫 그대로 · 번호 다시 안 띄움 · 혼자 다시 안 보냄');
  W.recover(); await flush();
  await W.ok(W.accrues[2], okAcc(600, 600));
  chk(W.mod.unsentSec() === 0, '  다음 복귀에 올라간다');
  W.recover(); await flush();
  chk(W.accrues.length === 3, '  못 올린 몫이 없으면 복귀에도 요청 0');
  W.add(600); W.add(10); W.recover(); await flush();
  chk(W.accrues.length === 4, '  올리는 중 복귀 → 겹쳐 보내지 않는다(한 줄)');
  await W.ok(W.accrues[3], okAcc(1200, 600)); await flush();
  chk(W.accrues.length === 4 && W.mod.unsentSec() === 10, '  올리는 중 복귀가 «한 번 더» 를 남기지 않는다(남은 몫은 다음 때)');
  W = await world(S).up(0);
  W.add(600);
  await W.ok(W.accrues[0], { status: 'stale' });
  chk(W.notes.length === 0 && W.mod.unsentSec() === 600, '읽기 전 · 계정 바뀜으로 못 보냄(stale) → 조용히 그대로(번호 없음)');

  say('── 5. 계정 바뀜');
  W = world(S); W.start(); W.reset();
  await W.ok(W.gets[0], prog(9000));
  chk(W.mod.progress().load === 'idle' && W.mod.getFocusLevel() === null && W.days.every((d) => d === null), '★ reset 뒤 늦은 GET 답 → 아무것도 안 바뀐다(idle · 서버 날 안 채움)');
  chk(W.resetApi === 1 && W.days[W.days.length - 1] === null, '  reset 은 서버 경로의 «읽은 주인» 도 비우고 서버 날을 비운다');
  W = await world(S).up(0);
  W.add(600); const w0 = W.storeWrites;
  W.reset();
  await W.ok(W.accrues[0], okAcc(600, 600));
  chk(W.mod.unsentSec() === 0 && W.storeWrites === w0 && W.mod.progress().load === 'idle', '★ 올리는 중 reset → 늦은 올리기 답이 새 계정 값을 안 바꾼다(계정 칸에도 안 씀)');
  W.add(600);
  chk(W.accrues.length === 1, '  reset 뒤에는 쌓지도 보내지도 않는다(시작 전 상태)');
  W = await world(S).up(0);
  W.mod.setStarColor('#ff8a8a'); W.reset();
  await W.ok(W.patches[0], { status: 'ok', progress: prog(0, { starColor: '#ff8a8a' }) });
  chk(W.mod.getStarColor() === '#ffd76a' && W.notes.length === 0, '★ 별 색 PATCH 도중 reset → 늦은 답이 아무것도 안 바꾼다 · 알림 0');
  W = await world(S).up(0);
  W.reset(); W.start('uBBBBBBBB2'); await W.ok(W.gets[1], prog(7200));
  W.mod.addSeconds(5);
  chk(W.gets[1].uid === 'uBBBBBBBB2' && W.mod.getFocusLevel() === 3 && W.mod.unsentSec() === 5, '  reset 뒤 다른 계정으로 다시 시작 → 그 계정 값으로 새로(미전송분 0 에서)');
  W = await world(S).up(0); W.add(30);
  W.reset(); W.quit[0]();
  chk(W.accrues.length === 0, '  reset 뒤 앱 끄기 → 요청 0');

  /* 진짜 focus-api 위 — 읽은 토큰 주인과 쓸 때 주인이 다르면 요청이 안 나간다 */
  {
    const apiMod = (() => { const m = { exports: {} }; new Function('module', 'window', S.API)(m, undefined); return m.exports; })();
    const TODAY_ISO = { day: 'd1', isoWeek: '2026-W46', dayEndsAt: '2026-11-14T21:00:00Z' };
    const real = (W) => {
      W.who = { v: 'A' }; W.posts = []; W.apiGets = [];
      const body = (total, color) => ({ totalSec: total, level: 1, cycle: 0, cycleLevel: 1, starColor: color || '#ffd76a', today: TODAY_ISO });
      const guard = (o) => { if(o && o.expectOwner !== W.who.v) throw Object.assign(new Error('owner'), { code: 'OWNER_CHANGED' }); };
      const authed = {
        get: async (path, o) => { W.apiGets.push(path); if(o && o.onOwner) o.onOwner(W.who.v); return body(100); },
        post: async (path, b, o) => { guard(o); W.posts.push(path); return Object.assign(body(700), { acceptedSec: b.deltaSec }); },
        patch: async (path, b, o) => { guard(o); W.posts.push(path); return body(100, b.starColor); },
      };
      return apiMod.createFocusApi({ authed, warn: () => {} });
    };
    const settle = async () => { for(let i = 0; i < 4; i++) await flush(); };
    const W3 = world(S, { focusApi: real });
    W3.start(); await settle();
    chk(W3.mod.progress().load === 'ready' && W3.apiGets.join() === '/v2/me/focus', '진짜 focus-api 위 — 시작 GET /v2/me/focus → ready');
    W3.who.v = 'B';   // 읽은 뒤 로그인한 사람이 바뀜(reset 이 오기 전의 틈)
    W3.add(600); await settle();
    chk(W3.posts.length === 0 && W3.mod.unsentSec() === 600 && W3.notes.length === 0, '★ A 로 읽고 B 로 바뀐 뒤 쓰기 → 서버에 나간 요청 0 · 미전송분 그대로 · 번호 없음');
    W3.mod.setStarColor('#ff8a8a'); await settle();
    chk(W3.posts.length === 0 && W3.mod.getStarColor() === '#ffd76a' && W3.notes.length === 0, '  별 색도 같다(요청 0 · 보이는 색은 서버가 아는 색으로 조용히 돌아온다)');
    const W4 = world(S, { focusApi: real });
    W4.start(); await settle(); W4.add(600); await settle();
    chk(W4.posts.join() === '/v2/me/focus/accruals' && W4.mod.unsentSec() === 0 && W4.mod.progress().totalSec === 700, '  같은 사람이면 나간다(POST /v2/me/focus/accruals · 미전송분 0 · 서버 합계 700)');
  }

  say('── 6. 별 색');
  W = await world(S).up(3600 * 999 * 2 + 3600 * 4);
  chk(W.mod.getStarColor() === '#ffd76a' && JSON.stringify(W.mod.myFocusShow()) === JSON.stringify({ cyc: 2, lv: 5, color: '#ffd76a' }), '회차 2 · 이번 바퀴 5 · 서버 별 색 → 이름표 모양');
  chk(W.mod.setStarColor('#000000') === false && W.mod.setStarColor('red') === false && W.patches.length === 0, '팔레트 밖 색은 거절 — 요청 0');
  chk(W.mod.setStarColor('#8fc8ff') === true && W.mod.getStarColor() === '#8fc8ff' && W.patches.length === 1 && W.patches[0].c === '#8fc8ff', '★ 고르면 바로 보이고 PATCH 한 번');
  W.mod.setStarColor('#6ef0a0'); W.mod.setStarColor('#ffa3c4');
  chk(W.patches.length === 1 && W.mod.getStarColor() === '#ffa3c4', '  보내는 중 두 번 더 골라도 요청은 그대로 1(한 줄) · 보이는 색은 최신');
  await W.ok(W.patches[0], { status: 'ok', progress: prog(0, { cycle: 2, cycleLevel: 5, starColor: '#8fc8ff' }) });
  chk(W.patches.length === 2 && W.patches[1].c === '#ffa3c4' && W.mod.getStarColor() === '#ffa3c4', '★ 끝나면 최신 색으로 한 번 더 · 그 사이 보이는 색은 안 깜빡인다');
  await W.ok(W.patches[1], { status: 'ok', progress: prog(0, { cycle: 2, cycleLevel: 5, starColor: '#ffa3c4' }) });
  chk(W.mod.getStarColor() === '#ffa3c4' && W.notes.length === 0, '  서버가 받은 색이 된다');
  W.mod.setStarColor('#7fe0f0');
  await W.ok(W.patches[2], { status: 'failed', err: new Error('x') });
  chk(W.mod.getStarColor() === '#ffa3c4' && W.notes.join() === 'E-FOCUS-03', '★ 실패 → 이전(서버가 아는) 색으로 되돌리고 E-FOCUS-03');
  W = world(S); W.start();
  chk(W.mod.setStarColor('#8fc8ff') === false && W.patches.length === 0, '받기 전에는 별 색을 못 바꾼다 — 요청 0');

  say('── 7. 읽기 · 올리기 길');
  W = await world(S).up(3600 * 999 * 3 + 5);
  chk(W.mod.getFocusLevel() === 999 && W.mod.myFocusShow().cyc === 3 && W.mod.myFocusShow().lv === 1, '해금 레벨은 서버 레벨(999 에서 멈춘 값 그대로) · 표시는 이번 바퀴');
  chk(W.mod.focusHours() === 999 * 3, '  누적 시간(focusHours)은 999 에서 멈추지 않는다 — 가챠가 2회차 레벨업을 알아챈다');
  W = world(S, { pending: 40 }); await W.start(); await W.ok(W.gets[0], prog(1000));
  chk(W.mod.shownTotalSec() === 1040 && W.mod.progress().totalSec === 1000, '레벨 막대용 합계 = 서버 누적 1000 + 못 올린 40 · 진척의 누적은 서버 값 그대로');
  W = await world(S).up(0); W.add(50);
  const fl = W.mod.flushPending(); await flush();
  chk(W.accrues.length === 1 && W.accrues[0].n === 50, '로그아웃 올리기 — 60초 아래여도 보낸다(미전송분이 있으면 한 번)');
  W.add(5);
  await W.ok(W.accrues[0], okAcc(50, 50)); await fl;
  chk(W.mod.unsentSec() === 5, '  끝난 뒤 남은 몫은 unsentSec 로 본다(로그아웃 검문)');
  W = await world(S).up(0); W.add(50);
  const fl2 = W.mod.flushPending(); await flush();
  await W.ok(W.accrues[0], { status: 'failed', err: new Error('x') }); await fl2;
  chk(W.mod.unsentSec() === 50, '  못 올리면 unsentSec 가 그대로 남아 검문이 막는다');
  W = await world(S).up(0);
  chk(W.quit.length === 1, '앱 끄기 — 끄는 때 부를 함수를 한 번 건다');
  W.add(30); W.quit[0]();
  chk(W.accrues.length === 1 && W.accrues[0].n === 30, '  ready 에서 끄면(30초) 한 번 보낸다 — 기다리지 않는다');
  W = world(S); W.start(); W.add(0); W.quit[0]();
  chk(W.accrues.length === 0, '  받기 전에 끄면 요청 0(남은 몫은 계정 칸에 있다)');
  W = world(S); W.start(); await W.ok(W.gets[0], prog(0));
  const lg = W.mod.legacyAccrue(2000); await flush();
  chk(W.accrues.length === 1 && W.accrues[0].n === 2000, '옛 누적 올리기 — 올리지 않은 몫 2000 을 한 번(미전송분과 따로)');
  await W.ok(W.accrues[0], okAcc(900, 900));
  r = await lg;
  chk(r.ok === true && W.mod.progress().totalSec === 900, '  서버가 900 만 받아도 성공(서버가 «지난번 뒤 흐른 시간 + 60초» 로 자른다)');
  W = world(S); W.start(); await W.ok(W.gets[0], prog(0));
  const lg2 = W.mod.legacyAccrue(2000); await flush();
  await W.ok(W.accrues[0], { status: 'failed', err: new Error('x') });
  r = await lg2;
  chk(r.ok === false && W.notes.length === 0, '  실패 → ok:false(첫 실행이 멈추고 키를 남긴다) · 번호 알림은 첫 실행 몫이 아니다');
  W = world(S); W.start();
  const lg3 = W.mod.legacyAccrue(100); await flush();
  chk(W.accrues.length === 0, '  받기 전에는 기다린다(진척을 받은 뒤에야 올린다)');
  await W.ok(W.gets[0], prog(0)); await flush();
  chk(W.accrues.length === 1 && W.accrues[0].n === 100, '  받으면 올린다'); await W.ok(W.accrues[0], okAcc(100, 100)); await lg3;
  W = world(S); chk((await W.mod.legacyAccrue(100)).ok === false && W.accrues.length === 0, '  시작 전에는 ok:false · 요청 0');

  say('── 7-2. 쌓는 곳 — 시크릿룸 방 endpoint 한 곳(#1099)');
  const sumSent = (Wx) => Wx.accrues.reduce((a, x) => a + x.n, 0);
  W = await world(S).up(0);
  W.add(599); chk(W.accrues.length === 0, '방 밖 — 599초까지 0번(600초 칸)');
  W.room = 'SCRT-AB12'; W.add(1);
  chk(W.accrues.length === 1 && W.accrues[0].room === null && W.accrues[0].n === 599, '시크릿룸에 들어온 첫 초 — 방 밖에서 모은 599초를 /v2/me 로 먼저(방 기록에 안 섞인다)');
  await W.ok(W.accrues[0], okAcc(599, 599));
  chk(W.mod.unsentSec() === 1, '  들어온 뒤의 1초는 남는다');
  W.add(58); chk(W.accrues.length === 1, '  방 안 — 59초까지 안 보냄');
  W.add(1); chk(W.accrues.length === 2 && W.accrues[1].room === 'SCRT-AB12' && W.accrues[1].n === 60, '  방 안 — 60초 칸을 넘으면 방 endpoint 로 한 번(방 기록이 늦지 않게)');
  await W.ok(W.accrues[1], Object.assign(okAcc(659, 60), { roomAcceptedSec: 60 }));
  chk(sumSent(W) === 659 && W.accrues.every((a) => a.room === null || a.room === 'SCRT-AB12'), '  보낸 초의 합 = 쌓은 초(659) — 한 초도 두 길로 가지 않는다');
  W.add(30); W.room = null; W.add(1);
  chk(W.accrues.length === 2, '방을 나가도 따로 보내지 않는다(끝난 방 endpoint 로 보내지 않게)');
  W.mod.flushPending(); await flush(); await flush();
  chk(W.accrues.length === 3 && W.accrues[2].room === null && W.accrues[2].n === 31, '  로그아웃 올리기는 보내는 순간의 곳 — 방 밖이면 /v2/me');
  { const W2 = await world(S).up(0); W2.room = 'SCRT-AB12'; W2.add(30); W2.room = 'SCRT-ZZ99'; W2.add(60);
    chk(W2.accrues.length === 1 && W2.accrues[0].room === null && W2.accrues[0].n === 30, '시크릿룸을 바로 옮기면 앞 방 몫(30초)은 새 방에 섞지 않고 /v2/me 로');
    await W2.ok(W2.accrues[0], okAcc(30, 30)); await flush();
    chk(W2.accrues.length === 2 && W2.accrues[1].room === 'SCRT-ZZ99' && W2.accrues[1].n === 60, '  새 방에서 쌓은 60초는 새 방으로'); }
  { const W9 = await world(S).up(0); W9.add(20); W9.room = 'SCRT-AB12'; W9.add(1);
    await W9.ok(W9.accrues[0], { status: 'failed', err: new Error('x') }); W9.add(30);
    W9.mod.flushPending(); await flush(); await W9.ok(W9.accrues[1], okAcc(20, 20)); await flush();
    chk(W9.accrues.length === 3 && W9.accrues[1].room === null && W9.accrues[2].room === 'SCRT-AB12' && W9.accrues[2].n === 31, '로그아웃 올리기는 방 밖 몫 뒤 남은 방 몫(60초 미만)까지 이어 보낸다'); }
  { const W10 = await world(S).up(0); W10.room = 'SCRT-AB12'; W10.add(5); W10.reset();
    W10.store.set('tw.focusPendingSec', '40'); W10.start('uBBBBBBBB2'); await W10.ok(W10.gets[1], prog(0)); await flush();
    const n0 = W10.accrues.length; W10.add(1);
    chk(W10.accrues.filter((a) => a.room !== null).length === 0, '계정이 바뀐 뒤 새 계정의 되살린 몫은 앞 계정이 있던 방으로 가지 않는다'); }
  { const W3 = await world(S).up(0); W3.room = 'SCRT-AB12'; W3.add(60); W3.add(10);
    W3.mod.flushPending(); await flush(); await W3.ok(W3.accrues[0], okAcc(60, 60)); await flush();
    chk(W3.accrues.length === 2 && W3.accrues.every((a) => a.room === 'SCRT-AB12'), '  한 줄 규칙 — 보내는 중에 쌓인 방 몫도 같은 방으로'); }
  { const W4 = await world(S, { pending: 120 }).up(0); W4.room = 'SCRT-AB12';
    chk(W4.accrues.length === 1 && W4.accrues[0].room === null, '켤 때 남은 몫(지난번 PC 칸)은 /v2/me 로(어느 방 몫인지 모른다)'); }
  { const W5 = world(S, { pending: 500 }); W5.start(); W5.room = 'SCRT-AB12'; W5.add(1);
    chk(W5.accrues.length === 0, '받기 전 — 쌓기만 하고 보내지 않는다');
    await W5.ok(W5.gets[0], prog(0));
    chk(W5.accrues.length === 1 && W5.accrues[0].room === null && W5.accrues[0].n === 500, '  받기 전에 방에 들어갔어도 되살린 500초는 /v2/me 로(방 기록에 안 섞인다)');
    await W5.ok(W5.accrues[0], okAcc(500, 500)); W5.add(59);
    chk(W5.accrues.length === 2 && W5.accrues[1].room === 'SCRT-AB12' && W5.accrues[1].n === 60, '  방에서 쌓은 1 + 59초는 방으로'); }
  { const W6 = await world(S).up(0); W6.add(600);
    chk(W6.accrues.length === 1 && W6.accrues[0].room === null, '올리는 중(방 밖 600초)');
    W6.add(4); W6.room = 'SCRT-AB12'; W6.add(6);
    await W6.ok(W6.accrues[0], okAcc(600, 600)); await flush();
    chk(W6.accrues.length === 2 && W6.accrues[1].room === null && W6.accrues[1].n === 4, '  올리는 중에 들어가도 그사이 방 밖 4초는 /v2/me 로(방 기록에 안 섞인다)');
    await W6.ok(W6.accrues[1], okAcc(604, 4)); await flush();
    chk(W6.accrues.length === 2 && W6.mod.unsentSec() === 6, '  방 6초는 남아 60초 칸에(1초짜리 요청이 따라가지 않는다)'); }
  { const W7 = await world(S).up(0); W7.room = 'SCRT-AB12'; W7.add(30); W7.room = null; W7.add(1);
    W7.quit.forEach((f) => f()); await flush();
    chk(W7.accrues.length === 1 && W7.accrues[0].room === null && W7.notes.length === 0, '방이 끝나 나온 뒤 앱 끄기 — /v2/me 로(끝난 방 404 · E-FOCUS-02 없음)'); }
  { const W8 = await world(S).up(0); W8.room = 'SCRT-AB12'; W8.add(10);
    const lp = W8.mod.legacyAccrue(5000); await flush(); await flush();
    chk(W8.accrues.length === 1 && W8.accrues[0].room === null && W8.accrues[0].n === 5000, '0.13 옛 누적 올리기는 방 안에서도 /v2/me(방 기록에 안 들어간다)');
    await W8.ok(W8.accrues[0], okAcc(5000, 5000)); await lp; }

  say('── 8. 쌓는 곳 이음');
  const mk = (S.APP.match(/const focusProgressMod = TwFocusProgress\.createFocusProgress\(\{\n([\s\S]*?)\n\}\);/) || [])[1] || '';
  chk(/accrualRoom: \(\)=>\(chatFocusMod\.available\(\) \? Presence\.roomCode\(\) : null\),/.test(mk), 'app.js — 쌓는 곳은 #집중 탭이 있는 방일 때만(판단은 chat-focus available 한 곳)');
}

(async () => {
  await judge(SRC0);

  say('── 9. mutation test');
  const BREAKS = [
    ['MOD', "    if(busy){ again = true; return running; }", "    if(false){ again = true; return running; }", '한 줄(busy)을 빼서 보내는 중에 또 보냄'],
    ['MOD', "            pendingRaw = Math.max(0, pendingRaw - sent);", "            pendingRaw = 0;", '남은 몫 셈을 = 0 으로'],
    ['MOD', "            pendingRaw = Math.max(0, pendingRaw - sent);", "            pendingRaw = Math.max(0, pendingRaw - (r.acceptedSec || sent));", '받아 주지 않은 몫을 안 버리고 남김'],
    ['MOD', "        }while(unsent() > 0 && (again || (wasOutside && (draining || roomPart() >= ROOM_SEND_STEP_SEC))));", "        }while(false);", 'again 을 지움(끝난 뒤 한 번 더가 없음)'],
    ['MOD', "          if(g !== gen) return;\n          if(r.status === 'ok'){", "          if(r.status === 'ok'){", '올리기 답에서 gen 확인을 뺌(늦은 답이 새 계정을 바꿈)'],
    ['LS', "        if(g !== gen) return 'skipped';\n        val = v;", "        val = v;", '받기 답에서 gen 확인을 뺌(받기 틀)'],
    ['MOD', "const SEND_STEP_SEC = 600; ", "const SEND_STEP_SEC = 500; ", '보내는 칸을 600 이 아닌 값으로'],
    ['MOD', "    if(crossStep || crossLevel) send();", "    if(crossStep) send();", '레벨 경계 보내기를 뺌'],
    ['MOD', "    if(crossStep || crossLevel) send();", "    if(crossLevel) send();", '600초 보내기를 뺌'],
    ['MOD', "            if(!failShown){ failShown = true; notifyError('E-FOCUS-02', r.err); }", "            notifyError('E-FOCUS-02', r.err);", '이어지는 실패도 번호를 또 띄움'],
    ['MOD', "            failShown = false;\n", "", '성공해도 실패 알림 표시를 안 풂'],
    ['MOD', "            return;   // 미전송분 그대로 · 혼자 다시 보내지 않는다", "            setTimeout(() => send(), 60000); return;", '실패하면 60초 재시도 타이머'],
    ['MOD', "    notifyOnce: (e) => notifyError('E-FOCUS-10', e),", "    notifyOnce: (e) => notifyError('E-FOCUS-01', e),", '켤 때의 실패에 E-FOCUS-01 을 띄움'],
    ['MOD', "    notifyRetry: (e) => notifyError('E-FOCUS-01', e),", "    notifyRetry: (e) => {},", '사용자가 연 창의 실패를 안 알림'],
    ['MOD', "    notifyOnce: (e) => notifyError('E-FOCUS-10', e),", "    notifyOnce: (e) => {},", '켤 때의 실패를 조용히 넘김(E-FOCUS-10 없음)'],
    ['LS', "    else if(!notified){ notified = true; notifyOnce(e); }", "    else notifyOnce(e);", '조용한 다시 받기 실패에도 E-FOCUS-10 을 또 띄움'],
    ['MOD', "  const getFocusLevel = () => (loadOf() === 'ready' ? p.level : null);", "  const getFocusLevel = () => (loadOf() === 'ready' ? p.level : 1);", '★ 모르는 레벨을 1 로 돌려줌(B-1128-2 옛 모양)'],
    ['LS', "        say('못 받음(' + w + ') ' + errTag(e));", "        say('못 받음(' + w + ') ' + String(e && e.message));", '진단에 오류 글을 그대로 적음'],
    ['LS', "    say('받기 시작(' + w + ')');\n", "", '받기 시작 진단 줄을 뺌'],
    ['MOD', "      if(blocked && userOpened === true){ try{ blocked(); }catch(_){} }", "", '막힌 시작에서 [다시 시도] 가 까닭을 안 알림'],
    ['MOD', "  const loadOf = () => (blocked ? 'failed' : ls.state());", "  const loadOf = () => ls.state();", '막힌 시작을 «못 불러옴» 으로 안 둠'],
    ['MOD', "          starWant = null;   // 서버가 아는 색으로 되돌린다\n", "", '별 색 실패해도 이전 색으로 안 되돌림'],
    ['MOD', "          if(r.status === 'failed') notifyError('E-FOCUS-03', r.err);", "", '별 색 실패 알림이 빠짐'],
    ['MOD', "    if(starBusy){ starAgain = true; changed(); return true; }", "    if(false){ starAgain = true; changed(); return true; }", '별 색 한 줄을 뺌'],
    ['MOD', "    session.onReset(reset);", "", '세션 reset 훅을 안 건다'],
    ['MOD', "    ls.load('start');\n  }", "  }", '시작해도 진척을 안 받음'],
    ['MOD', "    if(seq < appliedSeq){", "    if(false){", '요청 순번을 안 봄'],
    ['LS', "        stale = true; recover.failed(w);", "        st = 'failed'; recover.failed(w);", '★ 새 날 받기 실패에 받아 둔 레벨을 버림(B-1202-2 · B-1203-3 옛 모양)'],
    ['LS', "    canRecover: () => st === 'failed' || stale,", "    canRecover: () => st === 'failed',", '새 날 받기 실패 뒤 복귀 때 다시 안 받음'],
    ['LS', "    if(st !== 'ready' || run) return refreshing || Promise.resolve();\n    if(refreshing) return refreshing;", "", '새 날 받기가 받기 전에도 · 겹쳐서 나감'],
    ['MOD', "    health,\n", "", '★ 복귀 알림을 안 넘김(배포 중 켜면 레벨 1 로 남음)'],
    ['MOD', "      health.onRecover(resendHeld);\n", "", '★ API 복귀에 못 올린 몫을 안 올림(0.14.7)'],
    ['MOD', "    if(!started || busy || loadOf() !== 'ready' || unsent() < 1) return;", "    if(!started || loadOf() !== 'ready' || unsent() < 1) return;", '올리는 중 복귀가 «한 번 더» 를 남김'],
    ['MOD', "if(!adopt(r.progress, seq) && p) p.starColor = r.progress.starColor;", "adopt(r.progress, seq);", '늦은 별 색 답의 색을 버림'],
    ['MOD', "  const shownTotalSec = () => (loadOf() === 'ready' ? p.totalSec + unsent() : null);", "  const shownTotalSec = () => (loadOf() === 'ready' ? p.totalSec : null);", '레벨 막대용 합계에 못 올린 몫을 안 더함'],
    ['MOD', "  const getFocusLevel = () => (loadOf() === 'ready' ? p.level : null);", "  const getFocusLevel = () => (loadOf() === 'ready' ? Math.min(p.level, 50) : null);", '레벨을 앱이 다시 셈'],
    ['MOD', "    if(!started || !(sec > 0)) return;", "    if(!(sec > 0)) return;", '시작 전에도 쌓음'],
    ['MOD', "    setServerDay(prog.today);", "", '서버 날을 안 넘김'],
    ['MOD', "const to = wasOutside ? null : room;", "const to = room;", '방 밖 몫을 방으로 보냄(방 기록에 섞임)'],
    ['MOD', "    if(!here) outsideRaw += sec;\n", "", '방 밖에서 쌓은 초를 방 밖 몫으로 안 셈'],
    ['MOD', "    outsideRaw = pendingRaw;   // 지난번 PC 칸의 몫", "    outsideRaw = 0;   // 지난번 PC 칸의 몫", '켤 때 되살린 몫이 방으로 감'],
    ['MOD', "    if(entered && Math.floor(outsideRaw) >= 1){ send(); changed(); return; }", "", '방에 들어온 순간 방 밖 몫을 먼저 안 보냄'],
    ['MOD', "      ? Math.floor(roomPart() / ROOM_SEND_STEP_SEC) > Math.floor(beforeRoom / ROOM_SEND_STEP_SEC)", "      ? Math.floor(roomPart() / SEND_STEP_SEC) > Math.floor(beforeRoom / SEND_STEP_SEC)", '방 안에서도 600초 칸(방 기록이 10분 늦음)'],
    ['MOD', "            if(to === null) outsideRaw = Math.max(0, outsideRaw - sent);", "", '보낸 방 밖 몫을 안 뺌(같은 초를 또 /v2/me 로)'],
    ['MOD', "      const r = await focusApi.accrue(code, part);", "      const r = await focusApi.accrue(code, part, accrualRoom());", '옛 누적을 방으로 보냄'],
    ['MOD', "    if(here && lastRoom && here !== lastRoom) outsideRaw = pendingRaw;", "", '방을 바로 옮기면 앞 방 몫이 새 방에 섞임'],
    ['MOD', "(draining || roomPart() >= ROOM_SEND_STEP_SEC)", "(roomPart() >= ROOM_SEND_STEP_SEC)", '로그아웃 때 남은 방 몫을 못 보냄'],
  ];
  /* 여러 파일을 같이 고쳐야 되살아나는 옛 모양 — [[곳, 글, 바꿀 글] …, 무엇] */
  BREAKS.push([[
    ['MOD', "  /* 받는 중이면 끝나기를 기다리고", "  function focusEnded(){ if(started && loadOf() === 'ready' && unsent() >= 60) send(); }\n  /* 받는 중이면 끝나기를 기다리고"],
    ['MOD', "unsentSec: unsent, addSeconds, flushPending,", "unsentSec: unsent, addSeconds, focusEnded, flushPending,"],
    ['WM', "  if(accruing) focusLevelMod.addFocusSeconds(dt);\n", "  if(accruing) focusLevelMod.addFocusSeconds(dt);\n  else if(_focusWasActive) deps.focusProgressMod().focusEnded();\n"],
  ], '★ 집중이 끊길 때 보내기를 되살림(옛 ③ — 쉼마다 POST)']);
  const caught = [];
  for(const b of BREAKS){
    const edits = Array.isArray(b[0]) ? b[0] : [[b[0], b[1], b[2]]], what = b[b.length - 1];
    const lost = edits.find(([where, from]) => SRC0[where].indexOf(from) < 0);
    if(lost){ chk(false, '깨 볼 글을 못 찾음 — ' + what); continue; }
    const S = Object.assign({}, SRC0);
    for(const [where, from, to] of edits) S[where] = S[where].split(from).join(to);
    quiet = true; qfail = 0;
    try{ await judge(S); }catch(_){ qfail++; }
    quiet = false;
    caught.push([what, qfail]);
  }
  const missed = caught.filter(([, k]) => k === 0).map(([w]) => w);
  chk(caught.length === BREAKS.length && !missed.length, 'mutation test ' + BREAKS.length + '가지를 다 잡는다' + (missed.length ? ' — 못 잡음: ' + missed.join(' · ') : ''));

  console.log(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('✗ 검사 자체가 죽음: ' + (e && e.stack || e)); process.exit(1); });
