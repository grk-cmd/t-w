/* account.js — 🔑 계정 — 구글 로그인 · 친구코드 로그인 · 로그아웃 · 신원 지우기 · 서버 계정으로 이 PC 맞추기
   app.js «🔑 구글 로그인 (계정)» · «🧹 신원을 놓을 때 이 기기에서 지우는 것» · «📤 계정 이전 / 연동 / 연동 해제(걷은 흔적)» 세 구역 본문을 그대로 옮긴 모듈이다(앱 FSD 23번 — docs/APP_FSD_MAP.md).
   ★ 다시 대입되거나 뒤에서 선언되는 값은 deps 의 읽는 함수(…())로, 바꾸는 값은 쓰는 함수(setFocusTodaySec · setExtraSeatSlots)로 받는다.
   ★ app.js 함수 4개는 화살표로 받는다(나중에 선언된 함수도 부를 때 찾는다).
   ★ 신원 핵심(로그인 이메일 · 저장 키 · 친구코드 모양 · 신원 놓음)과 라이선스 저장 키는 account-state.js 에서 받는다(모듈 순환 끊기 5).
   ★ 캐릭터(슬롯 · 보관함)와 가챠는 서버가 원본이다 — 로그아웃은 못 올린 캐릭터 고침만 올리고(closet.flushSlots) 메모리를 비운다(이 PC 에 지울 캐릭터 저장본이 없다).
   ★ 0.13 — 로그인 · 가입 판정은 login-flow.js(서버 GET /v2/me), 여기는 그 결과로 이 PC 를 맞춘다(_enterAccount). 계정 이전 사본(accountSnap)으로 복원하던 길은 걷었다 —
     다른 PC 이어받기는 같은 계정 로그인으로 끝난다(서버가 원본).
   ★ 밖에서 부르는 이름: _enterAccount · _loginDoFriendCode · _loginDoGoogle · _loginDoLogout · _loginDoDeleteAccount · _withdrawPreview · _wipeAccountLocal · withdrawing · refreshAccountTab — app.js 는 accountMod.이름 으로 부른다.
   ⚠️ document · window · firebaseAPI · localStorage 등 브라우저 · 다른 모듈 전역은 예전처럼 전역 이름으로 쓴다(app.js 앞에 싣는 classic script).
   ⚠️ 전역 이름은 TwAccount — 크로미움 내장 전역과 겹치지 않게 Tw 접두사(#103).
   검사: checks/sim-account.js */
(function(){

function createAccount(deps){
const BELL_SEEN_KEY = deps.BELL_SEEN_KEY;
const asyncPrompt = deps.asyncPrompt;   // 비밀번호 다시 확인 창(shared/async-prompt.js — secret · validate 옵션)
const notifyError = deps.notifyError;
const accountLegacyStore = deps.accountLegacyStore;   // 🗂️ 계정별 칸 — 로그아웃 때 아직 PC 칸에 남은 옛 값을 지우기 전에 옮기려고 migrateLegacy 만 부른다
const INBOX_BC_READ_KEY = deps.INBOX_BC_READ_KEY;
const LICENSE_REQ_ID_KEY = 'tw.licenseReqId';   // 0.12 옛 요청 번호 — 요청 화면은 걷었고 남은 값만 지운다
const MY_FRIEND_CODE_KEY = deps.MY_FRIEND_CODE_KEY;
const MY_FRIEND_CODE_PREV_KEY = deps.MY_FRIEND_CODE_PREV_KEY;
const MY_USER_ID_KEY = deps.MY_USER_ID_KEY;
const USER_NAME_KEY = deps.USER_NAME_KEY;
const _focusTodaySec = deps._focusTodaySec;   // 읽는 함수
const unsentSec = deps.unsentSec;   // 읽는 함수 — 아직 서버에 못 올린 집중 시간(초)
const leaveFlush = deps.leaveFlush;   // 🚪 떠나기 전 저장 기다리기(shared/leave-flush.js — 앱 끄기와 같은 8초 상한)
const flushFocus = deps.flushFocus;   // 로그아웃 올리기 — 못 올린 집중 시간 한 번(focus-progress.js)
const _rememberOldFriendCode = deps._rememberOldFriendCode;
const _setMyUserId = deps._setMyUserId;
const closetMod = deps.closetMod;   // 읽는 함수 — 서버 원본 옷장(character/closet.js)
const extraSeatSlots = deps.extraSeatSlots;   // 읽는 함수
const gachaMod = deps.gachaMod;   // 읽는 함수
const getMyUserId = deps.getMyUserId;
const acctStateMod = deps.acctStateMod;   // 🪪 계정 핵심 상태(account-state.js) — 라이선스 저장 키 · 초대 통과 · 프리미엄 · 신원 놓음
const setAcctDetached = deps.setAcctDetached;   // 쓰는 함수 — 신원을 놓을 때
const LOGIN_EMAIL_KEY = deps.LOGIN_EMAIL_KEY;   // 🪪 신원 핵심(account-state.js) — 로그인 이메일 · Auth uid 저장 키 · 친구코드 모양
const LOGIN_UID_KEY = deps.LOGIN_UID_KEY;
const getMyLoginEmail = deps.getMyLoginEmail;
const FRIEND_CODE_LOGIN_RE = deps.FRIEND_CODE_LOGIN_RE;
const plMod = deps.plMod;
const mhScheduler = deps.mhScheduler;   // 📅 스케줄러 — 계정을 놓을 때 비운다(다음 계정 것은 로그인 뒤 다시 켠 부팅이 받는다)
const bookshelfStore = deps.bookshelfStore;   // 📚 책장(bookshelf-store.js) — 로그아웃 올리기(flush) · 계정을 놓을 때 비운다(reset)
const myhomeStore = deps.myhomeStore;   // 🏠 마이홈 페이지(myhome-store.js) — 로그아웃 올리기(flush) · 계정을 놓을 때 비운다(reset)
const giftBox = deps.giftBox;   // 🎁 선물 상태 주인(gift-box.js) — 계정을 놓을 때 비운다(reset)
const mallangStore = deps.mallangStore;   // 🧸 말랑이 칸(mallang-store.js) — 로그아웃 올리기(flush) · 계정을 놓을 때 비운다(reset)
const bugBoardReset = deps.bugBoardReset;   // 🐞 버그제보 게시판(bug-board-ui.js) — 계정을 놓을 때 배지 · 목록 · 쓰던 글을 비운다
const toast = deps.toast;
const googleConfirmMod = deps.googleConfirmMod;   // 🔑 구글을 계정에 처음 붙이기 전에 묻기(google-confirm.js)
const tricksMod = deps.tricksMod;
const weeklyChal = deps.weeklyChal;   // 읽는 함수
const loginFlowMod = deps.loginFlowMod;   // 🔑 로그인 흐름(login-flow.js) — 로그인 · 서버 가입 확인 · realtime · 로그아웃
const sessionLost = deps.sessionLost;   // () => boolean — 이 PC 연결이 서버에서 끊겼나(realtime sessionLost · deviceRemoved) · 그 접속 표시는 지금 연결된 PC 것
const ME_CACHE_KEY = deps.ME_CACHE_KEY;   // 내 계정 사본(login-flow.js) — 계정 몫이라 로그아웃이 지운다
const userApiMod = deps.userApiMod;   // 🪪 계정 provider(user-api.js) — 비밀번호 붙이기 · 바꾸기 · 탈퇴 · 화면 문구(reasonOf)
const setFocusTodaySec = deps.setFocusTodaySec;   // 쓰는 함수
const setExtraSeatSlots = deps.setExtraSeatSlots;   // 쓰는 함수

/* 🪪 서버가 돌려준 계정(me)으로 이 PC 를 맞춘다 — 켤 때 확인 · 로그인 · 가입이 같이 부르는 한 곳.
   login: { email, uid } — 이 PC 의 로그인 표시(계정 탭 얼굴 · 진단). 친구코드 · 이름은 서버 값이 정본이다.
   돌려주는 것: { ok, switched } — switched 면 이번 실행은 다른 uid 로 돌았다 = 부르는 쪽이 앱을 다시 켠다.
   ★ 이 PC 에 다른 코드가 있었을 때 — 그 코드로 **로그인했던** PC(로그인 표시가 있음)면 남의 계정일 수 있어 로그아웃처럼 전부 내려놓는다.
     로그인한 적 없이 쓰던 코드(0.12 의 묶이지 않은 사용자 — 서버로 옮기지 않았다)면 같은 사람으로 보고 신원 키만 바꾼다 —
     이 PC 의 캐릭터는 0.13 첫 실행(first-run-013.js 의 legacy-sync)이 이 계정으로 올린다.
   ⚠️ uid 기록은 `_setMyUserId` 하나로. 못 쓰면 실패 — 부르는 쪽이 로그인도 놓는다. */
const IDENTITY_KEYS = () => [MY_FRIEND_CODE_KEY, MY_FRIEND_CODE_PREV_KEY];
function _enterAccount(me, login){
  if(!me || !me.userCode) return { ok:false, reason:'계정을 확인하지 못했어요. 다시 시도해 주세요' };
  let before = null; try{ before = localStorage.getItem(MY_USER_ID_KEY); }catch(_){}
  const switched = before !== me.userCode;
  if(switched && before){
    if(getMyLoginEmail()) _wipeAccountLocal();
    else for(const k of IDENTITY_KEYS()){ try{ localStorage.removeItem(k); }catch(_){} }
  }
  if(switched && !_setMyUserId(me.userCode)) return { ok:false, reason:'이 기기에 계정을 저장하지 못했어요. 다시 시도해 주세요' };
  try{
    localStorage.setItem(LOGIN_EMAIL_KEY, (login && login.email) || '');
    localStorage.setItem(LOGIN_UID_KEY, (login && login.uid) || '');
  }catch(_){}
  let old = null; try{ old = localStorage.getItem(MY_FRIEND_CODE_KEY); }catch(_){}
  if(old && old !== me.friendCode) _rememberOldFriendCode(old);   // 진단 기록 — 코드가 바뀌었다는 제보가 오면 본다
  try{ localStorage.setItem(MY_FRIEND_CODE_KEY, me.friendCode); }catch(_){}
  try{ if(me.displayName) localStorage.setItem(USER_NAME_KEY, me.displayName); else localStorage.removeItem(USER_NAME_KEY); }catch(_){}   // 서버에 이름이 없으면 옛 사본도 지운다
  return { ok:true, switched };
}
/* 로그인 흐름의 결과 → 이 PC 맞추기. 못 맞추면 로그인도 놓는다 — «로그인은 됐는데 이 기기는 딴 사람» 을 남기지 않는다. */
async function _afterLogin(r){
  const e = _enterAccount(r.me, loginFlowMod.identity());
  if(!e.ok){ try{ await loginFlowMod.logout(); }catch(_){} return e; }
  return { ok:true, switched:e.switched, email:r.email || null, me:r.me };
}

/* 구글 로그인 — 구글 창(main) → Auth → 서버 가입 확인(login-flow.js) → 이 PC 맞추기.
   @return { ok, switched, email } · { ok:false, needCode }(이 구글로 가입한 계정이 없다 — 초대 코드로 가입) · { ok:false, canceled }(창을 그냥 닫음 — 조용히) */
async function _loginDoGoogle(){
  const r = await loginFlowMod.loginGoogle();
  if(r.ok) return _afterLogin(r);
  if(r.state === 'signup') return { ok:false, needCode:true, reason:'이 구글 계정으로 가입한 기록이 없어요. 초대 코드를 넣어 주세요' };
  return { ok:false, canceled:!!r.canceled, reason:r.reason || (r.canceled ? '' : '로그인에 실패했어요') };
}

/* 🔑 친구 코드 + 비밀번호 로그인 → 이 PC 맞추기. @return { ok, switched } — switched 면 부르는 쪽이 다시 켠다. */
async function _loginDoFriendCode(code, password){
  const r = await loginFlowMod.loginPassword(code, password);
  if(!r.ok) return { ok:false, reason:r.reason || '로그인에 실패했어요' };
  return _afterLogin(r);
}

/* 로그아웃 — Auth 세션만 끊는 게 아니라 **이 기기의 신원까지 놓는다.**
   [왜 그렇게까지 하는가] 세션만 끊으면 로컬 유저 코드가 그대로 남아, 로그아웃한 뒤에도
     그 계정의 마이홈·친구가 계속 보인다. 한 컴퓨터를 나눠 쓸 때 다음 사람이 앞사람 계정을
     그대로 보게 된다는 뜻이다. 그래서 계정 연동 해제(acctUnlinkYes)와 **같은 자리를 지운다.**
   ★ 예전에 해제가 무서웠던 이유(돌아오려면 유저 코드 22자리와 비밀번호가 필요했다)는
     이제 없다 — 게이트에 구글 버튼이 있어서 클릭 한 번으로 돌아온다. 계정은 서버에 그대로다. */

const ACCOUNT_LOCAL_KEYS = ()=>[
  /* 신원 */
  MY_USER_ID_KEY, MY_FRIEND_CODE_KEY, LOGIN_EMAIL_KEY, LOGIN_UID_KEY, ME_CACHE_KEY,
  MY_FRIEND_CODE_PREV_KEY,     // 이 기기가 버린 코드 기록(진단용) — 다음 사람에게는 남의 코드다
  /* 라이선스 — 0.12 옛 값 중 요청 번호만 지운다. tw.licenseKey 는 지우지 않는다 —
     첫 실행(first-run-013.js licenseKey 단계)이 서버에 올린 뒤에야 지운다(올리기 전에 로그아웃이 지우면 키를 잃는다).
     tw.licenseOptOut(이 기기에서 해제 표시)도 남긴다 — 0.13 표시는 그 라이선스 id 에만 걸리고, 0.12 값은 켜고 첫 확인에서 바꾸거나 지워(license-premium.js) 다른 계정에 남지 않는다. */
  LICENSE_REQ_ID_KEY,   // 🎫 옛 값 지움
  /* 오늘치 · 못 올린 집중 시간은 계정별 칸(shared/account-store.js)이라 여기서 지우지 않는다 — 계정을 바꾸면 다른 칸이 열린다. */
  /* 캐릭터는 서버가 원본이라 이 PC 에 지울 저장본이 없다. 올리기 캐시 둘은 users/{uid}/ 경로의 URL 이라
     **다른 uid 가 물려받으면 남의 Storage 를 가리킨다** — 반드시 같이 지운다. 지금 슬롯 · 자리 추가 슬롯은 계정 칸(S-4a)이라 여기 없다. */
  'tw.slotGlbUrls', 'tw.roomFaceUrls',
  'tw.accentCustom', 'tw.accentCustomDirty',   // 👑 테마 내 색 — 계정 것(로그인 뒤 pullCustom 이 서버 사본을 받아온다) · 못 올린 표시
  /* ⚠️ SLOTS_BAK_KEY(덮어쓰기 직전 백업)는 **일부러 빼 두었다.** 위 ⚠️ 의 「돌아오는 길이 없는
     항목을 여기 넣으면 로그아웃이 곧 삭제」가 그 이유다 — 백업은 정의상 서버에 없는 것이라
     지우면 그것으로 끝이다. 남의 캐릭터를 주워 가는 길은 restoreSlotsBackup 의 uid 대조로 막는다.
     (빠뜨린 것으로 보고 넣지 말 것 — 제보 3-7) */
  /* 플레이리스트 — 목록은 서버가 원본이라 이 PC 에 두지 않는다(옛 목록 이름은 첫 실행이 지운다). 지금 고른 목록 번호는 계정 칸(S-4a)이라 여기 없다.
     볼륨·반복·미니미·창 위치는 기기 설정이라 남긴다. */
  /* 프로필·읽음 표시 — 이름은 스냅샷(r.name), 나머지는 새로 쌓이면 된다. */
  USER_NAME_KEY,   // 커스텀 상태 · 상태 · 자리비움 종류는 계정 칸(S-4a)이라 여기 없다
  BELL_SEEN_KEY, INBOX_BC_READ_KEY, tricksMod.BONK_DAY_KEY,
  'tw.bugDrafts',              // 📝 버그 제보 임시저장 — 그 계정이 쓰던 글이라 다음 사람에게 남기지 않는다
  'tw.roomInviteLast',         // 🙋 마지막으로 받은 방 초대 줄(invite-notice.js) — 다음 사람에게 남의 초대가 보이지 않게
];
/* 접두어로 쌓이는 키(방마다 하나)는 계정 칸으로 옮겼다(shared/account-store.js MOVED_KEY_PREFIXES) — 로그아웃이 지우지 않는다. 계정 칸은 칸 이름이 달라 다음 사람에게 섞이지 않는다. */

/* 📤 지우기 전에 올린다 — 이 기기가 마지막으로 쌓은 것(≤10분치 시간·마지막 뽑기·저장한 캐릭터)을
   서버에 실어 보낸다. 실패는 여기서 판단하지 않는다 — 아래 검문(_acctPreflight)이 결과로 본다.
   ⚠️ 무한정 기다리지 않는다(8초 상한 — 앱 끄기와 같은 한 벌 shared/leave-flush.js). 슬롯 push 는 얼굴 업로드가 딸려 있어 느릴 수 있다.
   상한에 걸렸는지(timedOut)를 돌려준다 — 검문이 «아직 올리는 중» 과 «서버가 거부» 를 다른 말로 하기 위해. */
async function _acctFlushToServer(){
  return leaveFlush.flushWithin([
    () => flushFocus(),   // ⏱ 못 올린 집중 시간 한 번 — 계정을 놓으면 버려지므로
    () => weeklyChal().flush(),   // 👑 도는 달성표 쓰기(시작 · 수정 · 오늘 달성 · 보상)가 끝나기를 기다린다
    () => plMod.flushPending(getMyUserId()),   // 🎵 못 올린 목록 고침 한 번 — 계정을 놓으면 버려지므로
    () => myhomeStore.flush(),   // 🏠 저장 중이거나 못 올린 마이홈 페이지 고침 한 번
    () => bookshelfStore.flush(),   // 📚 저장 중이거나 못 올린 책장 고침 한 번
    () => mallangStore.flush(),   // 🧸 저장 중이거나 못 올린 말랑이 칸 고침 한 번
    /* 슬롯은 아직 못 올린 고침만 올린다(3초 묶음을 기다릴 이유가 없다). 도는 쓰기가 있으면 끝난 뒤 남은 고침을 올린다 · 받기 전이면 즉시 돌아온다. */
    async () => { await closetMod().waitFlush(); return closetMod().flushSlots(); },
  ]);
}

/* 🛂 검문 — «로컬에만 있는 소지품» 이 남아 있으면 지우지 않는다.
   [왜 막는가] 규칙이 거부한 기기(비밀번호 연동만 한 기기 · 세션이 풀린 기기)는 push 가 조용히 실패한다.
     그 상태로 지우면 로그아웃이 곧 삭제다. 막고 이유를 말하는 쪽이 낫다 — 로그인 한 번이 복구다.
   ⚠️ 읽기 실패(null)도 «모른다» 이므로 막는다. 네트워크가 없는 한 순간에 지우는 것이 더 큰 사고다.
   [2026-09-20 · §2 제보 1] 세 가지가 바뀌었다.
     ① **첫 실패에서 끝내지 않고 전 항목을 센다** — 사용자에게 «이 컴퓨터에만 있는 것» 을 이름과 개수로
        전부 말해야 강제 로그아웃을 눈 뜨고 고를 수 있다(예전엔 첫 항목 하나만 말했다).
     ② **null 과 0 을 가른다.** firebase-init 의 읽기 함수는 실패를 null 로, «없다» 를 0/빈 값으로 돌려준다
        (syncSlotsToServer 가 이미 그 규약으로 `if(sTs === null) return` 을 쓴다). 예전엔 `!(ts > 0)` 하나로
        묶어서 둘 다 «올리지 못했어요» 가 됐다 — 규약을 바꾸지 않고 **읽는 쪽에서** 가른다.
     ③ **kind** — 'offline'(API 없음) · 'unknown'(확인 못 함) · 'timeout'(8초 상한에 걸린 뒤의 «없다»)
        · 'denied'(올렸는데 없다). 부르는 쪽이 문구를 이걸로 고른다.
   @return { ok:true } | { ok:false, reason, kind, items:[{label, reason, kind}], timedOut } — reason 은 첫 항목의 것(호환) */
async function _acctPreflight(uid, opt){
  const timedOut = !!(opt && opt.timedOut);
  const items = [];
  const push = (label, reason, kind) => items.push({ label, reason, kind });
  /* 로컬 개수부터 — 오프라인이어도 «무엇이 사라지는지» 는 말할 수 있어야 한다. */
  let nSlots = 0, gapMin = 0;
  /* 받기 전이면 0(쓴 것이 없다) — 던지면 «모름»: 0 으로 치지 않고 막는다(위 ⚠️ 와 같은 까닭) */
  try{ nSlots = closetMod().unsavedCount(); }
  catch(e){ notifyError('E-ACC-09', e); push('캐릭터', '다 저장됐는지 확인하지 못했어요', 'unknown'); }
  const hasSlots = nSlots > 0;
  const lblSlots = '캐릭터 ' + nSlots + '개';
  const api = window.firebaseAPI;
  if(!api){
    if(hasSlots) push(lblSlots, '네트워크 연결이 필요해요', 'offline');
    return { ok:false, reason:'네트워크 연결이 필요해요', kind:'offline', items, timedOut };
  }
  /* 🧍 캐릭터 — 못 올린 고침이 남아 있으면 막는다(올리기를 이미 한 번 해 본 뒤라 «올리지 못했어요»). */
  if(hasSlots) push(lblSlots, '캐릭터 고침을 서버에 올리지 못했어요', timedOut ? 'timeout' : 'denied');
  /* 🕒 집중 시간 — 올리기 뒤에도 못 올린 몫이 남았으면 막는다(2분은 왕복 사이에 쌓이는 폭). */
  const gap = unsentSec();
  if(gap > 120){
    gapMin = Math.max(1, Math.round(gap / 60));
    push('집중 시간 ' + gapMin + '분', '집중 시간을 서버에 올리지 못했어요', timedOut ? 'timeout' : 'denied');
  }
  if(!items.length) return { ok:true, items:[] };
  const kind = items.some(i => i.kind === 'unknown') ? 'unknown'
             : items.some(i => i.kind === 'timeout') ? 'timeout' : 'denied';
  return { ok:false, reason: items[0].reason, kind, items, timedOut };
}

/* 🧹 신원을 놓으면 이 기기는 빈 기기가 된다 — 계정에 딸린 것은 지우고, 기기 설정 · 카탈로그는 이 컴퓨터 것이라 남긴다.
   ⚠️ 목록을 늘리거나 줄일 땐 항목마다 «다시 로그인하면 돌아오는가» 를 볼 것 — 돌아오는 길이 없으면 로그아웃이 곧 삭제가 된다. */
/* 🧹 실제로 지운다 — localStorage 와 **메모리** 둘 다.
   [왜 메모리까지] 이 뒤 700ms 안에 재시작하지만, 그 사이 beforeunload 가 돈다
     (포커스 올리기 · _chalSave). 메모리에 옛 값이 있으면 그 한 번이 지운 키를 도로 쓴다.
   ⚠️ getMyUserId() 를 부르는 코드가 이 뒤에 돌면 임시 uid 가 하나 생긴다. 그건 이미 설계된 상태다
     (게이트 주석 «로그아웃 직후 만들어진 임시 유저 코드»). 여기서 막지 않는다. */
function _wipeAccountLocal(){
  setAcctDetached(true);
  let uid = null; try{ uid = localStorage.getItem(MY_USER_ID_KEY); }catch(_){}   // 대화 저장 칸이 계정 코드로 갈린다 — 아래에서 코드를 지우기 전에 읽는다
  for(const k of ACCOUNT_LOCAL_KEYS()){ try{ localStorage.removeItem(k); }catch(_){} }
  /* 메모리 — 위 주석 참고. 각 값은 그 모듈의 «빈 기기» 초기값과 같다.
     한 칸이 던져도 나머지는 비우고, 못 비운 칸은 이름과 함께 한 번 알린다(E-ACC-08 — 조용히 삼키면 빠진 deps 같은 고장이 안 보인다). */
  const failed = [];
  const step = (name, fn) => { try{ fn(); }catch(e){ failed.push(name + ': ' + ((e && e.message) || e)); } };
  step('focusToday', () => setFocusTodaySec(0));
  step('chatHistory', () => { if(uid && window.firebaseAPI && firebaseAPI.chatHistory) firebaseAPI.chatHistory.wipeAccount(uid); });   // 💬 이 계정의 PC 대화 저장(chat-history.js)
  step('gacha', () => gachaMod().resetMemory());   // 🎰 가챠 — 서버에서 받아 온 보유분 · 뽑기 수 · 구독 표시를 비운다(gacha.js)
  step('closet', () => { closetMod().resetCloset(); setExtraSeatSlots([]); });   // 🧬 옷장 — 메모리 · 받은 판 기억을 비우고 진행 중인 받기 · 쓰기의 답을 버린다(closet.js)
  step('playlist', () => { plMod.st.cur = 0; plMod.reset(); });   // 🎵 playlist.js — 목록 · 한마디 · 공개를 비우고 새 계정 것을 받기 전까지 안 올림
  step('scheduler', () => mhScheduler.reset());   // 📅 scheduler.js — 일정 · 디데이 · 알림을 비우고 받기 전으로
  step('myhome', () => myhomeStore.reset());   // 🏠 myhome-store.js — 내 홈 · 보던 집 · 못 올린 고침을 비우고 늦게 온 답을 버린다
  step('bookshelf', () => bookshelfStore.reset());   // 📚 bookshelf-store.js — 책 · 판 · 보는 집을 비우고 늦게 온 답을 버린다
  step('giftBox', () => giftBox.reset());   // 🎁 gift-box.js — 선물함 · 서버 신호 구독을 비우고 늦게 온 답을 버린다
  step('mallang', () => mallangStore.reset());   // 🧸 mallang-store.js — 칸 · 판 · 보는 집을 비우고 늦게 온 답을 버린다
  step('bugBoard', () => bugBoardReset());   // 🐞 bug-board-ui.js — 배지 · 목록 · 연 글 · 쓰던 글을 비우고 늦게 온 답을 버린다
  if(failed.length) notifyError('E-ACC-08', failed.join(' · '));
  /* isPremium(메모리)은 안 건드린다 — 700ms 뒤 재시작이고, 그 사이 책상을 다시 그릴 이유가 없다.
     다음 부팅의 initLicense 가 빈 키를 보고 기본으로 시작한다. */
}

/* 신원 놓기 한 벌 — 올리고 → 검문 → 지운다. 로그아웃·연동 해제가 같이 쓴다.
   @return { ok:true } | { ok:false, reason } — false 면 **아무것도 안 지웠다.** 부르는 쪽이 이유를 보여준다. */
async function _detachAccountLocal(opt){
  /* 🚪 [2026-09-20 · §2] force — 검문에 걸려도 지운다. **두 번째 누름에서만** 열리는 갈래다(부르는 쪽 참고).
     출구가 없으면 막히는 원인이 계속되는 한 영원히 못 나가는데, 하필 로그아웃이 «로그인 문구가 계속 뜬다» 의
     복구 수단이다. 강제로 지워도 올리기는 한 번 더 해 본다(공짜다). 기기 세션도 놓는다(아래). */
  const force = !!(opt && opt.force);
  let uid = null; try{ uid = localStorage.getItem(MY_USER_ID_KEY); }catch(_){}
  /* 올리기 · 검문이 계정 칸의 누적 · 마크를 읽으므로 그 **앞**에, 아직 옮기지 못한 옛 PC 칸 값을 이 계정 칸으로 옮긴다(부팅 때 못 옮겼을 때만 일이 있다 · 두 번째부터는 아무 일도 안 한다).
     플레이리스트 마지막 올리기(plMod.flushPending)는 아래 _acctFlushToServer 안에서 끝나야 지우기(_wipeAccountLocal)가 돈다 — 그 순서가 한 곳에서 보장된다. */
  if(uid) accountLegacyStore.migrateLegacy(uid);
  if(uid){
    const fl = await _acctFlushToServer();
    const pf = await _acctPreflight(uid, { timedOut: !!(fl && fl.timedOut) });
    if(!pf.ok && !force) return pf;
    if(!pf.ok) console.warn('[계정] 검문에 걸렸지만 강제 로그아웃 — 이 기기에만 있던 것: ' + (pf.items || []).map(i => i.label).join(' · '));
  }
  _wipeAccountLocal();
  /* 🖥️ 지금 기기 자리 · 친구에게 보이는 접속 표시는 realtime 서버가 쥔다 — 로그아웃(loginFlowMod.logout)의 작별(bye{logout})로 놓인다. */
  return { ok:true };
}

/* 로그아웃 — Auth 세션만 끊는 게 아니라 **이 기기의 신원까지 놓는다.**
   [왜 그렇게까지 하는가] 세션만 끊으면 로컬 유저 코드가 그대로 남아, 로그아웃한 뒤에도
     그 계정의 마이홈·친구가 계속 보인다. 한 컴퓨터를 나눠 쓸 때 다음 사람이 앞사람 계정을
     그대로 보게 된다는 뜻이다. 그래서 계정 연동 해제(acctUnlinkYes)와 **같은 자리를 지운다.**
   ★ 예전에 해제가 무서웠던 이유(돌아오려면 유저 코드 22자리와 비밀번호가 필요했다)는
     이제 없다 — 게이트에 구글 버튼이 있어서 클릭 한 번으로 돌아온다. 계정은 서버에 그대로다.
   ★ [2026-09-16 제보 4] 지우는 목록은 ACCOUNT_LOCAL_KEYS 한 벌이다(위). 소지품까지 전부 지운다.
   ⚠️ 순서: 올리고·검문 **먼저**, signOut 은 **그 뒤**. 거꾸로 하면 세션이 끊긴 상태에서 push 가
     거부되고, 검문이 그걸 «못 올렸다» 로 읽어 로그아웃이 항상 막힌다.
   @return { ok, reason } — ok=false 면 세션도 로컬도 그대로다. */
async function _loginDoLogout(opt){
  const r = await _detachAccountLocal(opt);
  if(!r.ok) return r;
  try{ await loginFlowMod.logout(); }catch(_){}   // 방 나가기 · realtime 작별(logout) · 로그인 놓기 · 내 계정 사본 지우기
  return { ok:true };
}

/* 🗑️ 회원 탈퇴 — 서버(POST /v2/me/withdrawal · 202)가 계정을 지운 뒤 이 PC 의 신원 · 소지품도 로그아웃과 같은 한 벌로 지운다.
   ★ 로그아웃과 달리 올리기 · 검문을 하지 않는다 — 지울 계정에 올릴 까닭이 없다.
   ★ 서버는 5분 안 로그인을 요구한다 — 오래됐으면 다시 확인한다(_withRecentLogin — 구글 계정은 구글, 비밀번호만 있는 계정은 «비밀번호 확인» 창).
   @return { ok, reason } — ok=false 면 이 PC 는 그대로다. */
const WITHDRAW_WORD = '탈퇴';   // 서버 확인 글자와 같다(user-api.js WITHDRAW_CONFIRM)
/* 탈퇴 흐름이 도는 중 — 서버가 탈퇴 뒤 realtime 을 4007 로 닫아도 «로그아웃됐어요» 안내를 따로 띄우지 않게(rt-status-ui.js) */
let _withdrawing = false;
async function _loginDoDeleteAccount(word){
  if(String(word == null ? '' : word).trim() !== WITHDRAW_WORD) return { ok:false, reason:'확인 글자 «' + WITHDRAW_WORD + '» 를 그대로 입력해 주세요' };
  _withdrawing = true;
  const r = await _withRecentLogin(() => userApiMod.withdraw());
  if(!r.ok){ _withdrawing = false; return r; }
  try{ await loginFlowMod.logout({ why:'withdraw' }); }catch(_){}   // 방 나가기 · realtime 작별(withdraw) · 로그인 놓기(로그인 계정은 서버가 뒤에서 지운다)
  _wipeAccountLocal();
  return { ok:true };
}
/* 탈퇴 안내의 «지울 항목 n 개 · 파일 m 개» — 못 읽으면 { ok:false }(안내 줄만 숨긴다) */
async function _withdrawPreview(){
  try{ const p = await userApiMod.withdrawalPreview(); return p ? Object.assign({ ok:true }, p) : { ok:false }; }catch(_){ return { ok:false }; }
}

/* 🔐 [회원가입 설계 §7-C2·C3 · 개정 14 · 시안 확정] 계정 탭 — 로그인 수단 · 비밀번호 만들기(C3) · 바꾸기(C2).
   ★ 모드는 Auth 세션의 제공자(providerData)가 정한다 — 로컬 키가 아니라. 로그인 표시(LOGIN_EMAIL_KEY)는 «탭을 로그인 얼굴로» 만 정한다.
       비밀번호 있음 → C2(바꾸기 · 구글 없으면 경고 + [연결하기]) · 구글만 → C3(만들기) · 세션 없음 → 한 줄(«다시 시작하면 로그인 화면» — 그게 K) · 익명 → 숨김.
   ★ C3 아이디 = 이 계정의 친구 코드(서버 계정) — 비밀번호 로그인은 서버가 붙인다(POST /v2/me/password-login).
   ★ C2 는 지금 비밀번호를 묻지 않는다((가)) — 서버가 토큰으로 본인을 확인한다(5분 안 로그인 — 오래됐으면 구글 또는 «비밀번호 확인» 창으로 다시 확인). 바꾸면 이 PC 는 새 비밀번호로 곧바로 다시 로그인.
   ⚠️ 옛 계정 탭 안에 넣은 첫 조각이다 — 탭 전체를 C 로 바꾸는 건 화면 단계. */
function _acctMethodsMode(pv){
  if(!pv) return { mode:'off' };
  if(pv.anonymous) return { mode:'none' };
  if(pv.password){
    const code = pv.passwordEmail ? String(pv.passwordEmail).split('@')[0].toUpperCase() : null;
    return { mode:'c2', google:!!pv.google, warn:!pv.google, code, googleEmail:pv.googleEmail || null };
  }
  if(pv.google) return { mode:'c3', google:true, warn:false, code:null, googleEmail:pv.googleEmail || null };
  return { mode:'none' };
}
function _acctPwCheck(a, b){
  a = String(a || ''); b = String(b || '');
  if(a.length < 6) return { ok:false, focus:1, reason:'비밀번호는 6자 이상으로 정해 주세요' };
  if(a !== b) return { ok:false, focus:2, reason:'비밀번호가 서로 달라요.' };
  return { ok:true };
}
/* C3 아이디 = 이 계정의 친구 코드 — 서버가 돌려준 내 계정(사본) · 없으면 이 기기 코드(로그인 때 서버 값으로 적었다) */
function _acctPwCode(){
  const c = loginFlowMod.meCache();
  let code = c && c.me ? c.me.friendCode : null;
  if(!code){ try{ code = localStorage.getItem(MY_FRIEND_CODE_KEY); }catch(_){} }
  return (code && FRIEND_CODE_LOGIN_RE.test(code)) ? { ok:true, code } : { ok:false, reason:'내 친구 코드를 확인하지 못했어요. 앱을 다시 시작한 뒤 다시 해 주세요' };
}
/* 서버가 «5분 안 로그인» 을 요구하는 일(비밀번호 붙이기 · 바꾸기 · 탈퇴) — USER_REAUTH_REQUIRED 면 구글(구글이 있는 계정)로 다시 확인하고 한 번 더.
   구글이 없는 계정(친구 코드 + 비밀번호만)은 «비밀번호 확인» 창에서 지금 비밀번호를 한 번 더 받는다(틀리면 창 안에 알리고 다시 입력 · 취소면 조용히 끝).
   다시 확인이 되면 원래 요청을 **한 번만** 다시 보낸다 — 서버가 또 거절하면 그 이유를 알리고 멈춘다.
   돌려주는 것: { ok, value } · { ok:false, canceled } · { ok:false, reason } */
const REAUTH_NO_METHOD = '다시 확인할 로그인 수단이 없어요. 앱을 다시 시작해 로그인한 뒤 해 주세요';
const REAUTH_WRONG = '비밀번호가 맞지 않아요';
const REAUTH_PW_MAX = 128;   // 비밀번호 입력칸 글자 수 상한
const REAUTH_PW_TITLE = '비밀번호 확인';
const REAUTH_PW_MESSAGE = '안전을 위해 지금 비밀번호를 한 번 더 입력해 주세요';
/* 비밀번호 다시 확인 — 맞으면 { ok:true } · 취소면 { ok:false, canceled:true } · 너무 많이 틀림 · 네트워크 실패는 오류 번호로 알리고 canceled(조용히 끝) */
async function _reauthByPassword(){
  let fatal = null;
  const v = await asyncPrompt({
    title:REAUTH_PW_TITLE, message:REAUTH_PW_MESSAGE, secret:true, maxLength:REAUTH_PW_MAX,
    validate: async (pw) => {
      if(!pw) return REAUTH_WRONG;
      const a = await firebaseAPI.authReauthPassword(pw);
      if(a && a.ok) return null;
      if(a && a.wrong) return REAUTH_WRONG;
      fatal = a || {}; return null;   // 닫는다 — 오류 번호는 아래에서 한 번
    },
  });
  if(v == null) return { ok:false, canceled:true };
  if(fatal){ notifyError('E-ACC-02', fatal.reason); return { ok:false, canceled:true }; }
  return { ok:true };
}
/* 구글 다시 확인 */
async function _reauthByGoogle(){
  let g = null; try{ g = await companion.signInWithGoogle(); }catch(_){}
  if(!g || !g.ok) return { ok:false, canceled:!!(g && (g.canceled || !g.reason || g.reason === '로그인이 취소됐어요')), reason:(g && g.reason) || '' };
  let a = null; try{ a = await firebaseAPI.authReauthGoogle(g.idToken); }catch(_){}
  if(!a || !a.ok) return { ok:false, reason:(a && a.reason) || '구글 확인에 실패했어요' };
  return { ok:true };
}
/* 「최근 로그인 필요」 판단과 다시 확인 갈래(구글 · 비밀번호)는 여기 한 곳 — 비밀번호 붙이기 · 바꾸기 · 탈퇴가 모두 이것을 부른다 */
async function _withRecentLogin(fn){
  try{ return { ok:true, value: await fn() }; }
  catch(e){
    if(!(e && e.code === 'USER_REAUTH_REQUIRED')) return { ok:false, reason:userApiMod.reasonOf(e), code:(e && e.code) || '' };
  }
  let pv = null; try{ pv = firebaseAPI.authProviders(); }catch(_){}
  let re;
  if(pv && pv.google) re = await _reauthByGoogle();
  else if(pv && pv.password) re = await _reauthByPassword();
  else return { ok:false, reason:REAUTH_NO_METHOD };
  if(!re.ok) return re;
  try{ return { ok:true, value: await fn() }; }
  catch(e){ return { ok:false, reason:userApiMod.reasonOf(e), code:(e && e.code) || '' }; }
}
/* C3 — 구글만 있는 계정에 `{내 친구코드}@tw.local` + 비밀번호 로그인을 붙인다(서버가 붙인다 — 앱이 붙이면 남의 코드 이메일을 차지할 수 있어서).
   붙인 뒤 새 비밀번호로 다시 로그인해 세션을 잇는다 — 새 세션은 두 로그인 수단을 다 가져서 계정 탭이 C2 로 바뀐다. */
async function _acctCreatePassword(pw){
  const c = _acctPwCode();
  if(!c.ok) return c;
  let pv = null; try{ pv = firebaseAPI.authProviders(); }catch(_){}
  const r = await _withRecentLogin(() => userApiMod.attachPasswordLogin(pw));
  if(!r.ok) return r;
  return { ok:true, code:c.code, relogged: await _reloginWithPassword(c.code, pw, pv && pv.authUid) };
}
/* 서버가 비밀번호를 붙이거나 바꾸면 Firebase Auth 가 이 계정의 로그인(refresh token)을 모두 끊는다 — 이 PC 의 세션도 같이 죽어
   다시 읽기(reload) · 토큰 새로 받기가 TOKEN_EXPIRED 로 실패한다. 그래서 방금 정한 비밀번호로 곧바로 다시 로그인해 세션을 잇는다.
   같은 authUid 로 들어왔을 때만 이었다고 본다(다르면 relogged:false — 부르는 쪽이 «다시 시작» 을 안내). */
async function _reloginWithPassword(code, pw, authUid){
  let l = null; try{ l = await firebaseAPI.authSignInWithFriendCode(code, pw); }catch(_){}
  return !!(authUid && l && l.ok && l.uid === authUid);
}
/* C2 — 서버가 바꾸고 이 계정의 모든 로그인을 끊는다 → 이 PC 는 새 비밀번호로 곧바로 다시 로그인(같은 계정). 다시 로그인이 실패해도 바꾸기는 성공(relogged:false). */
async function _acctChangePassword(pw){
  let pv = null; try{ pv = firebaseAPI.authProviders(); }catch(_){}
  if(!pv || !pv.passwordEmail) return { ok:false, reason:'비밀번호가 없는 계정이에요. 먼저 비밀번호를 만들어 주세요' };
  const r = await _withRecentLogin(() => userApiMod.changePassword(pw));
  if(!r.ok) return r;
  return { ok:true, relogged: await _reloginWithPassword(String(pv.passwordEmail).split('@')[0], pw, pv.authUid) };
}
let _acctMethodsLast = null;
/* keepMsg — 방금 한 일의 안내 줄을 남긴 채 모양만 다시 그린다(C3 → C2 로 바뀌는 순간). 탭을 열 때는 입력·안내를 비운다. */
async function _acctMethodsRender(keepMsg){
  const $e = id => document.getElementById(id);
  const box = $e('acctMethods'), off = $e('acctMOff');
  if(!box) return null;
  if(!keepMsg){
    ['acctPw1','acctPw2'].forEach(i => { const el = $e(i); if(el){ el.value = ''; el.disabled = false; } });
    const pm = $e('acctPwMsg'); if(pm){ pm.textContent = ''; pm.style.display = 'none'; }
  }
  if(!getMyLoginEmail() || !(window.firebaseAPI && firebaseAPI.authProviders)){
    box.style.display = 'none'; if(off) off.style.display = 'none'; _acctMethodsLast = null; return null;
  }
  try{ if(firebaseAPI.authReady) await firebaseAPI.authReady(); }catch(_){}
  let pv = null; try{ pv = firebaseAPI.authProviders(); }catch(_){ pv = null; }
  const m = _acctMethodsMode(pv);
  _acctMethodsLast = m;
  if(off) off.style.display = m.mode === 'off' ? 'block' : 'none';
  if(m.mode !== 'c2' && m.mode !== 'c3'){ box.style.display = 'none'; return m; }
  const c3 = m.mode === 'c3';
  box.style.display = 'block';
  const show = (id, on, how) => { const el = $e(id); if(el) el.style.display = on ? (how || 'block') : 'none'; };
  const text = (id, t) => { const el = $e(id); if(el) el.textContent = t; };
  show('acctMGoogleOk', m.google, 'inline');
  show('acctMGoogleLink', !m.google, 'inline-block');
  /* 🔁 지금 구글(가린 주소) · [바꾸기] — 비밀번호가 있어야 바꾼다(서버 PUT /v2/me/google 도 한 번 더 막는다) */
  show('acctMGoogleRow2', m.google, 'flex');
  text('acctMGoogleMail', m.google ? '↳ ' + (googleConfirmMod.maskEmail(m.googleEmail) || '(주소 모름)') : '');
  /* [바꾸기]는 서버 기능 표로 켜고 끈다(shared/server-features.js googleChange) */
  const gcOn = TwServerFeatures.on('googleChange');
  show('acctMGoogleChange', gcOn, 'inline-block');
  const gc = $e('acctMGoogleChange'); if(gc) gc.disabled = !(gcOn && m.google && !c3);
  show('acctMGoogleChangeNote', gcOn && m.google && c3);
  const gl = $e('acctMGoogleLink'); if(gl) gl.disabled = false;
  let code = m.code;
  if(!code){ try{ code = localStorage.getItem(MY_FRIEND_CODE_KEY); }catch(_){} }
  text('acctMCode', code || '-');
  text('acctMPwState', c3 ? '비밀번호 없음' : '연결됨');
  const ps = $e('acctMPwState'); if(ps) ps.style.color = c3 ? 'var(--ink-soft)' : 'var(--win-ok,#2a7a3f)';
  show('acctMNote', c3);
  show('acctMWarn', !!m.warn);
  text('acctPwTitle', c3 ? '비밀번호 만들기' : '비밀번호 바꾸기');
  text('acctPwL1', c3 ? '비밀번호' : '새 비밀번호');
  text('acctPwL2', c3 ? '비밀번호 확인' : '새 비밀번호 확인');
  text('acctPwBtn', c3 ? '비밀번호 만들기' : '비밀번호 바꾸기');
  show('acctPwHint', !c3);
  return m;
}

/* 계정 탭 다시 그리기 — [개정 16] [내 정보 › 계정](C4) 한 곳. 로그인했으면 C4, 아니면 한 줄(로그인은 게이트 H · I · K 가 한다).
   ★ 옛 두 얼굴 중 «로그인 전 [구글 계정으로 로그인]» · «연결됨 · 이메일» 상자 · 유저 코드/친추 코드 줄 · 되찾기 상자는 걷었다. */
function refreshAccountTab(){
  const email = getMyLoginEmail();
  const inBox = document.getElementById('acctLoggedIn');
  const noBox = document.getElementById('acctNoLogin');
  if(inBox) inBox.style.display = email ? 'block' : 'none';
  if(noBox) noBox.style.display = email ? 'none'  : 'block';
  // 확인/완료 단계는 탭을 다시 열 때마다 접어 둔다 — 열어둔 채로 남으면 다음에 헷갈린다.
  const cf = document.getElementById('acctLogoutConfirm'); if(cf) cf.style.display = 'none';
  const dn = document.getElementById('acctLogoutDone');    if(dn) dn.style.display = 'none';
  const lb = document.getElementById('acctLogoutBtn');     if(lb) lb.style.display = 'block';
  const fb = document.getElementById('acctLogoutForce');   if(fb) fb.style.display = 'none';   // §2 강제 갈래도 접는다
  const msg = document.getElementById('acctLoginMsg');     if(msg) msg.style.display = 'none';
  try{ const p = _acctMethodsRender(); if(p && p.catch) p.catch(()=>{}); }catch(_){}   // 🔐 로그인 수단 · C2 · C3
}

/* 🔐 C2 · C3 배선 — [비밀번호 만들기/바꾸기] · (C2) 구글 [연결하기]. 모드는 마지막으로 그린 _acctMethodsLast 를 따른다. */
(function initAccountMethodsUI(){
  const bind = ()=>{
    const $e = id => document.getElementById(id);
    const btn = $e('acctPwBtn'), p1 = $e('acctPw1'), p2 = $e('acctPw2'), gl = $e('acctMGoogleLink');
    const say = (t, kind)=>{
      const el = $e('acctPwMsg'); if(!el) return;
      el.textContent = t || ''; el.style.display = t ? 'block' : 'none';
      el.style.color = kind === 'ok' ? 'var(--win-ok,#2a7a3f)' : (kind === 'err' ? 'var(--win-error)' : 'var(--ink-soft)');
    };
    const go = async ()=>{
      const m = _acctMethodsLast;
      if(!btn || btn.disabled || !m || (m.mode !== 'c2' && m.mode !== 'c3')) return;
      const a = String((p1 && p1.value) || ''), b = String((p2 && p2.value) || '');
      const v = _acctPwCheck(a, b);
      if(!v.ok){ say(v.reason, 'err'); const f = v.focus === 2 ? p2 : p1; if(f) f.focus(); return; }
      const c3 = m.mode === 'c3';
      const label = btn.textContent;
      btn.disabled = true; if(p1) p1.disabled = true; if(p2) p2.disabled = true;
      btn.textContent = c3 ? '만드는 중…' : '바꾸는 중…';
      say(c3 ? '' : '서버에서 바꾸는 중이에요…', 'info');
      let r = null;
      try{ r = c3 ? await _acctCreatePassword(a) : await _acctChangePassword(a); }
      catch(_){ r = { ok:false, reason:'오류가 났어요. 다시 시도해 주세요' }; }
      btn.disabled = false; if(p1) p1.disabled = false; if(p2) p2.disabled = false; btn.textContent = label;
      if(!r || !r.ok){ say(r && r.canceled ? '' : ((r && r.reason) || '실패했어요. 다시 시도해 주세요'), 'err'); return; }
      if(p1) p1.value = ''; if(p2) p2.value = '';
      if(c3){
        try{ await _acctMethodsRender(true); }catch(_){}
        say('✅ 비밀번호를 만들었어요. 이제 친구 코드 ' + (r.code || '') + ' + 비밀번호로도 로그인할 수 있어요.'
          + (r.relogged ? '' : ' 이 PC는 다시 로그인이 필요할 수 있어요. 앱을 다시 시작하면 로그인 화면이 나와요.'), 'ok');
      } else if(r.relogged){
        say('✅ 비밀번호를 바꿨어요. 다른 PC는 새 비밀번호로 다시 로그인해야 해요.', 'ok');
      } else {
        say('✅ 비밀번호를 바꿨어요. 이 PC도 다시 로그인이 필요할 수 있어요. 앱을 다시 시작하면 로그인 화면이 나와요.', 'ok');
      }
    };
    if(btn) btn.onclick = go;
    if(p1) p1.onkeydown = e=>{ if(e.key === 'Enter'){ if(p2) p2.focus(); } };
    if(p2) p2.onkeydown = e=>{ if(e.key === 'Enter') go(); };
    /* C2 의 구글 [연결하기] — J 의 [구글도 연결하기]와 같은 일(서버 POST /v2/me/google — 같은 계정 · 같은 로그인). 로그인을 바꾸지 않는다.
       서버가 «5분 안 로그인» 을 요구하면(USER_REAUTH_REQUIRED) _withRecentLogin 이 비밀번호로 다시 확인하고 한 번 더 보낸다. */
    /* 🩹 [2026-10-02 제보 #5] «구글 연결하기를 누르면 창이 뜬 뒤 아무 일도 안 일어난다»
       결과 문구가 비밀번호 칸 **맨 아래** 작은 글씨(acctPwMsg)에만 나와서 화면 밖에 있으면 안 보였다.
       게다가 실패 사유가 비면(signInWithGoogle 예외 · reason 없음) say('') 가 칸을 아예 숨겼다.
       ⇒ ① 사유가 비면 기본 문구 ② 토스트로도 같이 띄운다 ③ 문구 칸을 화면 안으로 끌어온다. */
    const sayG = (t, kind)=>{
      say(t, kind);
      if(t && kind !== 'info'){ toast(t); }
      try{ const el = $e('acctPwMsg'); if(el && t) el.scrollIntoView({ block:'nearest' }); }catch(_){}
    };
    if(gl) gl.onclick = async ()=>{
      if(!(window.companion && companion.signInWithGoogle)){ sayG('이 버전에서는 구글을 연결할 수 없어요', 'err'); return; }
      gl.disabled = true; say('구글 창을 여는 중…', 'info');
      const r = await _acctLinkGoogle();
      if(!r.ok){ if(r.canceled || r.notified) say('', 'info'); else sayG(r.reason || '구글을 연결하지 못했어요. 다시 시도해 주세요', 'err'); gl.disabled = false; return; }
      try{ await _acctMethodsRender(true); }catch(_){}
      sayG('✅ 구글이 연결됐어요. 이제 구글로도 로그인할 수 있어요.', 'ok');
    };
    /* 🔁 [바꾸기] — 지금 구글로 확인 → 새 구글 → 묻기 → 바꾸기(서버가 떼고 붙이기를 한 요청으로 — 실패하면 지금 구글 그대로) */
    const gc = $e('acctMGoogleChange');
    if(gc) gc.onclick = async ()=>{
      const m = _acctMethodsLast;
      if(!m || !m.google) return;
      if(m.mode !== 'c2'){ sayG('구글을 바꾸려면 먼저 비밀번호를 만들어 주세요', 'err'); return; }
      gc.disabled = true;
      const r = await _acctChangeGoogle(m.googleEmail, (t)=>say(t, 'info'));
      gc.disabled = false;
      if(r.canceled || r.notified){ say('', 'info'); return; }   // notified — 구글 창이 던져 E-ACC-10 을 이미 띄웠다
      if(!r.ok){
        /* 사용자 조건(다른 구글 · 이미 쓰임 · 비밀번호)은 안내만 · 진짜 실패는 에러코드 */
        if(r.err){ say(r.reason, 'err'); TwErrorCodes.notify('E-ACC-06', r.reason); }
        else sayG(r.reason || '구글을 바꾸지 못했어요', 'err');
        return;
      }
      try{ await _acctMethodsRender(true); }catch(_){}
      sayG('✅ 구글 계정을 바꿨어요. 다음부터 ' + googleConfirmMod.maskEmail(r.email) + ' 로 로그인해요.', 'ok');
    };
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once:true });
  else bind();
})();

/* 🔗 [연결하기] — 구글 고르기 · 묻기 → 서버 POST /v2/me/google(USER_REAUTH_REQUIRED 면 _withRecentLogin 이 다시 확인 뒤 한 번 더) → 이 세션 providerData 새로 받기.
   돌려주는 것: { ok } | { ok:false, canceled } | { ok:false, reason } | { ok:false, notified }(구글 창이 던짐 — 번호는 이미 떴다) */
async function _acctLinkGoogle(){
  const g = await googleConfirmMod.pickForLink();
  if(!g.ok) return g;
  const r = await _withRecentLogin(() => userApiMod.linkGoogle(g.idToken));
  if(!r.ok) return r;
  try{ await firebaseAPI.authReload(); }catch(_){}
  return { ok:true };
}

/* 🔁 구글 계정 바꾸기 — 같은 계정(유저 코드 그대로)의 구글 연결만 새 구글로. 서버 PUT /v2/me/google 이 떼고 붙이기를 한 요청으로 한다.
   from = 지금 연결된 구글 주소 · step(글) = 단계 안내. 돌려주는 것: { ok, email } | { ok:false, canceled? , notified? , reason, err? }
   err = 사람이 고칠 수 없는 실패(에러코드로 알린다) — 아래 code 는 안내 한 줄로 끝낸다 */
async function _acctChangeGoogle(from, step){
  const USER_CODES = ['USER_GOOGLE_IN_USE', 'USER_GOOGLE_MISMATCH', 'USER_GOOGLE_SAME', 'USER_GOOGLE_NONE', 'USER_GOOGLE_TOKEN_INVALID', 'USER_NO_PASSWORD_LOGIN', 'USER_REAUTH_REQUIRED'];
  if(!TwServerFeatures.on('googleChange')) return { ok:false, reason:'이 버전에서는 구글을 바꿀 수 없어요' };
  step('지금 연결된 구글(' + googleConfirmMod.maskEmail(from) + ')을 한 번 골라 확인해 주세요…');
  const cur = await googleConfirmMod.pickCurrent(from);
  if(!cur.ok) return cur;
  step('이제 새로 연결할 구글을 골라 주세요…');
  const nw = await googleConfirmMod.pickForChange(from);
  if(!nw.ok) return nw;
  step('구글 계정을 바꾸는 중…');
  try{ await userApiMod.changeGoogle(cur.idToken, nw.idToken); }
  catch(e){ const code = (e && e.code) || ''; return { ok:false, err: USER_CODES.indexOf(code) < 0, code, reason: userApiMod.reasonOf(e) }; }
  /* 이 PC 를 구글로 로그인했다면 표시 이메일도 새 구글로 — 친구 코드로 로그인했으면({코드}@tw.local) 그대로 */
  try{ if(googleConfirmMod.sameEmail(localStorage.getItem(LOGIN_EMAIL_KEY), from)) localStorage.setItem(LOGIN_EMAIL_KEY, nw.email || ''); }catch(_){}
  try{ await firebaseAPI.authReload(); }catch(_){}   // 서버가 바꾼 구글을 이 세션 providerData 로 받는다
  return { ok:true, email: nw.email };
}

return {
  _enterAccount,
  _loginDoFriendCode,
  _loginDoGoogle,
  _loginDoLogout,
  _loginDoDeleteAccount,
  _withdrawPreview,
  _wipeAccountLocal,
  withdrawing: () => _withdrawing,   // 읽는 함수 — 탈퇴 흐름이 도는 중
  refreshAccountTab,
};
}

const api = { createAccount };
if(typeof window !== 'undefined') window.TwAccount = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
