/* sim-secret-code.js — 🎲 시크릿룸 코드 바꾸기(room/secret-code.js · secret-code-ui.js · chat-history.js moveRoom)
   실행:  node checks/run.js sim-secret-code
   1. 답 모양 · endpoint · 요청 번호(답을 못 받으면 같은 번호 · 서버가 거절하면 새 번호)
   2. 방 안에서 보이는 코드 · 내 시크릿룸 판정 — 앉아 있는 방 코드는 옛것이라도 방장에겐 새 코드
   3. [방 설정] 줄 — 날짜 · 확인 창 · 바꾼 뒤 · 이미 바꿈 · 실패
   4. 이 PC 대화 저장 — 새 코드로 옮기고, 옛 코드로 앉아 있는 동안의 읽기 · 쓰기 · 지우기도 새 자리로
   5. app.js 조립 줄을 실제로 실행 — 바꾸면 «연결된 방» · [복사] 가 새 코드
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
      const st = Object.assign({ on: true, room: OLD, host: true, mine: { code: OLD }, get: ANS(), post: ANS({ code: NEW, canChange: false, remembered: 0 }) }, o || {});
      const calls = [], told = [];
      const go = (m) => async (body) => { calls.push({ m, body }); if(m === 'get' && st.slow) return new Promise((res) => { st.slow = res; }); const a = st[m]; if(a instanceof Error) throw a; return a; };
      const S = M.createSecretCode({ codeApi: { get: go('get'), change: go('post') }, requestIds: classic(SRC.ids, 'TwRequestId').createPending(), enabled: () => st.on,
        isSecretRoomCode, isSecretCode, roomCode: () => st.room, isHost: () => st.host, mySecretRoom: async () => { if(st.mineErr) throw st.mineErr; return st.mine; } });
      S.onMoved((x, y) => told.push(x + '>' + y));
      return { S, st, calls, told };
    };
    const thrown = async (p) => { try{ await p; return null; }catch(e){ return e; } };
    let a = mk();
    t((await a.S.read()).code === OLD && a.calls.length === 1, '읽기');
    a = mk({ get: apiErr('request', 404, 'SECRET_ROOM_NOT_FOUND') });
    t(await a.S.read() === null, '  시크릿룸이 없음(404) 은 null');
    a = mk({ get: apiErr('noRoute', 404, 'NOT_FOUND') });
    t(await thrown(a.S.read()), '  다른 404 는 던진다');
    a = mk();
    t((await a.S.change(OLD)).code === NEW && a.calls[0].m === 'post' && a.calls[0].body.from === OLD && /^[\w-]{8,64}$/.test(a.calls[0].body.requestId), '★ 바꾸기 { requestId, from }');
    a = mk({ post: apiErr('unavailable', 0, '') });
    await thrown(a.S.change(OLD)); a.st.post = ANS({ code: NEW }); await a.S.change(OLD);
    t(a.calls[0].body.requestId === a.calls[1].body.requestId, '★ 답을 못 받고 다시 누르면 같은 번호(두 번 바뀌지 않게)');
    a = mk({ post: apiErr('request', 409, 'SECRET_CODE_TOO_SOON') });
    const e = await thrown(a.S.change(OLD)); await thrown(a.S.change(OLD));
    t(e && e.code === M.TOO_SOON && a.calls[0].body.requestId !== a.calls[1].body.requestId && a.S.movedTo(OLD) === null, '  서버가 거절했으면 던지고 다음은 새 번호 · 코드는 그대로');
    /* 보이는 코드 */
    a = mk(); await a.S.change(OLD);
    t(a.S.movedTo(OLD) === NEW && await a.S.shown() === NEW, '★ 앉은 채 바꾸면 보이는 코드는 새 코드');
    t(JSON.stringify(await a.S.mineHere()) === JSON.stringify({ code: OLD }), '★ 바꾼 뒤에도 내 시크릿룸 안(방장 줄이 사라지지 않는다)');
    a.st.post = ANS({ code: 'SCRT-CC33' }); await a.S.change(NEW);
    t(a.S.movedTo(OLD) === 'SCRT-CC33', '  앉은 채 또 바꿔도 앉아 있는 방 기준');
    t(a.told.join() === OLD + '>' + NEW + ',' + NEW + '>SCRT-CC33', '  바뀔 때마다 한 번씩 알린다(알던 코드 → 새 코드)');
    a.st.get = ANS({ code: 'SCRT-DD44' }); await a.S.read(); await a.S.read();
    t(a.S.movedTo(OLD) === 'SCRT-DD44' && a.told.length === 3, '★ 읽어 보니 다른 PC 에서 또 바뀌었으면 그 코드로 · 같은 코드를 다시 읽으면 안 알림');
    a.st.room = 'PLAY-AB12';
    t(await a.S.shown() === 'PLAY-AB12' && await a.S.mineHere() === null, '  다른 방으로 가면 그 방 코드');
    a = mk({ room: 'PLAY-AB12' }); await a.S.change(OLD); 
    t(a.S.movedTo('PLAY-AB12') === null, '  시크릿룸 밖에서 바뀐 것은 앉은 방과 잇지 않는다');
    a = mk({ post: apiErr('unavailable', 0, '') }); await thrown(a.S.change(OLD)); a.st.get = ANS({ code: NEW }); await a.S.read();
    t(a.S.movedTo(OLD) === NEW && a.told.join() === OLD + '>' + NEW, '★ 답을 못 받았지만 서버에선 바뀐 것도 다음 읽기에서 맞춘다');
    a = mk({ slow: true }); const lateRead = a.S.read(); await settle(); await a.S.change(OLD); a.st.slow(ANS()); await lateRead;
    t(a.S.movedTo(OLD) === NEW && a.told.length === 1, '★ 바꾸기 전에 보낸 읽기의 늦은 답은 옛 코드로 되돌리지 않는다');
    a = mk(); await a.S.read(); t(!a.told.length, '  그대로면 알리지 않는다');
    a = mk({ post: ANS() });
    t(await thrown(a.S.change(OLD)) && !a.told.length, '  새 코드가 옛 코드와 같은 답은 던진다');
    a = mk({ host: false }); a.st.get = ANS({ code: NEW }); await a.S.read(); t(a.S.movedTo(OLD) === null, '  손님으로 앉은 방과는 잇지 않는다');
    a = mk({ mine: { code: NEW } });
    t(await a.S.shown() === NEW && !!(await a.S.mineHere()), '다른 PC 에서 바꿨으면 서버가 준 내 코드');
    a = mk({ mine: { code: NEW }, host: false });
    t(await a.S.shown() === OLD && await a.S.mineHere() === null, '★ 손님에게는 들어온 코드 그대로(남의 시크릿룸)');
    a = mk({ mineErr: new Error('x') });
    t(await thrown(a.S.shown()) && await thrown(a.S.mineHere()), '  못 읽으면 던진다(옛 코드를 새 코드인 척하지 않는다)');
    const painted = async (o) => { const x = mk(o), got = []; x.S.paintShown((c) => got.push(c)); await settle(); return JSON.stringify(got); };
    t(await painted({ mine: { code: NEW } }) === JSON.stringify([NEW]) && await painted({}) === '[]' && await painted({ room: null }) === '[]', '★ 방 창 — 바뀐 코드일 때만 고쳐 그린다');
    t(await painted({ mineErr: new Error('x') }) === '[null]', '  못 읽으면 null(복사를 막는다)');
    a = mk(); await a.S.change(OLD); const now = []; a.S.paintShown((c) => now.push(c));
    t(now.join() === NEW, '★ 이 PC 에서 바꾼 것은 기다리지 않고 바로');
    a = mk({ mine: { code: NEW } }); const late = []; a.S.paintShown((c) => late.push(c)); a.st.room = 'PLAY-AB12'; await settle();
    t(!late.length, '  읽는 사이 방을 옮겼으면 버린다');
    a = mk({ on: false, mine: { code: NEW } });
    t(await a.S.shown() === OLD && await a.S.mineHere() === null, '기능이 꺼져 있으면 예전 그대로(코드가 같을 때만 내 방)');
    a.st.mine = { code: OLD };
    t(!!(await a.S.mineHere()), '  꺼져 있어도 🔑 줄은 그대로 나온다');
  }catch(e){ t(false, '던짐 — ' + (e && e.message)); }
  return r;
}

function mkDom(){
  const els = {};
  const mk = (id) => ({ id, hidden: /Code(Row|Retry|Copy|Btn|Confirm|Done)$/.test(id || ''), disabled: false, children: [], _t: '',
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
      const el = mkDom(), st = Object.assign({ on: true, mine: { code: OLD }, data: ST() }, o || {}), log = { from: [], copy: 0, err: [] };
      let panel = null;
      U.createSecretCodeUi({ codes: M, enabled: () => st.on, onPanel: (f) => { panel = f; }, copyCode: () => { log.copy++; }, notifyError: (c) => log.err.push(c),
        secretCode: { mineHere: async () => st.mine, read: async () => { if(st.err) throw st.err; return st.data; },
          change: async (from) => { log.from.push(from); if(st.hold) await new Promise((res) => { st.hold = res; }); if(st.changeErr) throw st.changeErr; st.data = ST({ code: NEW, canChange: false, remembered: 0 }); return st.data; } } });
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
    t(!el('riCodeConfirm').hidden && li.length === 5 && li[1].textContent === '코드를 기억한 12명이 모두 지워져요. 다시 초대하거나 새 코드를 알려 주세요.' && li[1].children[1].tag === 'b' && li[3].textContent === '이용 기간은 그대로예요 (' + D(END) + ' 까지).', '★ 확인 창 다섯 줄(지워질 사람 수 굵게 · 이용 기간)');
    t(el('riCodeWant').textContent === '새 코드는 자동으로 정해져요. 원하는 코드를 쓰고 싶다면 이용 기간이 끝난 뒤 새로 후원하면서 정해 주세요.', '  ★ 줄');
    t(v.log.from.length === 0, '  확인 전에는 바꾸지 않는다');
    el('riCodeNo').onclick();
    t(el('riCodeConfirm').hidden && !el('riCodeBtn').disabled && v.log.from.length === 0, '[취소] 는 처음으로');
    el('riCodeBtn').onclick(); v.st.hold = true; el('riCodeYes').onclick(); el('riCodeYes').onclick(); await settle();
    t(v.log.from.length === 1 && v.log.from[0] === OLD && el('riCodeYes').disabled, '★ 두 번 눌러도 한 번만 · 보이던 코드를 보낸다');
    v.st.hold(); await settle();
    t(el('riCodeNow').textContent === NEW && !el('riCodeCopy').hidden && !el('riCodeDone').hidden && el('riCodeConfirm').hidden && el('riCodeBtn').disabled && el('riCodeHint').textContent === D(NEXT) + ' 부터 다시 바꿀 수 있어요.', '★ 바꾼 뒤 — 새 코드 · [복사] · 다시 못 바꿈 · 날짜');
    el('riCodeCopy').onclick(); t(v.log.copy === 1, '  [복사]');
    v.close(); await v.open();
    t(el('riCodeDone').hidden && el('riCodeCopy').hidden && el('riCodeNow').textContent === NEW, '  닫았다 열면 보통 줄');
    v = mk({ data: ST({ expiresAt: null, remembered: 0 }) }); await v.open(); v.el('riCodeBtn').onclick();
    t(v.el('riCodeWant').textContent === '새 코드는 자동으로 정해져요.' && v.el('riCodeList').textContent.includes('이용 기간은 그대로예요.') && !v.el('riCodeList').textContent.includes('0명'), '끝나는 날 없는 방 · 기억한 사람 0명');
    v = mk({ err: new Error('x') }); await v.open();
    t(v.el('riCodeNow').textContent === '불러오지 못했어요' && !v.el('riCodeRetry').hidden && v.el('riCodeBtn').hidden, '★ 못 읽으면 바꾸기 버튼 없이 [다시 시도]');
    v.st.err = null; v.el('riCodeRetry').onclick(); await settle();
    t(v.el('riCodeNow').textContent === OLD, '  다시 시도');
    v = mk({ changeErr: apiErr('unavailable', 0, '') }); await v.open(); v.el('riCodeBtn').onclick(); v.el('riCodeYes').onclick(); await settle();
    t(v.log.err.join() === 'E-ROOM-19' && !v.el('riCodeConfirm').hidden && !v.el('riCodeYes').disabled, '★ 바꾸기 실패 — 번호 · 확인 창 그대로');
    v = mk({ changeErr: apiErr('request', 409, 'SECRET_CODE_STALE') }); await v.open(); v.el('riCodeBtn').onclick(); v.st.data = ST({ code: NEW, canChange: false }); v.el('riCodeYes').onclick(); await settle();
    t(!v.log.err.length && v.el('riCodeNow').textContent === NEW && v.el('riCodeHint').textContent.startsWith('다른 PC 에서 이미 바꿨어요. '), '★ 다른 PC 에서 이미 바꿈 — 새 코드와 까닭');
    v = mk({ changeErr: apiErr('request', 409, 'SECRET_CODE_TOO_SOON') }); await v.open(); v.el('riCodeBtn').onclick(); v.st.data = ST({ canChange: false }); v.el('riCodeYes').onclick(); await settle();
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
    w.sub().onMsg(line('B', 200)); await settle();
    t(ids(OLD) === '' && ids(NEW) === 'A,B' && w.sub().room === OLD, '★ 옛 코드로 앉아 있는 동안 온 줄도 새 자리에 저장(서버 주소는 그대로)');
    w = mk(); let seen = [];
    w.H.open(NEW, 'general', (l) => { seen = l.map((m) => m.id); }); await settle(); await settle();
    t(seen.join() === 'A,B', '★ 앱을 다시 켜고 새 코드로 들어와도 지난 대화가 이어진다');
    w = mk(); await w.H.moveRoom(NEW, 'SCRT-CC33'); await w.H.moveRoom('SCRT-CC33', 'SCRT-DD44'); await w.H.wipeRoom(NEW); await settle();
    t(ids('SCRT-DD44') === '' && ids('PLAY-AB12') === 'X', '★ 직접 나가면(옛 코드로 지우기) 옮긴 자리도 지운다 · 두 번 바꿔도');
  }catch(e){ t(false, '던짐 — ' + (e && e.message)); }
  return r;
}

/* app.js 의 조립 줄을 그대로 떼어 실행한다 — 주석 뒤에 붙거나 빠지면 바꾼 코드가 화면 · [복사] 에 안 간다.
   방 창은 room-entry 의 진짜 showCode · doCopyRoomCode · dropFilledCode 로 굴린다 */
function grab(src, head){
  const i = src.indexOf(head); if(i < 0) throw new Error('못 찾음 ' + head);
  for(let k = src.indexOf('){', i) + 1, d = 0; k < src.length; k++){ if(src[k] === '{') d++; else if(src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
}
async function judgeWire(app, setup){
  const r = [], t = (ok, msg) => r.push([!!ok, msg]);
  try{
    const lineOf = (head) => { const i = app.indexOf(head); if(i < 0) throw new Error('조립 줄 없음 ' + head); return app.slice(i, app.indexOf('\n', i)); };
    const el = mkDom(), log = { copied: [], moved: [], reset: 0, reload: 0, toast: [] };
    el('fsInviteSecretCode').value = 'AB12';
    const fns = [], panels = [];
    const room = new Function('toast', 'navigator', 'Presence', SRC.entry.match(/^let _shownCode = null;$/m)[0] + '\n' + ['function showCode(code){', 'async function doCopyRoomCode(){', 'function dropFilledCode(old){'].map((h) => grab(SRC.entry, h)).join('\n') + '\nreturn { showCode, doCopyRoomCode, dropFilledCode };')(
      (m) => log.toast.push(m), { clipboard: { writeText: async (c) => { log.copied.push(c); } } }, { roomCode: () => OLD });
    const roomEntryMod = Object.assign({ onRoomChanged: (f) => fns.push(f), isRoomCode: () => true, refreshInviteUI(){ room.showCode(OLD); fns.forEach((f) => f()); } }, room);
    const w = {}; [SRC.mod, SRC.ui, SRC.lobby, SRC.ids].forEach((s) => new Function('window', s)(w));
    const pick = {};
    let now = ANS();
    const env = { ...w, TwSecretRememberUi: { createSecretRememberUi: () => ({ reload(){ log.reload++; } }) }, TwSecretRemember: { createSecretRemember: () => pick }, TwApi: {}, TwDragScroll: {}, TwErrorCodes: { notify(){} }, TwServerFeatures: { on: () => true, noServer: () => ({ get: async () => now, change: async () => (now = ANS({ code: NEW, canChange: false, remembered: 0 })) }) },
      TwRoomState: { isSecretCode, isHost: () => true }, TwRoomRt: { store: { myCode: () => 'me' } },
      window: {}, Presence: { active: () => true, roomCode: () => OLD }, roomLobbyProvider: { mySecretRoom: async () => ({ code: now.code }), reset(){ log.reset++; } }, roomEntryMod,
      roomInfoUi: { onPanel: (f) => panels.push(f), flashSavedOf(){} }, firebaseAPI: { chatHistory: { moveRoom: (a, b) => { log.moved.push(a + '>' + b); } } } };
    new Function(...Object.keys(env), setup || SRC.setup)(...Object.values(env));
    const got = new Function(...Object.keys(env), 'TwSecretRoomSetup', lineOf('const secretRemember = ') + '\nreturn secretRemember;')(...Object.values(env), env.window.TwSecretRoomSetup);
    t(got === pick, '최근 방에 넘길 코드 기억을 돌려준다');
    roomEntryMod.refreshInviteUI(); await settle();
    panels.forEach((f) => f('ri', true)); await settle();
    el('riCodeBtn').onclick(); el('riCodeYes').onclick(); await settle();
    t(el('inviteRoomLbl').textContent === NEW && el('fsInviteRoomLbl').textContent === NEW, '★ 바꾸면 «연결된 방» 두 곳이 새 코드');
    el('riCodeCopy').onclick(); await settle();
    t(log.copied.join() === NEW, '★ [복사] 는 새 코드');
    t(log.reset === 1 && log.reload === 1 && log.moved.join() === OLD + '>' + NEW && el('fsInviteSecretCode').value === '', '  내 시크릿룸 · 기억한 사람 줄 · 대화 저장 · 코드 칸도 맞춘다');
    room.showCode(null); await room.doCopyRoomCode();
    t(log.copied.length === 1 && log.toast.length === 2, '  지금 코드를 모르면 복사하지 않고 알린다');
  }catch(e){ t(false, '던짐 — ' + (e && e.message)); }
  return r;
}

(async () => {
  const JUDGE = { mod: judgeMod, ui: judgeUi, hist: judgeHist, app: judgeWire, setup: (src) => judgeWire(SRC.app, src) };
  for(const [k, title] of [['mod', '── 1 · 2. 통신 · 보이는 코드'], ['ui', '── 3. [방 설정] 줄'], ['hist', '── 4. 이 PC 대화 저장'], ['app', '── 5. app.js 조립 줄']]){
    say(title);
    for(const [ok, msg] of await JUDGE[k](SRC[k])) chk(ok, msg);
  }
  say('── 6. mutation test');
  for(const [k, name, a, b] of [
    ['mod', '거절돼도 번호를 안 버림', "if(e && e.kind === 'request') requestIds.settle(key); throw e;", 'throw e;'],
    ['mod', '답을 못 받아도 번호를 버림', "if(e && e.kind === 'request') requestIds", 'requestIds'],
    ['mod', '코드가 같을 때만 내 방', 's.code === room || (enabled() && isHost())', 's.code === room'],
    ['mod', '손님도 내 방으로 봄', '(enabled() && isHost())', 'enabled()'],
    ['mod', '손님에게도 새 코드', '|| !isHost()) return room', ') return room'],
    ['mod', '읽어서 안 새 코드를 안 맞춤', 'if(before === changes) note(room, s.code);\n    return s;\n  }\n\n  /** 새 코드로', 'return s;\n  }\n\n  /** 새 코드로'],
    ['mod', '늦은 옛 답으로 되돌림', 'if(before === changes) note', 'note'],
    ['mod', '같은 코드를 새 코드로 받음', 'if(s.code === from) throw', 'if(false) throw'],
    ['mod', '방을 옮겨도 늦은 코드를 그림', 'roomCode() === room && code !== room', 'code !== room'],
    ['mod', '날짜가 없어도 받음', 'if(nextAt === null || ', 'if('],
    ['ui', '두 번 눌러 두 번 보냄', 'if(!st.ask || st.busy) return;', 'if(!st.ask) return;'],
    ['ui', '못 바꿀 때도 누를 수 있음', '!d || !d.canChange || st.ask', '!d || st.ask'],
    ['ui', '실패를 알리지 않음', "if(!known) notifyError('E-ROOM-19', e);", ''],
    ['ui', '이미 바뀐 것을 실패로 알림', "e.code === codes.STALE || e.code === codes.TOO_SOON", 'e.code === codes.TOO_SOON'],
    ['ui', '바꾸는 중 다시 읽음', '    await changing;\n', ''],
    ['ui', '꺼져 있어도 줄이 나옴', 'if(!enabled()) return;', ''],
    ['ui', '끝나는 날 없는 방에도 후원 안내', "(s.expiresAt === null ? '' : TEXT.want)", 'TEXT.want'],
    ['setup', '보이는 코드 고치기가 주석 뒤로 감', '  roomEntry.onRoomChanged(', '  // roomEntry.onRoomChanged('],
    ['setup', '바뀐 뒤 방 창을 다시 안 그림', '    roomEntry.refreshInviteUI();\n', ''],
    ['setup', '코드 입력칸의 옛 코드를 안 비움', '    roomEntry.dropFilledCode(from);\n', ''],
    ['app', '대화 저장을 안 옮김', 'firebaseAPI.chatHistory.moveRoom(from, to);', ''],
    ['hist', '옛 코드 자리에 계속 씀', 'movedRooms.delete(to); movedRooms.set(from, to);', ''],
    ['hist', '저장을 옮기지 않음', 'mine(st => st.moveRoom(from, to), null)', 'Promise.resolve(null)'],
    ['hist', '한 번만 따라감', 'while(movedRooms.has(r))', 'if(movedRooms.has(r))'],
  ]){
    const m = SRC[k].replace(a, b);
    chk(m !== SRC[k] && (await JUDGE[k](m)).some(([ok]) => !ok), name + ' → 빨강' + (m === SRC[k] ? ' (바꿀 글을 못 찾음)' : ''));
  }
  say('');
  say((fail ? '✗' : '✓') + ' 통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
})();
