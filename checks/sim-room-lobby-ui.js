/*
 * 방 목록 로비 검사 — 모듈을 그대로 불러 돌린다(가짜 DOM · 가짜 provider).
 * 1. room-lobby-model.js(카드 · 상태 · 정렬 · 거르기 · 번호 · 쪽 · 빠른시작)  2. room-lobby-provider.js(API 목록 → 모델 모양 · 내 시크릿룸 · 세션 기억 · 손님 수 peek)
 * 3. room-lobby-ui.js(열기 · 그리기 · 위 띠 · 못 불러옴 · 탭 · 빠른시작 · 들어가기 · 만들기 · 시크릿룸 줄 · 글로만 그림 · 방 안 · 주기 갱신 없음)  4. 화면은 innerHTML 을 안 씀(html 차례 · app.js · firebase-init · 오류 번호 글자 대조는 걷었다 · 번호는 sim-error-codes)  5. mutation test
 * 설계: docs/ROOM_LOBBY.md 1 · 2.2 · 3
 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } };
const RS_SRC = need('room-settings.js'), M_SRC = need('room-lobby-model.js'), P_SRC = need('room-lobby-provider.js'), U_SRC = need('room-lobby-ui.js');
const NOBLOCK = () => false;   // 막는 방 없음(같이 듣기 스위치가 켜진 때와 같다)
const classic = (src, name, extra) => { const w = Object.assign({}, extra || {}); new Function('window', src)(w); return w[name]; };
const RS = classic(RS_SRC, 'TwRoomSettings');
const model = (src) => classic(src, 'TwRoomLobbyModel', { TwRoomSettings: RS });
const M = model(M_SRC);

/* 가짜 DOM — 이 화면이 쓰는 만큼만(getElementById · createElement · 글 · 자식 · 클래스 · 속성) */
function mkDom(){
  const byId = {};
  const node = (tag, id) => {
    const n = { tag, id, children: [], parentNode: null, hidden: false, disabled: false, title: '', type: '', className: '', style: { v: {}, setProperty(k, v){ this.v[k] = v; } },
      listeners: {}, clientWidth: 100, _text: '',
      get scrollWidth(){ return this._text.length * 10; },
      get textContent(){ return this._text + this.children.map((c) => c.textContent).join(''); },
      set textContent(v){ this._text = String(v); this.children = []; },
      get innerHTML(){ throw new Error('innerHTML 을 쓰면 안 된다'); },
      set innerHTML(v){ throw new Error('innerHTML 을 쓰면 안 된다'); },
      appendChild(c){ c.parentNode = this; this.children.push(c); return c; },
      addEventListener(t, f){ this.listeners[t] = f; },
      querySelectorAll(sel){ const cls = sel.replace(/^\./, ''); const out = []; (function walk(x){ for(const c of x.children){ if((' ' + c.className + ' ').includes(' ' + cls + ' ')) out.push(c); walk(c); } })(this); return out; },
    };
    n.classList = { toggle(c, on){ const s = new Set(n.className.split(' ').filter(Boolean)); (on === undefined ? !s.has(c) : on) ? s.add(c) : s.delete(c); n.className = [...s].join(' '); }, contains(c){ return n.className.split(' ').includes(c); } };
    return n;
  };
  const doc = { getElementById: (id) => byId[id] || (byId[id] = node('div', id)), createElement: (t) => node(t) };
  doc.getElementById('inviteOverlay').className = 'on';
  return { doc, byId };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

(async () => {
  say('── 1. room-lobby-model.js');
  const now = 1e12;
  const node = { at: now - 30000, rooms: {
    'WORK-AA11': { t: '마감방', n: 3, max: 4, hn: '도토리', since: 5 },
    'WORK-BB22': { t: '', n: 10, max: 10, hn: '말랑', since: 1 },          // 가득
    'WORK-CC33': { t: '조용히', n: 7, hn: '', since: 9 },                  // max 없음 → 정원
    'WORK-DD44': { t: '같이듣기', n: 3, max: 8, hn: '디제이', mu: true, since: 2 },
    'WORK-EE55': { t: '유령', n: 0, max: 4 },                               // 0명 — 빼기
    'WORK-FF66': { t: '큰방', n: 6, max: 40, since: 3 },                    // 정원보다 큰 max → 정원
  } };
  let r = M.cardsFrom(node, { now, cap: 10, onlyOpen: false, isBlocked: NOBLOCK });
  chk(r.state === 'ok' && r.total === 5 && r.open === 4, '사본 → 카드 5장(0명 방 뺌) · 빈자리 4');
  chk(r.list.map((c) => c.code).join() === 'WORK-CC33,WORK-FF66,WORK-DD44,WORK-AA11,WORK-BB22', '★ 정렬: 입장 가능 먼저 → 인원 많은 순 → 오래 열린 순(같은 인원이면 since 작은 쪽)');
  chk(r.list.map((c) => c.no).join() === '001,002,003,004,005', '  방 번호는 이 순서의 번호');
  const by = Object.fromEntries(r.list.map((c) => [c.code, c]));
  chk(by['WORK-CC33'].max === 10 && by['WORK-FF66'].max === 10 && by['WORK-AA11'].max === 4, '  최대 인원: 없거나 정원보다 크면 정원(입장 검사 roomCap 과 같은 뜻)');
  chk(by['WORK-BB22'].full && by['WORK-BB22'].title === '말랑 님의 방' && by['WORK-BB22'].titleIsDefault, '  가득 참 · 빈 제목은 «닉네임 님의 방»');
  chk(by['WORK-CC33'].hostLabel === '현재 방장' && by['WORK-DD44'].hostLabel === '현재 DJ' && by['WORK-DD44'].music, '  같이 듣기 방은 «현재 DJ»');
  chk(M.cardOf('X', { n: 1 }, 10).title === '이름 없는 방', '  제목 · 닉네임 둘 다 없으면 «이름 없는 방»');
  {
    /* 🎧 같이 듣기 스위치가 꺼진 동안 — 들어가지 못하는 방(listen-model.js isBlockedRoom)은 목록 · 개수 · 빠른시작에서 뺀다 */
    const LM = classic(need('listen-model.js'), 'TwListenModel');
    const b = M.cardsFrom(node, { now, cap: 10, onlyOpen: false, isBlocked: LM.isBlockedRoom });
    chk(LM.ENABLED === false && b.total === 4 && b.open === 3 && !b.list.some((c) => c.code === 'WORK-DD44') && b.list.map((c) => c.no).join() === '001,002,003,004',
      '★ 스위치 끔 — 같이 듣기 방은 목록에 없다(개수 · 번호도 뺀 목록 기준)');
    const only = M.cardsFrom({ at: now, rooms: { 'WORK-DD44': node.rooms['WORK-DD44'] } }, { now, cap: 10, onlyOpen: false, isBlocked: LM.isBlockedRoom });
    chk(only.total === 0 && M.pickQuick(only.list, 0) === null, '  같이 듣기 방뿐이면 빠른시작이 고를 방이 없다');
    const LM_ON = classic(need('listen-model.js').replace('const ENABLED = false;', 'const ENABLED = true;'), 'TwListenModel');
    chk(M.cardsFrom(node, { now, cap: 10, onlyOpen: false, isBlocked: LM_ON.isBlockedRoom }).total === 5, '  스위치 켬 — 다시 다 보인다');
  }
  r = M.cardsFrom(node, { now, cap: 10, onlyOpen: true, isBlocked: NOBLOCK });
  chk(r.list.length === 4 && !r.list.some((c) => c.full) && r.list[3].no === '004', '빈자리 있는 방만 — 번호도 거른 목록 기준');
  chk(M.cardsFrom(null, { now, cap: 10, isBlocked: NOBLOCK }).state === 'failed', '★ 못 읽음(null) → failed — 빈 목록과 다르다');
  chk(M.cardsFrom({ at: null, rooms: {} }, { now, cap: 10, isBlocked: NOBLOCK }).state === 'missing', '  칸이 없음(서버 함수가 안 돎) → missing');
  chk(M.cardsFrom({ at: now - M.STALE_MS - 1, rooms: node.rooms }, { now, cap: 10, isBlocked: NOBLOCK }).state === 'stale' && M.cardsFrom({ at: now - M.STALE_MS, rooms: {} }, { now, cap: 10, isBlocked: NOBLOCK }).state === 'ok', '  3분 넘게 그대로면 stale(경계 3분은 ok)');
  const e = M.cardsFrom({ at: now, rooms: {} }, { now, cap: 10, isBlocked: NOBLOCK });
  chk(e.state === 'ok' && e.list.length === 0, '  방이 없는 채널(at 만) → 빈 목록 ok');
  const many = Array.from({ length: 25 }, (_, i) => ({ code: 'C' + i }));
  chk(M.pageOf(many, 0).items.length === 12 && M.pageOf(many, 2).items.length === 1 && M.pageOf(many, 2).pages === 3, '쪽: 12장씩');
  chk(M.pageOf(many, 9).page === 2 && M.pageOf(many, -1).page === 0 && M.pageOf([], 0).pages === 1, '  범위 밖 쪽은 끝으로 · 빈 목록은 1/1');
  const list = M.cardsFrom(node, { now, cap: 10, isBlocked: NOBLOCK }).list;
  chk(M.pickQuick(list, 0) === 'WORK-CC33' && M.pickQuick(list, 0.999) === 'WORK-AA11', '빠른시작: 빈자리 있는 방 중에서만');
  chk(M.pickQuick(list.filter((c) => c.full), 0.5) === null && M.pickQuick([], 0) === null, '  빈자리 없으면 null');
  {
    const lk = M.cardsFrom({ at: now, rooms: { 'WORK-LK11': { t: '잠김', n: 1, max: 8, hn: '자물쇠', lk: true, since: 1 }, 'WORK-OP22': { t: '열림', n: 1, max: 8, hn: '열쇠', since: 2 } } }, { now, cap: 10, isBlocked: NOBLOCK }).list;
    const card = lk.find((c) => c.code === 'WORK-LK11'), card2 = lk.find((c) => c.code === 'WORK-OP22');
    chk(card.locked === true && card2.locked === false && M.cardOf('X', { n: 1, lk: 'yes' }, 10).locked === false, '★ 🔒 lk:true 인 방만 locked(옛 서버 · 틀린 모양은 안 잠김으로)');
    chk([0, 0.5, 0.999].every((r) => M.pickQuick(lk, r) === 'WORK-OP22') && M.pickQuick(lk.filter((c) => c.locked), 0) === null, '★ 빠른시작은 비밀번호 걸린 방을 고르지 않는다(서버 랜덤 참여와 같다)');
  }

  say('── 2. room-lobby-provider.js');
  /* 가짜 API(로그인 통로 get) · 가짜 peek — 길마다 답 · 몇 번 물었는지 */
  const mkP = (src, o, uid) => {
    const log = { gets: [], peeks: [] };
    const apiGet = async (path, opts) => { log.gets.push([path, opts]); const h = o.get && o.get[path.split('?')[0]]; if(typeof h === 'function') return h(path); if(h === undefined) throw Object.assign(new Error('down'), { kind: 'unavailable' }); return h; };
    const pv = classic(src, 'TwRoomLobbyProvider').createRoomLobbyProvider({ apiGet, peek: async (c) => { log.peeks.push(c); return o.peek === undefined ? { exists: true, count: 2 } : o.peek; },
      roomCode: () => o.inRoom || null, myUserId: () => (uid === undefined ? 'u1' : uid), now: () => now });
    return { pv, log };
  };
  {
    const at = new Date(now - 1000).toISOString(), since = new Date(now - 60000).toISOString();
    const srv = { at, rooms: [{ code: 'WORK-SV11', title: '서버 방', people: 2, max: 4, hostName: '도토리', music: false, since }, { code: 'WORK-SV22', title: '', people: 1, max: 10, hostName: '', music: true, since }] };
    let t = mkP(P_SRC, { get: { '/v2/rooms/lobby': srv } });
    const v = await t.pv.listRooms('workingroom');
    chk(v && v.at === now - 1000 && v.rooms['WORK-SV11'].hn === '도토리' && v.rooms['WORK-SV11'].n === 2 && v.rooms['WORK-SV11'].max === 4 && v.rooms['WORK-SV22'].mu === true && v.rooms['WORK-SV11'].since === now - 60000
      && t.log.gets[0][0] === '/v2/rooms/lobby?channel=workingroom' && t.log.gets[0][1].auth === true && t.log.gets[0][1].timeoutMs > 0,
      '★ GET /v2/rooms/lobby?channel= (로그인 통로 · 시간 제한) — 배열 답을 로비 모델 모양 { at(ms), rooms: { 코드: { t, n, max, hn, mu, since } } } 으로');
    chk(M.cardsFrom(v, { now, cap: 10, isBlocked: NOBLOCK }).list.length === 2, '  모델이 그대로 카드 2장으로 그린다');
    {
      const lkSrv = { at, rooms: [{ code: 'WORK-LK11', title: '', people: 1, max: 4, hostName: '', music: false, since, locked: true }, { code: 'WORK-LK22', title: '', people: 1, max: 4, hostName: '', music: false, since }] };
      const lv = await mkP(P_SRC, { get: { '/v2/rooms/lobby': lkSrv } }).pv.listRooms('workingroom');
      chk(lv.rooms['WORK-LK11'].lk === true && lv.rooms['WORK-LK22'].lk === false, '★ 🔒 locked:true → lk · 칸이 없으면(옛 서버) 안 잠김');
      const noLk = P_SRC.replace("      lk: r.locked === true,", "      lk: false,");
      chk(noLk !== P_SRC && (await mkP(noLk, { get: { '/v2/rooms/lobby': lkSrv } }).pv.listRooms('workingroom')).rooms['WORK-LK11'].lk !== true, '  mutation test — locked 를 안 옮기면 위 줄이 빨강');
    }
    t = mkP(P_SRC, {});
    chk((await t.pv.listRooms('workingroom')) === null, '★ 못 받으면 null — 빈 목록과 다르게(«불러오지 못했어요»)');
    t = mkP(P_SRC, { get: { '/v2/rooms/lobby': { at: 'x', rooms: {} } } });
    chk((await t.pv.listRooms('workingroom')) === null, '  답 모양이 틀리면(at 시각 아님 · rooms 배열 아님) null');
    t = mkP(P_SRC, { get: { '/v2/rooms/lobby': { at, rooms: [] } } });
    const e = await t.pv.listRooms('togetherroom');
    chk(e && Object.keys(e.rooms).length === 0 && e.at === now - 1000, '  빈 목록은 «빈 목록» 그대로');
    chk((await t.pv.listRooms('evil')) === null && t.log.gets.length === 1, '  모르는 채널은 묻지 않는다');
  }
  {
    const exp = new Date(now + 86400000).toISOString();
    let t = mkP(P_SRC, { get: { '/v2/me/secret-room': { code: 'SCRT-ABCD', name: '우리 방', expiresAt: exp } } });
    const s1 = await t.pv.mySecretRoom();
    chk(s1 && s1.code === 'SCRT-ABCD' && s1.name === '우리 방' && s1.expiresAt === now + 86400000 && t.log.peeks.length === 0, '★ 내 시크릿룸: GET /v2/me/secret-room → { code, name, expiresAt(ms) } — 손님 수는 읽지 않는다');
    await t.pv.mySecretRoom(); await t.pv.mySecretRoom();
    chk(t.log.gets.length === 1, '★ 계정마다 한 번만 읽는다 — F1 칸처럼 자주 불러도 읽기가 늘지 않는다');
    chk((await mkP(P_SRC, { get: { '/v2/me/secret-room': { code: 'SCRT-ABCD', name: null, expiresAt: null } } }).pv.mySecretRoom()).name === '내 시크릿룸', '  이름이 없으면 «내 시크릿룸» · 기간 없음(null)은 영구');
    chk(await mkP(P_SRC, { get: { '/v2/me/secret-room': null } }).pv.mySecretRoom() === null, '  없으면 null');
    chk(await mkP(P_SRC, { get: { '/v2/me/secret-room': { code: 'SCRT-ABCD', expiresAt: new Date(now).toISOString() } } }).pv.mySecretRoom() === null, '  만료된 방은 안 보인다');
    chk(await mkP(P_SRC, { get: { '/v2/me/secret-room': { code: 'evil' } } }).pv.mySecretRoom() === null, '  코드 모양이 틀리면 null');
    const t0 = mkP(P_SRC, { get: { '/v2/me/secret-room': { code: 'SCRT-ABCD' } } }, null);
    chk(await t0.pv.mySecretRoom() === null && t0.log.gets.length === 0, '  내 코드를 모르면 읽지 않는다');
    let fails = 1;
    const t2 = mkP(P_SRC, { get: { '/v2/me/secret-room': () => { if(fails-- > 0) throw new Error('net'); return { code: 'SCRT-ABCD' }; } } });
    let threw = false; try{ await t2.pv.mySecretRoom(); }catch(_){ threw = true; }
    chk(threw && (await t2.pv.mySecretRoom()) !== null, '  못 읽었으면 기억하지 않고 다음에 다시 읽는다');
    /* ★ 주인은 세션 — 읽는 동안 계정이 바뀌면(reset) A 의 답은 B 에게 돌아가지 않고 던진다 · reset 뒤에는 새로 읽는다 */
    {
      let release; const gate = new Promise((r) => { release = r; });
      let who = 'A'; const warns = []; const w0 = console.warn; console.warn = (...a) => warns.push(a.join(' '));
      const log2 = { n: 0 };
      const pv2 = classic(P_SRC, 'TwRoomLobbyProvider').createRoomLobbyProvider({ apiGet: async () => { log2.n++; const mine = who; if(mine === 'A') await gate; return { code: mine === 'A' ? 'SCRT-AAAA' : 'SCRT-BBBB' }; },
        peek: async () => null, roomCode: () => null, myUserId: () => who, now: () => now });
      const readA = pv2.mySecretRoom();
      who = 'B'; pv2.reset();
      const readB = pv2.mySecretRoom();
      release();
      let aErr = null, a = null; try{ a = await readA; }catch(e){ aErr = e; }
      const b = await readB; console.warn = w0;
      chk(aErr && a === null && b && b.code === 'SCRT-BBBB' && warns.length === 1, '★ 읽는 중 계정이 바뀌면(reset) A 의 답은 던진다(console.warn) · B 는 새로 읽은 B 의 답');
      who = 'C'; const again = await pv2.mySecretRoom();
      chk(again.code === 'SCRT-BBBB' && log2.n === 2, '  uid 가 달라져도 스스로 비우지 않는다 — 비우는 것은 reset(session.onReset) 뿐');
    }
    chk(await mkP(P_SRC, {}).pv.secretGuests('SCRT-ABCD') === 2, '★ 손님 수 — peek 으로(들어가지 않고 보기)');
    chk(await mkP(P_SRC, { inRoom: 'SCRT-ABCD', peek: { exists: true, count: 3 } }).pv.secretGuests('SCRT-ABCD') === 2, '  내가 그 방 안이면 나를 뺀다');
    chk(await mkP(P_SRC, { peek: { exists: false, count: 0 } }).pv.secretGuests('SCRT-ABCD') === 0 && await mkP(P_SRC, { peek: null }).pv.secretGuests('SCRT-ABCD') === null, '  없는 방 0 · 못 물으면 null');
  }

  say('── 3. room-lobby-ui.js — 가짜 DOM');
  async function mkUi(o){
    o = o || {};
    const { doc, byId } = mkDom();
    global.document = doc;
    const log = { joins: [], creates: [], toasts: [], errors: [], lists: [] };
    const nav = { NAV: { ROOM_LOBBY: 'roomLobby' }, fns: {}, on(n, f){ this.fns[n] = f; }, go(n){ return this.fns[n] && this.fns[n](); } };
    const timers = new Map(); let tid = 0;
    global.setInterval = (f) => { timers.set(++tid, f); return tid; };
    global.clearInterval = (id) => { timers.delete(id); };
    const U = classic(o.src || U_SRC, 'TwRoomLobbyUi');
    U.createRoomLobbyUi({
      model: M,
      provider: { listRooms: async (ch) => { log.lists.push(ch); return typeof o.list === 'function' ? o.list(ch) : (o.list === undefined ? node : o.list); },
        mySecretRoom: async () => o.secret ? { code: o.secret.code, name: o.secret.name } : null,
        secretGuests: async () => (o.secret ? o.secret.guests : null) },
      inRoom: () => !!o.inRoom, twNav: nav, maxPeople: () => (o.cap === undefined ? 10 : o.cap), isLicensed: () => !!o.licensed,
      premiumBlocked: (locked) => { if(o.unknown){ log.told = (log.told || 0) + 1; return 'unknown'; } if(locked) locked(); return 'locked'; }, premiumKnown: () => !o.unknown,
      isBlocked: o.isBlocked || NOBLOCK,
      joinRoom: async (c) => { log.joins.push(c); await tick(); },
      openCreate: (ch) => log.creates.push(ch), toast: (m) => log.toasts.push(m), notifyError: (c) => log.errors.push(c),
      now: () => now, random: () => 0,
    });
    const $ = (id) => byId[id];
    const fire = async () => { for(const f of [...timers.values()]) f(); await tick(); await tick(); };
    return { $, log, U, o, timers, fire, nav, open: async () => { $('lcInvite').listeners.click(); await tick(); await tick(); } };
  }
  {
    /* 🎧 같이 듣기 스위치가 꺼진 동안 — 화면이 거르기를 모델에 넘기고, 빠른시작도 거른 목록에서 고른다 */
    const LM = classic(need('listen-model.js'), 'TwListenModel');
    const b = await mkUi({ isBlocked: LM.isBlockedRoom });
    await b.open();
    const txt = [...b.$('lobbyGrid').children].map((c) => c.textContent).join('|');
    chk(b.$('lobbyGrid').children.length === 4 && !/같이듣기|현재 DJ/.test(txt) && b.$('lobbyInfo').textContent === '워킹룸 공개 방 4개 · 빈자리 있는 방 3개',
      '★ 스위치 끔 — 로비 화면에 같이 듣기 방 카드가 없다(카드 4장 · 위 줄 개수도 뺀 수)');
    const only = await mkUi({ isBlocked: LM.isBlockedRoom, list: { at: now, rooms: { 'WORK-DD44': node.rooms['WORK-DD44'] } } });
    await only.open(); only.$('lobbyQuick').onclick(); await tick();
    chk(only.log.joins.length === 0 && only.log.toasts.length === 1 && only.$('lobbyGrid').children[0].textContent.includes('공개된 방이 없어요'), '★ 같이 듣기 방뿐이면 [빠른시작] 이 들어가지 않고 안내 · 목록은 «공개된 방이 없어요»');
    const U_NO = U_SRC.replace('onlyOpen: st.onlyOpen, isBlocked });', 'onlyOpen: st.onlyOpen });');
    let threw = false;
    try{ M.cardsFrom(node, { now, cap: 10, onlyOpen: false }); }catch(_){ threw = true; }
    chk(U_NO !== U_SRC && threw, '화면이 거르기를 안 넘기면 모델이 던진다(조용히 다 보이지 않는다)');
  }
  let t = await mkUi({ secret: { code: 'SCRT-ABCD', name: '<b>우리</b>', guests: 2 } });
  await t.open();
  const cards = t.$('lobbyGrid').children;
  chk(cards.length === 5 && cards[0].className === 'lb-card' && t.log.lists.join() === 'workingroom', '모달을 열면 워킹룸 목록을 읽어 카드 5장');
  chk(t.$('lobbyInfo').textContent === '워킹룸 공개 방 5개 · 빈자리 있는 방 4개' && t.$('lobbyPage').textContent === '1 / 1', '  위 줄 · 쪽 표시');
  chk(cards[4].disabled && cards[4].className.includes('full') && cards[4].textContent.includes('가득 참'), '  가득 찬 방은 눌리지 않는다');
  chk(cards[0].children[0].children[0].textContent === 'CC33' && cards[4].children[0].children[0].textContent === '', '★ 띠 왼쪽에 방 코드 네 글자(접두어 뗌) — 가득 찬 방은 코드를 안 보인다');
  chk(cards[0].children[0].className === 'lb-band' && cards[0].children[0].textContent === 'CC33입장 가능' && cards[4].children[0].textContent === '가득 참'
    && cards.every((c) => (c.textContent.match(/입장 가능|가득 참/g) || []).length === 1), '★ 카드 위 띠에 «입장 가능» · «가득 참» — 한 카드에 한 번만');
  chk(!t.$('lobbySecret').hidden && t.$('lobbySecretName').textContent === '<b>우리</b>' && t.$('lobbySecretCount').textContent === '손님 2/9', '★ 내 시크릿룸 줄 — 이름은 글로만(HTML 로 안 읽힘) · 손님 수/손님 정원');
  cards[0].onclick(); cards[0].onclick();
  await tick(); await tick();
  chk(t.log.joins.join() === 'WORK-CC33,WORK-CC33', '★ 카드를 누르면 그 방으로 — 연달아 누름 막기는 room-entry joinRoom 한 곳(로비는 따로 깃발을 안 둔다 · sim-room-code-len)');
  t.$('lobbySecretJoin').onclick();
  await tick();
  chk(t.log.joins[2] === 'SCRT-ABCD', '  «바로 들어가기» 는 내 시크릿룸으로');
  t.$('lobbyQuick').onclick();
  await tick();
  chk(t.log.joins[3] === 'WORK-CC33', '  빠른시작은 빈자리 있는 방으로');
  t.$('lobbyOpen').onclick();
  chk(t.$('lobbyGrid').children.length === 4 && t.$('lobbyOpen').classList.contains('on'), '«빈자리 있는 방» 거르기');
  t.$('lobbyCreate').onclick();
  chk(t.log.creates.join() === 'workingroom', '[방 만들기] 는 지금 탭 채널로 방 만들기 창');
  t.$('lobbyTabTogether').onclick();
  await tick(); await tick();
  t.$('lobbyCreate').onclick();
  chk(t.log.lists.join() === 'workingroom,togetherroom' && t.log.creates.length === 1 && /라이선스/.test(t.log.toasts.pop()), '★ 투게더룸 탭 — 다시 읽고 · 보유자가 아니면 만들기 대신 안내');
  /* ★ 모르는 값 — 라이선스 · 정원을 서버에서 못 받았으면 짐작하지 않는다(CLAUDE.md «모르는 값») */
  async function unknownProbe(src){
    const u = await mkUi({ src, unknown: true, cap: null, secret: { code: 'SCRT-ABCD', name: '우리', guests: 2 } });
    await u.open();
    const cs = u.$('lobbyGrid').children;
    const cc = cs.find((c) => c.textContent.includes('CC33'));   // 방 최대 인원(max)이 없는 방 — 정원을 모르면 칸 수를 모른다
    const capOk = cs.length === 5 && cs.every((c) => !/\/null|\/0\b/.test(c.textContent)) && !!cc && !cc.disabled && !cc.className.includes('full') && /7명/.test(cc.textContent)
      && u.$('lobbySecretCount').textContent === '손님 2';
    u.$('lobbyTabTogether').onclick(); await tick(); await tick();
    const titleOk = u.$('lobbyCreate').title === '';
    u.$('lobbyCreate').onclick();
    const tellOk = u.log.told === 1 && !u.log.toasts.length && !u.log.creates.length;
    return { capOk, titleOk, tellOk };
  }
  { const r0 = await unknownProbe();
    chk(r0.capOk, '★ 정원을 모르면 방 최대 인원이 없는 카드는 «n명» 만 · «가득 참» 으로 막지 않는다(판정은 방 서버 — 방 max 가 있는 방은 그대로) · 시크릿룸 줄은 손님 수만');
    chk(r0.titleOk && r0.tellOk, '★ 라이선스를 모르면 투게더룸 [방 만들기] 가 «라이선스가 있어야» 대신 «확인 중» 한 번(창도 안 연다)'); }

  t = await mkUi({ list: null });
  await t.open();
  chk(t.$('lobbyGrid').children[0].textContent.includes('못 불러왔어요') && t.log.errors.join() === 'E-ROOM-03', '★ 못 읽으면 «못 불러왔어요» + 오류 번호 E-ROOM-03(빈 목록과 다르게)');
  t.$('lobbyGrid').children[0].children[1].onclick();
  await tick(); await tick();
  chk(t.log.lists.length === 2 && t.log.errors.length === 2, '  «다시 불러오기» 로 다시 읽는다');
  t.$('lobbyQuick').onclick();
  chk(t.log.joins.length === 0 && /못 불러왔어요/.test(t.log.toasts.pop() || ''), '  못 불러온 채로 빠른시작 → «못 불러왔어요»(«방이 없어요» 와 다르게)');
  await t.fire();
  chk(t.timers.size === 0 && t.log.lists.length === 2, '★ R3 — 주기 갱신이 없다 — 모달을 열어 둬도 저절로 다시 읽지 않는다(타이머 0 · 읽기 그대로)');
  t = await mkUi({ inRoom: true, secret: { code: 'SCRT-ABCD', name: 'x', guests: 0 } });
  await t.open();
  chk(t.log.lists.length === 0 && t.timers.size === 0 && !t.$('lobbySecretName'), '★ 방 안에서 모달을 열면 목록 · 시크릿룸을 읽지 않는다');
  t.o.inRoom = false; t.nav.go('roomLobby'); await tick(); await tick();
  chk(t.log.lists.length === 1 && t.timers.size === 0 && t.$('lobbySecretName').textContent === 'x', '★ 모달이 열린 채 방을 나오면(NAV.ROOM_LOBBY) 그때 한 번 읽는다');
  t.$('inviteOverlay').className = 'on';
  await t.open();
  chk(t.log.lists.length === 2 && t.timers.size === 0, '  열 때마다 읽는다(타이머가 없으니 닫을 때 멈출 것도 없다)');
  t = await mkUi({ list: { at: null, rooms: {} } });
  await t.open();
  chk(t.$('lobbyGrid').children[0].textContent.includes('준비되지 않았어요') && t.log.errors.length === 0, '  칸이 없음(서버 함수 전) — 안내만 · 오류 번호 없음');
  t.$('lobbyQuick').onclick();
  chk(/준비되지 않았어요/.test(t.log.toasts.pop() || ''), '  그때 빠른시작 → «아직 준비되지 않았어요»(못 불러옴과 다르게)');
  t = await mkUi({ list: { at: now, rooms: {} } });
  await t.open();
  chk(t.$('lobbyGrid').children[0].textContent.includes('공개된 방이 없어요'), '  빈 목록 → «공개된 방이 없어요»');
  t.$('lobbyQuick').onclick();
  chk(t.log.joins.length === 0 && /들어갈 수 있는 공개 방이 없어요/.test(t.log.toasts[0] || ''), '  빠른시작할 방이 없으면 안내');
  chk(t.$('lobbySecret').hidden, '  내 시크릿룸이 없으면 줄이 숨는다');
  t = await mkUi({ list: { at: now - M.STALE_MS - 5000, rooms: node.rooms } });
  await t.open();
  chk(t.$('lobbyNote').textContent.includes('늦게') && t.$('lobbyGrid').children.length === 5, '  낡은 사본은 카드를 보이고 «늦게 갱신» 표시');

  // 탭을 빨리 바꾸면 늦게 온 답은 버린다
  let release;
  t = await mkUi({ list: (ch) => ch === 'workingroom' ? new Promise((r) => { release = () => r(node); }) : { at: now, rooms: {} } });
  t.$('lcInvite').listeners.click();
  t.$('lobbyTabTogether').onclick();
  await tick(); await tick();
  release(); await tick(); await tick();
  chk(t.$('lobbyGrid').children[0].textContent.includes('공개된 방이 없어요'), '★ 탭을 바꾼 뒤 늦게 온 워킹룸 답은 버린다(투게더룸 화면 그대로)');

  // 긴 제목 — 넘치면 long · 흐를 거리
  t = await mkUi({ list: { at: now, rooms: { 'WORK-AA11': { t: '아주아주아주아주긴제목입니다요', n: 1, max: 4 }, 'WORK-BB22': { t: '짧음', n: 1, max: 4 } } } });
  await t.open();
  const titles = t.$('lobbyGrid').querySelectorAll('lb-title');
  chk(titles.length === 2 && titles[0].classList.contains('long') && /^-\d+px$/.test(titles[0].style.v['--lb-d'] || '') && !titles[1].classList.contains('long'), '★ 긴 제목만 long(마우스를 올리면 흐름) · 흐를 거리를 잰다');
  t = await mkUi({ list: { at: now, rooms: { 'WORK-AA11': { t: '잠긴 방', n: 1, max: 4, lk: true }, 'WORK-BB22': { t: '열린 방', n: 2, max: 4 } } } });
  await t.open();
  {
    const ts = t.$('lobbyGrid').querySelectorAll('lb-title').map((x) => x.textContent);
    chk(ts.includes('🔒 잠긴 방') && ts.includes('열린 방'), '★ 🔒 비밀번호 걸린 방은 카드 제목 앞에 🔒(누를 수는 있다 — 입장 때 비밀번호 창)');
  }
  delete global.document;

  say('── 4. 화면은 innerHTML 을 안 쓴다');
  chk(!/innerHTML/.test(U_SRC), '★ 로비 화면은 innerHTML 을 안 쓴다 — 남이 쓴 제목 · 닉네임은 글로만');

  say('── 5. mutation test');
  {
    const noSort = model(M_SRC.replace('if(a.full !== b.full) return a.full ? 1 : -1;', ''));
    chk(noSort.cardsFrom(node, { now, cap: 10, isBlocked: NOBLOCK }).list[0].code !== 'WORK-CC33', '«입장 가능 먼저» 를 빼면 1절 정렬이 빨강');
    const noShape = P_SRC.replace("  if(!d || typeof d !== 'object' || !Array.isArray(d.rooms)) return null;", "  if(!d) return null; if(!Array.isArray(d.rooms)) return { at: Date.now(), rooms: {} };");
    chk(noShape !== P_SRC && (await mkP(noShape, { get: { '/v2/rooms/lobby': { at: 'x', rooms: {} } } }).pv.listRooms('workingroom')) !== null, '모양 확인을 빼면 2절 «답 모양이 틀리면 null» 이 빨강');
    const noFail = model(M_SRC.replace("if(!node) return { state: 'failed', list: [], total: 0, open: 0, ageMs: null };", "if(!node) node = { at: o.now, rooms: {} };"));
    chk(noFail.cardsFrom(null, { now, cap: 10, isBlocked: NOBLOCK }).state !== 'failed', '못 읽음을 빈 목록으로 뭉개면 1절 «failed» 가 빨강');
    const noQuickLock = model(M_SRC.replace("const open = list.filter((c) => !c.full && !c.locked);", "const open = list.filter((c) => !c.full);"));
    const qList = noQuickLock.cardsFrom({ at: now, rooms: { 'WORK-LK11': { n: 1, max: 8, lk: true, since: 1 } } }, { now, cap: 10, isBlocked: NOBLOCK }).list;
    chk(noQuickLock.pickQuick(qList, 0) !== null, '잠긴 방 거르기를 빼면 1절 «빠른시작은 비밀번호 걸린 방을 고르지 않는다» 가 빨강');
    const noMe = P_SRC.replace("e.count - (roomCode() === code ? 1 : 0)", "e.count");
    chk(noMe !== P_SRC && (await mkP(noMe, { inRoom: 'SCRT-ABCD', peek: { exists: true, count: 3 } }).pv.secretGuests('SCRT-ABCD')) !== 2, '나를 빼지 않으면 2절 «손님 수» 가 빨강');
    const noMemo = P_SRC.replace("  if(!owned){", "  if(true){");
    const tm = mkP(noMemo, { get: { '/v2/me/secret-room': { code: 'SCRT-ABCD' } } }); await tm.pv.mySecretRoom(); await tm.pv.mySecretRoom();
    chk(noMemo !== P_SRC && tm.log.gets.length !== 1, '한 번만 읽기를 빼면 2절 «계정마다 한 번» 이 빨강');
    const noGen = P_SRC.replace("if(g !== gen){", "if(false){");
    { let rel; const gt = new Promise((r) => { rel = r; }); let who = 'A';
      const pv3 = classic(noGen, 'TwRoomLobbyProvider').createRoomLobbyProvider({ apiGet: async () => { await gt; return { code: 'SCRT-AAAA' }; }, peek: async () => null, roomCode: () => null, myUserId: () => who, now: () => now });
      const rd = pv3.mySecretRoom(); who = 'B'; pv3.reset(); rel(); let ok = true; try{ await rd; }catch(_){ ok = false; }
      chk(noGen !== P_SRC && ok, '세대 확인을 빼면 2절 «읽는 중 계정이 바뀌면 던진다» 가 빨강'); }
    { const um = U_SRC.replace("premiumBlocked(() => toast(TEXT.togetherLocked));", 'toast(TEXT.togetherLocked);');
      chk(um !== U_SRC && !(await unknownProbe(um)).tellOk, '★ 모르는 라이선스에 «라이선스가 있어야» 를 띄우면 3절 «확인 중» 이 빨강'); }
    { const um = U_SRC.replace("c.max != null ? c.n + '/' + c.max : c.n + '명'", "c.n + '/' + c.max");
      chk(um !== U_SRC && !(await unknownProbe(um)).capOk, '모르는 정원을 «n/null» 로 적으면 3절이 빨강'); }
    { const RS2 = RS_SRC.replace('  if(cap == null) return mOk ? m : null;\n', '');
      const rs2 = classic(RS2, 'TwRoomSettings'); const m2 = classic(M_SRC, 'TwRoomLobbyModel', { TwRoomSettings: rs2 });
      chk(RS2 !== RS_SRC && m2.cardsFrom(node, { now, cap: null, isBlocked: NOBLOCK }).list.some((c) => c.full && c.n < 10), '★ 모르는 정원을 0 으로 치면(roomCap — Math.min(m, null)) 1절 카드가 «가득 참» 으로 빨강'); }
    const noCap = model(M_SRC.replace('const max = roomCap({ max: r.max }, cap);', 'const max = Number.isInteger(r.max) ? r.max : cap;'));
    chk(noCap.cardsFrom(node, { now, cap: 10, isBlocked: NOBLOCK }).list.find((c) => c.code === 'WORK-FF66').max !== 10, '정원 규칙(roomCap)을 안 거치면 1절 «정원보다 큰 max» 가 빨강');
  }

  say('');
  say('통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
