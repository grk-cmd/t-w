/* server-features.js — 서버가 아직 안 받는 0.14 기능 표(한 곳) · 검사 checks/sim-server-features.js
   [왜] 0.14 판의 몇 기능은 Firebase DB · Functions 에 직접 읽고 쓰게 만들어졌다. 0.13 은 Firebase DB 쓰기를 잠갔으므로
     서버(API)가 그 기능을 받을 때까지 입구(버튼 · 탭 · 입력칸)만 닫아 둔다. 코드는 지우지 않는다 — 서버가 받으면 이 표의 값만 true 로.
   ★ 입구는 `TwServerFeatures.on('이름')` 하나로 묻는다. 표에 없는 이름은 던진다(글자를 잘못 쓰면 조용히 꺼진 채 남지 않게).
   순수 classic script(window.TwServerFeatures) — 쓰는 모듈 · app.js 보다 먼저 싣는다. */
(function(){

/* 이름 → 서버가 받는가. 서버 작업 요청은 GitHub 이슈(«서버 작업 요청: …(0.14.0)»)로 넘긴다. */
const FEATURES = Object.freeze({
  xmas: true,                       // 🎄 크리스마스 — 트리 · 마니또 편지(xmas/* · 서버 xmas-api.js) — 런처 버튼 · 📩 편지 알림
  chatNotice: true,                 // 시크릿룸 #공지 탭(chat/chat-notice.js · 서버 /v2/rooms/{방}/notices · chat/chat-notice-api.js)
  chatFocus: true,                  // 시크릿룸 #집중 탭(chat/chat-focus.js · 서버 /v2/rooms/{방}/focus · 쌓기는 focus-progress.js accrualRoom)
  playlistLike: true,               // 플레이리스트 «노래가 좋아요👍»(status/playlist-like-ui.js · 서버 status/playlist-like-api.js — #1100)
  googleChange: true,               // 내 정보 › 구글 계정 [바꾸기](account/account.js _acctChangeGoogle — 서버 PUT /v2/me/google · #1101)
  friendReqMsg: true,               // 남의 마이홈 [친구 신청] 사유 칸(myhome/friend-req-btn.js) — 서버 POST · GET /v2/me/friend-requests 의 message(t-w-server #364)
  themeCustomSave: true,            // 👑 테마 «내 색» 계정 저장(이 PC 저장은 늘 한다 — shared/theme-ui.js) · 서버 GET · PUT /v2/me/theme-custom
  inviteHostOnly: true,             // 🙋 투게더룸 · 시크릿룸 «방장만 초대»(room/invite-perm.js) — realtime 방 meta.inviteAll(서버 v0.3.24 · #1380) · 거절 ROOM_INVITE_HOST_ONLY 는 서버 운영 설정 room.inviteHostOnly 가 켜진 뒤부터
  bugAnon: true,                    // 🐞 공개 제보를 게시판에 익명으로(support/bug-board-ui.js 쓰기 칸 체크) — 새 글 anonymous(#1389)
  bugLogs: true,                    // 🩺 버그제보 진단 기록(support/bug-logs.js · bug-log-ui.js) — 새 글 logsConsent · 답변 askLogs · /v2/bugs/{글}/logs · 동의 거두기(서버 v0.3.26 · #1449 · 동의 문구는 처리방침과 짝)
  bugStatusBoard: false,            // 📋 [제보하기] 앞 버그 현황판(support/bug-status-board.js) — GET /v2/bug-board(서버 작업 요청 #1498)
  dayStart: false,                  // 🌅 하루 시작 시각 고르기(focus/day-start.js — 설정 › 포커싱) · 서버 GET · PUT /v2/me/focus/day-start · today.endHour(서버 작업 요청 #1396)
  mobileReject: true,               // 📱 폰 신호가 거절된 까닭 보이기(focus/mobile-reject.js — 설정 › 포커싱) · 서버 GET /v2/me/focus/mobile-link(서버 v0.3.26 · #1111)
  bugImages: true,                  // 🐞 버그제보 사진 첨부(support/bug-images.js) — 운영자 «사진 요청» · 글쓴이 답글 사진(장 수는 서버 imagesMax) · 서버 t-w-server #505
  outfits: true,                    // 👗 꾸미기 [내 옷장](character/outfit-ui.js) — 저장한 옷 받기 · 등록 · 고치기 · 지우기 · 벌 수는 서버가(B-1214-6 · #1471 · 서버 v0.3.26)
  animalEarStill: true,             // 🐾 동물 귀 «움직임 멈추기»(character/animal.js 귀 탭) — 캐릭터 def 의 animalEarStill · 저장과 방 전달은 서버가 def 를 그대로 다룬다(B-1221-51 · #1490). 갤러리 공개 코드 검사는 서버 반영 뒤
  secretCodeChange: true,           // 🎲 시크릿룸 방장이 코드 바꾸기(room/secret-code*.js) — GET · POST /v2/me/secret-room/code · 바꾸면 서버가 방을 닫는다(left closed) (서버 v0.3.26 · #1475)
  receivePrefs: true,               // 🙅 방 초대 · 친구 요청 안 받기(room/receive-prefs*.js) — /v2/me/receive-prefs · 막기 · 명함 accepts* 는 서버가(#1385)
});

function on(name){
  if(!Object.prototype.hasOwnProperty.call(FEATURES, name)) throw new Error('[server-features] 모르는 기능 이름 — ' + name);
  return FEATURES[name] === true;
}

/* 서버 길이 아직 없는 기능의 provider 자리 — 어떤 메서드를 불러도 SERVER_PATH_MISSING 으로 거절한다.
   ★ 꺼진 기능의 옛 Firebase 통로(firebaseAPI.xmas 등)를 부르지 않게 한다 — 0.13 firebase-init 에는 그 통로가 없다(audit 검사 8).
     서버 경로가 생기면 이 자리를 그 기능의 …-api.js provider 로 바꾼다. */
const MISSING_CODE = 'SERVER_PATH_MISSING';
function noServer(name){
  on(name);
  return new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => Promise.reject(Object.assign(new Error('[server-features] 서버 경로 없음 — ' + name + '.' + String(k)), { code: MISSING_CODE }))) });
}

const api = Object.freeze({ FEATURES, on, noServer, MISSING_CODE });
if(typeof window !== 'undefined') window.TwServerFeatures = api;
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
