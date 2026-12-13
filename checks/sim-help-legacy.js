/* sim-help-legacy.js — 도움말 «예전 계정 찾기»(hosting/help/find-account.js)를 가짜 화면 · fetch 로 실제로 돌린다
   ・1절: 확인 — 코드 정리(빈칸 · 소문자 · 줄 기호 없는 8자) · claimable 힌트(닉네임은 글자 그대로) · 모르는 status 는 실패 · 동의 전 잠금
   ・2절: 비밀번호 연결 requestId — 결과를 모르는 실패(네트워크 · 5xx + code · USER_LEGACY_CLAIM_IN_PROGRESS) 뒤에는 같은 id ·
          4xx code 뒤에는 새 id · 모양 [A-Za-z0-9_-] 32자 · Authorization 없음 · 서버 code 별 글 · 성공 글
   ・3절: 구글 연결 — Bearer ID 토큰 · 본문에 password 없음 · 끝나면 signOut
   ・4절: 비밀번호가 console · localStorage · sessionStorage · 화면 글 · API 밖 요청 어디에도 안 남는다
   ・5절: mutation test */
'use strict';
const fs = require('fs');
const path = require('path');

const CANDIDATES = [path.join(__dirname, 'hosting', 'help', 'find-account.js'), path.join(__dirname, '..', 'firebase', 'hosting', 'help', 'find-account.js')];
const FILE = CANDIDATES.find((p) => fs.existsSync(p));
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { if (ok){ pass++; say('  ✓ ' + msg); } else { fail++; say('  ✗ ' + msg); } };
if (!FILE){ say('  ? 원본 못 찾음 — hosting/help/find-account.js'); process.exit(2); }
const SRC = fs.readFileSync(FILE, 'utf8');
const PW = 'pw-Secret-77';
const IDS = ['checkForm', 'code', 'checkBtn', 'checkMsg', 'checkHint', 'claim', 'consent', 'googleBtn', 'pwForm', 'pw', 'pw2', 'pwBtn', 'claimMsg', 'done', 'doneHow'];
const tick = () => new Promise((r) => setTimeout(r, 0));

/* 페이지 한 벌 — 화면 · fetch · 저장소 · console · SDK 를 가짜로. replies 는 차례대로 돌려줄 답('net' 은 네트워크 실패) */
function boot(src){
  const els = {};
  // 처음 숨김은 find-account.html 과 같게(알림 · 연결 칸 · 끝 화면)
  const HIDDEN = ['checkMsg', 'checkHint', 'claim', 'claimMsg', 'done'];
  for (const id of IDS) els[id] = { id, value: '', hidden: HIDDEN.includes(id), checked: false, disabled: false, textContent: '', className: '', h: {}, addEventListener(ev, f){ this.h[ev] = f; } };
  const calls = [], replies = [], logs = [], stored = [], fb = { signOut: 0, popups: 0 };
  const store = () => ({ setItem: (k, v) => stored.push(k + '=' + v), getItem: () => null, removeItem(){} });
  const cons = {};
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) cons[k] = (...a) => logs.push(a.map(String).join(' '));
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    const r = replies.shift();
    if (r === 'net' || r === undefined) throw new Error('network');
    return { ok: r.s < 400, status: r.s, headers: { get: (k) => (r.h || {})[k] ?? null }, json: async () => { if (r.b === undefined) throw new Error('no json'); return r.b; } };
  };
  const authMod = {
    initializeAuth: () => ({}), inMemoryPersistence: {}, browserPopupRedirectResolver: {},
    GoogleAuthProvider: function(){},
    signInWithPopup: async () => { fb.popups++; return { user: { getIdToken: async () => 'ID.TOKEN' } }; },
    signOut: async () => { fb.signOut++; },
  };
  const sdkImport = async (u) => (/firebase-auth\.js$/.test(u) ? authMod : { initializeApp: () => ({}) });
  const body = src.replace(/\bimport\(/g, '__import(');
  new Function('document', 'fetch', 'crypto', 'console', 'localStorage', 'sessionStorage', '__import', body)(
    { getElementById: (id) => els[id] }, fetchFn, require('crypto').webcrypto, cons, store(), store(), sdkImport);
  const ev = { preventDefault(){} };
  const page = {
    els, calls, replies, logs, stored, fb,
    async check(code, reply){ els.code.value = code; if (reply) replies.push(reply); await els.checkForm.h.submit(ev); await tick(); },
    consent(){ els.consent.checked = true; els.consent.h.change(); },
    async pw(reply, pw = PW){ els.pw.value = pw; els.pw2.value = pw; replies.push(reply); await els.pwForm.h.submit(ev); },
    async google(reply){ replies.push(reply); await els.googleBtn.h.click(); },
    lastBody(){ return JSON.parse(calls[calls.length - 1].init.body); },
  };
  return page;
}
const CLAIMABLE = { s: 200, b: { success: true, data: { status: 'claimable', nickname: '<b>뽀</b>', lastActiveMonth: '2025-08' } } };
const err = (s, code) => ({ s, b: { success: false, code, message: '서버 글(보지 않음)' } });

/* 비밀번호 requestId 시나리오 — 각 답 뒤 다음 시도가 같은 id 인가를 돌려준다 */
async function idScenario(src){
  const p = boot(src);
  await p.check('abcd1234', CLAIMABLE); p.consent();
  const ids = [];
  const step = async (reply) => { await p.pw(reply); ids.push(p.lastBody().requestId); };
  await step('net');                                    // 0
  await step(err(503, 'DB_BUSY'));                      // 1 — 0 과 같아야
  await step(err(500, 'INTERNAL_ERROR'));               // 2 — 같아야
  await step(err(409, 'USER_LEGACY_CLAIM_IN_PROGRESS'));// 3 — 같아야
  await step(err(409, 'USER_LEGACY_LOGIN_TAKEN'));      // 4 — 같아야(앞 답이 IN_PROGRESS) · 이 답으로 시도 끝
  await step({ s: 502 });                               // 5 — 새 id(앞 답이 4xx code) · envelope 없는 5xx
  await step(err(503, 'USER_AUTH_UNAVAILABLE'));        // 6 — 5 와 같아야
  await step(err(409, 'INVITE_NOT_USABLE'));            // 7 — 6 과 같아야 · 이 답으로 시도 끝
  await step('net');                                    // 8 — 새 id(앞 답이 4xx code)
  await p.check('ABCD-1234', CLAIMABLE); p.consent();   // 같은 코드로 다시 확인
  await step('net');                                    // 9 — 8 과 같아야(코드가 그대로면 결과 모르는 시도를 잇는다)
  await p.check('WXYZ-0000', CLAIMABLE); p.consent();   // 다른 코드
  await step('net');                                    // 10 — 새 id
  return { p, ids, sameAfterRecheck: ids[9] === ids[8], newAfterOtherCode: ids[10] !== ids[9], sameAfterNet: ids[1] === ids[0], sameAfter5xx: ids[2] === ids[0] && ids[6] === ids[5] && ids[7] === ids[6], sameAfterInProgress: ids[4] === ids[3], newAfter4xx: ids[5] !== ids[4] && ids[8] !== ids[7] };
}

(async () => {
  say('── 1. 확인');
  {
    const p = boot(SRC);
    await p.check(' abcd1234 ', CLAIMABLE);
    const c0 = p.calls[0];
    chk(c0.url === 'https://api.together-working.com/v2/legacy-claims/query' && c0.init.method === 'POST' && JSON.parse(c0.init.body).friendCode === 'ABCD-1234' && p.els.code.value === 'ABCD-1234', '코드 정리 — 빈칸 빼고 대문자 · 줄 기호 넣어 본문으로 POST(주소에 코드 없음)');
    chk(p.calls.every((c) => !c.url.includes('ABCD')), '어떤 요청 주소에도 친구코드가 없다');
    chk(p.els.checkMsg.textContent === '친구코드만 있고 가입되지 않은 계정으로 확인되었습니다. 가입하시겠습니까?' && !p.els.claim.hidden, 'claimable — 정한 글 · 연결 칸이 열린다');
    chk(p.els.checkHint.textContent === '닉네임 <b>뽀</b> · 마지막 사용 2025년 8월', '  힌트 — 닉네임은 글자 그대로(textContent) · 달은 «2025년 8월»');
    chk(p.els.pwBtn.disabled && p.els.googleBtn.disabled, '  동의 전에는 두 버튼이 잠긴다');
    p.consent();
    chk(!p.els.pwBtn.disabled && !p.els.googleBtn.disabled, '  동의하면 풀린다');
    const q = boot(SRC);
    await q.check('zz');
    chk(q.calls.length === 0 && /모양이 아니에요/.test(q.els.checkMsg.textContent), '모양이 아닌 코드는 보내지 않는다');
    await q.check('WXYZ-0000', { s: 200, b: { success: true, data: { status: 'weird' } } });
    chk(q.els.claim.hidden && /확인하지 못했어요/.test(q.els.checkMsg.textContent), '모르는 status 는 실패(확인된 것으로 다루지 않는다)');
    for (const [st, text] of [['has_account', '이미 가입된 계정'], ['not_found', '찾을 수 없는 코드'], ['claimed', '이미 다른 로그인과 연결된 코드']]){
      await q.check('WXYZ-0000', { s: 200, b: { success: true, data: { status: st } } });
      chk(q.els.claim.hidden && q.els.checkMsg.textContent.startsWith(text), '  ' + st + ' — 정한 글 · 연결 칸 닫힘');
    }
  }

  say('── 2. 비밀번호 연결 requestId · code 별 글');
  const real = await idScenario(SRC);
  chk(real.p.calls.every((c) => !c.url.includes('ABCD') && !c.url.includes('WXYZ')), '두 코드로 확인 · 연결한 시나리오도 주소에 코드가 없다');
  chk(real.ids.every((id) => /^[A-Za-z0-9_-]{32}$/.test(id)), 'requestId 는 [A-Za-z0-9_-] 32자');
  chk(real.sameAfterNet, '네트워크 실패 뒤 — 같은 requestId');
  chk(real.sameAfter5xx, '5xx(code 가 있어도 · 없어도) 뒤 — 같은 requestId');
  chk(real.sameAfterInProgress, 'USER_LEGACY_CLAIM_IN_PROGRESS 뒤 — 같은 requestId');
  chk(real.sameAfterRecheck, '같은 코드로 다시 확인한 뒤 — 같은 requestId');
  chk(real.newAfterOtherCode, '다른 코드로 확인한 뒤 — 새 requestId');
  chk(real.newAfter4xx, '4xx code(USER_LEGACY_LOGIN_TAKEN · INVITE_NOT_USABLE) 뒤 — 새 requestId');
  chk(real.p.calls.filter((c) => !c.url.endsWith('/v2/legacy-claims/query')).every((c) => c.init.method === 'POST' && c.url === 'https://api.together-working.com/v2/users' && !('Authorization' in c.init.headers)), '  POST /v2/users · Authorization 머리 없음');
  {
    const b = real.p.lastBody();
    chk(b.legacyFriendCode === 'WXYZ-0000' && b.legacyConsent === true && b.password === PW, '  본문 — legacyFriendCode · legacyConsent:true · password · requestId');
    const p = boot(SRC);
    await p.check('ABCD-1234', CLAIMABLE); p.consent();
    const texts = {};
    for (const code of ['USER_LEGACY_NOT_FOUND', 'USER_LEGACY_CLAIMED', 'USER_LEGACY_CLAIM_IN_PROGRESS', 'USER_ALREADY_JOINED', 'USER_LEGACY_LOGIN_TAKEN', 'USER_WEAK_PASSWORD', 'USER_WITHDRAWAL_PENDING', 'USER_SIGNUP_CLOSED_TODAY', 'INVITE_NOT_USABLE', 'SOMETHING_NEW']){
      await p.pw(err(code === 'USER_LEGACY_NOT_FOUND' ? 404 : 409, code)); texts[code] = p.els.claimMsg.textContent;
    }
    chk(texts.USER_LEGACY_CLAIM_IN_PROGRESS === '연결을 처리하는 중이에요. 잠시 뒤 다시 해 주세요.', '  USER_LEGACY_CLAIM_IN_PROGRESS — 정한 글');
    chk(texts.USER_SIGNUP_CLOSED_TODAY === '오늘 가입 자리가 다 찼어요. 내일 다시 해 주세요.' && texts.USER_LEGACY_NOT_FOUND === '찾을 수 없는 코드예요. 다시 확인해 주세요.', '  code 별 글(예: 가입 마감 · 없는 코드)');
    chk(texts.INVITE_NOT_USABLE === '지금은 가입 자리가 다 찼어요. 나중에 다시 해 주세요.', '  INVITE_NOT_USABLE(초대 자리 다 참) — 정한 글');
    chk(/연결하지 못했어요/.test(texts.SOMETHING_NEW) && p.els.done.hidden, '  모르는 code — 실패 글 · 성공인 척하지 않음');
    await p.pw({ s: 429, h: { 'Retry-After': '30' }, b: { success: false, code: 'TOO_MANY_REQUESTS' } });
    chk(p.els.claimMsg.textContent === '요청이 너무 잦아요. 잠시 뒤 다시 해 주세요.' && p.els.pwBtn.disabled, '  429 — 정한 글 · Retry-After 동안 잠금');
    const ok = boot(SRC);
    await ok.check('ABCD-1234', CLAIMABLE); ok.consent();
    await ok.pw('net', 'abc');
    chk(ok.calls.length === 1 && /6자에서 128자/.test(ok.els.claimMsg.textContent), '  6자 미만은 보내지 않는다');
    ok.replies.length = 0;
    await ok.pw({ s: 201, b: { success: true, data: { userCode: 'u', friendCode: 'ABCD-1234' } } });
    chk(!ok.els.done.hidden && ok.els.doneHow.textContent === '친구코드 ABCD-1234 와 방금 정한 비밀번호로 로그인하면 됩니다.' && ok.els.pw.value === '', '  성공 — 정한 글 · 비밀번호 칸 비움');
  }

  say('── 3. 구글 연결');
  {
    const p = boot(SRC);
    await p.check('ABCD-1234', CLAIMABLE); p.consent();
    await p.google({ s: 201, b: { success: true, data: { userCode: 'u' } } });
    const c = p.calls[p.calls.length - 1];
    chk(c.init.headers.Authorization === 'Bearer ID.TOKEN' && !('password' in JSON.parse(c.init.body)) && JSON.parse(c.init.body).legacyConsent === true, 'Bearer ID 토큰 · 본문에 password 없음');
    chk(p.fb.signOut === 1 && p.els.doneHow.textContent === '구글 로그인으로 들어가면 됩니다.', '  끝나면 signOut · 정한 성공 글');
    const q = boot(SRC);
    await q.check('ABCD-1234', CLAIMABLE); q.consent();
    await q.google(err(409, 'USER_ALREADY_JOINED'));
    chk(q.fb.signOut === 1 && q.els.done.hidden && /이미 다른 계정에 가입/.test(q.els.claimMsg.textContent), '  실패해도 signOut · 정한 글');
  }

  say('── 4-0. 폼 입력칸에 name 이 없다(스크립트 전에 Enter 를 눌러도 코드 · 비밀번호가 주소로 가지 않게)');
  {
    const html = fs.readFileSync(FILE.replace(/find-account\.js$/, 'find-account.html'), 'utf8');
    const named = (h) => (h.match(/<(input|select|textarea)\b[^>]*\bname\s*=/gi) || []).length;
    chk(named(html) === 0, 'find-account.html 의 입력칸에 name 속성 0개');
    chk(named(html.replace('id="code"', 'id="code" name="code"')) === 1, '  mutation test — name="code" 를 넣으면 빨강');
  }

  say('── 4. 비밀번호가 남지 않는다');
  {
    const p = real.p;
    const outside = p.calls.filter((c) => !c.url.startsWith('https://api.together-working.com/'));
    const shown = Object.values(p.els).map((e) => e.textContent + ' ' + e.className).join(' ');
    chk(!p.logs.some((l) => l.includes(PW)) && !p.stored.some((s) => s.includes(PW)) && !shown.includes(PW) && outside.length === 0,
      'console · localStorage · sessionStorage · 화면 글 · API 밖 요청에 비밀번호 없음(console ' + p.logs.length + ' · 저장 ' + p.stored.length + ')');
  }

  say('── 5. mutation test');
  const mut = async (name, from, to, bad) => {
    const src = SRC.replace(from, to);
    chk(src !== SRC, '  mutation test 가 실제로 글을 바꾼다 — ' + name);
    chk(await bad(src), '  mutation test — ' + name + ' → 빨강');
  };
  await mut('code 만 보면 시도 끝(5xx 도 새 id)', "return !!r.code && r.status < 500 && r.code !== 'USER_LEGACY_CLAIM_IN_PROGRESS';", 'return !!r.code;', async (s) => !(await idScenario(s)).sameAfter5xx);
  await mut('IN_PROGRESS 도 시도 끝', "&& r.code !== 'USER_LEGACY_CLAIM_IN_PROGRESS'", '', async (s) => !(await idScenario(s)).sameAfterInProgress);
  await mut('늘 같은 id', 'if(attemptSettled(r)) pending = null;', '', async (s) => !(await idScenario(s)).newAfter4xx);
  await mut('비밀번호를 console 에', "const code = checkedCode;\n  const key", "console.log('pw', pw);\n  const code = checkedCode;\n  const key", async (s) => (await idScenario(s)).p.logs.some((l) => l.includes(PW)));
  await mut('비밀번호를 localStorage 에', "const code = checkedCode;\n  const key", "localStorage.setItem('tw.pw', pw);\n  const code = checkedCode;\n  const key", async (s) => (await idScenario(s)).p.stored.some((l) => l.includes(PW)));

  await mut('다시 확인하면 늘 시도 버림', 'if(pending && pending.code !== nextCode) pending = null;', 'pending = null;', async (s) => !(await idScenario(s)).sameAfterRecheck);

  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
