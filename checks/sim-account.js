/* ═══ 🔑 sim-account.js — 🔑 계정 모듈 구조 (2026-10-14 신설 · 앱 FSD 23번) ═══════════════
   app.js 의 🔑 계정 구역 본문 을 parts/account/account.js 로 옮겼다(글자 그대로 · 바뀐 줄 49 — 읽는 · 쓰는 함수로 바꾼 자리). 동작 판정은 원래 검사들이 맡는다(계정 검사들).
   여기서는 모듈 모양을 본다(만들어 보기 · 내놓는 이름).
   ・1절: 만들 때 — 아무 이름이나 받아 주는 가짜 DOM · deps 위에서 던지지 않고 만들어진다 · 내놓는 이름(FRIEND_CODE_LOGIN_RE · LOGIN_EMAIL_KEY · LOGIN_UID_KEY · _acctDetached · _applyTransferSnapshot · _charsLinkedMaybeShow · _loginDoFriendCode · _loginDoGoogle · _loginDoLogout · _loginDoDeleteAccount · _loginLocalSnapshot · getMyLoginEmail · refreshAccountTab)
   ・3절: mutation test — 글을 망가뜨려 위 판정이 빨강이 되는지 스스로 굴려 본다
   [실행] account.js 가 있는 폴더에서(러너 스테이징이면 깊은 자리에서 끌어올린다). */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
const say = (s) => console.log(s);
const chk = (ok, msg) => { ok ? pass++ : fail++; say('  ' + (ok ? '✓' : '✗') + ' ' + msg); };
const read = (f) => { try{ return fs.readFileSync(f, 'utf8'); }catch(_){ return null; } };
const MOD = ["account.js","parts/account/account.js","app/parts/account/account.js"].map(read).find(Boolean);
if(!MOD){ say('  ? 원본 못 찾음 — account.js'); process.exit(2); }

const FN_DEPS = ["asyncPrompt","notifyError","_rememberOldFriendCode","_setMyUserId","getMyUserId","toast","getMyLoginEmail","bugBoardReset","unsentSec","flushFocus"];
const VAL_DEPS = ["googleConfirmMod","BELL_SEEN_KEY","accountLegacyStore","leaveFlush","INBOX_BC_READ_KEY","MY_FRIEND_CODE_KEY","MY_FRIEND_CODE_PREV_KEY","MY_USER_ID_KEY","USER_NAME_KEY","acctStateMod","plMod","mhScheduler","mallangStore","giftBox","myhomeStore","bookshelfStore","tricksMod","LOGIN_EMAIL_KEY","LOGIN_UID_KEY","FRIEND_CODE_LOGIN_RE","loginFlowMod","ME_CACHE_KEY","userApiMod"];
const GET_DEPS = ["_focusTodaySec","closetMod","extraSeatSlots","gachaMod","weeklyChal","sessionLost"];
const SET_DEPS = ["setFocusTodaySec","setExtraSeatSlots","setAcctDetached"];
const EXPORTS = ["_enterAccount","_loginDoFriendCode","_loginDoGoogle","_loginDoLogout","_loginDoDeleteAccount","_withdrawPreview","_wipeAccountLocal","withdrawing","refreshAccountTab"];

/* 아무 이름 · 아무 부름이나 받아 주는 가짜 — 만들 때 하는 일(버튼 연결 · 저장값 읽기)이 던지지 않는지만 본다.
   then 도 받는다 — 만들 때 부르는 서버 요청(.then 잇기)이 던지지 않게(풀리지는 않는다) */
function anything(){
  const f = function(){ return P; };
  const P = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? (() => '') : k === 'then' ? (() => P) : k === 'length' ? 0 : P, apply: () => P, construct: () => P, set: () => true, has: () => true });
  return P;
}
function build(src){
  const any = anything();
  const deps = {};
  FN_DEPS.forEach(n => { deps[n] = () => any; });
  VAL_DEPS.forEach(n => { deps[n] = any; });
  GET_DEPS.forEach(n => { deps[n] = () => any; });
  SET_DEPS.forEach(n => { deps['set' + n.replace(/^_+/, '').replace(/^./, c => c.toUpperCase())] = () => {}; });
  const win = new Proxy({}, { get: (t, k) => k in t ? t[k] : any, set: (t, k, v) => { t[k] = v; return true; } });
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'THREE', 'module',
    src + '\nreturn window.TwAccount;')(win, any, ls, any, any, any, () => 0, () => 0, () => {}, () => {}, () => 0, any, undefined);
  return api.createAccount(deps);
}

function judgeAll(mod){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  let out = null, err = null;
  try{ out = build(mod); }catch(e){ err = e; }
  t(!err && out && typeof out === 'object', '만들 때 던지지 않는다' + (err ? ' — ' + String(err.message || err).slice(0, 80) : ''));
  t(out && EXPORTS.every(n => n in out) && Object.keys(out).length === EXPORTS.length, '내놓는 이름 ' + EXPORTS.length + '개' + (EXPORTS.length ? ' — ' + EXPORTS.join(' · ') : ''));
  return r;
}

say('── 1. 만들 때');
judgeAll(MOD).forEach(([ok, msg]) => chk(ok, msg));
say('── 3. mutation test — 하나라도 못 잡으면 빨강');
const breaks = [
  ['전역 이름 안 걺', m => m.replace('window.TwAccount = api;', ''), null, null],
  ['만들 때 던짐', m => m.replace('function createAccount(deps){', 'function createAccount(deps){ throw new Error("mutation");'), null, null],
];
for(const [name, fm] of breaks){
  const m2 = fm(MOD);
  const changed = m2 !== MOD;
  let rows2; try{ rows2 = judgeAll(m2); }catch(_){ rows2 = [[false, '던짐']]; }
  chk(changed && rows2.some(([ok]) => !ok), name + (changed ? '' : ' — 바꿀 글을 못 찾음'));
}

/* ── 4. 탈퇴 · 바꾸기가 «최근 로그인 아님» 에 막혔을 때 — 다시 확인(구글 / 비밀번호 창) 후 원래 요청을 한 번만 다시 ── */
async function reauthRun(src, o){
  const rec = { withdraw: 0, prompts: 0, shown: [], errs: [], google: 0, pwChecks: 0, secret: null };
  const any = anything();
  const deps = {};
  (src.match(/deps\.([\w$]+)/g) || []).forEach((m) => { deps[m.slice(5)] = any; });
  deps.userApiMod = {
    withdraw: async () => { rec.withdraw++; if(o.denyAlways || (o.firstDeny && rec.withdraw === 1)) throw { code: 'USER_REAUTH_REQUIRED' }; return true; },
    reasonOf: (e) => 'REASON:' + (e && e.code),
  };
  const inputs = (o.inputs || []).slice();
  deps.asyncPrompt = async (opts) => {
    rec.prompts++; rec.secret = !!opts.secret; rec.title = opts.title; rec.message = opts.message;
    while(inputs.length){
      const v = inputs.shift();
      if(v === null) return null;
      const bad = opts.validate ? await opts.validate(v) : null;
      if(bad) { rec.shown.push(bad); continue; }
      return v;
    }
    return null;
  };
  deps.notifyError = (c, d) => { rec.errs.push(c); };
  deps.loginFlowMod = { logout: async () => {} };
  const fb = {
    authProviders: () => o.pv,
    authReauthPassword: async (pw) => { rec.pwChecks++; return pw === 'right' ? { ok: true } : (o.pwFail || { ok: false, wrong: true }); },
    authReauthGoogle: async () => ({ ok: true }),
    chatHistory: { wipeAll(){} },
  };
  const comp = { signInWithGoogle: async () => { rec.google++; return { ok: true, idToken: 't' }; } };
  const win = { firebaseAPI: fb };
  const ls = { getItem: () => null, setItem(){}, removeItem(){}, key: () => null, length: 0 };
  const acc = new Function('window', 'document', 'localStorage', 'navigator', 'firebaseAPI', 'companion', 'setTimeout', 'THREE',
    src + '\nreturn window.TwAccount;')(win, any, ls, any, fb, comp, () => 0, any).createAccount(deps);
  rec.r = await acc._loginDoDeleteAccount('탈퇴');
  return rec;
}
async function reauthRows(src){
  const r = [];
  const t = (ok, msg) => r.push([!!ok, msg]);
  const PW = { password: true, google: false };
  let x = await reauthRun(src, { pv: PW, firstDeny: true, inputs: ['right'] });
  t(x.r.ok && x.withdraw === 2 && x.prompts === 1 && x.secret === true && x.title === '비밀번호 확인' && x.message === '안전을 위해 지금 비밀번호를 한 번 더 입력해 주세요', '맞는 비밀번호 — 가림 입력 «비밀번호 확인» 창 → 원래 요청(탈퇴)을 한 번 더 보내 끝낸다');
  x = await reauthRun(src, { pv: PW, firstDeny: true, inputs: ['bad1', 'bad2', 'right'] });
  t(x.shown.length === 2 && x.shown[0] === '비밀번호가 맞지 않아요' && x.prompts === 1 && x.withdraw === 2 && x.r.ok, '틀림 — 창 안에 «비밀번호가 맞지 않아요» 를 보이고 창은 그대로(요청 늘지 않음) · 맞으면 이어 간다');
  x = await reauthRun(src, { pv: PW, firstDeny: true, inputs: ['bad1', null] });
  t(x.withdraw === 1 && x.r.canceled === true && !x.errs.length && x.pwChecks === 1, '취소 — 요청 0(처음 1번뿐) · 오류 번호 없이 조용히 끝');
  x = await reauthRun(src, { pv: PW, denyAlways: true, inputs: ['right'] });
  t(x.withdraw === 2 && x.r.ok === false && x.r.reason === 'REASON:USER_REAUTH_REQUIRED' && x.prompts === 1, '두 번째도 거절 — 거기서 이유를 알리고 멈춘다(창 한 번 · 요청 2에서 끝)');
  x = await reauthRun(src, { pv: PW, firstDeny: true, inputs: ['zzz'], pwFail: { ok: false, reason: '시도가 너무 많았어요' } });
  t(x.errs.join() === 'E-ACC-02' && x.withdraw === 1 && x.r.canceled === true, '너무 많이 틀림 · 네트워크 실패 — 오류 번호 E-ACC-02 한 번 · 창을 닫고 요청 0');
  x = await reauthRun(src, { pv: { password: true, google: true }, firstDeny: true, inputs: ['right'] });
  t(x.prompts === 0 && x.google === 1 && x.withdraw === 2 && x.r.ok, '구글이 있는 계정 — 비밀번호 창은 안 뜨고 구글 다시 확인');
  x = await reauthRun(src, { pv: { password: false, google: false }, firstDeny: true, inputs: [] });
  t(x.prompts === 0 && x.withdraw === 1 && x.r.ok === false, '다시 확인할 수단이 없으면 창 없이 안내하고 멈춘다');
  return r;
}
(async () => {
  say('── 4. 다시 확인 — 비밀번호 창 · 구글');
  const rows = await reauthRows(MOD);
  rows.forEach(([ok, msg]) => chk(ok, msg));
  const RB = [
    ['비밀번호 계정에 창을 안 띄움(옛 안내)', (m) => m.replace('else if(pv && pv.password) re = await _reauthByPassword();', 'else if(false) re = await _reauthByPassword();')],
    ['틀려도 창을 닫음', (m) => m.replace("if(a && a.wrong) return REAUTH_WRONG;", "if(a && a.wrong) return null;")],
    ['취소해도 요청을 보냄', (m) => m.replace("if(v == null) return { ok:false, canceled:true };", "if(false) return { ok:false, canceled:true };")],
    ['두 번째 거절에도 또 다시 확인', (m) => m.replace("  try{ return { ok:true, value: await fn() }; }\n  catch(e){ return { ok:false, reason:userApiMod.reasonOf(e), code:(e && e.code) || '' }; }\n}\n/* C3", "  try{ return { ok:true, value: await fn() }; }\n  catch(e){ return _withRecentLogin(fn); }\n}\n/* C3")],
    ['구글 계정에도 비밀번호 창', (m) => m.replace('if(pv && pv.google) re = await _reauthByGoogle();\n  else if(pv && pv.password)', 'if(pv && pv.password)')],
    ['실패를 오류 번호 없이 지나감', (m) => m.replace("notifyError('E-ACC-02', fatal.reason);", "")],
  ];
  for(const [name, fm] of RB){
    const m2 = fm(MOD);
    let bad = false;
    if(m2 === MOD) { chk(false, name + ' — 바꿀 글을 못 찾음'); continue; }
    try{ bad = (await reauthRows(m2)).some(([ok]) => !ok); }catch(_){ bad = true; }
    chk(bad, 'mutation test — ' + name);
  }
  say(`\n${fail ? '✗' : '✓'} 통과 ${pass} · 실패 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
