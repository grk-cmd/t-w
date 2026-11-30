/* sim-chat-focus.js — 📊 시크릿룸 #집중 탭(방 전체 집중 기록 · 오늘 / 이번 주 · 사람별 순위) · 서버 provider(focus/room-focus-api.js)
   ・1절: 순수 규칙 — 통계(서버 줄 합 · 0 인 사람 뺌 · 이름 없음 · 20자) · 순위(기준 · 동점) · 시간 글자
   ・2절: 화면 조각 — 남이 쓴 이름은 escape · 불러오는 중 / 실패 / 없음 · 켬 표시 모름이면 체크칸 잠김 · 내 줄 · 막대 · 지우기 확인
   ・3절: 컨트롤러(가짜 DOM · 가짜 provider · 가짜 타이머) — 열 때만 읽기 · 60초마다 다시 · 닫으면 멈춤 · 켜기 · 끄기(서버 값) · 지우기 ·
     실패 번호(E-CHAT-07 · E-CHAT-08 · 공통 번호 · 규칙 말) · 늦은 답 · 방이 바뀜 · 시크릿룸이 아니면 없음 · 옛 켬 표시 옮기기(tw.roomFocus.*)
   ・4절: provider(진짜 room-focus-api.js · 가짜 api 통로 · 진짜 api-errors.js) — 경로 · 메서드 · 본문 · 서버 모양 → 화면 모양 · 오류 갈래
   ・5절: 연결 — 채팅 모듈 · html · smoke · app.js · server-features(켜짐) · 서버 endpoint 목록 · 에러 번호 · 옛 Firebase 파일이 없다
   ・6절: mutation test
   [실행] node checks/run.js sim-chat-focus */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { for (const c of [f, 'parts/' + f, 'app/parts/' + f, 'app/' + f, 'apps/desktop/app/parts/' + f, 'apps/desktop/app/' + f, path.basename(f), path.join(__dirname, f)]) if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8'); return null; };
const SRC = {
  mod: read('chat/chat-focus.js'), api: read('focus/room-focus-api.js'), errs: read('shared/api-errors.js'), safe: read('shared/safe-html.js'), state: read('room/room-state.js'),
  chatui: read('chat/chat-ui.js'), lock: read('chat/chat-lock.js'), html: read('desk-companion-prototype.html'), codes: read('shared/error-codes.js'),
  app: read('app.js'), smoke: read('smoke.js'), feat: read('shared/server-features.js'), routes: read('server-routes.json'),
};
for (const k of Object.keys(SRC)) if (SRC[k] == null) { say('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const loadWin = (src, win) => { new Function('window', 'module', src)(win, undefined); return win; };
const SH = loadWin(SRC.safe, {}).TwSafeHtml;
const RS = loadWin(SRC.state, { _roomMetaCache: null }).TwRoomState;
const tick = () => new Promise((res) => setImmediate(res));
const ticks = async (n) => { for (let i = 0; i < (n || 4); i++) await tick(); };

function mkEl(){
  const cls = new Set();
  const el = { innerHTML: '', textContent: '', value: '', _l: {}, focused: 0,
    classList: { toggle(c, on){ (on === undefined ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c); }, contains: (c) => cls.has(c) },
    addEventListener(t, fn){ (el._l[t] = el._l[t] || []).push(fn); }, focus(){ el.focused++; } };
  return el;
}
function mkDoc(){ const els = {}; ['chatFocus', 'chatWindow', 'chatInput'].forEach((id) => { els[id] = mkEl(); }); return { els, getElementById: (id) => els[id] || null }; }

const ROWS = [
  { id: 'MATE-1', name: '꿀곰', today: 3600, week: 5400, total: 18000 },
  { id: 'MATE-2', name: '<b>파니니</b>', today: 600, week: 600, total: 1500 },
  { id: 'MATE-3', name: ' ', today: 0, week: 120, total: 120 },
  { id: 'MATE-4', name: null, today: 0, week: 0, total: 0 },
];
const BOARD = (on) => ({ ok: true, board: { today: '2026-11-13', optedIn: !!on, rows: ROWS } });

function mkCtl(src, o){
  o = o || {};
  const doc = mkDoc(), calls = [], toasts = [], errors = [], timers = [];
  const cur = { room: o.room === undefined ? 'SCRT-AB12' : o.room, me: o.me === undefined ? 'MATE-1' : o.me };
  const store = Object.assign({}, o.store || {});
  const pending = [];   // manual 이면 board 답을 손으로 푼다
  const provider = {
    board: (room) => { calls.push(['board', room]); if (o.manual) return new Promise((res) => pending.push(res)); return Promise.resolve(o.boardRes ? o.boardRes(room) : BOARD(o.on)); },
    setOptedIn: async (room, on) => { calls.push(['opt', room, on]); return o.optRes ? o.optRes(on) : { ok: true, optedIn: on }; },
    removeMine: async (room) => { calls.push(['wipe', room]); return o.wipeRes || { ok: true }; },
  };
  const storage = { getItem: (k) => (k in store ? store[k] : null), removeItem: (k) => { calls.push(['rm', k]); delete store[k]; } };
  const setTimer = (fn, ms) => { const id = { fn, ms, on: true }; timers.push(id); return id; };
  const clearTimer = (id) => { if (id) id.on = false; };
  const M = loadWin(src, {}).TwChatFocus;
  const c = M.createChatFocus({ document: doc, escHtml: SH.text, toast: (m) => toasts.push(m), getMyUserId: () => cur.me, roomCode: () => cur.room, roomState: RS, provider, storage,
    setTimer, clearTimer, notifyError: (code) => errors.push(code), apiErrors: { notify: (e) => errors.push('COMMON:' + (e && e.code)) }, enabled: () => true });
  let changes = 0; c.onChange(() => { changes++; });
  const live = () => timers.filter((x) => x.on);
  const fire = () => { const l = live(); l.forEach((x) => { x.on = false; x.fn(); }); return l.length; };
  return { c, M, doc, calls, toasts, errors, cur, store, pending, live, fire, changes: () => changes, h: () => doc.els.chatFocus.innerHTML };
}

async function judge(S){
  const out = [];
  const t = (ok, msg) => out.push([!!ok, msg]);
  try {
    const M = loadWin(S.mod, {}).TwChatFocus;
    /* ── 1절 ── */
    const st = M.stats(ROWS);
    const byId = Object.fromEntries(st.rows.map((r) => [r.id, r]));
    t(st.rows.length === 3 && !byId['MATE-4'] && byId['MATE-3'].name === '이름 없음' && byId['MATE-1'].week === 5400, '통계 — 서버 줄 그대로 · 누적 0 인 사람은 뺀다 · 이름이 비면 «이름 없음»');
    t(st.roomTotal === 18000 + 1500 + 120 && st.roomToday === 4200 && st.roomWeek === 5400 + 600 + 120, '  방 전체 — 누적 · 오늘 · 이번 주는 줄 합');
    t(M.stats(null).rows.length === 0 && M.stats('x').roomTotal === 0 && M.stats([null, { id: 'z', total: 0 }]).rows.length === 0, '  비었거나 이상한 값은 빈 통계');
    t(M.stats([{ id: 'a', name: '가'.repeat(30), today: 5, week: 5, total: 5 }]).rows[0].name.length === 20, '  이름은 20자까지만 쓴다');
    t(M.rank(st.rows, 'today').map((r) => r.id).join() === 'MATE-1,MATE-2', '순위(오늘) — 큰 순 · 오늘 0 인 사람은 뺀다');
    t(M.rank(st.rows, 'total').map((r) => r.id).join() === 'MATE-1,MATE-2,MATE-3' && M.rank(st.rows, '???').map((r) => r.id).join() === 'MATE-1,MATE-2,MATE-3', '  누적 · 모르는 기준은 이번 주');
    t(M.rank([{ id: 'b', name: '나', today: 5, week: 5, total: 5 }, { id: 'a', name: '가', today: 5, week: 5, total: 5 }], 'today').map((r) => r.id).join() === 'a,b', '  동점은 이름순');
    t(M.fmtDur(0) === '0분' && M.fmtDur(60) === '1분' && M.fmtDur(3600) === '1시간 00분' && M.fmtDur(43500) === '12시간 05분' && M.fmtDur(-5) === '0분' && M.fmtDur('x') === '0분', '시간 글자 — 분 단위 · 1시간부터 «n시간 mm분»');
    t(M.POLL_MS === 60000, '다시 읽는 간격은 60초(서버 안내와 같다)');

    /* ── 2절 ── */
    const ui = { on: false, busy: false, metric: 'week', delAsk: false, failed: false, loading: false, myId: 'MATE-1' };
    const html = M.viewHtml(st, ui, SH.text);
    t(/방 전체 누적/.test(html) && !/<b>파니니/.test(html) && /&lt;b&gt;파니니/.test(html), '이름은 escape 를 거친다 · 맨 위 «방 전체 누적»');
    t(/class="cf-row me"/.test(html) && (html.match(/class="cf-row/g) || []).length === 3, '내 줄은 me 표시 · 이번 주 기록이 있는 3명');
    t(!/data-act="toggle" checked/.test(html) && !/data-act="toggle"[^>]*disabled/.test(html), '켬 표시 false — 체크 안 됨 · 누를 수 있음');
    t(/data-act="toggle" checked/.test(M.viewHtml(st, Object.assign({}, ui, { on: true }), SH.text)), '  true 면 체크됨');
    const unk = M.viewHtml(st, Object.assign({}, ui, { on: null }), SH.text);
    t(/data-act="toggle"[^>]*disabled/.test(unk) && !/data-act="toggle" checked/.test(unk), '  모름(null)이면 체크칸을 잠근다(꺼짐으로 치지 않는다)');
    t(/data-act="toggle"[^>]*disabled/.test(M.viewHtml(st, Object.assign({}, ui, { busy: true }), SH.text)), '  보내는 중에도 잠근다');
    t(/불러오는 중/.test(M.viewHtml(st, Object.assign({}, ui, { loading: true }), SH.text)) && /불러오지 못했어요/.test(M.viewHtml(st, Object.assign({}, ui, { failed: true }), SH.text)), '불러오는 중 · 못 불러옴은 «없음» 과 다르게');
    t(/아직 이번 주 기록이 없어요/.test(M.viewHtml(M.stats([]), ui, SH.text)), '기록이 없으면 «아직 … 기록이 없어요»');
    t(/data-act="wipeok"/.test(M.viewHtml(st, Object.assign({}, ui, { delAsk: true }), SH.text)) && /다시 쌓여요/.test(M.viewHtml(st, Object.assign({}, ui, { delAsk: true, on: true }), SH.text)) && !/다시 쌓여요/.test(M.viewHtml(st, Object.assign({}, ui, { delAsk: true, on: null }), SH.text)), '지우기 확인 · 켜 둔 채면 «다시 쌓여요»(모르면 말하지 않는다)');
    t(/width:100%/.test(html) && !/width:NaN/.test(html), '막대 길이는 1등 대비 %');

    /* ── 3절 ── */
    { const k = mkCtl(S.mod);
      t(k.c.available() && !k.c.isActive() && k.calls.length === 0, '열기 전에는 읽지 않는다(요청 0)');
      k.c.open(); t(/불러오는 중/.test(k.h()) && k.doc.els.chatWindow.classList.contains('focus-mode') && k.changes() >= 1, '열면 focus-mode · «불러오는 중» · 탭 줄 알림');
      await ticks();
      t(k.calls.filter((c) => c[0] === 'board').length === 1 && /꿀곰/.test(k.h()) && !/data-act="toggle"[^>]*disabled/.test(k.h()), '  GET 한 번 · 그린다 · 켬 표시를 받아 체크칸이 풀린다');
      t(k.live().length === 1 && k.live()[0].ms === 60000, '  보는 동안 60초 타이머 하나');
      k.fire(); await ticks();
      t(k.calls.filter((c) => c[0] === 'board').length === 2 && k.live().length === 1, '  60초가 지나면 다시 GET · 다음 타이머');
      await k.c.act('toggle', true); await ticks();
      t(JSON.stringify(k.calls.filter((c) => c[0] === 'opt')) === JSON.stringify([['opt', 'SCRT-AB12', true]]) && /data-act="toggle" checked/.test(k.h()), '켜기 — PUT optedIn=true · 서버 답으로 체크');
      await k.c.act('toggle', false); t(!/data-act="toggle" checked/.test(k.h()), '  끄기');
      k.c.act('metric', 'today'); t(/data-m="today"[^>]*class="on"/.test(k.h()), '순위 기준 단추');
      const n = k.changes(); k.c.close();
      t(!k.c.isActive() && k.live().length === 0 && k.changes() > n && !k.doc.els.chatWindow.classList.contains('focus-mode'), '닫으면 타이머 멈춤 · 보기 해제');
      const b0 = k.calls.filter((c) => c[0] === 'board').length; k.fire(); await ticks();
      t(k.calls.filter((c) => c[0] === 'board').length === b0, '  닫은 뒤에는 읽지 않는다'); }
    { const k = mkCtl(S.mod, { optRes: () => ({ ok: false, code: '', err: new Error('net') }) }); k.c.open(); await ticks(); await k.c.act('toggle', true);
      t(k.errors.join() === 'E-CHAT-08' && !/data-act="toggle" checked/.test(k.h()), '켜기가 닿지 못하면 E-CHAT-08 · 체크는 서버 값 그대로');
      const k2 = mkCtl(S.mod, { optRes: () => ({ ok: false, code: 'CHAT_NOT_IN_ROOM', reason: '방에 들어와 있을 때만 바꿀 수 있어요' }) }); k2.c.open(); await ticks(); await k2.c.act('toggle', true);
      t(k2.toasts.join() === '방에 들어와 있을 때만 바꿀 수 있어요' && k2.errors.length === 0, '  규칙 거절은 그 말(번호 없이)');
      const k3 = mkCtl(S.mod, { optRes: () => ({ ok: false, code: 'TOO_MANY_REQUESTS', common: true, err: { code: 'TOO_MANY_REQUESTS' } }) }); k3.c.open(); await ticks(); await k3.c.act('toggle', true);
      t(k3.errors.join() === 'COMMON:TOO_MANY_REQUESTS', '  공통 code 는 공통 번호(TwApiErrors.store.notify)'); }
    { const rels = []; const k = mkCtl(S.mod, { on: false, optRes: () => new Promise((r) => { rels.push(r); }) }); k.c.open(); await ticks();
      const p1 = k.c.act('toggle', true); k.cur.room = 'SCRT-ZZ99'; await ticks(); rels.forEach((r) => r({ ok: true, optedIn: true })); await p1;
      t(!/data-act="toggle" checked/.test(k.h()), '켜는 사이 방이 바뀌면 앞 방의 답을 새 방 체크칸에 그리지 않는다'); }
    { const k = mkCtl(S.mod, { boardRes: () => ({ ok: false, code: '' }) }); k.c.open(); await ticks();
      t(/불러오지 못했어요/.test(k.h()) && /data-act="toggle"[^>]*disabled/.test(k.h()), '읽기 실패 — «불러오지 못했어요» · 켬 표시 모름이라 체크칸 잠김');
      await k.c.act('toggle', true); t(k.calls.every((c) => c[0] !== 'opt'), '  모를 때 눌러도 서버에 보내지 않는다(모름으로 켜고 끄지 않는다)'); }
    { let n = 0; const k = mkCtl(S.mod, { boardRes: () => (++n === 1 ? BOARD(true) : { ok: false, code: '' }) }); k.c.open(); await ticks(); k.fire(); await ticks();
      t(/꿀곰/.test(k.h()) && !/불러오지 못했어요/.test(k.h()) && /data-act="toggle" checked/.test(k.h()), '  받은 뒤 다시 읽기가 실패하면 지난번 서버 값을 그대로 보인다(지우지 않는다)'); }
    { const k = mkCtl(S.mod, { manual: true }); k.c.open(); await ticks(); k.fire(); await ticks();
      k.pending[1](BOARD(true)); await ticks(); k.pending[0]({ ok: true, board: { today: 'x', optedIn: false, rows: [] } }); await ticks();
      t(/꿀곰/.test(k.h()) && /data-act="toggle" checked/.test(k.h()), '늦게 온 앞 읽기의 답은 버린다(나중 답만)'); }
    { const k = mkCtl(S.mod, { manual: true }); k.c.open(); await ticks(); k.cur.room = 'SCRT-ZZ99'; k.c.start(); await ticks();
      k.pending[0](BOARD(true)); await ticks();
      t(!/꿀곰/.test(k.h()) && k.calls.filter((c) => c[0] === 'board').pop()[1] === 'SCRT-ZZ99', '방이 바뀌면 새 방을 읽고 앞 방의 답은 버린다');
      k.cur.room = 'WORK-AB12'; k.c.start();
      t(!k.c.isActive() && k.live().length === 0, '  시크릿룸을 벗어나면 보기 · 타이머를 놓는다'); }
    { const k = mkCtl(S.mod, { room: 'WORK-AB12' }); k.c.open(); await ticks();
      t(!k.c.available() && !k.c.isActive() && k.calls.length === 0, '시크릿룸이 아니면 열지 않는다(요청 0)'); }
    { const k = mkCtl(S.mod); k.c.open(); const inp = mkEl(); inp.value = '쓰던 글';
      t(k.c.submit(inp) === true && k.toasts.length === 1 && inp.value === '쓰던 글' && !/[—–]/.test(k.toasts[0] + k.c.hint()), '#집중 에서 Enter — 안내만 · 친 글은 그대로 · 안내에 줄표 없음');
      k.c.close(); t(k.c.submit(inp) === false, '  #집중 이 아니면 건드리지 않는다'); }
    { const k = mkCtl(S.mod); k.c.open(); await ticks(); k.c.act('wipe'); t(/data-act="wipeok"/.test(k.h()) && k.calls.every((c) => c[0] !== 'wipe'), '지우기 — 처음엔 묻는다');
      const b0 = k.calls.filter((c) => c[0] === 'board').length;
      await k.c.act('wipeok'); await ticks();
      t(JSON.stringify(k.calls.filter((c) => c[0] === 'wipe')) === JSON.stringify([['wipe', 'SCRT-AB12']]) && k.toasts.some((m) => /지웠/.test(m)) && k.calls.filter((c) => c[0] === 'board').length === b0 + 1, '  확인하면 DELETE …/focus/me(내 몫 · 경로에 사람 코드 없음) · 다시 읽는다'); }
    { const k = mkCtl(S.mod, { wipeRes: { ok: false, code: '' } }); k.c.open(); await ticks(); k.c.act('wipe'); await k.c.act('wipeok');
      t(k.errors.join() === 'E-CHAT-07', '  지우기가 닿지 못하면 E-CHAT-07'); }
    /* 옛 켬 표시 옮기기 */
    { const K = 'tw.roomFocus.MATE-1.SCRT-AB12';
      const k = mkCtl(S.mod, { store: { [K]: '1', 'tw.roomFocus.MATE-1.SCRT-OTHR': '1' } }); await k.c.migrateOptIn();
      t(JSON.stringify(k.calls.filter((c) => c[0] === 'opt')) === JSON.stringify([['opt', 'SCRT-AB12', true]]) && !(K in k.store) && ('tw.roomFocus.MATE-1.SCRT-OTHR' in k.store), '옛 켬 표시 — 지금 방 것만 PUT optedIn=true 한 번 · 되면 그 키를 지운다(다른 방 키는 그 방에 갈 때)');
      await k.c.migrateOptIn(); t(k.calls.filter((c) => c[0] === 'opt').length === 1, '  지운 뒤에는 다시 보내지 않는다');
      const k2 = mkCtl(S.mod, { store: { [K]: '1' }, optRes: () => ({ ok: false, code: 'CHAT_NOT_IN_ROOM' }) }); await k2.c.migrateOptIn();
      t((K in k2.store) && k2.errors.length === 0 && k2.toasts.length === 0, '  방에 아직 안 잡혔으면(CHAT_NOT_IN_ROOM) 키를 두고 조용히 다음에(번호 없음)');
      const k3 = mkCtl(S.mod, { store: { [K]: '1' }, optRes: () => ({ ok: false, code: 'LICENSE_SECRET_ROOM_NOT_FOUND' }) }); await k3.c.migrateOptIn();
      t(!(K in k3.store), '  끝난 방이면 키를 지운다(옮길 곳이 없다)');
      const k4 = mkCtl(S.mod, { store: { [K]: '0' } }); await k4.c.migrateOptIn();
      t(!(K in k4.store) && k4.calls.every((c) => c[0] !== 'opt'), '  켜짐이 아닌 값은 보내지 않고 지운다');
      const k5 = mkCtl(S.mod, { store: {} }); await k5.c.migrateOptIn();
      t(k5.calls.length === 0, '  키가 없으면 요청 0');
      const k6 = mkCtl(S.mod, { store: { 'tw.roomFocus.MATE-1.WORK-AB12': '1' }, room: 'WORK-AB12' }); await k6.c.migrateOptIn();
      t(k6.calls.length === 0, '  시크릿룸이 아니면 아무것도 안 한다');
      const k7 = mkCtl(S.mod, { store: { 'tw.roomFocus.MATE-9.SCRT-AB12': '1' } }); await k7.c.migrateOptIn();
      t(k7.calls.length === 0, '  다른 계정의 키는 건드리지 않는다(내 id 의 키만)');
      { const rels = []; const k9 = mkCtl(S.mod, { store: { [K]: '1' }, optRes: () => new Promise((r) => { rels.push(r); }) });
        const m1 = k9.c.migrateOptIn(); const m2 = k9.c.migrateOptIn(); await ticks(); rels.forEach((r) => r({ ok: true, optedIn: true })); await m1; await m2;
        t(k9.calls.filter((c) => c[0] === 'opt').length === 1, '  옮기는 중에 또 불려도(탭 열기 · 방 바뀜이 겹침) PUT 은 한 번'); }
      { const rels = []; const k10 = mkCtl(S.mod, { store: { [K]: '1' }, on: false, optRes: () => new Promise((r) => { rels.push(r); }) });
        const m0 = k10.c.migrateOptIn(); k10.c.open(); await ticks();
        rels.forEach((r) => r({ ok: true, optedIn: true })); await m0; await ticks();
        t(/data-act="toggle" checked/.test(k10.h()), '  옮긴 답의 켬 표시를 그린다(첫 읽기가 먼저 «꺼짐» 으로 와도)'); }
      const k8 = mkCtl(S.mod, { store: { [K]: '1' }, on: true }); k8.c.open(); await ticks();
      t(k8.calls[0][0] === 'opt' && k8.calls.filter((c) => c[0] === 'board').length === 1 && /data-act="toggle" checked/.test(k8.h()), '  탭을 열 때도 먼저 옮기고 그 뒤 읽는다(켬 표시가 서버 값으로 보인다)'); }

    /* ── 4절 provider ── */
    const N = loadWin(S.api, {}).TwRoomFocusApi;
    const ERRS = (() => { const m = { exports: {} }; new Function('window', 'module', S.errs)(undefined, m); return m.exports; })();
    const err = (code, kind) => Object.assign(new Error(code), { code, kind: kind || 'request' });
    function mkApi(o){
      o = o || {}; const log = [], warns = [];
      const ans = (v) => (v instanceof Error ? Promise.reject(v) : Promise.resolve(v));
      const authed = { get: (p, opt) => { log.push(['GET', p, opt && opt.auth]); return ans(o.get); }, put: (p, b) => { log.push(['PUT', p, b]); return ans(o.put); }, del: (p) => { log.push(['DELETE', p]); return ans(o.del === undefined ? null : o.del); } };
      return { api: N.createRoomFocusApi({ authed, errs: ERRS, warn: (...a) => warns.push(a) }), log, warns };
    }
    const SV = { today: '2026-11-30', optedIn: true, rows: [{ userCode: 'MATE-1', name: '꿀곰', todaySec: 60, weekSec: 120, totalSec: 600 }, { userCode: 'MATE-2', name: null, todaySec: 0, weekSec: 0, totalSec: 30 }, { userCode: '', todaySec: 1, weekSec: 1, totalSec: 1 }, { userCode: 'X', todaySec: -1, weekSec: 1, totalSec: 1 }, { userCode: 'Y', todaySec: 1, weekSec: 1 }] };
    { const a = mkApi({ get: SV }); const r = await a.api.board('SCRT-AB12');
      t(JSON.stringify(a.log[0]) === JSON.stringify(['GET', '/v2/rooms/SCRT-AB12/focus', true]) && r.ok && r.board.optedIn === true && r.board.today === '2026-11-30', 'provider 읽기 — 로그인 GET /v2/rooms/{방}/focus · 켬 표시 · 오늘');
      t(r.board.rows.length === 2 && JSON.stringify(r.board.rows[0]) === JSON.stringify({ id: 'MATE-1', name: '꿀곰', today: 60, week: 120, total: 600 }) && r.board.rows[1].name === null, '  줄 { userCode, name, todaySec, weekSec, totalSec } → { id, name, today, week, total } · 모양이 틀린 줄(빈 코드 · 음수 · 빠진 칸)은 뺀다'); }
    { const r1 = await mkApi({ get: { rows: [] } }).api.board('SCRT-AB12'), r2 = await mkApi({ get: { today: 'x', optedIn: 'yes', rows: [] } }).api.board('SCRT-AB12');
      t(!r1.ok && !r2.ok && r1.code === 'SHAPE', '  봉투 모양이 틀리면(켬 표시가 불린이 아님 등) 실패 — 모름'); }
    { const a = mkApi({ put: { optedIn: true } }); const r = await a.api.setOptedIn('SCRT-AB12', true);
      t(JSON.stringify(a.log[0]) === JSON.stringify(['PUT', '/v2/rooms/SCRT-AB12/focus/me', { optedIn: true }]) && r.ok && r.optedIn === true, 'provider 켜기 — PUT …/focus/me { optedIn } · 서버 답의 값');
      const b = mkApi({ put: { optedIn: false } }); await b.api.setOptedIn('SCRT-AB12', false); t(b.log[0][2].optedIn === false, '  끄기는 false'); }
    { const a = mkApi(); const r = await a.api.removeMine('SCRT-AB12');
      t(JSON.stringify(a.log[0]) === JSON.stringify(['DELETE', '/v2/rooms/SCRT-AB12/focus/me']) && r.ok, 'provider 지우기 — DELETE …/focus/me'); }
    { const a = mkApi({ put: err('CHAT_NOT_IN_ROOM', 'auth') }); const r = await a.api.setOptedIn('SCRT-AB12', true);
      t(!r.ok && r.code === 'CHAT_NOT_IN_ROOM' && !!r.reason && !r.common && a.warns.length === 1, '오류 — 기능 표(방에 없음)는 reason · console.warn');
      const r2 = await mkApi({ put: err('AUTH_REQUIRED', 'auth') }).api.setOptedIn('SCRT-AB12', true);
      t(r2.common === true && !r2.reason, '  공통 code 는 common');
      const r3 = await mkApi({ del: err('BACKOFF', 'unavailable') }).api.removeMine('SCRT-AB12');
      t(!r3.ok && !r3.reason && !r3.common, '  닿지 못함은 둘 다 없이(그 자리 번호)');
      t(Object.values(N.REASONS).every((m) => !/[—–]/.test(m)), '  안내 말에 줄표가 없다');
      const r4 = await mkApi({ put: err('LICENSE_SECRET_ROOM_NOT_FOUND') }).api.setOptedIn('SCRT-AB12', true), r5 = await mkApi({ del: err('CHAT_NOT_SECRET_ROOM') }).api.removeMine('SCRT-AB12');
      t(r4.reason === '끝난 시크릿룸이에요' && !!r5.reason, '  끝난 방 · 시크릿룸 아님도 안내 말(번호가 아니다)'); }
    { const a = mkApi(); t(!(await a.api.board('')).ok && !(await a.api.setOptedIn('', true)).ok && !(await a.api.removeMine('')).ok && a.log.length === 0, '  방 코드가 없으면 요청 0'); }
    { const a = mkApi({ get: SV }); await a.api.board('A/B'); t(a.log[0][1] === '/v2/rooms/A%2FB/focus', '  경로의 방 코드는 인코딩한다'); }

    /* ── 5절 연결 ── */
    const C = S.chatui;
    t(/chatFocus\.onChange\(\(\) => \{ _chatTabsRender\(\); _chatOffRefreshUI\(\); \}\)/.test(C) && /chatFocus\.start\(\);/.test(C) && /chatFocus\.stop\(\);/.test(C) && /if\(chatFocus\.submit\(\)\) return;/.test(C), '채팅 모듈 — 알림 · 창 열 때 · 닫을 때 · Enter 건너뜀');
    t(/if\(id === 'notice' \|\| id === 'focus'\) return;/.test(C), '  #집중 은 우클릭 메뉴가 없다');
    const H = S.html;
    t(/#chatWindow\.focus-mode \.chat-msgbox,/.test(H) && /#chatWindow\.min \.chat-focus,/.test(H), 'html — 보는 동안 대화 칸 숨김 · 접으면 숨김');
    const iApi = H.indexOf('<script src="parts/focus/room-focus-api.js"'), iMod = H.indexOf('<script src="parts/chat/chat-focus.js"'), iApp = H.indexOf('<script src="parts/app.js"');
    t(iApi > 0 && iMod > 0 && iApi < iApp && iMod < iApp && !/room-focus-net\.js|room-focus-sync\.js|room-focus-days\.js/.test(H) && !/room-focus-net|room-focus-sync|room-focus-days/.test(S.smoke) && /PRELOAD\.push\('room-focus-api\.js'\);/.test(S.smoke), '  provider · 탭 모듈이 app.js 보다 먼저 · 옛 Firebase 판 파일(net · sync · days)은 html · smoke 에 없다');
    const A = S.app;
    t(/provider: TwRoomFocusApi\.createRoomFocusApi\(\{ authed: TwApi\.authed, errs: TwApiErrors, warn: /.test(A) && /apiErrors: TwApiErrors\.store,/.test(A) && /storage: localStorage,/.test(A) && /setTimer: \(fn, ms\)=>setTimeout\(fn, ms\), clearTimer: \(id\)=>clearTimeout\(id\)/.test(A), 'app.js — #집중 provider 는 서버 · 공통 오류 · 옛 키용 저장소 · 타이머');
    t(/roomEntryMod\.onRoomChanged\(\(\)=>\{ chatFocusMod\.migrateOptIn\(\); \}\);/.test(A), '  방이 바뀌면 옛 켬 표시를 옮긴다');
    t(/accrualRoom: \(\)=>\(chatFocusMod\.available\(\) \? Presence\.roomCode\(\) : null\),/.test(A), '  쌓기는 focus-progress accrualRoom — #집중 탭이 있는 방일 때만 방 endpoint(판단은 available 한 곳)');
    t(!/roomFocusSync|TwRoomFocusSync|TwRoomFocusDays|onFocusAdded/.test(A), '  옛 올리기(roomFocusSync · onFocusAdded)는 없다 — 같은 초를 두 길로 보내지 않는다');
    t(/chatFocus: true,/.test(S.feat), 'server-features — chatFocus 가 켜져 있다');
    const RT = JSON.parse(S.routes).routes;
    t(['GET /v2/rooms/{code}/focus', 'POST /v2/rooms/{code}/focus/accruals', 'PUT /v2/rooms/{code}/focus/me', 'DELETE /v2/rooms/{code}/focus/me'].every((x) => RT.indexOf(x) >= 0), '서버 endpoint 목록에 #집중 넷(RoomFocusController v0.3.6)');
    t(/'E-CHAT-07': \{ msg: '[^'—–]+', where: 'chat\/chat-focus\.js/.test(S.codes) || /'E-CHAT-07': \{ msg: '[^']+', where: 'chat\/chat-focus\.js/.test(S.codes), '에러 번호 E-CHAT-07 이 표에 있다');
    t(/'E-CHAT-08': \{ msg: '[^'—–]+', where: 'chat\/chat-focus\.js/.test(S.codes), '  E-CHAT-08(켜고 끄기) 이 표에 있다 · 줄표 없는 문구');
    t(!/chat-ui|chat-lock|Presence|firebaseAPI|window\.firebase|localStorage/.test(S.mod.replace(/\/\*[\s\S]*?\*\//g, '')), '집중 탭 모듈은 채팅 · 잠금 · Presence · firebaseAPI · localStorage 를 직접 부르지 않는다(deps 로만)');
  } catch (err) {
    t(false, '돌리다 오류 — ' + (err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err));
  }
  return out;
}

(async () => {
  say('── 1 ~ 5. 규칙 · 화면 · 컨트롤러 · provider · 연결 (진짜 모듈을 돌린다)');
  (await judge(SRC)).forEach(([ok, msg]) => chk(ok, msg));
  say('── 6. mutation test — 빨강이 나야 한다');
  const BREAKS = [
    ['mod', "if(!r || !(r.total > 0)) return;", "if(!r) return;", '누적 0 인 사람도 줄에 나옴'],
    ['mod', "return rows.filter(r => r[m] > 0).sort(", "return rows.sort(", '순위가 그 기준이 0 인 사람을 안 뺌'],
    ['mod', "(b[m] - a[m]) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)", "(a[m] - b[m])", '순위가 작은 순 · 동점 규칙 없음'],
    ['mod', "escHtml(r.name)", "r.name", '이름을 escape 없이 화면에 넣음'],
    ['mod', "(!known || ui.busy ? ' disabled' : '')", "(ui.busy ? ' disabled' : '')", '켬 표시를 모를 때 체크칸을 누를 수 있음'],
    ['mod', "if(ui.failed){", "if(false){", '읽기 실패를 «없음» 으로 그림'],
    ['mod', "    const tick = () => { timer = setTimer(tick, POLL_MS); load(); };", "    const tick = () => { load(); };", '60초마다 다시 읽지 않음'],
    ['mod', "    stopPoll(); forget();\n    paint(); changed();", "    forget();\n    paint(); changed();", '탭을 닫아도 타이머가 남음'],
    ['mod', "if(my !== seq || !active || roomCode() !== room) return;", "if(!active) return;", '늦은 답 · 다른 방 답으로 덮음'],
    ['mod', "else{ loadFailed = !loaded; }", "else{ loadFailed = true; rows = []; optedIn = false; }", '다시 읽기 실패에 받은 값을 지우고 모름을 꺼짐으로'],
    ['mod', "const room = roomCode(); if(!room || busy || optedIn === null) return;", "const room = roomCode(); if(!room || busy) return;", '켬 표시를 모르는데 켜고 끄기를 보냄'],
    ['mod', "if(r.ok) optedIn = r.optedIn;\n    else failed(r, (e) => notifyError('E-CHAT-08', e));", "optedIn = on;", '서버 답 대신 누른 값을 씀 · 실패를 안 알림'],
    ['mod', "    else if(r && r.common) apiErrors.notify(r.err, {});\n", "", '공통 code 를 자리 번호로 뭉침'],
    ['mod', "else if(name === 'wipe'){ delAsk = true; paint(); }", "else if(name === 'wipe') return wipe();", '묻지 않고 바로 지움'],
    ['mod', "if(!r.ok) failed(r, (e) => notifyError('E-CHAT-07', e));", "if(!r.ok){}", '지우기 실패를 알리지 않음'],
    ['mod', "    toast('#집중 에서는 글을 쓸 수 없어요. #일반 에서 이야기해요');\n    return true;", "    return false;", '#집중 에서 쓴 글이 채팅으로 나감'],
    ['mod', "if(r.ok || LEGACY_DROP_CODES.indexOf(r.code) >= 0) storage.removeItem(key);", "storage.removeItem(key);", '옛 켬 표시를 옮기지 못했는데 지움'],
    ['mod', "if(r.ok || LEGACY_DROP_CODES.indexOf(r.code) >= 0) storage.removeItem(key);", "", '옛 켬 표시를 옮긴 뒤에도 남겨 계속 보냄'],
    ['mod', "const key = LEGACY_KEY_PREFIX + me + '.' + room;", "const key = LEGACY_KEY_PREFIX + 'MATE-9.' + room;", '다른 계정의 옛 키를 옮김'],
    ['mod', "migrateOptIn().then(() => { if(active) load(); });", "load();", '탭을 열 때 옛 켬 표시를 안 옮김'],
    ['api', "  board: (room) => '/v2/rooms/' + enc(room) + '/focus',", "  board: (room) => '/v2/rooms/' + room + '/focus',", '경로의 방 코드를 인코딩 안 함'],
    ['api', "await authed.put(PATHS.me(room), { optedIn: on === true })", "await authed.put(PATHS.me(room), { on: on === true })", '켜기 본문 이름이 서버와 다름'],
    ['api', "typeof d.optedIn !== 'boolean'", "false", '켬 표시 모양을 안 봄'],
    ['api', "rows.push({ id: r.userCode, name: typeof r.name === 'string' ? r.name : null, today, week, total });", "rows.push({ id: r.userCode, name: r.name || '', today, week, total });", '이름 없음을 빈 글로 바꿈'],
    ['api', "  else if(own(errs.COMMON, t.code)) r.common = true;\n", "", 'provider 가 공통 code 를 가르지 않음'],
    ['app', "roomEntryMod.onRoomChanged(()=>{ chatFocusMod.migrateOptIn(); });", "", '방에 들어와도 옛 켬 표시를 안 옮김'],
    ['mod', "if(!available() || !me || migrating === room) return;", "if(!available() || !me) return;", '옮기는 중에 또 불리면 PUT 이 두 번'],
    ['mod', "if(r.ok && roomCode() === room && viewRoom === room){ optedIn = r.optedIn; paint(); }", "if(false){}", '옮긴 켬 표시를 그리지 않음'],
    ['mod', "    if(roomCode() !== room){ paint(); return; }\n", "", '켜는 사이 바뀐 방에 앞 방 답을 그림'],
    ['api', "  LICENSE_SECRET_ROOM_NOT_FOUND: '끝난 시크릿룸이에요',\n", "", '끝난 방을 번호로만'],
    ['feat', "chatFocus: true,", "chatFocus: false,", '#집중 을 끈 채로 둠'],
    ['chatui', "chatFocus.submit()) return;", "chatFocus.submit() && false) return;", 'Enter 가 #집중 에서 채팅으로 샘'],
  ];
  for (const [k, from, to, why] of BREAKS) {
    if (SRC[k].indexOf(from) < 0) { chk(false, '깨 볼 글을 못 찾음 — ' + why); continue; }
    const s2 = Object.assign({}, SRC, { [k]: SRC[k].replace(from, to) });
    let rows;
    try { rows = await judge(s2); } catch (e) { rows = [[false, String(e)]]; }
    chk(rows.some(([ok]) => !ok), why + ' → 빨강');
  }
  say('');
  say(fail ? '✗ 통과 ' + pass + ' · 실패 ' + fail : '전부 통과 ✅ — 열 때만 · 60초마다 읽고 · 켬 표시는 서버 값 · 옛 켬 표시는 한 번 옮긴다');
  process.exit(fail ? 1 : 0);
})();
