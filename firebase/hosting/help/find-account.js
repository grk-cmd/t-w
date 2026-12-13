/* 예전 계정 찾기(/find-account): 친구코드로만 쓰던 옛 계정(서버가 «unclaimed» 로 미리 넣어 둠)에 로그인을 붙인다.
   1) POST /v2/legacy-claims/query 본문 { friendCode } 로 상태 확인(코드는 주소에 넣지 않는다 · 접근 기록) 2) 동의 체크 3) POST /v2/users 에 legacyFriendCode · legacyConsent 를 실어
   구글(ID 토큰) 또는 친구코드 + 비밀번호로 만든다. 분기는 서버 code 로만 한다(message 는 보지 않는다).
   글은 모두 textContent 로 넣는다(서버가 준 닉네임도). Firebase SDK 는 claimable 이 되거나 동의를 체크할 때 미리 받는다(사파리 팝업 차단) · 비밀번호 길은 SDK 없이 돈다. */

const API = 'https://api.together-working.com';
/* 앱(apps/desktop/app/parts/firebase-config.js PROD)과 같은 운영 프로젝트 · SDK 판(firebase-init.js 와 같음) */
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyB54-JblS-uEA0Dr4vYCW-wXQrkUjJ-86w',
  authDomain: 'together-working.firebaseapp.com',
  projectId: 'together-working',
  appId: '1:205038165770:web:af342f625ab4ac5f9c24f3',
};
const CODE_RE = /^[A-Z]{4}-[A-Z0-9]{4}$/;
const PW_MIN = 6;
const PW_MAX = 128;
const RETRY_AFTER_MAX_SEC = 600;

const T = {
  checking: '확인하는 중이에요.',
  badCode: '친구코드 모양이 아니에요. 예: ABCD-1234',
  claimable: '친구코드만 있고 가입되지 않은 계정으로 확인되었습니다. 가입하시겠습니까?',
  has_account: '이미 가입된 계정이에요. 원래 로그인으로 들어가 주세요.',
  not_found: '찾을 수 없는 코드예요. 다시 확인해 주세요.',
  claimed: '이미 다른 로그인과 연결된 코드예요. 직접 연결하지 않았다면 관리자에게 문의해 주세요.',
  checkFailed: '확인하지 못했어요. 인터넷 연결을 확인하고 잠시 뒤 다시 해 주세요.',
  consent: '위의 확인 칸에 먼저 체크해 주세요.',
  weak: '비밀번호는 6자에서 128자 사이로 정해 주세요.',
  mismatch: '두 비밀번호가 달라요. 다시 입력해 주세요.',
  sending: '연결하는 중이에요.',
  claimFailed: '연결하지 못했어요. 인터넷 연결을 확인하고 잠시 뒤 다시 해 주세요.',
  popupClosed: '구글 로그인 창이 닫혔어요. 다시 해 주세요.',
  popupBlocked: '구글 로그인 창이 막혔어요. 브라우저에서 이 사이트의 팝업을 허용하고 다시 해 주세요.',
  googleFailed: '구글 로그인을 열지 못했어요. 잠시 뒤 다시 하거나 비밀번호로 만들어 주세요.',
  tooMany: '요청이 너무 잦아요. 잠시 뒤 다시 해 주세요.',
  doneGoogle: '구글 로그인으로 들어가면 됩니다.',
  donePw: (code) => '친구코드 ' + code + ' 와 방금 정한 비밀번호로 로그인하면 됩니다.',
};

/* 서버 오류 code → 보여 줄 글. 표에 없는 code 는 claimFailed(성공인 척하지 않는다) */
const CLAIM_ERRORS = {
  USER_LEGACY_NOT_FOUND: T.not_found,
  USER_LEGACY_CLAIMED: T.claimed,
  USER_LEGACY_CONSENT_REQUIRED: T.consent,
  USER_ALREADY_JOINED: '이 구글 계정은 이미 다른 계정에 가입되어 있어요. 다른 구글 계정을 고르거나 비밀번호로 만들어 주세요.',
  USER_LEGACY_LOGIN_TAKEN: '이 친구코드로 된 비밀번호 로그인이 이미 있어요. 구글로 연결하거나 관리자에게 문의해 주세요.',
  USER_WEAK_PASSWORD: T.weak,
  USER_WITHDRAWAL_PENDING: '이 로그인은 탈퇴 정리 중이에요. 잠시 뒤 다시 해 주세요.',
  USER_SIGNUP_CLOSED_TODAY: '오늘 가입 자리가 다 찼어요. 내일 다시 해 주세요.',
  INVITE_NOT_USABLE: '지금은 가입 자리가 다 찼어요. 나중에 다시 해 주세요.',
  USER_LEGACY_CLAIM_IN_PROGRESS: '연결을 처리하는 중이에요. 잠시 뒤 다시 해 주세요.',
  TOO_MANY_REQUESTS: T.tooMany,
};

const $ = (id) => document.getElementById(id);

/* 입력 → 보낼 친구코드. 빈칸을 빼고 대문자로 · 줄 기호 없이 8자를 넣었으면 가운데에 넣는다. 모양이 아니면 null */
function normalizeCode(raw){
  const s = String(raw == null ? '' : raw).replace(/\s+/g, '').toUpperCase();
  const c = /^[A-Z]{4}[A-Z0-9]{4}$/.test(s) ? s.slice(0, 4) + '-' + s.slice(4) : s;
  return CODE_RE.test(c) ? c : null;
}

/* «2025-08» → «2025년 8월». 모양이 아니면 null(보여 주지 않는다) */
function monthText(ym){
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  return m ? m[1] + '년 ' + Number(m[2]) + '월' : null;
}

/* 한 번 시도의 requestId: [A-Za-z0-9_-] 32자 */
function newRequestId(){
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const b = crypto.getRandomValues(new Uint8Array(32));
  let s = '';
  for(let i = 0; i < b.length; i++) s += A[b[i] & 63];
  return s;
}

/* 이 답으로 그 시도가 끝났나. 서버가 4xx code 로 거절했을 때만 끝 · 다음은 새 requestId.
   네트워크 · 5xx(INTERNAL_ERROR · DB_BUSY 처럼 code 가 있어도) · 처리 중(USER_LEGACY_CLAIM_IN_PROGRESS)은 결과를 모르니 같은 requestId 로 다시 한다 */
function attemptSettled(r){
  return !!r.code && r.status < 500 && r.code !== 'USER_LEGACY_CLAIM_IN_PROGRESS';
}

/* 서버 답 읽기 → { ok:true, data } | { ok:false, code, retryAfter } | { ok:false, code:null }(네트워크 · 모양 모름) */
async function call(path, init){
  let res;
  try{ res = await fetch(API + path, init); }catch(_){ return { ok: false, code: null, retryAfter: null, status: 0 }; }
  let body = null;
  try{ body = await res.json(); }catch(_){ body = null; }
  if(body && body.success === true && res.ok) return { ok: true, data: body.data, status: res.status };
  const ra = Number(res.headers.get('Retry-After'));
  const retryAfter = Number.isFinite(ra) && ra > 0 ? Math.min(ra, RETRY_AFTER_MAX_SEC) : null;
  const code = body && body.success === false && typeof body.code === 'string' ? body.code : (res.status === 429 ? 'TOO_MANY_REQUESTS' : null);
  return { ok: false, code, retryAfter, status: res.status };
}

function say(el, text, kind){
  el.textContent = text;
  el.className = 'lc-msg' + (kind ? ' ' + kind : '');
  el.hidden = !text;
}

/* ── 상태 ── */
let checkedCode = null;     // 확인을 통과한(claimable) 코드: 입력이 바뀌면 버린다
let busy = false;
let lockUntil = 0;          // 429 Retry-After 동안 버튼을 잠근다
let pending = null;         // 결과를 모르는 비밀번호 시도 { key, id }: 같은 코드 · 비밀번호로 다시 하면 같은 requestId

const els = {
  checkForm: $('checkForm'), code: $('code'), checkBtn: $('checkBtn'), checkMsg: $('checkMsg'), checkHint: $('checkHint'),
  claim: $('claim'), consent: $('consent'), googleBtn: $('googleBtn'), pwForm: $('pwForm'), pw: $('pw'), pw2: $('pw2'),
  pwBtn: $('pwBtn'), claimMsg: $('claimMsg'), done: $('done'), doneHow: $('doneHow'),
};

function locked(){ return busy || Date.now() < lockUntil; }
function refreshButtons(){
  const off = locked();
  els.checkBtn.disabled = off;
  els.googleBtn.disabled = off || !els.consent.checked;
  els.pwBtn.disabled = off || !els.consent.checked;
}
function lockFor(sec){
  if(!sec) return;
  lockUntil = Date.now() + sec * 1000;
  refreshButtons();
  setTimeout(refreshButtons, sec * 1000 + 50);
}

/* 결과를 모르는 시도(pending)는 코드가 바뀔 때만 버린다: 같은 코드로 다시 확인해도 같은 requestId 로 이어 보낸다 */
function resetClaim(nextCode){
  checkedCode = null;
  if(pending && pending.code !== nextCode) pending = null;
  els.claim.hidden = true;
  els.consent.checked = false;
  els.checkHint.hidden = true;
  say(els.claimMsg, '');
  refreshButtons();
}

els.code.addEventListener('input', () => { if(checkedCode) { resetClaim(normalizeCode(els.code.value)); say(els.checkMsg, ''); } });
els.consent.addEventListener('change', () => { refreshButtons(); if(els.consent.checked) preloadGoogle(); });

els.checkForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if(locked()) return;
  const code = normalizeCode(els.code.value);
  resetClaim(code);
  if(!code){ say(els.checkMsg, T.badCode, 'err'); return; }
  els.code.value = code;
  busy = true; refreshButtons();
  say(els.checkMsg, T.checking);
  const r = await call('/v2/legacy-claims/query', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ friendCode: code }),
  });
  busy = false; refreshButtons();
  if(!r.ok){
    if(r.code === 'TOO_MANY_REQUESTS'){ say(els.checkMsg, T.tooMany, 'err'); lockFor(r.retryAfter); return; }
    say(els.checkMsg, T.checkFailed, 'err');
    return;
  }
  const st = r.data && r.data.status;
  if(st === 'claimable'){
    checkedCode = code;
    say(els.checkMsg, T.claimable, 'ok');
    const hint = [];
    if(typeof r.data.nickname === 'string' && r.data.nickname) hint.push('닉네임 ' + r.data.nickname);
    const month = monthText(r.data.lastActiveMonth);
    if(month) hint.push('마지막 사용 ' + month);
    els.checkHint.textContent = hint.join(' · ');
    els.checkHint.hidden = !hint.length;
    els.claim.hidden = false;
    refreshButtons();
    preloadGoogle();
    return;
  }
  if(st === 'has_account' || st === 'not_found' || st === 'claimed'){ say(els.checkMsg, T[st], 'err'); return; }
  say(els.checkMsg, T.checkFailed, 'err');   // 모르는 status: 확인된 것으로 다루지 않는다
});

function finish(how){
  els.claim.hidden = true;
  els.checkForm.hidden = true;
  els.checkHint.hidden = true;
  say(els.checkMsg, '');
  els.doneHow.textContent = how;
  els.done.hidden = false;
}

function showClaimError(r){
  const text = (r.code && CLAIM_ERRORS[r.code]) || T.claimFailed;
  say(els.claimMsg, text, 'err');
  if(r.code === 'TOO_MANY_REQUESTS') lockFor(r.retryAfter);
}

/* 동의 · 확인된 코드가 없으면 보내지 않는다 */
function ready(){
  if(!checkedCode) return false;
  if(!els.consent.checked){ say(els.claimMsg, T.consent, 'err'); return false; }
  return true;
}

els.pwForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if(locked() || !ready()) return;
  const pw = els.pw.value;
  if(pw.length < PW_MIN || pw.length > PW_MAX){ say(els.claimMsg, T.weak, 'err'); return; }
  if(pw !== els.pw2.value){ say(els.claimMsg, T.mismatch, 'err'); return; }
  const code = checkedCode;
  const key = code + '\n' + pw;
  if(!pending || pending.key !== key) pending = { key, code, id: newRequestId() };
  busy = true; refreshButtons();
  say(els.claimMsg, T.sending);
  const r = await call('/v2/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ legacyFriendCode: code, legacyConsent: true, password: pw, requestId: pending.id }),
  });
  busy = false; refreshButtons();
  if(r.ok){ pending = null; els.pw.value = ''; els.pw2.value = ''; finish(T.donePw(code)); return; }
  if(attemptSettled(r)) pending = null;
  showClaimError(r);
});

/* SDK · auth 는 한 번만 만든다(initializeAuth 는 두 번 부르면 던진다). 실패하면 다음 부름이 다시 받는다.
   claimable · 동의 체크 때 미리 받아 둔다: 누른 순간 받으면 사파리가 팝업을 사용자 동작 밖으로 보고 막는다 */
let google = null;
function loadGoogle(){
  if(google) return google;
  google = Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js')]).then(([appMod, authMod]) => {
    const app = appMod.initializeApp(FIREBASE_CONFIG);
    /* 세션을 이 브라우저에 남기지 않는다(메모리만): 로그인은 앱에서 한다 */
    const auth = authMod.initializeAuth(app, { persistence: authMod.inMemoryPersistence, popupRedirectResolver: authMod.browserPopupRedirectResolver });
    return { auth, fb: authMod };
  });
  google.catch(() => { google = null; });
  return google;
}
/* 미리 받기: 실패는 누를 때 loadGoogle 이 다시 받고 그 실패를 화면에 보인다 */
function preloadGoogle(){ loadGoogle().catch(() => {}); }

els.googleBtn.addEventListener('click', async () => {
  if(locked() || !ready()) return;
  const code = checkedCode;
  busy = true; refreshButtons();
  say(els.claimMsg, T.sending);
  let auth, fb;
  try{ ({ auth, fb } = await loadGoogle()); }catch(_){
    busy = false; refreshButtons();
    say(els.claimMsg, T.googleFailed, 'err');
    return;
  }
  let idToken;
  try{
    const cred = await fb.signInWithPopup(auth, new fb.GoogleAuthProvider());
    idToken = await cred.user.getIdToken();
  }catch(err){
    busy = false; refreshButtons();
    const c = err && err.code;
    say(els.claimMsg, c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request' ? T.popupClosed
      : c === 'auth/popup-blocked' ? T.popupBlocked : T.googleFailed, 'err');
    await fb.signOut(auth).catch(() => {});
    return;
  }
  const r = await call('/v2/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + idToken },
    body: JSON.stringify({ legacyFriendCode: code, legacyConsent: true }),
  });
  await fb.signOut(auth).catch(() => {});
  busy = false; refreshButtons();
  if(r.ok){ finish(T.doneGoogle); return; }
  showClaimError(r);
});

refreshButtons();
