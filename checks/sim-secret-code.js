/* sim-secret-code.js — 🎲 시크릿룸 코드 바꾸기(room/secret-code.js · secret-code-ui.js · secret-room-setup.js · room-entry.js switchSecretRoom · chat-history.js moveRoom)
   실행:  node checks/run.js sim-secret-code
   1. 답 모양 · endpoint · 요청 번호(답을 못 받으면 같은 번호 · 서버가 거절하면 새 번호) · 내 시크릿룸 판정
   2. [방 설정] 줄 — 날짜 · 확인 창 · 이미 바꿈 · 실패
   3. 이 PC 대화 저장 — 새 코드로 옮긴다
   4. 나갔다가 다시 들어가기 — 닫힘 알림이 답보다 먼저 · 늦게 · 직접 나감 · 실패
   5. app.js 조립 줄을 실제로 실행
   6. mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } };
const SRC = { app: need('app.js'), entry: need('room-entry.js'), setup: need('secret-room-setup.js'), mod: need('secret-code.js'), ui: need('secret-code-ui.js'), hist: need('chat-history.js'), state: need('room-state.js'), lobby: need('room-lobby-provider.js'), ids: need('request-id.js') };
const classic = (src, name) => { const w = {}; new Function('window', src)(w); return w[name]; };
const isSecretCode = classic(SRC.state, 'TwRoomState').isSecretCode;
const isSecretRoomCode = classic(SRC.lobby, 'TwRoomLobbyProvider').isSecretRoomCode;
const settle = async () => { for(let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
console.warn = () => {};
const OLD = 'SCRT-AB12', NEW = 'SCRT-ZZ99';
const NEXT = '2027-01-30T03:00:00Z', END = '2027-03-15T03:00:00Z';
const ANS = (o) => Object.assign({ code: OLD, expiresAt: END, canChange: true, nextAt: NEXT, remembered: 12 }, o || {});
const apiErr = (kind, status, code) => Object.assign(new Error('api'), { kind, status, code });

async function judgeMod(src){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const M = classic(src, 'TwSecretCode');
    const isSR = isSecretRoomCode;
    const s = M.stateOf(ANS(), isSR);
    t(s && s.code === OLD && s.nextAt === Date.parse(NEXT) && s.expiresAt === Date.parse(END) && s.canChange === true && s.remembered === 12, '답 → 상태(날짜는 ms)');
    t(M.stateOf(ANS({ expiresAt: null }), isSR).expiresAt === null, '  끝나는 날 null 은 영구');
    t([null, ANS({ code: 'WORK-AB12' }), ANS({ canChange: 'yes' }), ANS({ nextAt: null }), ANS({ nextAt: 'x' }), ANS({ expiresAt: 'x' }), ANS({ expiresAt: undefined }), ANS({ remembered: -1 }), ANS({ remembered: undefined })]
      .every((d) => M.stateOf(d, isSR) === null), '★ 모양이 틀리면 null — 날짜 · 사람 수를 짐작하지 않는다');
    const mk = (o) => {
      const st = Object.assign({ room: OLD, mine: { code: OLD }, get: ANS(), post: ANS({ code: NEW, canChange: false, remembered: 0 }) }, o || {});
      const calls = [];
      const go = (m) => async (path, ...rest) => { const opts = rest.pop(); calls.push({ m, path, opts, body: rest[0] }); const a = st[m]; if(a instanceof Error) throw a; return a; };
      const S = M.createSecretCode({ api: { get: go('get'), post: go('post') }, requestIds: classic(SRC.ids, 'TwRequestId').createPending(),
        isSecretRoomCode, roomCode: () => st.room, mySecretRoom: async () => { if(st.mineErr) throw st.mineErr; return st.mine; } });
      return { S, st, calls };
    };
    const thrown = async (p) => { try{ await p; return null; }catch(e){ return e; } };
    let a = mk();
    t((await a.S.read()).code === OLD && a.calls.length === 1 && a.calls[0].path === '/v2/me/secret-room/code' && a.calls[0].opts.auth === true, '★ 읽기 — GET /v2/me/secret-room/code · 로그인');
    a = mk({ get: apiErr('request', 404, 'LICENSE_SECRET_ROOM_NOT_FOUND') });
    t(await a.S.read() === null, '  시크릿룸이 없음(404) 은 null');
    a = mk({ get: apiErr('noRoute', 404, 'NOT_FOUND') });
    t(await thrown(a.S.read()), '  다른 404 는 던진다');
    a = mk();
    t((await a.S.change(OLD)).code === NEW && a.calls[0].m === 'post' && a.calls[0].path === '/v2/me/secret-room/code' && a.calls[0].opts.auth === true && Object.keys(a.calls[0].body).sort().join() === 'from,requestId' && a.calls[0].body.from === OLD && /^[\w-]{8,64}$/.test(a.calls[0].body.requestId), '★ 바꾸기 — POST 같은 경로 { requestId, from }');
    a = mk({ post: apiErr('unavailable', 0, '') });
    await thrown(a.S.change(OLD)); a.st.post = ANS({ code: NEW }); await a.S.change(OLD);
    t(a.calls[0].body.requestId === a.calls[1].body.requestId, '★ 답을 못 받고 다시 누르면 같은 번호(두 번 바뀌지 않게)');
    a = mk({ post: apiErr('request', 409, 'LICENSE_SECRET_ROOM_CODE_TOO_SOON') });
    const e = await thrown(a.S.change(OLD)); await thrown(a.S.change(OLD));
    t(e && e.code === M.TOO_SOON && a.calls[0].body.requestId !== a.calls[1].body.requestId, '  서버가 거절했으면 던지고 다음은 새 번호');
    a = mk({ post: ANS() });
    t(await thrown(a.S.change(OLD)), '  새 코드가 옛 코드와 같은 답은 던진다');
    a = mk(); t(await a.S.mineHere() === true, '내 시크릿룸 안');
    a = mk({ mine: { code: NEW } }); t(await a.S.mineHere() === false, '  코드가 다르면 남의 방');
    a = mk({ room: 'PLAY-AB12' }); t(await a.S.mineHere() === false, '  시크릿룸이 아니면 아니다');
    a = mk({ mine: null }); t(await a.S.mineHere() === false, '  시크릿룸이 없는 계정');
    a = mk({ mineErr: new Error('x') }); t(await thrown(a.S.mineHere()), '  못 읽으면 던진다(남의 방인 척하지 않는다)');
  }catch(e){ t(false, '던짐 — ' + (e && e.message)); }
  return r;
}

function mkDom(){
  const els = {};
  const mk = (id) => ({ id, hidden: /Code(Row|Retry|Btn|Confirm)$/.test(id || ''), disabled: false, children: [], _t: '',
    classList: { _s: new Set(), toggle(c, on){ on ? this._s.add(c) : this._s.delete(c); } }, appendChild(c){ this.children.push(c); },
    get textContent(){ return this._t + this.children.map((c) => c.textContent).join(''); }, set textContent(v){ this._t = String(v); this.children = []; } });
  global.document = { getElementById: (id) => els[id] || (els[id] = mk(id)), createElement: (tag) => Object.assign(mk(''), { tag }) };
  return global.document.getElementById;
}
const D = (iso) => { const d = new Date(iso), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()); };
async function judgeUi(src){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const M = classic(SRC.mod, 'TwSecretCode'), U = classic(src, 'TwSecretCodeUi');
    const ST = (o) => Object.assign({ code: OLD, expiresAt: Date.parse(END), canChange: true, nextAt: Date.parse(NEXT), remembered: 12 }, o || {});
    const mk = (o) => {
      const el = mkDom(), st = Object.assign({ on: true, mine: { code: OLD }, data: ST() }, o || {}), log = { from: [], err: [] };
      let panel = null;
      U.createSecretCodeUi({ codes: M, enabled: () => st.on, onPanel: (f) => { panel = f; }, notifyError: (c) => log.err.push(c),
        mineHere: async () => !!st.mine, read: async () => { if(st.err) throw st.err; return st.data; },
        changeCode: async (from) => { log.from.push(from); if(st.hold) await new Promise((res) => { st.hold = res; }); if(st.changeErr) throw st.changeErr; st.data = ST({ code: NEW, canChange: false, remembered: 0 }); } });
      return { el, st, log, open: async (p) => { panel(p || 'ri', true); await settle(); }, close: (p) => panel(p || 'ri', false), panel: () => panel };
    };
    let v = mk({ on: false });
    t(v.panel() === null && v.el('riCodeRow').hidden, '★ 기능이 꺼져 있으면 줄이 없다');
    v = mk({ mine: null }); await v.open();
    t(v.el('riCodeRow').hidden, '내 시크릿룸이 아니면 줄이 없다');
    v = mk(); await v.open('fsRi');
    t(!v.el('fsRiCodeRow').hidden && v.el('riCodeRow').hidden && v.el('fsRiCodeNow').textContent === OLD, '연 칸에만 지금 코드');
    v = mk(); await v.open();
    const el = v.el;
    t(!el('riCodeBtn').disabled && el('riCodeHint').textContent === '지금 바꾸면 ' + D(NEXT) + ' 부터 다시 바꿀 수 있어요.', '★ 바꿀 수 있을 때 — 다음 날짜');
    el('riCodeBtn').onclick();
    const li = el('riCodeList').children;
    t(!el('riCodeConfirm').hidden && li.length === 6 && li[3].textContent === '코드를 기억한 12명이 모두 지워져요. 다시 초대하거나 새 코드를 알려 주세요.' && li[4].textContent === '이용 기간은 그대로예요 (' + D(END) + ' 까지).' && li[5].textContent === D(NEXT) + ' 부터 다시 바꿀 수 있어요.', '★ 확인 창 여섯 줄(지워질 사람 수 · 이용 기간 · 다음 날짜)');
    const bold = li.map((x) => x.children.filter((c) => c.tag === 'b').map((c) => c.textContent + (c.className ? '(' + c.className + ')' : '')).join());
    t(li[1].textContent === '방에 있는 사람이 모두 나가게 돼요. 나는 새 코드로 다시 들어가요.' && bold[1] === '방에 있는 사람이 모두 나가게 돼요.(ri-code-warn)', '★ 모두 나가게 된다는 줄은 굵고 붉게');
    t(li[2].textContent === '방장이 만든 채널의 대화는 지워져요. #일반 대화와 공지는 그대로예요.' && li[2].children[1].tag === 'b', '★ 채널 대화가 지워진다고 알린다');
    t(bold[3] === '12명' && bold[4] === D(END) && bold[5] === D(NEXT), '★ 사람 수 · 날짜는 굵게');
    t(el('riCodeWant').textContent === '새 코드는 자동 지정입니다.\n원하는 코드를 사용하려면 이용 기간이 끝난 뒤 새로 후원하면서 정해 주세요.', '  ★ 줄');
    t(v.log.from.length === 0, '  확인 전에는 바꾸지 않는다');
    el('riCodeNo').onclick();
    t(el('riCodeConfirm').hidden && !el('riCodeBtn').disabled && v.log.from.length === 0, '[취소] 는 처음으로');
    el('riCodeBtn').onclick(); v.st.hold = true; el('riCodeYes').onclick(); el('riCodeYes').onclick(); await settle();
    t(v.log.from.length === 1 && v.log.from[0] === OLD && el('riCodeYes').disabled, '★ 두 번 눌러도 한 번만 · 보이던 코드를 보낸다');
    v.st.hold(); await settle();
    t(el('riCodeNow').textContent === NEW && el('riCodeConfirm').hidden && el('riCodeBtn').disabled && el('riCodeHint').textContent === D(NEXT) + ' 부터 다시 바꿀 수 있어요.', '★ 칸이 아직 열려 있으면 서버 값을 다시 읽는다 — 새 코드 · 다시 못 바꿈 · 날짜');
    v = mk({ data: ST({ expiresAt: null, remembered: 0 }) }); await v.open(); v.el('riCodeBtn').onclick();
    t(v.el('riCodeWant').textContent === '새 코드는 자동 지정입니다.' && v.el('riCodeList').textContent.includes('이용 기간은 그대로예요.') && !v.el('riCodeList').textContent.includes('0명'), '끝나는 날 없는 방 · 기억한 사람 0명');
    v = mk({ err: new Error('x') }); await v.open();
    t(v.el('riCodeNow').textContent === '불러오지 못했어요' && !v.el('riCodeRetry').hidden && v.el('riCodeBtn').hidden, '★ 못 읽으면 바꾸기 버튼 없이 [다시 시도]');
    v.st.err = null; v.el('riCodeRetry').onclick(); await settle();
    t(v.el('riCodeNow').textContent === OLD, '  다시 시도');
    v = mk({ changeErr: apiErr('unavailable', 0, '') }); await v.open(); v.el('riCodeBtn').onclick(); v.el('riCodeYes').onclick(); await settle();
    t(v.log.err.join() === 'E-ROOM-19' && !v.el('riCodeConfirm').hidden && !v.el('riCodeYes').disabled, '★ 바꾸기 실패 — 번호 · 확인 창 그대로');
    v = mk({ changeErr: apiErr('request', 409, 'LICENSE_SECRET_ROOM_CODE_STALE') }); await v.open(); v.el('riCodeBtn').onclick(); v.st.data = ST({ code: NEW, canChange: false }); v.el('riCodeYes').onclick(); await settle();
    t(!v.log.err.length && v.el('riCodeNow').textContent === NEW && v.el('riCodeHint').textContent.startsWith('다른 PC 에서 이미 바꿨어요. '), '★ 다른 PC 에서 이미 바꿈 — 새 코드와 까닭');
    v = mk({ changeErr: apiErr('request', 409, 'LICENSE_SECRET_ROOM_CODE_TOO_SOON') }); await v.open(); v.el('riCodeBtn').onclick(); v.st.data = ST({ canChange: false }); v.el('riCodeYes').onclick(); await settle();
    t(!v.log.err.length && v.el('riCodeBtn').disabled && v.el('riCodeHint').textContent === D(NEXT) + ' 부터 다시 바꿀 수 있어요.', '  아직 한 달이 안 지남 — 다시 읽어 날짜');
    v = mk(); await v.open(); v.el('riCodeBtn').onclick(); v.st.hold = true; v.el('riCodeYes').onclick(); await settle(); v.close(); v.panel()('ri', true); await settle();
    const waiting = v.el('riCodeNow').textContent; v.st.hold(); await settle();
    t(waiting === '불러오는 중…' && v.el('riCodeNow').textContent === NEW, '★ 바꾸는 중 닫았다 열어도 끝난 뒤 새 코드를 읽는다');
  }catch(e){ t(false, '던짐 — ' + (e && e.message)); }
  return r;
}

/* 진짜 chat-history.js 를 가짜 IndexedDB(배열 키 · 범위 · 한 번에 한 트랜잭션) 위에서 */
function cmp(a, b){
  const rank = (v) => Array.isArray(v) ? 3 : typeof v === 'string' ? 2 : 1;
  if(rank(a) !== rank(b)) return rank(a) - rank(b);
  if(Array.isArray(a)){ for(let i = 0; i < Math.min(a.length, b.length); i++){ const c = cmp(a[i], b[i]); if(c) return c; } return a.length - b.length; }
  return a < b ? -1 : a > b ? 1 : 0;
}
global.IDBKeyRange = { bound: (lo, hi) => ({ lo, hi }) };
function fakeIdb(){
  const data = {}, kp = {};
  let made = false;
  const hit = (n, v, q) => { const k = kp[n].map((f) => v[f]); return Array.isArray(q) ? cmp(k, q) === 0 : cmp(k, q.lo) >= 0 && cmp(k, q.hi) <= 0; };
  const db = { objectStoreNames: { contains: (n) => !!kp[n] }, createObjectStore(n, o){ kp[n] = o.keyPath; data[n] = new Map(); },
    transaction(){
      const t = {}, q = [];
      const req = (fn) => { const r = {}; q.push(() => { r.result = fn(); if(r.onsuccess) r.onsuccess(); }); return r; };
      t.objectStore = (n) => ({ get: (k) => req(() => [...data[n].values()].find((v) => hit(n, v, k))), getAll: (k) => req(() => [...data[n].values()].filter((v) => hit(n, v, k)).map((v) => ({ ...v }))),
        count: (k) => req(() => [...data[n].values()].filter((v) => hit(n, v, k)).length), put: (v) => req(() => { data[n].set(JSON.stringify(kp[n].map((f) => v[f])), { ...v }); }),
        delete: (k) => req(() => { for(const [id, v] of [...data[n]]) if(hit(n, v, k)) data[n].delete(id); }) });
      setImmediate(() => { while(q.length) q.shift()(); if(t.oncomplete) t.oncomplete(); });
      return t;
    } };
  return { data, idb: { open(){ const r = {}; setImmediate(() => { r.result = db; if(!made){ made = true; r.onupgradeneeded(); } r.onsuccess(); }); return r; } } };
}
async function judgeHist(src){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const M = new Function(src.replace(/^export /gm, '') + '\nreturn { createIdbChatStore, createChatHistory, accountScope };')();
    const F = fakeIdb();
    const mk = () => {
      let sub = null;
      const H = M.createChatHistory({ storeFor: (c) => M.createIdbChatStore(F.idb, M.accountScope('db', c)), channel: () => 'togetherroom', setTimeout: (f) => setImmediate(f), now: () => 1000,
        subscribeSince: (room, tab, since, onMsg, onReady) => { sub = { room, onMsg }; setImmediate(() => onReady({ complete: false, until: null })); return () => {}; }, clearLog: async () => ({ ok: true }) });
      H.setAccount('u1test00001');
      return { H, sub: () => sub };
    };
    const line = (id, ts) => ({ id, ts, name: 'a', text: id });
    const ids = (room) => [...F.data.msgs.values()].filter((v) => v.r === room).map((v) => v.id).sort().join();
    let w = mk(); w.H.open(OLD, 'general', () => {}); await settle(); await settle();
    w.sub().onMsg(line('A', 100)); await settle();
    await w.H.syncTabs(OLD, { s1: { ts: 5 } }); await settle();
    await M.createIdbChatStore(F.idb, M.accountScope('db', 'u1test00001')).put('PLAY-AB12', 'general', [line('X', 1)]);
    t(ids(OLD) === 'A', '바꾸기 전 — 옛 코드 자리에 저장');
    await w.H.moveRoom(OLD, NEW); await settle();
    t(ids(OLD) === '' && ids(NEW) === 'A' && ids('PLAY-AB12') === 'X', '★ 저장이 새 코드로 옮겨진다(다른 방은 그대로)');
    t([...F.data.tabs.values()].filter((v) => v.t === 's1').map((v) => v.r).join() === NEW, '  채널 기록도 같이');
    w = mk(); let seen = [];
    w.H.open(NEW, 'general', (l) => { seen = l.map((m) => m.id); }); await settle(); await settle();
    t(seen.join() === 'A', '★ 새 코드로 들어와도 지난 대화가 이어진다');
    w = mk(); await w.H.moveRoom(NEW, 'SCRT-CC33'); await settle();
    t(ids(NEW) === '' && ids('SCRT-CC33') === 'A', '  두 번 바꿔도 따라간다');
  }catch(e){ t(false, '던짐 — ' + (e && e.message)); }
  return r;
}

/* room-entry 의 진짜 switchSecretRoom · makeRoomProvider(onLost) 를 가짜 방 위에서 굴린다 */
function grab(src, head){
  const i = src.indexOf(head); if(i < 0) throw new Error('못 찾음 ' + head);
  for(let k = src.indexOf('){', i) + 1, d = 0; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
}
const CLOSED = '시크릿룸이 닫혔어요. 방장이 코드를 바꿨다면 새 코드로 들어와 주세요', DONE = '방 코드를 바꾸고 새 코드로 다시 들어왔어요';
function mkRoom(src, room){
  const st = { room, log: [], hooks: null, joinFail: false };
  const line = (head) => { const i = src.indexOf(head); if(i < 0) throw new Error('못 찾음 ' + head); return src.slice(i, src.indexOf('\n', i)); };
  const lostMsg = src.slice(src.indexOf('const ROOM_LOST_MSG'), src.indexOf('function makeRoomProvider('));
  const env = {
    toast: (m) => st.log.push('알림:' + m), TwErrorCodes: { notify: (c) => st.log.push(c) }, roomState: classic(SRC.state, 'TwRoomState'),
    roomRt: { makeProvider: (h) => { st.hooks = h; return {}; } }, Presence: { roomCode: () => st.room }, refreshInviteUI: () => st.log.push('그림'), roomReconnecting(){},
    doLeaveRoom: async (o) => { st.log.push('나감' + (o && o.wipeChat ? '(지움)' : '')); st.room = null; await settle(); st.log.push('나감끝'); },
    startRoom: async (c, _n, mine) => { st.log.push('입장:' + c + (mine && mine.code === c ? '' : '(내 방 모름)')); if(st.joinFail) throw new Error('x'); st.room = c; },
    serializeDefForNetwork: 0, deserializeDefFromNetwork: 0, retryDefAfter: 0, _onServerRoomMeta: 0, document: { getElementById: (id) => env.els[id] || (env.els[id] = { value: '' }) }, els: {},
  };
  const code = 'let _joinSeq = 0, _hoppingRoom = false, _joiningRoom = false; const JOINING_MSG = "";\n' + lostMsg + '\n' + line('const SECRET_SWITCHED_TEXT') + '\n' + line('let _switching = null;') + '\n'
    + ['function makeRoomProvider(create, pw){', 'function _joinBusy(){', 'async function _whileJoining(fn){', 'async function switchSecretRoom(change, settle){', 'function dropFilledCode(old){'].map((h) => grab(src, h)).join('\n')
    + '\nreturn { makeRoomProvider, switchSecretRoom, dropFilledCode, bump(){ _joinSeq++; }, flags: () => [_hoppingRoom, _switching].join() };';
  const names = Object.keys(env).filter((k) => k !== 'els');
  const M = new Function(...names, code)(...names.map((k) => env[k]));
  M.makeRoomProvider();
  return Object.assign({ st, els: env.els }, M);
}
async function judgeEntry(src){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const go = async (o) => {
      const R = mkRoom(src, OLD); R.st.joinFail = !!o.joinFail;
      let answer; const p = new Promise((res, rej) => { answer = () => o.fail ? rej(new Error('post')) : res({ code: NEW, expiresAt: null }); });
      let err = null;
      const run = R.switchSecretRoom(() => p, async (to) => { R.st.log.push('맞춤:' + to); }).catch((e) => { err = e; });
      if(o.before) await o.before(R);
      answer(); if(o.late) { await Promise.resolve(); await Promise.resolve(); o.late(R); }
      await run; await settle();
      return { R, err, log: R.st.log.filter((x) => x !== '그림').join(' '), flags: R.flags() };
    };
    const OK = '나감 나감끝 맞춤:' + NEW + ' 입장:' + NEW + ' 알림:' + DONE;
    let a = await go({});
    t(a.log === OK && a.R.st.room === NEW && a.flags === 'false,', '★ 답이 먼저 — 나감 → 맞춤 → 새 코드로 들어감 → 알림 한 번(' + a.log + ')');
    a = await go({ before: (R) => { R.st.hooks.onLost('closed'); } });
    t(a.log === OK, '★ 닫힘 알림이 답보다 먼저 — 똑같이 한 번 · «닫혔어요» 를 띄우지 않고 · 나가기가 끝난 뒤 들어간다(' + a.log + ')');
    a = await go({ late: (R) => R.st.hooks.onLost('closed') });
    t(a.log === OK, '  나가는 중에 닫힘 알림이 와도 두 번 나가지 않는다');
    a = await go({ before: (R) => { R.st.room = null; } });
    t(!a.log.includes('입장') && a.log === '맞춤:' + NEW, '★ 기다리는 사이 직접 나갔으면 다시 들어가지 않는다');
    a = await go({ before: async (R) => { R.st.hooks.onLost('closed'); await settle(); R.bump(); R.st.room = 'PLAY-AB12'; } });
    t(!a.log.includes('입장') && a.R.st.room === 'PLAY-AB12', '★ 그사이 다른 방에 들어갔으면 그대로 둔다');
    a = await go({ fail: true });
    t(a.err && a.log === '' && a.R.st.room === OLD && a.flags === 'false,', '★ 바꾸지 못하면 던지고 방은 그대로');
    a = await go({ fail: true, before: (R) => { R.st.hooks.onLost('closed'); } });
    t(!a.err && a.log === '나감 나감끝 맞춤:null 알림:' + CLOSED, '★ 답을 못 받았는데 방이 닫혔으면 «바꾸지 못했어요» 대신 닫혔다고 알린다');
    a = await go({ joinFail: true });
    t(!a.err && a.log.endsWith('입장:' + NEW + ' E-ROOM-08'), '  다시 들어가기가 던져도 «바꾸지 못했어요» 로 알리지 않는다');
    let R = mkRoom(src, OLD); R.st.hooks.onLost('closed'); await settle();
    t(R.st.log.join(' ') === '알림:' + CLOSED + ' 나감 나감끝', '★ 손님 — 시크릿룸이 닫혔다는 안내(대화 저장은 안 지움)');
    R = mkRoom(src, 'PLAY-AB12'); R.st.hooks.onLost('closed'); await settle();
    t(R.st.log[0] === '알림:관리자가 방을 닫았어요', '  다른 방은 예전 안내 그대로');
  }catch(e){ t(false, '던짐 — ' + (e && e.message)); }
  return r;
}

/* app.js 의 조립 줄을 그대로 떼어 실행한다 — 진짜 모듈 · 진짜 switchSecretRoom 으로 */
async function judgeWire(app, setup){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const lineOf = (head) => { const i = app.indexOf(head); if(i < 0) throw new Error('조립 줄 없음 ' + head); return app.slice(i, app.indexOf('\n', i)); };
    const el = mkDom(), panels = [], R = mkRoom(SRC.entry, OLD), L = R.st.log;
    R.els.fsInviteSecretCode = { value: 'AB12' };
    const w = {}; [SRC.mod, SRC.ui, SRC.lobby, SRC.ids].forEach((s) => new Function('window', s)(w));
    const pick = {}, notes = []; let now = ANS(), moveFail = false;
    const env = { ...w, TwSecretRememberUi: { createSecretRememberUi(){} }, TwSecretRemember: { createSecretRemember: () => pick }, TwApi: { authed: { get: async () => now, post: async () => (now = ANS({ code: NEW, canChange: false, remembered: 0 })) } }, TwDragScroll: {}, chatUiMod: { moveRoomMarks: (a, b) => { L.push('표식:' + a + '>' + b); } }, TwErrorCodes: { notify: (c) => L.push(c) },
      TwServerFeatures: { on: () => true },
      TwRoomState: { isSecretCode }, window: { companion: true }, Presence: { active: () => !!R.st.room, roomCode: () => R.st.room },
      roomLobbyProvider: { mySecretRoom: async () => ({ code: now.code }), reset(){ L.push('다시읽기'); } }, roomEntryMod: { isRoomCode: () => true, switchSecretRoom: R.switchSecretRoom, dropFilledCode: R.dropFilledCode },
      roomInfoUi: { onPanel: (f) => panels.push(f), flashSavedOf(){} }, companion: { diagNote: (m) => notes.push(m) }, firebaseAPI: { chatHistory: { moveRoom: async (a, b) => { L.push('옮김:' + a + '>' + b); await settle(); if(moveFail) return null; L.push('옮김끝'); return true; } } } };
    new Function(...Object.keys(env), setup || SRC.setup)(...Object.values(env));
    const got = new Function(...Object.keys(env), 'TwSecretRoomSetup', lineOf('const secretRemember = ') + '\nreturn secretRemember;')(...Object.values(env), env.window.TwSecretRoomSetup);
    t(got === pick, '최근 방에 넘길 코드 기억을 돌려준다');
    const press = async () => { panels.forEach((f) => f('ri', true)); await settle(); el('riCodeBtn').onclick(); el('riCodeYes').onclick(); await settle(); await settle(); await settle(); await settle(); };
    await press();
    t(L.filter((x) => x !== '그림').join(' ') === '나감 나감끝 다시읽기 표식:' + OLD + '>' + NEW + ' 옮김:' + OLD + '>' + NEW + ' 옮김끝 입장:' + NEW + ' 알림:' + DONE && !notes.length, '★ 누르면 나감 → 내 시크릿룸 다시 읽기 · 대화 표식 · 저장 옮기기 → 새 코드로 들어감(' + L.filter((x) => x !== '그림').join(' ') + ')');
    t(R.els.fsInviteSecretCode.value === '', '  코드 칸에 채워 둔 옛 코드를 비운다');
    R.els.fsInviteSecretCode.value = 'QQ11'; R.dropFilledCode(OLD);
    t(R.els.fsInviteSecretCode.value === 'QQ11', '  사람이 고친 글은 둔다');
    now = ANS(); R.st.room = OLD; L.length = 0; moveFail = true; await press();
    t(R.st.room === NEW && L.includes('표식:' + OLD + '>' + NEW) && !L.includes('E-ROOM-19') && notes.length === 1, '★ 대화 저장을 못 옮기면 진단 기록에 남기고 방에는 다시 들어간다');
  }catch(e){ t(false, '던짐 — ' + (e && e.message)); }
  return r;
}

(async () => {
  const JUDGE = { mod: judgeMod, ui: judgeUi, hist: judgeHist, entry: judgeEntry, app: judgeWire, setup: (src) => judgeWire(SRC.app, src) };
  for(const [k, title] of [['mod', '── 1. 통신 · 내 시크릿룸 판정'], ['ui', '── 2. [방 설정] 줄'], ['hist', '── 3. 이 PC 대화 저장'], ['entry', '── 4. 나갔다가 다시 들어가기'], ['app', '── 5. app.js 조립 줄']]){
    say(title);
    for(const [ok, msg] of await JUDGE[k](SRC[k])) chk(ok, msg);
  }
  say('── 6. mutation test');
  for(const [k, name, a, b] of [
    ['mod', '다른 경로로 보냄', "'/v2/me/secret-room/code'", "'/v2/me/secret-room'"],
    ['mod', '로그인 없이 부름', 'auth: true', 'auth: false'],
    ['mod', '거절돼도 번호를 안 버림', "if(e && e.kind === 'request') requestIds.settle(key); throw e;", 'throw e;'],
    ['mod', '답을 못 받아도 번호를 버림', "if(e && e.kind === 'request') requestIds", 'requestIds'],
    ['mod', '남의 시크릿룸도 내 방으로 봄', '!!s && s.code === room', '!!s'],
    ['mod', '같은 코드를 새 코드로 받음', 'if(s.code === from) throw', 'if(false) throw'],
    ['mod', '날짜가 없어도 받음', 'if(nextAt === null || ', 'if('],
    ['ui', '두 번 눌러 두 번 보냄', 'if(!st.ask || st.busy) return;', 'if(!st.ask) return;'],
    ['ui', '못 바꿀 때도 누를 수 있음', '!d || !d.canChange || st.ask', '!d || st.ask'],
    ['ui', '실패를 알리지 않음', "if(!known) notifyError('E-ROOM-19', e);", ''],
    ['ui', '이미 바뀐 것을 실패로 알림', "e.code === codes.STALE || e.code === codes.TOO_SOON", 'e.code === codes.TOO_SOON'],
    ['ui', '바꾸는 중 다시 읽음', '    await changing;\n', ''],
    ['ui', '꺼져 있어도 줄이 나옴', 'if(!enabled()) return;', ''],
    ['ui', '끝나는 날 없는 방에도 후원 안내', "(s.expiresAt === null ? '' : TEXT.want)", 'TEXT.want'],
    ['ui', '날짜를 굵게 안 함', '[{ b: dayText(s.nextAt) }, ', '[dayText(s.nextAt), '],
    ['ui', '채널 대화가 지워진다는 줄을 뺌', 'TEXT.close, TEXT.chat, ', 'TEXT.close, '],
    ['ui', '나가게 된다는 줄을 붉게 안 함', "part.className = 'ri-code-warn'", 'part.id = 1'],
    ['setup', '코드 입력칸의 옛 코드를 안 비움', '    dropFilledCode(from);\n', ''],
    ['setup', '내 시크릿룸을 다시 안 읽음', '    lobbyProvider.reset();\n', ''],
    ['setup', '대화 표식을 안 옮김', '    moveChatMarks(from, to);', ''],
    ['setup', '옮기기가 끝나기 전에 들어감', 'if(await moveChat(from, to) === null)', 'if(moveChat(from, to) === null)'],
    ['app', '대화 저장을 안 옮김', 'firebaseAPI.chatHistory.moveRoom(from, to)', 'Promise.resolve()'],
    ['hist', '저장을 옮기지 않음', 'mine(st => st.moveRoom(from, to), null)', 'Promise.resolve(null)'],
    ['entry', '먼저 온 닫힘 알림을 관리자 종료로 봄', "if(code === 'closed' && _switching){", 'if(false){'],
    ['entry', '두 번 나감', 'if(!_switching.leaving) _switching.leaving', '_switching.leaving'],
    ['entry', '나가기가 끝나기 전에 들어감', '    await sw.leaving;\n', ''],
    ['entry', '직접 나가도 다시 들어감', 'if(!(here || sw.closed) || seq', 'if(seq'],
    ['entry', '다른 방에서 끌고 옴', ' || seq !== _joinSeq) return;\n    try{ await _whileJoining(() => startRoom(to', ') return;\n    try{ await _whileJoining(() => startRoom(to'],
    ['entry', '실패를 삼킴', 'if(!sw.closed) throw e; ', ''],
    ['entry', '손님 안내가 예전 그대로', '? SECRET_CLOSED_TEXT : ROOM_LOST_MSG[code]', '? ROOM_LOST_MSG[code] : ROOM_LOST_MSG[code]'],
  ]){
    const m = SRC[k].replace(a, b);
    chk(m !== SRC[k] && (await JUDGE[k](m)).some(([ok]) => !ok), name + ' → 빨강' + (m === SRC[k] ? ' (바꿀 글을 못 찾음)' : ''));
  }
  say('');
  say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})();
