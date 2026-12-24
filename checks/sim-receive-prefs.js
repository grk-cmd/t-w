/*
 * 🙅 방 초대 · 친구 요청 안 받기(B-1129-7) 검사 — room/receive-prefs.js(API endpoint · 답 모양 · 지금 값) · room/receive-prefs-ui.js(⚙ 설정 › 방 연결 «받기» 묶음)를 그대로 불러 돌린다.
 * 1. 답 모양(prefsOf — 틀린 모양 · 틀린 줄은 통째로 못 불러옴 · 순서)
 * 2. API endpoint(가짜 api) — 불러오기(idle → loading → ready · 실패는 failed · 겹쳐 부르면 한 번) · 켬 / 끔 · 막기 · 다시 받기 · 코드 모양 · 계정 바뀜(gen)
 * 3. 화면(가짜 DOM) — 기능이 꺼지면 숨김 · 불러오지 않음 · 불러오는 중 · 못 읽음 + 다시 시도 · 켬 / 끔 저장 · 실패 되돌림(E-ROOM-17) · 목록 · 다시 받기 · 이름은 씻어서
 * 4. mutation test
 */
'use strict';
const fs = require('fs');
const path = require('path');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const need = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ say('  ? 원본 못 찾음 — ' + f); process.exit(2); } };
const SRC = { mod: need('receive-prefs.js'), ui: need('receive-prefs-ui.js'), store: need('account-store.js'), safe: need('safe-html.js'), person: need('person-name.js'), html: need('desk-companion-prototype.html'), app: need('app.js') };
const classic = (src, name) => { const w = {}; new Function('window', 'module', src)(w, undefined); return w[name]; };
const SAFE = classic(SRC.safe, 'TwSafeHtml');
const PERSON = classic(SRC.person, 'TwPersonName');
const validCode = classic(SRC.store, 'TwAccountStore').validCode;
const settle = async () => { for(let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
const warns = [];
console.warn = (...a) => warns.push(a.map(String).join(' '));
let stray = 0;
process.on('unhandledRejection', () => { stray++; });

const ME = { a: 'uaaaaaaaa1', b: 'ubbbbbbbb2', c: 'ucccccccc3' };
const ans = (o) => Object.assign({ roomInvites: true, friendRequests: true, blockedInviters: [] }, o || {});

/* 가짜 api — 부른 것을 적고, endpoint 마다 정한 답(함수면 불러서 · Error 면 던짐) */
function mkApi(answers){
  const calls = [];
  const go = (method) => (p, body, opts) => {
    if(method === 'GET'){ opts = body; body = undefined; }
    calls.push({ method, path: p, body, opts });
    const a = answers[method + ' ' + p];
    if(a === undefined) return Promise.reject(new Error('정하지 않은 endpoint ' + method + ' ' + p));
    try{ const v = (typeof a === 'function') ? a(body) : a; return (v instanceof Error) ? Promise.reject(v) : Promise.resolve(v); }
    catch(e){ return Promise.reject(e); }
  };
  return { api: { get: go('GET'), patch: go('PATCH'), post: go('POST') }, calls };
}

function load(src){ return classic(src || SRC.mod, 'TwReceivePrefs'); }
function mkPrefs(answers, src){
  const A = mkApi(answers);
  const M = load(src);
  return { M, A, p: M.createReceivePrefs({ api: A.api, isUserCode: validCode }) };
}

(async () => {
const sec = async (t, fn) => { say(t); try{ await fn(); }catch(e){ chk(false, '예외 — ' + (e && e.stack || e).toString().split('\n').slice(0, 2).join(' / ')); } };

await sec('── 1. 답 모양', () => {
  const M = load();
  const row = (code, name, at) => ({ userCode: code, name, at });
  const ok = M.prefsOf(ans({ roomInvites: false, blockedInviters: [
    row(ME.a, '가', '2026-12-01T00:00:00Z'), row(ME.b, 'x'.repeat(60), '2026-12-03T00:00:00Z'), row(ME.c, null, '2026-12-02T00:00:00Z'),
  ] }));
  chk(ok && ok.roomInvites === false && ok.friendRequests === true, '켬 / 끔은 서버 값 그대로');
  chk(ok.blocked.map((b) => b.userCode).join() === [ME.b, ME.c, ME.a].join(), '목록 — 최근 먼저');
  chk(ok.blocked[0].name.length === 60 && ok.blocked[1].name === '', '이름은 자르지 않는다(화면이 말줄임) · null 은 이름 없음(빈 글자)');
  const good = row(ME.a, '가', '2026-12-01T00:00:00Z');
  for(const [rows, why] of [[[good, row(ME.a, '겹침', '2026-12-05T00:00:00Z')], '같은 사람 두 번'], [[good, row('', '빈 코드', '2026-12-01T00:00:00Z')], '빈 코드'],
    [[good, null], '빈 줄'], [[{ name: '코드 없음', at: '2026-12-01T00:00:00Z' }], '코드 없음'], [[row(ME.c, '가', 'not a date')], '시각 못 읽음'],
    [[row(ME.c, '가')], '시각 없음'], [[row(ME.c, 7, '2026-12-01T00:00:00Z')], '이름이 숫자'], [[row(ME.c, undefined, '2026-12-01T00:00:00Z')], '이름 칸 없음']]){
    chk(M.prefsOf(ans({ blockedInviters: rows })) === null, '★ 줄 하나라도 틀리면 통째로 null(고쳐 읽지 않음) — ' + why);
  }
  for(const [bad, why] of [[null, 'null'], [{}, '빈 것'], [ans({ roomInvites: 'true' }), '켬이 글자'], [ans({ friendRequests: undefined }), '친구 요청 칸 없음'], [ans({ blockedInviters: null }), '목록 없음'], [ans({ blockedInviters: {} }), '목록이 배열 아님']]){
    chk(M.prefsOf(bad) === null, '모양이 다르면 null — ' + why);
  }
  chk(M.prefsOf(ans()).blocked.length === 0, '빈 목록은 빈 목록(«없음» — 실패와 다름)');
});

await sec('── 2. API endpoint', async () => {
  {
    let release;
    const { p, A } = mkPrefs({ ['GET ' + '/v2/me/receive-prefs']: () => new Promise((r) => { release = r; }) });
    chk(p.state().load === 'idle' && p.state().prefs === null, '처음은 idle · 값 모름(null)');
    const seen = []; p.onChange((s) => seen.push(s.load));
    const one = p.load(); const two = p.load();
    chk(p.state().load === 'loading' && A.calls.length === 1, '불러오는 중에 또 불러도 요청은 하나');
    release(ans({ friendRequests: false }));
    await one; await two;
    chk(p.state().load === 'ready' && p.state().prefs.friendRequests === false && seen.join() === 'loading,ready', 'idle → loading → ready · 바뀔 때마다 알린다');
    chk(A.calls[0].opts.auth === true && A.calls[0].opts.timeoutMs === 5000, '로그인 통로 · 5초');
    await p.load();
    chk(A.calls.length === 1, '이미 받았으면 다시 묻지 않는다');
  }
  {
    const { p } = mkPrefs({ 'GET /v2/me/receive-prefs': new Error('down') });
    await p.load();
    chk(p.state().load === 'failed' && p.state().prefs === null, '못 받으면 failed · 켬 / 끔을 지어내지 않는다');
    const { p: q } = mkPrefs({ 'GET /v2/me/receive-prefs': { roomInvites: 1 } });
    await q.load();
    chk(q.state().load === 'failed', '모양이 틀린 답도 failed');
  }
  {
    const { p, A } = mkPrefs({
      'GET /v2/me/receive-prefs': ans(),
      'PATCH /v2/me/receive-prefs': (b) => ans(b),
      'POST /v2/me/receive-prefs/blocked-inviters': ans({ blockedInviters: [{ userCode: ME.a, name: '가', at: '2026-12-01T00:00:00Z' }] }),
      'POST /v2/me/receive-prefs/blocked-inviters/remove': ans(),
    });
    await p.load();
    const r = await p.setPrefs({ roomInvites: false });
    chk(A.calls[1].method === 'PATCH' && JSON.stringify(A.calls[1].body) === '{"roomInvites":false}' && r.roomInvites === false && p.state().prefs.roomInvites === false, '켬 / 끔 — 바꾼 칸만 보내고 서버 답으로 바꾼다');
    let threw = 0;
    for(const bad of [{}, { roomInvites: 'no' }, { other: true }, null]){ try{ await p.setPrefs(bad); }catch(_){ threw++; } }
    chk(threw === 4 && A.calls.length === 2, '바꿀 칸이 없거나 참 / 거짓이 아니면 요청 없이 던진다');
    await p.block(ME.a);
    chk(A.calls[2].path === '/v2/me/receive-prefs/blocked-inviters' && JSON.stringify(A.calls[2].body) === JSON.stringify({ userCode: ME.a }) && A.calls[2].opts.auth === true && p.state().prefs.blocked.length === 1, '★ 막기 — POST · 상대 코드는 주소가 아니라 본문에 · 목록이 서버 답으로');
    await p.unblock(ME.a);
    chk(A.calls[3].path === '/v2/me/receive-prefs/blocked-inviters/remove' && JSON.stringify(A.calls[3].body) === JSON.stringify({ userCode: ME.a }) && p.state().prefs.blocked.length === 0, '★ 다시 받기 — POST …/remove · 코드는 본문에');
    threw = 0;
    for(const bad of ['', 'u1', '../x', 'ROOM1', null, ME.a + '/x']){ try{ await p.block(bad); }catch(_){ threw++; } }
    chk(threw === 6 && A.calls.length === 4, '친구 코드 모양이 아니면 요청 없이 던진다');
  }
  {
    const { p } = mkPrefs({ 'PATCH /v2/me/receive-prefs': new Error('x'), 'GET /v2/me/receive-prefs': ans() });
    await p.load();
    let threw = false; try{ await p.setPrefs({ friendRequests: false }); }catch(_){ threw = true; }
    chk(threw && p.state().prefs.friendRequests === true, '쓰기가 실패하면 던지고 지금 값은 그대로');
    const { p: q } = mkPrefs({ 'PATCH /v2/me/receive-prefs': { nope: 1 }, 'GET /v2/me/receive-prefs': ans() });
    await q.load();
    threw = false; try{ await q.setPrefs({ friendRequests: false }); }catch(_){ threw = true; }
    chk(threw && q.state().prefs.friendRequests === true, '쓰기 답 모양이 틀려도 던지고 그대로');
  }
  {
    let release;
    const { p } = mkPrefs({ 'GET /v2/me/receive-prefs': () => new Promise((r) => { release = r; }) });
    const pend = p.load();
    p.reset();
    release(ans({ roomInvites: false }));
    await pend;
    chk(p.state().load === 'idle' && p.state().prefs === null, '★ 계정이 바뀐 뒤 늦게 온 앞 계정 답은 버린다(gen)');
    const { p: q } = mkPrefs({ 'GET /v2/me/receive-prefs': ans({ roomInvites: false }) });
    await q.load(); q.reset();
    chk(q.state().load === 'idle' && q.state().prefs === null, 'reset — 앞 계정 값을 버리고 idle');
  }
  {
    let release, fail;
    const { p } = mkPrefs({ 'GET /v2/me/receive-prefs': () => new Promise((r, j) => { release = r; fail = j; }),
      'POST /v2/me/receive-prefs/blocked-inviters': ans({ blockedInviters: [{ userCode: ME.a, name: '가', at: '2026-12-01T00:00:00Z' }] }) });
    const pend = p.load(true);
    await p.block(ME.a);
    release(ans());
    await pend;
    chk(p.state().load === 'ready' && p.state().prefs.blocked.length === 1, '★ 불러오는 사이 막기가 먼저 끝남 — 늦게 온 옛 답이 덮지 않는다(wseq)');
    const pend2 = p.load(true);
    await p.block(ME.a);
    fail(new Error('늦은 실패'));
    await pend2; await settle();
    chk(p.state().load === 'ready' && p.state().prefs.blocked.length === 1, '  늦게 온 불러오기 실패도 방금 쓴 값을 «못 불러옴» 으로 바꾸지 않는다');
    const pend3 = p.load(true); release(ans()); await pend3;
    chk(p.state().prefs.blocked.length === 0, '  쓰기가 없던 불러오기는 그대로 받는다');
  }
});

/* 가짜 DOM — 이 묶음이 쓰는 칸만. innerHTML 은 글자로 들고, 누르기는 data-recv 를 흉내 낸다 */
function mkDom(){
  const els = {};
  const mk = (id) => {
    const L = {};
    const e = { id, hidden: false, checked: false, disabled: false, _text: '', _html: '', attrs: {},
      get textContent(){ return this._text; }, set textContent(v){ this._text = String(v); this._html = ''; },
      get innerHTML(){ return this._html; }, set innerHTML(v){ this._html = String(v); this._text = ''; },
      setAttribute(k, v){ this.attrs[k] = String(v); },
      addEventListener(t, fn){ (L[t] = L[t] || []).push(fn); },
      fire(t, ev){ return Promise.all((L[t] || []).map((fn) => fn(ev || {}))); } };
    return e;
  };
  for(const id of ['fsRecvBox', 'fsRecvState', 'fsRecvBody', 'fsRecvInvite', 'fsRecvFriend', 'fsRecvInviteLbl', 'fsRecvFriendLbl', 'fsRecvListBtn', 'fsRecvList']) els[id] = mk(id);
  els.fsRecvBox.hidden = true; els.fsRecvBody.hidden = true; els.fsRecvList.hidden = true;
  return { els, document: { getElementById: (id) => els[id] || null } };
}
/* 묶음 안 버튼 누르기 — data-recv(="retry" | "unblock") · data-code */
const clickData = (dom, recv, code) => dom.els.fsRecvBox.fire('click', { target: { closest: () => ({ dataset: Object.assign({ recv }, code ? { code } : {}) }) } });

function mkUi(answers, opt){
  opt = opt || {};
  const { p, A } = mkPrefs(answers);
  const dom = mkDom();
  const env = { on: opt.on !== false, tabFns: [], toasts: [], errs: [] };
  const UI = classic(opt.ui || SRC.ui, 'TwReceivePrefsUi');
  const ui = UI.createReceivePrefsUi({ document: dom.document, prefs: p, enabled: () => env.on, onTabShown: (fn) => env.tabFns.push(fn), safeHtml: SAFE, personName: PERSON,
    toast: (m) => env.toasts.push(m), notifyError: (c) => env.errs.push(c) });
  env.tab = async (k) => { env.tabFns.forEach((fn) => fn(k)); await settle(); };
  return { p, A, dom, env, ui, els: dom.els };
}

await sec('── 3. 화면', async () => {
  {
    const t = mkUi({ 'GET /v2/me/receive-prefs': ans() }, { on: false });
    await t.env.tab('room');
    chk(t.els.fsRecvBox.hidden === true && t.A.calls.length === 0, '기능이 꺼져 있으면(receivePrefs) 묶음을 숨기고 불러오지 않는다 — 지금 화면 그대로');
  }
  {
    let release;
    const t = mkUi({ 'GET /v2/me/receive-prefs': () => new Promise((r) => { release = r; }) });
    chk(t.els.fsRecvInviteLbl.textContent === '🙋 방 초대 받기' && t.els.fsRecvFriendLbl.textContent === '👥 친구 요청 받기', '칸 이름');
    await t.env.tab('char');
    chk(t.A.calls.length === 0, '다른 탭에서는 불러오지 않는다');
    t.env.tabFns.forEach((fn) => fn('room'));
    chk(t.els.fsRecvBox.hidden === false && t.els.fsRecvBody.hidden === true && t.els.fsRecvState.textContent === '불러오는 중…', '방 연결 탭 — 받기 전엔 «불러오는 중» · 켬 / 끔을 그리지 않는다');
    release(ans({ friendRequests: false, blockedInviters: [{ userCode: ME.a, name: '<b>가</b>', at: '2026-12-01T00:00:00Z' }] }));
    await settle();
    chk(t.els.fsRecvBody.hidden === false && t.els.fsRecvState.hidden === true && t.els.fsRecvInvite.checked === true && t.els.fsRecvFriend.checked === false, '받으면 서버 값으로 켬 / 끔');
    chk(t.els.fsRecvListBtn.textContent === '안 받는 사람 1명' && t.els.fsRecvList.hidden === true, '목록 단추 — 사람 수 · 처음엔 접힘');
    await t.els.fsRecvListBtn.fire('click');
    chk(t.els.fsRecvList.hidden === false && t.els.fsRecvList.innerHTML.includes('&lt;b&gt;가&lt;/b&gt;') && !t.els.fsRecvList.innerHTML.includes('<b>가'), '목록을 펴면 이름은 씻어서 그린다');
    chk(t.els.fsRecvList.innerHTML.includes('data-code="' + ME.a + '"') && t.els.fsRecvListBtn.attrs['aria-expanded'] === 'true', '다시 받기 단추에 그 사람 코드');
  }
  {
    const t = mkUi({ 'GET /v2/me/receive-prefs': new Error('down') });
    await t.env.tab('room');
    chk(t.els.fsRecvBody.hidden === true && t.els.fsRecvState.innerHTML.includes('불러오지 못했어요') && t.els.fsRecvState.innerHTML.includes('data-recv="retry"'), '못 받으면 «불러오지 못했어요 [다시 시도]» — 켬 / 끔을 지어내지 않는다');
    chk(t.env.errs.length === 0, '  불러오기 실패는 오류 번호 없이 묶음 안에(탭을 열 때마다 뜨지 않게)');
  }
  {
    let n = 0;
    const t = mkUi({ 'GET /v2/me/receive-prefs': () => (++n === 1 ? new Error('down') : ans()) });
    await t.env.tab('room');
    await clickData(t.dom, 'retry'); await settle();
    chk(n === 2 && t.els.fsRecvBody.hidden === false, '[다시 시도] — 다시 묻고 받으면 그린다');
  }
  {
    let patchFail = true;
    const t = mkUi({ 'GET /v2/me/receive-prefs': ans(), 'PATCH /v2/me/receive-prefs': (b) => (patchFail ? new Error('x') : ans(b)),
      'POST /v2/me/receive-prefs/blocked-inviters/remove': ans() });
    await t.env.tab('room');
    t.els.fsRecvInvite.checked = false;
    const w = t.els.fsRecvInvite.fire('change');
    chk(t.els.fsRecvInvite.disabled === true && t.els.fsRecvFriend.disabled === true && t.els.fsRecvInvite.checked === false, '저장하는 동안 두 칸을 잠근다 · 누른 값(끔)은 그대로 보인다');
    await w; await settle();
    chk(t.env.errs.join() === 'E-ROOM-17' && t.els.fsRecvInvite.checked === true && t.els.fsRecvInvite.disabled === false, '실패면 E-ROOM-17 · 칸은 서버 값(켬)으로 되돌린다');
    patchFail = false;
    t.els.fsRecvFriend.checked = false;
    await t.els.fsRecvFriend.fire('change'); await settle();
    const last = t.A.calls[t.A.calls.length - 1];
    chk(last.method === 'PATCH' && JSON.stringify(last.body) === '{"friendRequests":false}' && t.els.fsRecvFriend.checked === false, '성공이면 그 칸만 보내고 서버 값으로');
  }
  {
    const t = mkUi({ 'GET /v2/me/receive-prefs': ans({ blockedInviters: [{ userCode: ME.b, name: '나', at: '2026-12-02T00:00:00Z' }] }),
      'POST /v2/me/receive-prefs/blocked-inviters/remove': ans() });
    await t.env.tab('room');
    await t.els.fsRecvListBtn.fire('click');
    await clickData(t.dom, 'unblock', ME.b); await settle();
    chk(t.env.toasts.join() === '나 님의 초대를 다시 받아요' && t.els.fsRecvListBtn.textContent === '안 받는 사람 0명' && t.els.fsRecvList.innerHTML.includes('없어요'), '다시 받기 — 안내 · 목록이 서버 답으로 · 빈 목록은 «없어요»');
    const nn = mkUi({ 'GET /v2/me/receive-prefs': ans({ blockedInviters: [{ userCode: ME.b, name: '  ', at: '2026-12-01T00:00:00Z' }] }), 'POST /v2/me/receive-prefs/blocked-inviters/remove': ans() });
    await nn.env.tab('room'); await nn.els.fsRecvListBtn.fire('click');
    const shownEmpty = PERSON.shown('');
    chk(nn.els.fsRecvList.innerHTML.includes(SAFE.text(shownEmpty)), '빈 이름 — 이름 표시 한 곳(person-name.js)의 글로');
    await clickData(nn.dom, 'unblock', ME.b); await settle();
    chk(nn.env.toasts.join() === shownEmpty + ' 님의 초대를 다시 받아요', '빈 이름 다시 받기 안내도 같은 글로');
    const u = mkUi({ 'GET /v2/me/receive-prefs': ans({ blockedInviters: [{ userCode: ME.b, name: '나', at: '2026-12-01T00:00:00Z' }] }), 'POST /v2/me/receive-prefs/blocked-inviters/remove': new Error('x') });
    await u.env.tab('room');
    await clickData(u.dom, 'unblock', ME.b); await settle();
    chk(u.env.errs.join() === 'E-ROOM-17' && u.env.toasts.length === 0 && u.p.state().prefs.blocked.length === 1, '다시 받기 실패 — E-ROOM-17 · 목록 그대로');
  }
});

await sec('── 4. mutation test', async () => {
  const mods = [
    ["    if(g !== gen) return p;\n", "", async (M) => {
      let release; const A = mkApi({ 'GET /v2/me/receive-prefs': () => new Promise((r) => { release = r; }) });
      const p = M.createReceivePrefs({ api: A.api, isUserCode: validCode }); const pend = p.load(); p.reset(); release(ans()); await pend;
      return p.state().load === 'idle'; }, '계정 바뀜(gen)을 안 보면 앞 계정 값이 남아 빨강'],
    ["catch(e){ if(g === gen && w === wseq) set({ load: 'failed', prefs: null });", "catch(e){ if(g === gen) set({ load: 'ready', prefs: { roomInvites: true, friendRequests: true, blocked: [] } });", async (M) => {
      const A = mkApi({ 'GET /v2/me/receive-prefs': new Error('x') }); const p = M.createReceivePrefs({ api: A.api, isUserCode: validCode }); await p.load();
      return p.state().load === 'failed'; }, '실패를 «켬 · 빈 목록» 으로 바꾸면 빨강'],
    ["    else if(w !== wseq) return p;   // 불러오는 사이 쓰기가 먼저 끝남 — 지금 값이 더 새것\n", '', async (M) => {
      let release; const A = mkApi({ 'GET /v2/me/receive-prefs': () => new Promise((r) => { release = r; }), 'POST /v2/me/receive-prefs/blocked-inviters': ans({ blockedInviters: [{ userCode: ME.a, name: '가', at: '2026-12-01T00:00:00Z' }] }) });
      const p = M.createReceivePrefs({ api: A.api, isUserCode: validCode }); const pend = p.load(); await p.block(ME.a); release(ans()); await pend;
      return p.state().prefs.blocked.length === 1; }, '쓰기 차례를 안 보면 늦은 옛 답이 막은 사람을 지워 빨강'],
    ["    if(blocked.some((x) => x.userCode === b.userCode)) return null;\n", '', async (M) => {
      return M.prefsOf(ans({ blockedInviters: [{ userCode: ME.a, name: '', at: '2026-12-01T00:00:00Z' }, { userCode: ME.a, name: '', at: '2026-12-01T00:00:00Z' }] })) === null; }, '같은 사람 두 번을 받아들이면 빨강'],
    ["    if(!isUserCode(code)) throw new Error('receive-prefs: 친구 코드가 아니에요');\n", '', async (M) => {
      const A = mkApi({}); const p = M.createReceivePrefs({ api: A.api, isUserCode: validCode }); try{ await p.block('../x'); }catch(_){}
      return A.calls.length === 0; }, '코드 모양을 안 보면 이상한 코드로 요청이 나가 빨강'],
    ["await api.post(UNBLOCK_PATH, body, opts)", "await api.post(BLOCK_PATH, body, opts)", async (M) => {
      const A = mkApi({ 'POST /v2/me/receive-prefs/blocked-inviters': ans(), 'POST /v2/me/receive-prefs/blocked-inviters/remove': ans() });
      await M.createReceivePrefs({ api: A.api, isUserCode: validCode }).unblock(ME.a);
      return A.calls[0].path.endsWith('/remove'); }, '다시 받기가 막기 주소로 나가면 빨강'],
  ];
  for(const [from, to, run, why] of mods){
    if(!SRC.mod.includes(from)){ chk(false, '  mutation 자리를 못 찾음 — ' + why); continue; }
    const M = load(SRC.mod.replace(from, to));
    chk(!(await run(M)) && (await run(load())), '  mutation test: ' + why);
  }
  const uiMods = [
    ["    box.hidden = !on;\n    if(!on) return;", "    box.hidden = false;", async (ui) => {
      const t = mkUi({ 'GET /v2/me/receive-prefs': ans() }, { on: false, ui }); await t.env.tab('room'); return t.els.fsRecvBox.hidden === true; }, '기능이 꺼져도 묶음을 보이면 빨강'],
    ["    catch(e){ notifyError('E-ROOM-17', e); return false; }", "    catch(e){ return false; }", async (ui) => {
      const t = mkUi({ 'GET /v2/me/receive-prefs': ans(), 'PATCH /v2/me/receive-prefs': new Error('x') }, { ui }); await t.env.tab('room');
      await t.els.fsRecvInvite.fire('change'); await settle(); return t.env.errs.join() === 'E-ROOM-17'; }, '쓰기 실패를 조용히 넘기면 빨강'],
    ["    if(!busy){   // 저장하는 동안은", "    if(true){   // 저장하는 동안은", async (ui) => {
      let release; const t = mkUi({ 'GET /v2/me/receive-prefs': ans(), 'PATCH /v2/me/receive-prefs': () => new Promise((r) => { release = r; }) }, { ui }); await t.env.tab('room');
      t.els.fsRecvInvite.checked = false; const w = t.els.fsRecvInvite.fire('change'); const shown = t.els.fsRecvInvite.checked;
      release(ans({ roomInvites: false })); await w; await settle(); return shown === false; }, '저장 중 옛 값으로 덮으면 «눌렀는데 안 바뀜» 으로 보여 빨강'],
    ["safeHtml.text(personName.shown(b.name))", "personName.shown(b.name)", async (ui) => {
      const t = mkUi({ 'GET /v2/me/receive-prefs': ans({ blockedInviters: [{ userCode: ME.a, name: '<i>', at: '2026-12-01T00:00:00Z' }] }) }, { ui }); await t.env.tab('room');
      await t.els.fsRecvListBtn.fire('click'); return !t.els.fsRecvList.innerHTML.includes('<i>'); }, '이름을 안 씻으면 빨강'],
  ];
  for(const [from, to, run, why] of uiMods){
    if(!SRC.ui.includes(from)){ chk(false, '  mutation 자리를 못 찾음 — ' + why); continue; }
    chk(!(await run(SRC.ui.replace(from, to))) && (await run(SRC.ui)), '  mutation test: ' + why);
  }
});

await sec('── 5. 배선', () => {
  const order = ['parts/room/receive-prefs.js', 'parts/room/receive-prefs-ui.js', 'parts/room/room-invite-ui.js', 'parts/app.js'].map((f) => SRC.html.indexOf('src="' + f + '"'));
  chk(order.every((i) => i > 0) && order.every((v, i) => !i || order[i - 1] < v), 'html — receive-prefs.js → receive-prefs-ui.js → room-invite-ui.js → app.js 차례');
  chk(['fsRecvBox', 'fsRecvState', 'fsRecvBody', 'fsRecvInvite', 'fsRecvFriend', 'fsRecvInviteLbl', 'fsRecvFriendLbl', 'fsRecvListBtn', 'fsRecvList'].every((id) => SRC.html.includes('id="' + id + '"')), 'html — 묶음 칸이 다 있다');
  const tab = SRC.html.slice(SRC.html.indexOf('id="fsTabMulti"'), SRC.html.indexOf('id="fsTabInfo"'));
  chk(tab.includes('id="fsRecvBox"') && /<div id="fsRecvBox"[^>]*\bhidden\b/.test(tab), '묶음은 ⚙ 설정 › 방 연결 탭 안 · 처음엔 숨김');
  chk(/personName: TwPersonName/.test(SRC.app) && /session\.onReset\(\(\)=>receivePrefs\.reset\(\)\)/.test(SRC.app) && /blockInviter: \(code\)=>receivePrefs\.block\(code\)/.test(SRC.app) && /enabled: \(\)=>TwServerFeatures\.on\('receivePrefs'\)/.test(SRC.app),
    'app.js — 계정이 바뀌면 reset · 초대 팝업의 막기 · 서버 기능 표');
});

chk(stray === 0, '처리 안 된 비동기 실패 없음');
say(fail ? ('✗ ' + fail + '건 어긋남 · 통과 ' + pass) : ('✅ 전부 통과 ' + pass));
console.log(pass + ' · ' + fail);
process.exit(fail ? 1 : 0);
})();
