/* user-api.js — 🪪 계정 provider — 서버 user · invite · 탈퇴 미리보기 · 방문 기록 길(/v2) 한 벌 (검사 sim-user-api.js)
   [왜] 로그인 · 가입 · 이름 · 비밀번호 · 탈퇴 · 초대가 서버(API)로 옮겼다. 화면 · 흐름(login-flow.js · account.js · license-gate.js)은
     경로 · 본문 모양 · 오류 code 를 모르고 이 파일의 함수만 부른다 — 서버 계약이 바뀌면 여기 한 곳만 고친다.
   [모양] 모두 Promise. 성공은 서버 data(모양을 맞춘 값), 실패는 api-client.js 의 ApiError 그대로 던진다(«실패 ≠ 없음» — 부르는 쪽이 가른다).
     화면에 쓸 한 줄은 reasonOf(err) — 서버 code → 사용자 문구 표(REASONS) · 표에 없으면 kind 로(닿지 못함 · 그 밖).
   [길] 신원은 토큰뿐 — 경로에 내 코드를 싣지 않는다(/v2/me). 토큰 없이 여는 길은 셋: 초대 코드 확인 · 비밀번호 가입 · 방문 기록.
   classic script — api-client.js · request-id.js 다음 · login-flow.js · app.js 보다 먼저 싣는다(window.TwUserApi). Firebase 를 모른다. */
(function(){
'use strict';

const WITHDRAW_CONFIRM = '탈퇴';   // 서버 UserRequest.Withdrawal — 확인 글자(같아야 한다)
const ME_TIMEOUT_MS = 8000;        // 켤 때 «이 로그인의 계정» 묻기 — 읽기 기본(2.5초)보다 넉넉히(서버에 닿지 못함으로 보는 문턱)
const INVITE_RE = /^[A-Za-z0-9-]{4,32}$/;   // 입력칸 모양만 거른다(진짜 판정은 서버) — 경로에 실을 수 있는 글자만

/* 서버 code → 화면 한 줄. 서버 message 로 가르지 않는다(code 가 계약). */
const REASONS = Object.freeze({
  USER_CODE_NOT_BOUND: '이 로그인으로 가입한 계정이 없어요',
  USER_ALREADY_JOINED: '이미 가입한 로그인이에요',
  USER_WITHDRAWAL_PENDING: '탈퇴 정리가 아직 끝나지 않았어요. 잠시 뒤 다시 해 주세요',
  USER_INVITE_REQUIRED: '초대 코드가 필요해요',
  USER_WEAK_PASSWORD: '비밀번호는 6자 이상으로 정해 주세요',
  USER_ANONYMOUS_TOKEN: '가입을 마친 로그인으로만 할 수 있어요',
  USER_SIGNUP_CLOSED_TODAY: '오늘 가입 자리가 다 찼어요. 내일 다시 해 주세요',
  USER_RESERVED_NAME: '운영진과 헷갈리는 이름은 쓸 수 없어요',
  USER_PASSWORD_LOGIN_EXISTS: '이미 비밀번호가 있는 계정이에요',
  USER_NO_PASSWORD_LOGIN: '비밀번호가 없는 계정이에요. 먼저 비밀번호를 만들어 주세요',
  USER_REAUTH_REQUIRED: '한 번 더 로그인한 뒤 해 주세요',
  USER_GOOGLE_IN_USE: '이 구글 계정은 이미 다른 계정에 쓰이고 있어요',
  USER_GOOGLE_TOKEN_INVALID: '구글 확인이 맞지 않아요. 구글 계정을 다시 골라 주세요',
  USER_GOOGLE_ALREADY_LINKED: '이미 구글 계정이 연결되어 있어요',
  USER_GOOGLE_NONE: '연결된 구글 계정이 없어요. [연결하기]를 써 주세요',
  USER_GOOGLE_MISMATCH: '지금 연결된 구글 계정으로 골라 주세요',
  USER_GOOGLE_SAME: '지금 연결된 구글 계정과 같아요',
  USER_LOGIN_DELETED: '이 로그인은 더 쓸 수 없어요. 다시 로그인해 주세요',
  USER_CONFIRM_MISMATCH: '확인 글자 «' + WITHDRAW_CONFIRM + '» 를 그대로 입력해 주세요',
  USER_ADMIN_CANNOT_WITHDRAW: '관리자 계정은 탈퇴할 수 없어요',
  USER_AUTH_UNAVAILABLE: '로그인 서버에 지금 닿지 못했어요. 잠시 뒤 다시 해 주세요',
  USER_STORAGE_OWNER_UNAVAILABLE: '가입을 마치지 못했어요. 잠시 뒤 다시 해 주세요',
  INVITE_NOT_FOUND: '없는 초대 코드예요',
  INVITE_NOT_USABLE: '쓸 수 없는 초대 코드예요',
  INVITE_NO_QUOTA: '남은 초대장이 없어요',
  AUTH_REQUIRED: '로그인이 풀렸어요. 다시 로그인해 주세요',
  NO_TOKEN: '로그인이 풀렸어요. 다시 로그인해 주세요',
  TOO_MANY_REQUESTS: '시도가 너무 잦아요. 잠시 뒤 다시 해 주세요',
  SERVER_ADMIN_ONLY: '지금은 서버 점검 중이에요. 점검이 끝나면 다시 해 주세요',
});
const OFFLINE_REASON = '서버에 닿지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요';
const UNKNOWN_REASON = '서버에서 처리하지 못했어요. 잠시 뒤 다시 해 주세요';

function reasonOf(err){
  const code = String((err && err.code) || '');
  if(code && Object.prototype.hasOwnProperty.call(REASONS, code)) return REASONS[code];
  const kind = String((err && err.kind) || '');
  if(kind === 'unavailable' || kind === 'notReady' || !kind) return OFFLINE_REASON;
  return UNKNOWN_REASON;
}

/* 초대장 발급이 «신규 가입 상한이 다 참» 으로 거절됐는가 — 남은 초대장이 없는 것(INVITE_NO_QUOTA)과 다르다 */
function isSignupClosed(err){ return !!err && err.code === 'INVITE_SIGNUP_CLOSED'; }

/* 초대 확인 까닭(서버 InviteUsability — USABLE 이 아닐 때만 실려 온다) → 한 줄 */
const INVITE_UNUSABLE = Object.freeze({
  FULL: '이미 다 쓴 초대 코드예요',
  EXPIRED: '기한이 지난 초대 코드예요',
  PAUSED: '지금은 쓸 수 없는 초대 코드예요',
  NOT_FOUND: '없는 초대 코드예요',
});
const inviteReasonOf = (r) => INVITE_UNUSABLE[String(r || '')] || '쓸 수 없는 초대 코드예요';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

/* 서버 Me → 앱이 쓰는 모양. 꼭 있어야 할 칸(userCode · friendCode · version)이 없으면 null(받은 값을 믿지 않는다).
   storageFolder — 내 그림을 올리는 Storage 폴더 이름(서버가 정한 무작위 20자 · 주소에 사용자 코드가 드러나지 않게). 없거나 모양이 틀리면 null(모름 — 코드로 대신하지 않는다). */
const STORAGE_FOLDER_RE = /^[a-z0-9]{20}$/;
function meFrom(d){
  if(!isObj(d)) return null;
  const userCode = str(d.userCode), friendCode = str(d.friendCode);
  if(!/^u[0-9a-z]{8,40}$/i.test(userCode) || !friendCode || typeof d.version !== 'number') return null;
  const pp = isObj(d.presencePref) ? d.presencePref : {};
  /* 자리비움: 그림 + 크기 · 크기만 · 없음(null). url 키가 없으면 그림은 없다(null). */
  const awaySize = isObj(d.awayImage) && typeof d.awayImage.size === 'number' && isFinite(d.awayImage.size) ? d.awayImage.size : null;
  const awayUrl = isObj(d.awayImage) && str(d.awayImage.url) ? d.awayImage.url : null;
  const away = (awayUrl || awaySize !== null) ? { url: awayUrl, size: awaySize } : null;
  return {
    userCode, friendCode,
    storageFolder: STORAGE_FOLDER_RE.test(str(d.storageFolder)) ? d.storageFolder : null,
    displayName: str(d.displayName),
    awayImage: away,
    presencePref: { locked: pp.locked === true, online: pp.online !== false },
    hasPasswordLogin: d.hasPasswordLogin === true,
    admin: d.admin === true,
    premium: d.premium === true,
    version: d.version,
  };
}

/* 서버 기기 한 줄 → { deviceId, os(null = 모름), claimedAt, lastSeenAt }(ISO 글자). 기기 id 가 없으면 null */
function deviceFrom(d){
  if(!isObj(d) || !str(d.deviceId)) return null;
  return { deviceId: d.deviceId, os: str(d.os) || null, claimedAt: str(d.claimedAt) || null, lastSeenAt: str(d.lastSeenAt) || null };
}
const DEVICE_LIMIT = 'USER_DEVICE_LIMIT';   // 서버 code — 계정의 등록 PC 가 서버가 정한 상한까지 다 참
/* 등록 실패가 «등록 PC 가 다 참» 이면 가장 오래 안 쓴 기기(err.items[0]), 아니면 null */
function limitOldestOf(err){
  if(!err || err.code !== DEVICE_LIMIT || !Array.isArray(err.items)) return null;
  return deviceFrom(err.items[0]);
}

/** @param {{ api: () => { get: Function, post: Function, put: Function, patch: Function, del: Function }, newId: () => string }} deps
 *   api 는 로그인 통로(TwApi.authed — 쉬기 없음 · 토큰 · 기기 머리). 토큰 없는 길은 opts.auth:false 로 같은 통로를 쓴다. */
function createUserApi(deps){
  const api = deps.api;
  const newId = deps.newId;

  async function me(){ return meFrom(await api().get('/v2/me', { auth: true, timeoutMs: ME_TIMEOUT_MS })); }

  /* 가입 — 비밀번호 길(토큰 없음 · requestId 필수) 또는 구글 길(지금 로그인 토큰). inviteCode 는 있을 때만 싣는다. */
  async function joinWithPassword(o){
    const body = { password: String(o.password || ''), requestId: o.requestId || newId() };
    if(o.inviteCode) body.inviteCode = o.inviteCode;
    return meFrom(await api().post('/v2/users', body, { auth: false }));
  }
  async function joinWithGoogle(o){
    const body = {};
    if(o && o.inviteCode) body.inviteCode = o.inviteCode;
    return meFrom(await api().post('/v2/users', body));
  }

  /* 내 계정 고치기 — { version, displayName?, presencePref?:{ locked, online } }. 칸을 안 실으면 그대로. */
  async function updateMe(patch){ return meFrom(await api().patch('/v2/me', patch)); }

  /* 자리비움 그림 — 올리기(Storage)는 앱이 하고 주소 · 크기만 서버로. size 는 60 · 80 · 100(서버가 판정). 모두 내 계정(Me)을 돌려준다.
     setAwayImage: 그림 + 크기 · setAwaySize: 크기만(그림이 없어도 됨) · clearAwayImage: 그림만 지운다(크기는 남는다) */
  async function setAwayImage(url, size){ return meFrom(await api().put('/v2/me/away-image', { url, size })); }
  async function setAwaySize(size){ return meFrom(await api().patch('/v2/me/away-image', { size })); }
  async function clearAwayImage(){ return meFrom(await api().del('/v2/me/away-image')); }

  async function attachPasswordLogin(password){ return meFrom(await api().post('/v2/me/password-login', { password: String(password || '') })); }
  /* 구글 붙이기 · 바꾸기 — 서버가 Identity Toolkit 으로(앱이 Firebase 에 직접 붙이지 않는다 — 서버가 «남의 계정 구글» 을 가른다). 답은 바뀐 Me */
  async function linkGoogle(googleIdToken){ return meFrom(await api().post('/v2/me/google', { googleIdToken: String(googleIdToken || '') })); }
  async function changeGoogle(currentGoogleIdToken, newGoogleIdToken){
    return meFrom(await api().put('/v2/me/google', { currentGoogleIdToken: String(currentGoogleIdToken || ''), newGoogleIdToken: String(newGoogleIdToken || '') }));
  }
  async function changePassword(newPassword){ await api().post('/v2/me/password', { newPassword: String(newPassword || '') }); return true; }

  /* 탈퇴 미리보기 → { items, files(null = 셀 수 없음), byContext } · 탈퇴(202) */
  async function withdrawalPreview(){
    const d = await api().get('/v2/me/withdrawal-preview', { auth: true });
    if(!isObj(d)) return null;
    return { items: Math.max(0, num(d.items, 0)), files: (typeof d.files === 'number' && d.files >= 0) ? d.files : null,
      byContext: Array.isArray(d.byContext) ? d.byContext.filter(isObj).map((c) => ({ context: str(c.context), count: num(c.count, 0) })) : [] };
  }
  async function withdraw(){ await api().post('/v2/me/withdrawal', { confirm: WITHDRAW_CONFIRM }); return true; }

  /* 초대 코드 확인(토큰 없음) → { usable, reason }. 모양이 틀린 입력은 서버에 묻지 않는다. */
  async function checkInvite(code){
    const c = String(code || '').trim().toUpperCase();
    if(!INVITE_RE.test(c)) return { usable: false, reason: 'NOT_FOUND', code: c };
    const d = await api().get('/v2/invites/' + encodeURIComponent(c), { auth: false });
    return { usable: !!(isObj(d) && d.usable === true), reason: isObj(d) ? str(d.reason) || null : null, code: c };
  }
  /* 내 초대 → { invitesLeft(null = 무제한), signupOpen(false = 신규 가입 상한이 다 차 발급이 막힘 · null = 모름), invites:[{code, used, createdAt}] } · 새 초대장 → { code } */
  async function myInvites(){
    const d = await api().get('/v2/me/invites', { auth: true });
    if(!isObj(d)) return null;
    return { invitesLeft: (typeof d.invitesLeft === 'number') ? d.invitesLeft : null, signupOpen: (typeof d.signupOpen === 'boolean') ? d.signupOpen : null, invites: Array.isArray(d.invites) ? d.invites.filter(isObj) : [] };
  }
  async function createInvite(requestId){
    const d = await api().post('/v2/me/invites', { requestId: requestId || newId() });
    return { code: isObj(d) ? str(d.code) : '' };
  }

  /* 이 PC 등록(계정마다 PC 는 서버가 정한 상한까지) — { deviceId, session, os, replaceOldest? } → { deviceId, os, claimedAt, lastSeenAt, removed }.
     상한이 다 찼으면 409 USER_DEVICE_LIMIT 를 그대로 던진다(err.items[0] = 가장 오래 안 쓴 기기 — deviceFrom 으로 읽는다).
     replaceOldest 는 사용자에게 보여 준 그 기기 id 일 때만 서버가 지운다(그사이 바뀌었으면 또 409). */
  async function registerDevice(o){
    const body = { deviceId: String(o.deviceId || ''), session: String(o.session || ''), os: String(o.os || '') };
    if(o.replaceOldest) body.replaceOldest = String(o.replaceOldest);
    const d = await api().post('/v2/me/devices', body);
    return Object.assign(deviceFrom(d) || {}, { removed: isObj(d) && str(d.removed) ? d.removed : null });
  }
  /* 내 기기 목록(«내 기기» 화면 자리 — 아직 화면 없음) → [{ deviceId, os, claimedAt, lastSeenAt, current }] */
  async function myDevices(){
    const d = await api().get('/v2/me/devices', { auth: true });
    const list = isObj(d) && Array.isArray(d.devices) ? d.devices : [];
    return list.map((x) => { const v = deviceFrom(x); return v ? Object.assign(v, { current: x.current === true }) : null; }).filter(Boolean);
  }

  /* 친구코드로 찾기 → [{ userCode, displayName }](0 또는 1명) */
  async function findByFriendCode(code){
    const d = await api().get('/v2/users?friendCode=' + encodeURIComponent(String(code || '').trim().toUpperCase()), { auth: true });
    return Array.isArray(d) ? d.filter((x) => isObj(x) && str(x.userCode)).map((x) => ({ userCode: x.userCode, displayName: str(x.displayName) })) : [];
  }

  /* 👑 테마 «내 색» — 통째 읽기 · 쓰기 → { themeCustom: { default?: { a, b }, bubble?: { a, b } }, version }(판이 숫자가 아니면 null).
     쓰기는 읽은 판을 싣는다 — 판이 다르면 409 CONCURRENT_UPDATE · 프리미엄 아님 403 PREMIUM_REQUIRED · 모양 400 을 그대로 던진다. {} 면 지운다(판 +1). */
  async function getTheme(){ return themeFrom(await api().get('/v2/me/theme-custom', { auth: true })); }
  async function putTheme(version, themeCustom){ return themeFrom(await api().put('/v2/me/theme-custom', { version, themeCustom })); }

  /* 방문 기록(204) — 로그인돼 있으면 토큰을 싣고, 토큰이 없거나 거절되면 토큰 없이 한 번 더(익명 방문으로 센다). */
  async function visit(){
    try{ await api().post('/v2/metrics/visits', undefined); }
    catch(e){
      if(!(e && e.kind === 'auth')) throw e;
      await api().post('/v2/metrics/visits', undefined, { auth: false });
    }
    return true;
  }

  return { me, joinWithPassword, joinWithGoogle, updateMe, setAwayImage, setAwaySize, clearAwayImage, attachPasswordLogin, linkGoogle, changeGoogle, changePassword,
    withdrawalPreview, withdraw, checkInvite, myInvites, createInvite, registerDevice, myDevices, findByFriendCode, getTheme, putTheme, visit,
    reasonOf, inviteReasonOf, isSignupClosed };   // 화면 문구 표도 같이 — 부르는 쪽이 통로 하나만 받게
}

function themeFrom(d){
  if(!isObj(d) || typeof d.version !== 'number' || !isFinite(d.version)) return null;
  return { themeCustom: isObj(d.themeCustom) ? d.themeCustom : {}, version: d.version };
}

/* 👑 내 색 계정 사본 provider — theme-ui.js 가 받는 모양(load → obj | {}(없음) | null(못 읽음) · save → SAVED | CONFLICT | FAILED).
   판은 여기 한 곳에서 든다 — 읽은(쓴) 판을 다음 쓰기에 싣는다. 판을 모르면(아직 안 읽음 · 409 뒤 · 실패 뒤) 쓰기 전에 먼저 읽는다.
   판은 읽은 사람(uid)과 같이 든다 — 계정을 바꾸면 앞 사람 판을 다음 사람 쓰기에 싣지 않게(신원 자체는 토큰뿐).
   CONFLICT 는 다른 PC 가 먼저 바꾼 것 — 부르는 쪽이 다시 읽어 그 값을 쓴다(이 PC 것으로 덮지 않는다). */
const THEME_SAVED = 'saved', THEME_CONFLICT = 'conflict', THEME_FAILED = 'failed';
function createThemeCustomSync(ua){
  let held = null;   // { uid, version } — 마지막으로 읽은 · 쓴 판
  async function load(uid){
    let r = null;
    try{ r = await ua.getTheme(); }catch(_){ held = null; return null; }
    if(!r){ held = null; return null; }
    held = { uid, version: r.version };
    return r.themeCustom;
  }
  async function save(uid, obj){
    if(!(held && held.uid === uid) && (await load(uid)) === null) return THEME_FAILED;
    try{
      const r = await ua.putTheme(held.version, obj);
      held = r ? { uid, version: r.version } : null;
      return THEME_SAVED;
    }catch(e){
      held = null;
      return e && e.code === 'CONCURRENT_UPDATE' ? THEME_CONFLICT : THEME_FAILED;
    }
  }
  return { load, save };
}

const out = { WITHDRAW_CONFIRM, ME_TIMEOUT_MS, INVITE_RE, REASONS, OFFLINE_REASON, UNKNOWN_REASON, INVITE_UNUSABLE, DEVICE_LIMIT,
  THEME_SAVED, THEME_CONFLICT, THEME_FAILED,
  reasonOf, inviteReasonOf, meFrom, deviceFrom, themeFrom, limitOldestOf, createUserApi, createThemeCustomSync };
if(typeof window !== 'undefined'){
  /* 앱 한 벌 — 통로 · 요청 번호는 부를 때 찾는다(싣는 차례가 바뀌어도 만들 때 던지지 않게) */
  out.store = createUserApi({ api: () => window.TwApi.authed, newId: () => window.TwRequestId.newId() });
  out.themeCustom = createThemeCustomSync(out.store);
  window.TwUserApi = out;
}
if(typeof module !== 'undefined' && module.exports) module.exports = out;
})();
