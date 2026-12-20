/* sim-web-login.js — 🌐 웹에서 로그인 · 웹 로그인 기기(account/web-login-api.js · web-login.js) 검사
   ・1절: provider — 진짜 API 통로(api-client.js) · 가짜 fetch. 티켓 POST(토큰) · 답에 ticket 이 없으면 SHAPE · 목록 GET 모양 맞추기(시각 ms · 틀린 줄만 뺌 · 목록 칸이 없으면 SHAPE)
          · 하나 끊기 DELETE /v2/me/web-sessions/{id}(id 는 encode) · 이미 없음 → 'gone' · 그 밖은 던짐 · 모두 끊기 DELETE /v2/me/web-sessions
   ・2절: 주소 — 티켓은 # 뒤(쿼리 아님) · 우리 홈페이지 · 빈 티켓은 null
   ・3절: 화면 — [웹에서 로그인] → 기본 브라우저로 주소 · 누르는 동안 버튼 잠김 · 실패면 E-ACC-11 · 브라우저 안 엶
          · 목록 불러오는 중 · 빈 목록 문구 · 못 불러옴(E-ACC-12 · [다시 시도] · 빈 목록 문구 아님) · 다시 시도로 회복
          · 줄(기기 이름 textContent · 마지막 사용) · [로그아웃] 하나 → 줄 빠짐 · 실패면 E-ACC-13 · 줄 그대로 · 'gone' 은 번호 없이 빠짐 · [모두 로그아웃]
          · 늦게 온 앞 요청 답은 버린다 · 로그인이 없으면 버튼 줄 · 기기 구획을 숨기고 묻지 않는다(E-ACC-12 없음)
   ・4절: mutation test */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0, quiet = false, qfail = 0;
const say = (s) => { if(!quiet) console.log(s); };
const chk = (ok, msg) => { if(quiet){ if(!ok) qfail++; return; } ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const pick = (names) => names.map(read).find((v) => v != null);
const at = (f, dir) => [f, 'parts/' + dir + '/' + f, 'app/parts/' + dir + '/' + f, '../apps/desktop/app/parts/' + dir + '/' + f];
const SRC0 = {
  API: pick(at('web-login-api.js', 'account')),
  UI: pick(at('web-login.js', 'account')),
  AC: pick(at('api-client.js', 'shared')),
};
for(const k of Object.keys(SRC0)) if(!SRC0[k]){ console.log('  ? 원본 못 찾음 — ' + k); process.exit(2); }
const load = (src) => { const m = { exports: {} }; new Function('module', 'window', src)(m, undefined); return m.exports; };

const TOKEN = 'h.' + Buffer.from(JSON.stringify({ sub: 'auth1' })).toString('base64') + '.s';
const ok = (data) => ({ status: 200, body: { success: true, data } });
const err = (status, code) => ({ status, body: { success: false, code, message: '서버 문구' } });
const threw = async (p) => { try{ await p; return null; }catch(e){ return e; } };
const settle = () => new Promise((r) => setTimeout(r, 0));
const S1 = { id: 'ws_a1', deviceLabel: 'Windows · 크롬', createdAt: '2026-12-20T01:00:00Z', lastUsedAt: '2026-12-21T05:07:00Z', expiresAt: '2027-01-20T01:00:00Z' };
const S2 = { id: 'ws/b 2', deviceLabel: '<b>맥</b>', createdAt: '2026-12-19T01:00:00Z', lastUsedAt: '2026-12-19T02:00:00Z', expiresAt: '2027-01-19T01:00:00Z' };

function mkProvider(S, answer){
  const AC = load(S.AC), A = load(S.API);
  const sent = [];
  const fetch = async (url, init) => {
    const path = url.replace('https://api.test', '');
    const rec = { path, method: init.method, auth: init.headers.Authorization || null, body: init.body === undefined ? undefined : JSON.parse(init.body) };
    sent.push(rec);
    const a = answer(rec) || { status: 404, body: { success: false, code: 'NOT_FOUND' } };
    return { status: a.status, ok: a.status >= 200 && a.status < 300, headers: { get: () => null }, json: async () => a.body };
  };
  const authed = AC.createApiClient({ baseUrl: 'https://api.test', fetch, backoffMs: 0, getToken: async () => TOKEN, deviceId: () => 'dev-0001' });
  return { A, api: A.createWebLoginApi({ authed }), sent };
}

/* 가짜 DOM — 쓰는 것만 */
function mkEl(tag){
  const e = { tag, children: [], style: {}, disabled: false, className: '', type: '', handlers: {},
    _text: '',
    get textContent(){ return this._text + this.children.map((c) => c.textContent).join(''); },
    set textContent(v){ this._text = String(v); this.children = []; },
    appendChild(c){ this.children.push(c); return c; },
    addEventListener(n, f){ (this.handlers[n] = this.handlers[n] || []).push(f); },
    click(){ (this.handlers.click || []).forEach((f) => f()); },
  };
  return e;
}
function mkUi(S, api, opt){
  const W = load(S.UI);
  const ids = ['miWebLogin', 'miWebLoginRow', 'acctWebSessions', 'acctWebList', 'acctWebMsg', 'acctWebRetry', 'acctWebAll'];
  const els = {}; for(const id of ids) els[id] = mkEl('div');
  const opened = [], errs = [];
  const ui = W.createWebLogin({
    api, loginUrlOf: (opt && opt.loginUrlOf) || load(S.API).loginUrlOf,
    openUrl: (u) => opened.push(u), el: (id) => els[id] || null, make: (t) => mkEl(t),
    notifyError: (code, e) => errs.push(code),
    signedIn: () => !(opt && opt.signedOut && opt.signedOut()),
  });
  const rows = () => els.acctWebList.children;
  const shown = (id) => els[id].style.display !== 'none';
  return { W, ui, els, opened, errs, rows, shown };
}
/* 손으로 푸는 가짜 provider */
function fakeApi(){
  const q = [];
  const call = (name, arg) => new Promise((res, rej) => q.push({ name, arg, res, rej }));
  return { q, issueTicket: () => call('ticket'), listSessions: () => call('list'), revoke: (id) => call('revoke', id), revokeAll: () => call('all') };
}
const sessionsOf = (S) => load(S.API).sessionsOf({ sessions: [S1, S2] });

async function judge(S){
  say('── 1. provider');
  {
    const e = mkProvider(S, (r) => (r.path === '/v2/me/web-login-tickets' && r.method === 'POST') ? ok({ ticket: 'tk_secret.1' }) : null);
    const t = await e.api.issueTicket();
    chk(t === 'tk_secret.1' && e.sent[0].auth === 'Bearer ' + TOKEN, '티켓 POST /v2/me/web-login-tickets — 토큰을 싣고 ticket 을 돌려준다');
    const e2 = mkProvider(S, () => ok({}));
    const x = await threw(e2.api.issueTicket());
    chk(x && x.code === 'SHAPE', '  ↳ 답에 ticket 이 없으면 SHAPE 로 던진다(빈 티켓으로 브라우저를 열지 않는다)');
    const e3 = mkProvider(S, () => err(503, 'X'));
    chk(!!(await threw(e3.api.issueTicket())), '  ↳ 서버 실패는 던진다');

    const bad = { id: '', deviceLabel: 'x', createdAt: S1.createdAt, lastUsedAt: S1.lastUsedAt, expiresAt: S1.expiresAt };
    const e4 = mkProvider(S, (r) => (r.path === '/v2/me/web-sessions' && r.method === 'GET') ? ok({ sessions: [S1, bad, Object.assign({}, S1, { id: 'z', lastUsedAt: 'nope' })] }) : null);
    const list = await e4.api.listSessions();
    chk(list.length === 1 && list[0].id === 'ws_a1' && list[0].lastUsedAt === Date.parse(S1.lastUsedAt) && list[0].expiresAt === Date.parse(S1.expiresAt),
      '목록 GET /v2/me/web-sessions — 시각은 ms · 모양이 틀린 줄만 뺀다');
    const e5 = mkProvider(S, () => ok({ sessions: [] }));
    const empty = await e5.api.listSessions();
    chk(Array.isArray(empty) && empty.length === 0, '  ↳ 빈 목록은 빈 목록');
    const e6 = mkProvider(S, () => ok({}));
    chk((await threw(e6.api.listSessions())).code === 'SHAPE', '  ↳ 목록 칸이 없으면 SHAPE(빈 목록으로 바꾸지 않는다)');
    const e7 = mkProvider(S, () => err(503, 'X'));
    chk(!!(await threw(e7.api.listSessions())), '  ↳ 서버 실패는 던진다');

    const e8 = mkProvider(S, (r) => r.method === 'DELETE' ? ok(null) : null);
    const r1 = await e8.api.revoke('ws/b 2');
    chk(r1 === 'ok' && e8.sent[0].path === '/v2/me/web-sessions/ws%2Fb%202', '하나 끊기 DELETE /v2/me/web-sessions/{id} — id 는 encode');
    await e8.api.revokeAll();
    chk(e8.sent[1].method === 'DELETE' && e8.sent[1].path === '/v2/me/web-sessions', '모두 끊기 DELETE /v2/me/web-sessions');
    const e9 = mkProvider(S, () => err(404, 'USER_WEB_SESSION_NOT_FOUND'));
    chk(await e9.api.revoke('ws_a1') === 'gone', '  ↳ 이미 없는 세션(USER_WEB_SESSION_NOT_FOUND)은 gone');
    const e10 = mkProvider(S, () => err(503, 'X'));
    chk(!!(await threw(e10.api.revoke('ws_a1'))) && !!(await threw(e10.api.revokeAll())), '  ↳ 그 밖의 실패는 던진다');
  }

  say('── 2. 주소');
  {
    const A = load(S.API);
    const u = A.loginUrlOf('tk_secret.1');
    chk(u === 'https://together-working.com/login#t=tk_secret.1', '티켓은 # 뒤 — https://together-working.com/login#t=<ticket>');
    chk(u.indexOf('?') < 0, '  ↳ 쿼리에 싣지 않는다(서버 · 앞단 접근 기록에 남지 않게)');
    chk(A.loginUrlOf('') === null && A.loginUrlOf(null) === null && A.loginUrlOf(3) === null, '  ↳ 빈 티켓 · 글이 아닌 값은 null');
    chk(A.loginUrlOf('a&b#c').endsWith('#t=a%26b%23c'), '  ↳ 티켓 글자는 encode');
  }

  say('── 3. 화면');
  {
    const f = fakeApi(); const t = mkUi(S, f);
    t.els.miWebLogin.click();
    chk(t.els.miWebLogin.disabled === true && f.q.length === 1, '[웹에서 로그인] — 누르면 티켓을 묻고 버튼을 잠근다');
    t.els.miWebLogin.click();
    chk(f.q.length === 1, '  ↳ 답을 기다리는 동안 다시 눌러도 한 번만');
    f.q[0].res('tk_1'); await settle();
    chk(t.opened.join() === 'https://together-working.com/login#t=tk_1' && t.els.miWebLogin.disabled === false && t.errs.length === 0, '  ↳ 받은 티켓으로 기본 브라우저를 열고 버튼을 푼다');
    t.els.miWebLogin.click(); f.q[1].rej(new Error('down')); await settle();
    chk(t.errs.join() === 'E-ACC-11' && t.opened.length === 1 && t.els.miWebLogin.disabled === false, '  ↳ 실패면 E-ACC-11 · 브라우저를 열지 않는다');
    const t2 = mkUi(S, f, { loginUrlOf: () => null });
    t2.els.miWebLogin.click(); f.q[2].res('x'); await settle();
    chk(t2.errs.join() === 'E-ACC-11' && t2.opened.length === 0, '  ↳ 주소를 못 만들면 E-ACC-11');
  }
  {
    const f = fakeApi(); const t = mkUi(S, f);
    const p = t.ui.loadSessions();
    chk(t.ui.state().load === 'loading' && t.els.acctWebMsg.textContent === t.W.TEXT.loading && !t.shown('acctWebRetry') && !t.shown('acctWebAll'), '목록 — 받는 동안 «불러오는 중…»');
    f.q[0].res([]); await p;
    chk(t.els.acctWebMsg.textContent === '웹에서 로그인한 기기가 없어요' && t.rows().length === 0 && !t.shown('acctWebAll') && !t.shown('acctWebRetry'), '  ↳ 빈 목록 — «웹에서 로그인한 기기가 없어요» · [모두 로그아웃] 숨김');
    const p2 = t.ui.loadSessions(); f.q[1].rej(new Error('down')); await p2;
    chk(t.ui.state().load === 'failed' && t.ui.state().sessions === null && t.errs.join() === 'E-ACC-12', '  ↳ 못 불러옴 — E-ACC-12 · 목록은 모름(null)');
    chk(t.shown('acctWebRetry') && t.els.acctWebMsg.textContent === t.W.TEXT.failed && t.els.acctWebMsg.textContent !== t.W.TEXT.empty, '  ↳ «불러오지 못했어요» + [다시 시도] — 빈 목록 문구와 다르다');
    t.els.acctWebRetry.click(); f.q[2].res(sessionsOf(S)); await settle();
    chk(t.ui.state().load === 'ready' && t.rows().length === 2 && !t.shown('acctWebRetry') && t.shown('acctWebAll'), '  ↳ [다시 시도]로 다시 받으면 줄 둘 · [모두 로그아웃] 보임');
    const r0 = t.rows()[0];
    const name = r0.children[0].children[0], sub = r0.children[0].children[1];
    chk(name.textContent === 'Windows · 크롬' && t.rows()[1].children[0].children[0]._text === '<b>맥</b>', '  ↳ 기기 이름은 textContent 로(서버 글을 HTML 로 읽지 않는다)');
    chk(sub.textContent === '마지막 사용 ' + t.W.whenText(Date.parse(S1.lastUsedAt)) && /^\d{1,2}\/\d{1,2} \d{2}:\d{2}$/.test(t.W.whenText(Date.parse(S1.lastUsedAt))), '  ↳ 마지막 사용 «M/D HH:MM»');

    r0.children[1].click();
    chk(f.q[3].name === 'revoke' && f.q[3].arg === 'ws_a1' && t.rows()[1].children[1].disabled === true && t.els.acctWebAll.disabled === true, '[로그아웃] — 그 세션을 끊고 · 끝날 때까지 다른 버튼 잠금');
    f.q[3].rej(new Error('down')); await settle();
    chk(t.errs.join() === 'E-ACC-12,E-ACC-13' && t.rows().length === 2 && t.els.acctWebAll.disabled === false, '  ↳ 실패면 E-ACC-13 · 줄 그대로 · 버튼 풀림');
    t.rows()[0].children[1].click(); f.q[4].res('ok'); await settle();
    chk(t.rows().length === 1 && t.ui.state().sessions[0].id === 'ws/b 2', '  ↳ 성공이면 그 줄만 빠진다');
    t.rows()[0].children[1].click(); f.q[5].res('gone'); await settle();
    chk(t.rows().length === 0 && t.errs.length === 2 && t.els.acctWebMsg.textContent === '웹에서 로그인한 기기가 없어요', '  ↳ 이미 없음(gone)은 번호 없이 빠지고 · 다 빠지면 빈 목록 문구');
  }
  {
    const f = fakeApi(); const t = mkUi(S, f);
    const p = t.ui.loadSessions(); f.q[0].res(sessionsOf(S)); await p;
    t.els.acctWebAll.click();
    chk(f.q[1].name === 'all' && t.els.acctWebAll.disabled === true, '[모두 로그아웃] — 모두 끊기 · 버튼 잠금');
    f.q[1].rej(new Error('down')); await settle();
    chk(t.errs.join() === 'E-ACC-13' && t.rows().length === 2, '  ↳ 실패면 E-ACC-13 · 목록 그대로');
    t.els.acctWebAll.click(); f.q[2].res(); await settle();
    chk(t.rows().length === 0 && !t.shown('acctWebAll') && t.els.acctWebMsg.textContent === '웹에서 로그인한 기기가 없어요', '  ↳ 성공이면 빈 목록');
  }
  {
    const f = fakeApi(); const t = mkUi(S, f);
    const p1 = t.ui.loadSessions(), p2 = t.ui.loadSessions();
    f.q[1].res([]); await p2; f.q[0].res(sessionsOf(S)); await p1;
    chk(t.ui.state().sessions.length === 0, '늦게 온 앞 요청의 답은 버린다(나중 요청이 이긴다)');
  }
  {
    let out = true;
    const f = fakeApi(); const t = mkUi(S, f, { signedOut: () => out });
    chk(t.ui.syncVisible() === false && !t.shown('miWebLoginRow') && !t.shown('acctWebSessions'), '로그인이 없으면 [웹에서 로그인] 줄 · «웹 로그인 기기» 구획을 숨긴다');
    t.ui.loadSessions(); t.els.miWebLogin.click(); await settle();   // await 하지 않는다 — 망가진 판은 답 없는 요청을 기다린다
    chk(f.q.length === 0 && t.errs.length === 0 && t.ui.state().load === 'idle', '  ↳ 목록 · 티켓을 묻지 않는다(E-ACC-12 가 뜨지 않는다)');
    out = false;
    const p = t.ui.loadSessions();
    const n = f.q.length;
    chk(t.shown('miWebLoginRow') && t.shown('acctWebSessions') && f.q[n - 1] && f.q[n - 1].name === 'list', '  ↳ 로그인이 생기면 다시 보이고 묻는다');
    f.q.forEach((x) => x.res([])); await p;
  }
}

async function main(){
  say('═══ sim-web-login — 웹에서 로그인 · 웹 로그인 기기 ═══');
  await judge(SRC0);
  say('── 4. mutation test');
  const muts = [
    ['API', "return LOGIN_URL + '#t=' + enc(ticket);", "return LOGIN_URL + '?t=' + enc(ticket);", '티켓을 쿼리에 실으면 빨강'],
    ['API', 'if(!list) throw shapeError();', 'if(!list) return [];', '목록 모양이 틀린 것을 빈 목록으로 바꾸면 빨강'],
    ['API', "if(e && e.code === GONE_CODE) return 'gone';", '', '이미 없음을 실패로 보면 빨강'],
    ['UI', 'sessions = null; load = LOAD.FAILED;', 'sessions = []; load = LOAD.READY;', '못 불러옴을 빈 목록으로 그리면 빨강'],
    ['UI', "catch(e){ notifyError('E-ACC-11', e); }", 'catch(e){}', '티켓 실패를 조용히 넘기면 빨강'],
    ['UI', 'if(my !== gen) return;\n      sessions = list;', 'sessions = list;', '늦게 온 답을 받으면 빨강'],
    ['UI', 'name.textContent = s.deviceLabel;', 'name.innerHTML = s.deviceLabel; name._text = s.deviceLabel.replace(/<[^>]+>/g, \'\');', '기기 이름을 HTML 로 넣으면 빨강'],
    ['UI', 'if(ticketBusy || !syncVisible()) return;', 'if(!syncVisible()) return;', '누르는 동안 다시 누르기를 막지 않으면 빨강'],
    ['UI', "if(!syncVisible()){ load = LOAD.IDLE; sessions = null; return; }", 'syncVisible();', '로그인 없이도 목록을 물으면 빨강'],
    ['UI', "if(row) row.style.display = on ? '' : 'none';", '', '로그인이 없어도 버튼 줄을 보이면 빨강'],
  ];
  for(const [k, from, to, label] of muts){
    if(!SRC0[k].includes(from)){ chk(false, '  mutation 자리를 못 찾음 — ' + label); continue; }
    const S = Object.assign({}, SRC0, { [k]: SRC0[k].replace(from, to) });
    quiet = true; qfail = 0;
    try{ await judge(S); }catch(_){ qfail++; }
    quiet = false;
    chk(qfail > 0, '  mutation test: ' + label);
  }
  console.log('\n통과 ' + pass + ' · 실패 ' + fail);
  process.exit(fail ? 1 : 0);
}
main();
