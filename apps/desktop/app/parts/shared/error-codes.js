/* ═══ ⚠️ 에러코드 — 사용자에게 보이는 실패에 붙이는 번호 표 · 알리는 통로 ══════════════
   [왜] 실패 토스트가 «수락에 실패했어요» 처럼 문구만 있으면, 제보를 받아도 어느 코드 줄에서
     났는지 알 수 없다. 토스트에 짧은 번호(E-영역-번호)를 붙여 두면 사용자는 그 번호를 불러 주고,
     우리는 이 표에서 파일 · 함수를 바로 찾는다(목록 · 규칙은 docs/ERROR_CODES.md).
   ★ 번호 규칙
     · 모양은 E-영역-두자리. 영역은 앱 폴더와 맞춘다(AREAS).
     · 한 번 쓴 번호는 **다시 쓰지 않는다.** 걷은 번호는 RETIRED 로 옮긴다 — 옛 앱 사용자는
       옛 번호를 계속 불러 준다.
     · 새 번호는 표에 먼저 넣고 부른다. 표에 없는 번호를 부르면 검사(sim-error-codes)가 빨강이다.
   ★ 부르는 법: TwErrorCodes.notify('E-FR-01', err) — 표의 문구로 토스트를 띄우고 오류 기록(tw-error.log)에 한 줄.
     문구에 개수처럼 그때그때 다른 말이 필요하면 셋째 인자로 준다(번호는 그대로 붙는다).
   ⚠️ 이 파일은 app.js 보다 먼저 실린다. 토스트(app.js 의 toast)는 **부를 때** 찾는다 — 실릴 때는 아직 없다.
   DOM 을 직접 안 만진다(검사 sim-error-codes.js). */
(function(){
'use strict';

const AREAS = {
  ACC: '계정 · 로그인 · 초대',
  FR: '친구 · 친구 요청',
  MH: '마이홈 · 우편',
  GB: '방명록 · 웹박수',
  ROOM: '방 입장 · 나가기 · 방 목록',
  CHAT: '채팅',
  CHAR: '캐릭터 · 꾸미기 · 가챠',
  PK: '스티커사진',
  FOCUS: '포커스 · 레벨',
  PL: '플레이리스트',
  LIC: '라이선스 · 프리미엄',
  RPT: '신고',
  BUG: '버그 제보',
  GIFT: '말랑이 · 선물',
  ADM: '앱 관리자 창',
  DATA: '(걷음) 범용 데이터 통로 — 걷은 번호만',
  NET: '서버 통로 공통(API · realtime)',
  RT: 'realtime 연결 멈춤',
  XMAS: '크리스마스 이벤트(일회성)',
  SYS: '그 밖',
};
const CODE_RE = /^E-([A-Z]+)-(\d{2})$/;

/* 문구는 사용자에게 그대로 보인다 — 무엇이 안 됐는지 + (있으면) 할 일. where 는 우리가 찾을 자리. */
const CODES = {
  'E-SYS-01': { msg: '알 수 없는 오류가 났어요', where: '(예비) 어디서 났는지 모를 때' },
  'E-SYS-05': { msg: '그래픽(3D)을 불러오지 못했어요. 앱을 다시 켜 주세요', where: 'shared/gl-fail-notice.js — 메인 렌더러(WebGL)를 못 만듦 · 끊긴 3D 가 10분 안에 또 안 돌아옴(안내 창)' },
  'E-SYS-06': { msg: '3D 미리보기를 불러오지 못했어요. 창을 닫고 다시 열어 주세요', where: 'shared/gl-context.js — 미리보기(런처 · 생성기 · 꾸미기 · 종족 고르기 · 동물 · 파츠 썸네일 · 스티커사진)의 3D 장치를 못 만듦. 그 창 안에 안내가 뜨고 앱은 계속 돈다' },
  'E-SYS-07': { msg: '3D 를 불러오지 못해 사진을 찍을 수 없어요. 창을 닫고 다시 열어 주세요', where: 'purikura/purikura-ui.js — 스티커사진 방장의 3D 무대가 없을 때 「촬영 시작」(다른 참가자의 촬영은 막지 않음)' },
  'E-SYS-08': { msg: '캐릭터 몸 파일을 불러오지 못했어요. 앱을 다시 설치해 주세요', where: 'launcher/run-boot.js — 켤 때 기본 몸(window.BASE_GLB_B64)을 못 읽음(대신 몸으로 계속). 설치 파일이 깨졌을 수 있다' },
  'E-SYS-02': { msg: '내 색을 계정에 저장하지 못했어요. 이 PC 에는 저장했어요', where: 'shared/theme-ui.js — 👑 내 색 [저장] 의 서버 쓰기(PUT /v2/me/theme-custom · 닿지 못함 · 403 프리미엄 아님)' },
  'E-SYS-09': { msg: '다른 PC 에서 내 색을 먼저 바꿨어요. 그 색으로 맞췄어요. 다시 고르면 저장돼요', where: 'shared/theme-ui.js — 👑 내 색 서버 쓰기가 409 CONCURRENT_UPDATE(다른 PC 가 먼저 저장) → 계정 것을 다시 읽어 이 PC 를 맞춤' },
  'E-SYS-10': { msg: '설정을 저장하지 못했어요. 앱을 다시 켜면 이전 설정으로 돌아갈 수 있어요', where: 'shared/account-store.js — 계정 칸 PC 쓰기(localStorage setItem · removeItem) 실패(저장 공간이 참 등) · 이어지는 실패는 다시 써질 때까지 한 번 · 계정 확인 전 · 계정을 놓은 틈의 거절은 알리지 않음' },
  'E-SYS-11': { msg: '설정을 저장하지 못했어요. 다시 눌러 주세요', where: 'launcher/program-settings.js — 🖥️ 호환 그리기 방식 켜고 끄기(main 의 설정 파일 쓰기 실패 · 값은 그대로)' },
  'E-SYS-03': { msg: '이 PC 의 글꼴 목록을 읽지 못했어요. 글꼴 이름을 직접 써서 고를 수 있어요', where: 'shared/font-ui.js — 👑 내 PC 글꼴 고르기(queryLocalFonts 실패 · 막힘)' },
  'E-SYS-04': { msg: '반응을 보내지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'status/playlist-like-ui.js — 플레이리스트 [노래가 좋아요 👍] 보내기(POST /v2/playlists/likes)' },
  'E-ACC-06': { msg: '구글 계정을 바꾸지 못했어요. 원래 구글 그대로예요. 잠시 뒤 다시 해 주세요', where: 'account/account.js — 🔁 [바꾸기] 서버 PUT /v2/me/google 실패(닿지 못함 · 사람이 고칠 수 없는 거절 — 지금 구글 그대로)' },   // E-ACC-01~03 은 0.13.0-server 가 쓴다
  'E-FR-01': { msg: '친구 요청을 수락하지 못했어요', where: 'myhome/friend-manage.js — 요청 팝업 · 받은 요청 [수락]' },
  'E-FR-02': { msg: '친구 요청을 거절하지 못했어요', where: 'myhome/friend-manage.js — 요청 팝업 · 받은 요청 [거절]' },
  'E-FR-03': { msg: '보낸 친구 요청을 취소하지 못했어요', where: 'myhome/friend-manage.js — 보낸 요청 [취소]' },
  'E-FR-04': { msg: '선택한 친구 요청 일부를 처리하지 못했어요', where: 'myhome/friend-manage.js — 받은 요청 일괄 수락 · 거절' },
  'E-FR-05': { msg: '친구의 접속 상태를 받지 못했어요. 연결을 확인하고 다시 시도해 주세요', where: 'myhome/friends-sub.js — 놀러 가기 · 파도타기 친구 고르기의 접속 상태 한 번 읽기(presenceGet) 실패(이어지는 동안 한 번만)' },
  'E-ACC-01': { msg: '닉네임을 저장하지 못했어요. 다시 해 주세요', where: 'account/user-name.js — 닉네임 저장 뒤 서버 계정 이름(PATCH /v2/me — login-flow patchMe) 실패' },
  'E-ACC-02': { msg: '비밀번호를 확인하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'account/account.js — 비밀번호 바꾸기 · 탈퇴 · 붙이기 전 «비밀번호 확인» 창에서 너무 많이 틀림(too-many-requests) · 네트워크 실패(틀린 비밀번호는 창 안에 알림)' },
  'E-ACC-03': { msg: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요', where: 'account/license-gate.js — «서버에 연결할 수 없어요» 화면에서 누른 [다시 시도] 가 또 닿지 못함(켤 때 자동으로 한 확인에는 번호 없음)' },
  'E-ACC-07': { msg: '이 PC 의 계정 정보가 맞지 않아 기능을 시작하지 못했어요. 앱을 다시 켜거나 다시 로그인해 주세요', where: 'launcher/app-boot.js — begin 에서 계정 칸 열기 실패(account-store.js open — 이 PC 에 적힌 계정 코드가 서버 계정과 다름 · 없음) · 계정 기능(레벨 · 친구 · 일정 …)을 하나도 시작하지 않음 · 한 번 · 레벨 [다시 시도] 가 다시 알림 · 코드를 몰래 고쳐 쓰지 않는다' },
  'E-ACC-04': { msg: '이 PC를 등록하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요', where: 'account/device-register.js — 켤 때 · [이 PC 다시 등록] 의 이 PC 등록(POST /v2/me/devices)이 «등록 PC 가 다 참» 밖의 까닭으로 실패' },
  'E-ACC-08': { msg: '로그아웃하는 중에 문제가 있었어요. 앱이 다시 켜진 뒤 이상하면 한 번 더 로그아웃해 주세요', where: 'account/account.js — _wipeAccountLocal(로그아웃 · 이 PC 에서 계정이 바뀜(_enterAccount) · 가입 화면(license-gate.js) · 탈퇴)이 메모리를 비우는 칸(가챠 · 옷장 · 플레이리스트 · 일정 · 마이홈 · 책장 · 선물함 · 말랑이 · 버그 제보 등) 중 던진 것이 있음 · 나머지 칸은 비움 · 기록에 칸 이름 · 까닭' },
  'E-ACC-09': { msg: '캐릭터가 다 저장됐는지 확인하지 못했어요. 잠시 뒤 다시 로그아웃해 주세요', where: 'account/account.js — 로그아웃 검문(_acctPreflight)에서 옷장 unsavedCount 가 던짐 · 0 으로 치지 않고 «확인하지 못했어요»(unknown) 로 막음 — 두 번째 누름(강제)으로만 나간다' },
  'E-ACC-10': { msg: '구글 창을 열지 못했어요. 잠시 뒤 다시 해 주세요', where: 'account/google-confirm.js — 구글 연결 · 바꾸기 · 가입 뒤 [구글도 연결하기] 의 구글 창(signInWithGoogle — main IPC)이 던짐 · 결과는 notified 로 돌려 부르는 쪽이 문구를 또 띄우지 않음' },
  'E-ACC-11': { msg: '웹 로그인 창을 열지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'account/web-login.js — [내 정보] [웹에서 로그인] 의 티켓 만들기(POST /v2/me/web-login-tickets)가 던짐 · 답에 ticket 이 없음 · 브라우저는 열지 않는다' },
  'E-ACC-12': { msg: '웹 로그인 기기를 불러오지 못했어요. [다시 시도] 를 눌러 주세요', where: 'account/web-login.js — 계정 탭 «웹 로그인 기기» 목록(GET /v2/me/web-sessions)이 던짐 · 모양이 다름 · 빈 목록으로 그리지 않고 «불러오지 못했어요 [다시 시도]»' },
  'E-ACC-13': { msg: '웹 로그인 기기를 로그아웃하지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'account/web-login.js — 계정 탭 «웹 로그인 기기» [로그아웃](DELETE /v2/me/web-sessions/{id}) · [모두 로그아웃](DELETE /v2/me/web-sessions)이 던짐 · 목록은 그대로(이미 없는 세션 USER_WEB_SESSION_NOT_FOUND 는 번호 없이 목록에서 뺀다)' },
  'E-FR-06': { msg: '친구 신청을 보내지 못했어요', where: 'myhome/friend-req-btn.js — 남의 마이홈 [친구 신청] › [신청하기]' },   // E-FR-05 는 0.13.0-server 가 쓴다
  'E-FR-07': { msg: '보낸 친구 요청을 확인하지 못해 보내지 않았어요. 잠시 뒤 다시 해 주세요', where: 'myhome/seat-friend-req.js — 좌석 우클릭 친구 신청 › 보낸 요청이 열려 있나(isFriendRequestAlive — GET 보낸 요청) 읽기 실패 · 빈 사유로 다시 보내면 마이홈에서 적은 사유가 지워지므로 보내지 않음' },
  'E-FR-08': { msg: '즐겨찾기를 바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'myhome/friends-sub.js — 마이홈 친구 목록 ☆ · ⭐ 누르기(PUT /v2/me/friends/favorite) 실패' },
  'E-MH-01': { msg: '도움말을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요', where: 'myhome/help-tab.js — 도움말 탭 틀에서 페이지 알림이 시간 안에 안 옴(LOAD_MS)' },
  'E-MH-02': { msg: '배경 그림을 불러오지 못했어요. https 로 시작하는 주소를 써 주세요', where: 'myhome/mh-bg-url.js — http 배경 주소를 https 로 바꿔 불러 봤는데 못 받음(내 마이홈 · 바탕화면만)' },
  'E-MH-03': { msg: '선물 그림을 저장하지 못했어요. 잠시 뒤에 다시 해 주세요', where: 'myhome/gift-save.js — 선물함 우클릭 [저장]에서 그림을 못 받음(주소 없음 · 네트워크 · 그림 아님)' },
  'E-MH-08': { msg: '우편을 불러오지 못했어요. 우편함의 «다시 시도» 를 눌러 주세요', where: 'myhome/mail-feed.js — 내 우편 받기 실패(fetchMail 던짐 — 알림함을 열 때 · «다시 시도» 를 누를 때(연 · 누른 받기에서만) · 이어지는 동안 한 번만 알림)' },
  'E-MH-09': { msg: '소식을 불러오지 못했어요. 우편함의 «다시 시도» 를 눌러 주세요', where: 'launcher/notice-feed.js — 공지 한 판(소식 · 업데이트 공지 · 배너) 받기 실패(fetchBoard 던짐 — 알림함을 열 때 · «다시 시도» 를 누를 때(연 · 누른 받기에서만) · 이어지는 동안 한 번만 알림)' },
  'E-MH-10': { msg: '우편을 읽음으로 바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'myhome/mail-feed.js — 읽음 · 모두 읽음 서버 쓰기 실패(markRead · markAllRead failed — 계정이 바뀌는 중(stale)은 조용히 버림)' },
  'E-MH-11': { msg: '우편을 지우지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'myhome/mail-feed.js — 우편 지우기 서버 쓰기 실패(remove · removeRead failed — 읽은 우편 한꺼번에는 한 번에 실패하면 아무것도 안 지운 그대로)' },
  'E-MH-12': { msg: '소식을 올리거나 고치지 못했어요. 관리자 권한과 연결을 확인해 주세요', where: 'launcher/notice-feed.js — 관리자 소식 올리기 · 📌 고정 · 내리기 실패(sendBroadcast · togglePin · remove — 409 는 다시 받고 알림)' },
  'E-MH-13': { msg: '온라인 고정을 서버에 저장하지 못했어요. 이 PC 에는 기억했어요', where: 'myhome/presence-lock.js — 🔒 고정 · 고정 중 토글 저장(서버 계정 presencePref — PATCH /v2/me)' },
  'E-MH-20': { msg: '마이홈을 불러오지 못했어요. 마이홈의 «다시 시도» 를 눌러 주세요', where: 'myhome/myhome-store.js — 내 홈 받기 실패(fetchMine 던짐 · 판이 없는 답 — 마이홈을 열 때 · 다시 시도 · 409 뒤 다시 받기)' },
  'E-MH-21': { msg: '그 마이홈을 불러오지 못했어요', where: 'myhome/myhome-store.js — 친구 홈 구경 받기 실패(fetchOf 던짐 — 지금 보던 집은 그대로 · 없는 사람 USER_NOT_FOUND 는 번호 없이 서버 문구 안내)' },
  'E-MH-22': { msg: '마이홈을 저장하지 못했어요', where: 'myhome/myhome-store.js — 페이지 PATCH 실패(MYHOME_TEXT_TOO_LONG · MYHOME_INVALID_IMAGE_URL · MYHOME_INVALID_LINK · INVALID_REQUEST 포함 — 서버가 거절한 값은 버리고 그때마다 알림 · 망 · 5xx 실패는 이어지는 동안 한 번만)' },
  'E-MH-23': { msg: '디자인을 저장하지 못했어요', where: 'myhome/myhome-store.js — 디자인 PUT 실패(MYHOME_INVALID_THEME 포함 · PREMIUM_REQUIRED 는 공통 E-NET-03)' },
  'E-MH-24': { msg: '그림을 올리지 못했어요', where: 'myhome/myhome-store.js · myhome/bookmark.js — 그림 올리기 실패(사진 · 스티커 · 배경 · 디자인 · 책등 · IMAGE_UPLOAD 올리기 전 걸러냄 포함)' },
  'E-CHAT-06': { msg: '공지를 저장하지 못했어요. 잠시 뒤에 다시 해 주세요', where: 'chat/chat-notice.js — 시크릿룸 #공지 탭에서 공지 쓰기 · 고치기 · 지우기 · 고정이 서버에 안 닿음' },
  'E-CHAT-08': { msg: '집중 기록 설정을 바꾸지 못했어요. 잠시 뒤에 다시 해 주세요', where: 'chat/chat-focus.js · 시크릿룸 #집중 탭에서 «이 방 기록에 올리기» 켜고 끄기(PUT /v2/rooms/{방}/focus/me)가 서버에 안 닿음' },
  'E-CHAT-07': { msg: '집중 기록을 지우지 못했어요. 잠시 뒤에 다시 해 주세요', where: 'chat/chat-focus.js — 시크릿룸 #집중 탭에서 «내 기록 지우기» 가 서버에 안 닿음' },
  'E-BUG-08': { msg: '임시저장하지 못했어요. 이 PC 의 저장 공간을 확인해 주세요', where: 'support/bug-board-ui.js — 버그 제보 📝 임시저장(localStorage tw.bugDrafts 쓰기 실패)' },
  'E-BUG-09': { msg: '사진을 올리지 못했어요. 다시 눌러 주세요', where: 'support/bug-board-ui.js — 내 글 [답글 등록] 앞 📎 사진 올리기(Storage 내 폴더 bug_ — support/bug-api.js uploadImage · 10초 넘음 · 형식 · 크기 거절(IMAGE_UPLOAD) — 답글은 보내지 않음 · 올린 사진은 기억해 다시 누르면 남은 것만)' },
  'E-BUG-10': { msg: '진단 기록을 올리지 못했어요. 다시 눌러 주세요', where: 'support/bug-board-ui.js · 내 글 [답글 등록] 앞 진단 기록 올리기(POST /v2/bugs/{글}/logs) 실패. 답글은 보내지 않고 고른 파일은 칸에 둔다' },
  'E-BUG-11': { msg: '진단 기록 보내기를 그만두지 못했어요. 다시 눌러 주세요', where: 'support/bug-board-ui.js · 내 글 [그만두기](동의 거두기 · 이 PC 보관본 지우기) 실패' },
  'E-BUG-12': { msg: '제보는 올렸지만 진단 기록을 이 PC 에 보관하지 못했어요', where: 'support/bug-logs.js · 동의한 제보를 올린 직후 보관(main log-keep.js keep) 실패. 운영자가 요청하면 답글에 파일을 붙이면 된다' },
  'E-BUG-13': { msg: '버그 현황판을 불러오지 못했어요. 제보는 그대로 쓸 수 있어요', where: 'support/bug-board-ui.js · [제보하기] 를 누른 뒤 현황판 받기(GET /v2/bug-board) 실패. 바로 글쓰기로 간다' },
  'E-ROOM-01': { msg: '방 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요', where: 'room/room-entry.js — 랜덤 참여 · 갈아타기 (findRandomRooms)' },
  'E-ROOM-02': { msg: '방을 옮기지 못했어요. 참여를 다시 눌러 주세요', where: 'room/room-entry.js — 갈아타기 뒤 방 밖에 남음' },
  'E-ROOM-03': { msg: '방 목록을 불러오지 못했어요. 다시 불러오기를 눌러 주세요', where: 'room/room-lobby-ui.js — 로비 목록 API(GET /v2/rooms/lobby) 읽기 실패(닿지 못함 · 답 모양이 틀림)' },
  'E-ROOM-04': { msg: '방 설정을 저장하지 못했어요. 잠시 후 다시 눌러 주세요', where: 'room/room-info-ui.js — 방 안 · F1 방 연결 탭 [⚙ 방 설정] 제목 · 공개 · 비밀번호 자동 저장(방 서버 meta) 실패' },
  'E-ROOM-05': { msg: '같이 듣기 곡을 바꾸지 못했어요. 잠시 후 다시 눌러 주세요', where: 'room/listen-ui.js — DJ 의 곡 칸(rooms/{방}/_music) 쓰기 실패' },
  'E-ROOM-06': { msg: '이 곡은 여기서 틀 수 없어요. 다음 곡을 기다려 주세요', where: 'room/listen-ui.js — 재생 창이 곡을 못 틂(유튜브 재생 불가 · 지역 제한)' },
  'E-ROOM-08': { msg: '방에 들어가지 못했어요. 잠시 후 다시 눌러 주세요', where: 'room/room-entry.js — 입장 판정이 아닌 실패(unavailable · timeout · off · 모르는 code) · 시크릿룸 입장 때 내 방인지 읽기 실패(손님으로 들어가지 않고 멈춤) · room/room-invite-ui.js — 초대 수락 뒤 입장(startRoom)이 던짐(초대는 남겨 다시 누를 수 있음)' },
  'E-ROOM-09': { msg: '초대를 보내지 못했어요. 잠시 후 다시 눌러 주세요', where: 'room/room-invite-ui.js — 초대 보내기 실패(친구 아님 같은 까닭 있는 거절은 안내 문구)' },
  'E-ROOM-10': { msg: '서버 연결이 끊겨 방에서 나왔어요. 다시 들어와 주세요', where: 'room/room-entry.js — 방 안에서 90초 넘게 못 붙어 방을 놓음(onLost unreachable) · 못 붙는 까닭이 API 장애(4005)인 동안은 놓지 않음' },
  'E-ROOM-11': { msg: '지금 방에서 제대로 나가지 못했어요. 이상하면 앱을 다시 켜 주세요', where: 'room/room-invite-ui.js · room/friend-visit.js — 방 초대 수락 · 친구 방 놀러 가기 전 doLeaveRoom 이 던짐(새 방에 들어가지 않고 멈춤 — 초대는 남겨 다시 누를 수 있음) · account/device-lost.js — 이 PC 연결이 끊겨 방 나가기(NAV.LEAVE_ROOM)가 던짐' },
  'E-ROOM-12': { msg: '내 캐릭터 그림을 올리지 못했어요. 같은 방 친구에게 그림이 안 보일 수 있어요', where: 'room/room-sync.js — ensureRoomFaceUrls(방 입장 · 캐릭터 바뀜)의 얼굴 · 동물 그림 올리기가 던짐 · 이어지는 실패는 다시 올라갈 때까지 한 번만' },
  'E-ROOM-13': { msg: '방은 만들었지만 비밀번호를 걸지 못했어요. ⚙ 방 설정에서 다시 걸어 주세요', where: 'room/room-entry.js — 방 만들기 창에서 고른 비밀번호를 join create 에 실었는데 들어온 답의 meta 에 locked 가 없음(서버가 라이선스 등으로 안 걸었다)' },
  'E-ROOM-14': { msg: '시크릿룸 코드 기억을 확인하지 못했어요. 다음엔 코드를 넣어 들어와 주세요', where: 'room/recent-rooms.js — 시크릿룸에 들어온 뒤 POST /v2/me/secret-keys(코드 기억 열쇠 받기)가 던짐 · 최근 방 줄은 🔑 없이 남는다' },
  'E-ROOM-15': { msg: '시크릿룸에 들어가지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'room/recent-rooms-ui.js — 최근 방 🔑 줄을 눌러 POST /v2/me/secret-keys/open { key }(기억한 코드 받기)가 던짐(«지워짐» 404 SECRET_KEY_GONE 은 번호 없이 코드를 묻는다)' },
  'E-ROOM-16': { msg: '코드 기억 설정을 저장하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'room/secret-remember-ui.js — [⚙ 방 설정] 🔑 코드 기억 켬 / 끔(PATCH /v2/me/secret-room) · 선택 지우기 · 모두 지우기(POST /v2/me/secret-room/remembered/forget)가 던짐 · 칸은 서버 값으로 되돌린다' },
  'E-ROOM-17': { msg: '받기 설정을 저장하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'room/receive-prefs-ui.js — ⚙ 설정 › 방 연결 «받기» 방 초대 받기 · 친구 요청 받기 켬 / 끔(PATCH /v2/me/receive-prefs) · 안 받는 사람 다시 받기(POST …/blocked-inviters/remove)가 던짐 · 칸은 서버 값으로 되돌린다' },
  'E-ROOM-18': { msg: '이 사람의 초대를 막지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'room/room-invite-ui.js — 받은 초대 팝업 «이 사람 초대 안 받기»(POST /v2/me/receive-prefs/blocked-inviters)가 던짐 · 팝업 · 초대는 그대로' },
  'E-ROOM-19': { msg: '방 코드를 바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'room/secret-code-ui.js — [⚙ 방 설정] 🎲 [새 코드로 바꾸기](POST /v2/me/secret-room/code)가 던짐(한 달이 안 지남 · 다른 PC 에서 이미 바꿈은 번호 없이 다시 읽는다) · 확인 창은 그대로' },
  'E-CHAT-01': { msg: '대화를 보내지 못했어요. 다시 보내 주세요', where: 'chat/chat-ui.js · room/dice-games.js · room/tricks.js — chatSay 실패(거절 까닭이 있는 것은 안내 문구)' },
  'E-CHAT-02': { msg: '지난 대화를 불러오지 못했어요', where: 'chat/chat-ui.js — 지난 기록(chat-rt.js subscribeSince) GET 실패(대화창을 열 때 · 방 안 다시 연결 때만 알림 · 안 읽은 수 구독 실패는 방마다 한 번)' },
  'E-CHAT-03': { msg: '대화 기록을 지우지 못했어요', where: 'chat/chat-prefs.js — 방장 [지우기] 실패' },
  'E-CHAT-04': { msg: '내 이모티콘을 불러오지 못했어요', where: 'chat/chat-rt.js getEmojis — 내 이모티콘 8칸 GET 실패(빈 칸으로 그리지 않고 칸을 잠근다)' },
  'E-CHAT-05': { msg: '이모티콘을 저장하지 못했어요', where: 'chat/chat-ui.js — 이모티콘 등록 · 삭제 실패(putEmoji · deleteEmoji)' },
  'E-CHAR-01': { msg: '프리셋을 저장하지 못했어요', where: 'creator/desk-preset.js — 생성기 📐 책상 프리셋 저장 · 비우기 (saveDeskPresets · tw.deskPresets)' },
  'E-CHAR-02': { msg: '프리셋을 읽지 못했어요', where: 'creator/desk-preset-store.js — 생성기 📐 책상 프리셋 읽기 해석 실패 (loadDeskPresets · tw.deskPresets)' },
  'E-CHAR-03': { msg: '프리셋의 책상 모델을 불러오지 못했어요', where: 'creator/desk-preset.js — applyDeskPreset 책상 GLB 해석 실패' },
  'E-CHAR-04': { msg: '프리셋을 저장하지 못했어요', where: 'character/animal.js — 동물 프리셋 저장 · 삭제 (_savePresets · tw.animalPresets)' },
  'E-CHAR-05': { msg: '프리셋을 읽지 못했어요', where: 'character/animal.js — 동물 프리셋 읽기 해석 실패 (_loadPresets · tw.animalPresets)' },
  'E-CHAR-06': { msg: '저장된 프리셋을 읽지 못해 덮어쓰지 않았어요', where: 'creator/desk-preset.js — 📐 책상 프리셋 저장 · 비우기를 막음(tw.deskPresets 해석 실패 · json-store save blocked)' },
  'E-CHAR-07': { msg: '저장된 프리셋을 읽지 못해 덮어쓰지 않았어요', where: 'character/animal.js — 동물 프리셋 저장 · 삭제를 막음(tw.animalPresets 해석 실패 · json-store save blocked)' },
  'E-CHAR-08': { msg: '프리셋의 책상을 찾지 못해 기본 책상으로 열었어요', where: 'creator/desk-preset.js — applyDeskPreset 카탈로그 책상을 못 찾음 · 못 받음(프리셋엔 id 만)' },
  'E-CHAR-09': { msg: '로그인이 풀려 있어 뽑지 않았어요. 다시 로그인한 뒤 뽑아 주세요(횟수는 그대로예요)', where: 'character/gacha.js — 내 코드 없음 · 보유분을 받기 전 · 계정이 바뀜 (gachaDraw · 서버 경로 401/403)' },
  'E-CHAR-10': { msg: '서버에 닿지 않아 뽑지 않았어요. 인터넷 연결을 확인하고 다시 시도해 주세요(횟수는 그대로예요)', where: 'character/gacha.js — 서버 경로 닿지 못함 · 5xx (gachaApi.draw offline)' },
  'E-CHAR-11': { msg: '서버 응답이 늦어 뽑기 결과를 확인하지 못했어요. 잠시 뒤 꾸미기 › 도감을 열어 확인해 주세요', where: 'character/gacha.js — 뽑기 응답 시간 초과 (gachaApi.draw timeout · 서버엔 들어갔을 수 있어 보관함을 열면 다시 받음)' },
  'E-CHAR-12': { msg: '뽑기를 저장하지 못했어요. 잠시 후 다시 시도해 주세요(횟수는 그대로예요)', where: 'character/gacha.js — 서버 경로 오류 (GACHA_BUSY · CATALOG_NOT_READY · 그 밖 4xx — gacha-api.js reasonOf)' },
  'E-CHAR-13': { msg: '책상 모델을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요', where: 'character/wardrobe.js — 꾸미기 🪑 책상 탭에서 카탈로그 책상 고르기 (resolveCatalogGlb 실패 · rec.glb 없음)' },
  'E-CHAR-14': { msg: '책상 모델을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요', where: 'creator/desk-setup.js — 생성기 책상 카드 고르기 (resolveCatalogGlb 실패 · rec.glb 없음)' },
  'E-CHAR-15': { msg: '가챠 보관함을 불러오지 못했어요. 보관함에서 «다시 시도» 를 눌러 주세요', where: 'character/gacha.js — 서버에서 보유분 · 뽑기 수 받기 실패 (pullGacha notify — 보관함 열기 · 다시 시도에서만)' },
  'E-CHAR-16': { msg: '보관함을 불러오지 못했어요. 인터넷을 확인하고 «다시 시도» 를 눌러 주세요', where: 'character/closet.js — 서버에서 옷장(슬롯 · 보관함) 받기 실패 (pullCloset notify — [내 정보] 보관함의 다시 시도에서만 · 그림 받기 실패 포함)' },
  'E-CHAR-17': { msg: '캐릭터를 서버에 저장하지 못했어요. 고친 모습은 화면에 그대로 있어요', where: 'character/closet.js — 고친 칸 쓰기 실패 (create/update 닿지 못함 · 서버 오류 · 그림 올리기 실패 — 이어지는 같은 실패는 한 번만)' },
  'E-CHAR-18': { msg: '캐릭터가 너무 커서 저장하지 못했어요. 파츠나 그림을 줄여 주세요', where: 'character/closet.js — def 크기 초과 (JSON 150000자 · 서버 AVATAR_DEF_TOO_LARGE)' },
  'E-CHAR-20': { msg: '서버에 닿지 않아 옮기지 못했어요. 인터넷을 확인해 주세요', where: 'character/closet.js — 슬롯 · 보관함 · 휴지통 · 복원 요청이 서버에 닿지 못함 (reportFail net)' },
  'E-CHAR-21': { msg: '옮기지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'character/closet.js — 슬롯 · 보관함 · 휴지통 · 복원 요청을 서버가 못 함 (reportFail err)' },
  'E-CHAR-22': { msg: '캐릭터 그림을 받지 못했어요. 네트워크를 확인해 주세요', where: 'character/closet.js — 슬롯에 올릴 때 그림 받기 실패 (reportFail img)' },
  'E-CHAR-23': { msg: '다른 기기에서 그 칸에 캐릭터가 먼저 생겨 저장하지 못했어요. 서버 것을 받았어요', where: 'character/closet.js — 새 캐릭터 만들기가 AVATAR_SLOT_TAKEN 으로 거절됨(다른 기기가 그 칸을 채움 · 서버 캐릭터를 받아 앉힘)' },
  'E-CHAR-24': { msg: '저장하지 못했어요. 저장 공간과 로그인 상태를 확인해 주세요', where: 'character/commission.js · character/premium-assets.js — 코드로 추가한 책상 · 아이템 · 파츠를 계정 칸에 쓰지 못함(칸이 닫혀 있거나 잠겼거나 저장 공간 부족)' },
  'E-CHAR-25': { msg: '저장한 아이템 일부를 불러오지 못했어요', where: 'app.js loadSavedItemsIntoSession — 확인 뒤 계정 몫 아이템 GLB 등록 실패(깨진 것만 빠지고 나머지는 등록)' },
  'E-CHAR-26': { msg: '카탈로그(파츠 · 책상 · 아이템)를 받지 못했어요. 목록이 비어 보일 수 있어요', where: 'character/catalog-api.js — 서버 한 벌 GET /v2/catalog 받기 실패(닿지 못함 · 길 없음 · 모양이 다름 — Firebase 로 물러나지 않음 · 다음 알림 · 연결 복구 때 다시 받음)' },
  'E-CHAR-19': { msg: '입을 수 없는 물건이 있어 저장하지 못했어요. 그 파츠를 벗어 주세요', where: 'character/closet.js — 서버 착용 검사에 걸림 (AVATAR_ITEM_NOT_USABLE)' },
  'E-CHAR-27': { msg: '서버가 이 캐릭터 모양을 받지 않아 저장하지 못했어요. 계속되면 제보해 주세요', where: 'character/closet.js — 서버 def 검사에 걸림 (AVATAR_DEF_INVALID — 서버가 걸린 칸을 items 로 주면 오류 기록(tw-error.log)에 · 이어지는 같은 실패는 한 번만)' },
  'E-CHAR-28': { msg: '파츠에 그린 그림을 저장하지 못했어요. 다시 그려 주세요', where: 'character/wardrobe.js — 꾸미기 창을 닫으며 그리기 모드를 끝낼 때(exitWdPicMode(true))가 던짐 · 나머지 꾸민 것은 저장' },
  'E-CHAR-29': { msg: '캐릭터 변경을 저장하지 못했어요. 앱을 다시 켜면 이전 모습으로 돌아갈 수 있어요', where: 'character/gacha.js — 미보유 가챠 파츠를 벗긴 뒤 saveSlots 가 던짐' },
  'E-CHAR-30': { msg: '3D 모델 일부(책상 · 아이템 · 커미션 몸)를 불러오지 못했어요. 안 보이는 것이 있을 수 있어요', where: 'character/desk-visual.js · character/char-apply.js(좌석 책상 · 코드 아이템) · character/wardrobe.js(꾸미기 미리보기 커미션 몸) · creator/creator-open.js(생성기 책상 · 아이템) · launcher/launcher-preview.js(런처 미리보기 책상 · 아이템) — 받은 GLB 를 풀다 던짐(parseGlbFull · parseGlbBytes · getCommissionScene). 카탈로그 GLB 받기(resolveCatalogGlb) 실패는 던지지 않고 null 이라 좌석은 번호 없이 기본 책상 — 만들기 창만 받기가 실패해 비어 있는 GLB 를 이어서 풀다 던질 때 뜬다. 만들기 창 밖은 자산마다 한 번 — app.js 의 인스턴스 하나(shared/fail-once.js)를 같이 써서 화면이 달라도 같은 자산이면 그 자산이 풀릴 때까지 다시 안 뜬다 · 만들기 창은 창을 열 때마다 한 번' },
  'E-CHAR-31': { msg: '캐릭터 그림을 내 저장 공간으로 옮기지 못해 저장하지 못했어요. 인터넷을 확인해 주세요', where: 'character/closet.js — 저장 직전 def 안의 남의 경로(users/{다른 코드}/) 그림 · GLB 를 내 경로로 다시 올리지 못함 (slot-codec.js _ownDefUrls PIC_REHOST — 받기 · 올리기 실패 · 받을 수 없는 주소 · 이어지는 같은 실패는 한 번만)' },
  'E-CHAR-32': { msg: '코드에 이상한 값이 있어 불러오지 않았어요', where: 'character/char-code.js — importCloneCode(불러오기 창 · 빈 칸 [＋] 코드 입력) 에서 코어 decodeCloneCode 가 invalid 로 던짐(validatePayload — 모르는 칸 · PNG 가 아닌 그림 · 우리 Storage 버킷 밖 그림 주소 · GLB 자리에 주소) · DCC1 · DCP1 모두 · 칸에 앉히지 않는다' },
  'E-CHAR-33': { msg: '공개 코드를 만들지 못했어요. 다시 눌러 주세요', where: 'character/char-code.js — 복제 코드 만들기 창에서 비밀번호 없이 [코드 생성](encodePublic — 공개 코드 DCP1)이 던짐' },
  'E-CHAR-34': { msg: '내 옷장을 불러오지 못했어요. 인터넷을 확인하고 다시 시도해 주세요', where: 'character/outfit-ui.js — 옷장 목록 받기 실패 · 응답 모양이 다름' },
  'E-CHAR-35': { msg: '옷을 저장하지 못했어요. 잠시 후 다시 시도해 주세요', where: 'character/outfit-ui.js — 옷 등록 · 이름 바꾸기 · 지금 옷으로 교체 실패(파츠 그림을 내 폴더로 못 옮긴 것 포함)' },
  'E-CHAR-36': { msg: '옷을 지우지 못했어요. 잠시 후 다시 시도해 주세요', where: 'character/outfit-ui.js — 옷 지우기 실패' },
  'E-CHAR-37': { msg: '옷장이 가득 차서 저장하지 못했어요. 안 입는 옷을 지워 주세요', where: 'character/outfit-ui.js — 서버가 벌 수를 넘었다고 거절(OUTFIT_FULL — 다른 PC 에서 먼저 채움)' },
  'E-CHAR-38': { msg: '파츠를 입히지 못했어요. 인터넷을 확인하고 다시 눌러 주세요', where: 'character/wardrobe.js — 꾸미기 · 도감에서 누른 파츠의 파일을 못 받음(입던 옷은 그대로) · 받았는데 못 붙임' },
  'E-MH-04': { msg: '일정을 불러오지 못했어요. 인터넷 연결을 확인하고 안내 글자를 눌러 다시 시도해 주세요', where: 'myhome/scheduler.js — 달력 · 기념일 · D-day · 오늘 일정 · 친구 태그 알림 받기 실패(이어지는 동안 한 번만)' },
  'E-MH-05': { msg: '카드 그림을 올리지 못해 저장하지 않았어요. 다시 눌러 주세요', where: 'myhome/scheduler.js — 기념일 카드 그림 올리기 실패 · 서버가 그림 주소를 거절(IMAGE_UPLOAD · SCHEDULE_INVALID_IMAGE_URL)' },
  'E-MH-06': { msg: '친구만 태그할 수 있어요. 친구 목록을 확인해 주세요', where: 'myhome/scheduler.js — 일정 · 기념일 저장의 그 밖의 태그 거절(SCHEDULE_TAG_SELF 등 — 아무것도 저장되지 않음). 친구가 아닌 사람 태그(SCHEDULE_TAG_NOT_FRIEND)는 번호 없이 안내 토스트' },
  'E-MH-07': { msg: '기념일 · D-day 는 각각 10개까지예요', where: 'myhome/scheduler.js — 서버가 기념일 · D-day 상한 초과를 거절(SCHEDULE_DDAY_FULL)' },
  'E-MH-25': { msg: '바탕화면을 저장하지 못했어요', where: 'myhome/myhome-store.js — 바탕화면 PUT(PUT /v2/me/myhome/desktop · 배경 · 폴더 숨기기 · 폴더 자리) 실패(이어지는 동안 한 번만 · 서버가 거절한 값은 그때마다)' },
  'E-MH-26': { msg: '책장을 불러오지 못했어요. 서랍의 «다시 시도» 를 눌러 주세요', where: 'myhome/bookshelf-store.js — 내 책장 받기 실패(서랍을 열 때 · «다시 시도» · 409 뒤 다시 받기) · 구경 중 공개 책 «다시 시도» 가 또 실패(구경을 시작하며 받다 실패하면 번호 없이 서랍에 «못 불러왔어요»)' },
  'E-MH-27': { msg: '책장을 저장하지 못했어요. 책을 한 번 더 고치면 다시 올려요', where: 'myhome/bookshelf-store.js — 책장 저장(PUT bookshelf) 실패(이어지는 동안 한 번만 · 다음 고침 · 로그아웃 올리기가 한 번 다시 보냄)' },
  'E-MH-28': { msg: '프리셋에 담지 못했어요', where: 'myhome/myhome-store.js — 👑 프리셋 한 칸 저장(PUT /v2/me/myhome/presets/{i}) 실패(MYHOME_INVALID_IMAGE_URL · MYHOME_INVALID_IMAGE 포함 · PREMIUM_REQUIRED 는 공통 E-NET-03 · 409 는 받은 값 + 알림)' },
  'E-MH-29': { msg: '프리셋으로 바꾸지 못했어요', where: 'myhome/myhome-store.js — 👑 프리셋 적용(POST /v2/me/myhome/presets/{i}/apply) 실패 · 앞 저장이 실패해 못 보낸 고침이 남아 적용하지 않음(MYHOME_PRESET_EMPTY 포함 · PREMIUM_REQUIRED 는 공통 E-NET-03)' },
  'E-MH-30': { msg: '마이홈을 닫으며 저장하지 못했어요. 마이홈을 다시 열어 확인해 주세요', where: 'launcher/app-mode.js — 런처로 돌아가며 열린 마이홈을 닫을 때 commitMyHomePage 가 던짐(flush 는 기다리지 않아 여기서 안 잡힘 — 서버 쓰기 실패는 store 안 E-MH-22)' },
  'E-MH-31': { msg: '받은 편지를 불러오지 못했어요. 알림함의 «다시 시도» 를 눌러 주세요', where: 'myhome/letter-box.js — 받은 편지 받기 실패(GET /v2/me/xmas · 칸을 고르거나 «다시 시도» 를 눌렀을 때)' },
  'E-PL-01': { msg: '플레이리스트를 저장하지 못했어요. 고치거나 창을 다시 열면 다시 올려요', where: 'status/playlist.js — 내 목록 서버 저장 실패(_plPublishNow · saveMine failed — 이어지는 동안 한 번만 알림 · 혼자 다시 올리지 않음)' },
  'E-PL-02': { msg: '파도타기는 인터넷 연결이 필요해요', where: 'status/playlist.js — 🌊 파도타기 무작위 · 친구 지목에서 목록을 못 불러옴(_plPeek · _plPeekFriend — fetchRandom · fetchOf 던짐)' },
  'E-PL-03': { msg: '명함을 못 받았어요. 이름 · 사진이 비어 보일 수 있어요', where: 'status/playlist.js — 명함(fetchPlaylistCard · 서버 사본) 받기 실패(내 명함 첫 읽기 · 파도타기로 건너간 순간 — Firebase 로 물러나지 않음)' },
  'E-ADM-03': { msg: '이미 내려갔거나 없는 공지예요. 창을 닫고 다시 열어 주세요', where: 'admin/admin-api.js — 📰 업데이트 공지 내리기 거절(NOTICE_NOT_FOUND)' },
  'E-ADM-04': { msg: '실시간 서버에서 방 정보를 받지 못했어요. 잠시 뒤 다시 눌러 주세요', where: 'admin/admin-api.js — 🛑 전체 방 종료 거절(ROOM_REALTIME_UNAVAILABLE)' },
  'E-ADM-05': { msg: '이 계정은 서버에 관리자로 등록돼 있지 않아요. 관리자 계정으로 로그인해 주세요', where: 'admin/admin-api.js — 관리자 모드 켤 때 서버 확인 · 관리자 쓰기가 403(ACCESS_DENIED)' },
  'E-LIC-01': { msg: '라이선스 상태를 확인하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'account/license-premium.js — 프리미엄 확인(GET /v2/me) 실패 — 사용자가 누른 키 등록 · 이 기기 해제 뒤만(켤 때 · 서버 license 알림으로 받다 실패하면 번호 없이 지금 값 그대로 · 혼자 다시 하지 않음 · 로그인이 풀린 실패는 알리지 않음)' },
  'E-LIC-02': { msg: '이 기기의 라이선스를 해제하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'account/license-screen.js — «이 기기에서 해제» 버튼의 서버 기기 빼기(DELETE /v2/me/license/devices/{id}) 실패(프리미엄은 그대로 · 로그인이 풀린 실패는 알리지 않음)' },
  'E-LIC-03': { msg: '라이선스 정보를 불러오지 못했어요', where: 'account/license-screen.js — 설정 › 라이선스 열기 · [다시 시도] 의 내 라이선스 받기(GET /v2/me/license) 실패(사용자가 연 받기만 · 서버 license 알림으로 받다 실패하면 번호 없이 «못 불러왔어요» 화면만 · 이어지는 같은 실패는 한 번 · 로그인이 풀린 실패는 알리지 않음)' },
  'E-LIC-04': { msg: '기기를 빼지 못했어요. 잠시 뒤 다시 해 주세요', where: 'account/license-screen.js — 기기 목록의 다른 기기 [빼기](DELETE /v2/me/license/devices/{id}) 실패(목록은 그대로 · 로그인이 풀린 실패는 알리지 않음)' },
  'E-LIC-05': { msg: '이 기기를 등록하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'account/license-screen.js — [이 기기 등록](PUT /v2/me/license/devices/{id}) 실패(기기를 모두 썼다는 거절은 번호 없이 «하나를 빼 주세요» 안내 · 로그인이 풀린 실패는 알리지 않음)' },
  'E-LIC-06': { msg: '라이선스를 등록하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'account/license-screen.js — 키 [확인](POST /v2/me/license)의 사용자가 고칠 수 없는 실패(네트워크 · 서버 오류 · 응답 모양). 없는 키 · 남의 키 · 회수된 키 · 이미 라이선스 있음 · 기기 가득은 번호 없이 입력칸 아래 문구' },
  'E-LIC-07': { msg: '시크릿룸을 발급하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'admin/admin-license-bulk.js — 관리자 시크릿룸 [발급](POST /v2/admin/secret-rooms)의 사용자가 고칠 수 없는 실패(네트워크 · 서버 오류). 없는 친구코드 · 남이 가진 코드(경고) · 입력 오류 · 로그인 필요는 번호 없이 발급 칸 아래 문구' },
  'E-GIFT-01': { msg: '말랑이를 불러오지 못했어요', where: 'myhome/mallang-store.js — 내 칸(GET /v2/me/mallangs — 마이홈 열기 · 등록 창 [다시 시도] · 못 받은 폴더 누름) · 보는 집 칸(GET /v2/mallangs/{code} — 친구 홈 구경 · 내 집으로) 받기 실패(그 사람이 없음은 번호 없이 «말랑이 없음» · 혼자 다시 받지 않음)' },
  'E-GIFT-02': { msg: '말랑이 그림을 올리지 못했어요', where: 'myhome/mallang-store.js — 등록 ① 그림 올리기(Storage 내 폴더 — shared/own-image.js mallang) 실패 · 10초 넘음 · 형식 · 크기 거절(IMAGE_UPLOAD) — 칸은 그대로' },
  'E-GIFT-03': { msg: '말랑이를 저장하지 못했어요', where: 'myhome/mallang-store.js — 등록 ② · 켜고 끄기 · 지우기의 칸 저장(PUT /v2/me/mallangs — GIFT_MALLANG_INVALID 포함 · 409 는 번호 없이 다시 받기) 실패(이어지는 동안 한 번만 · 고친 화면은 그대로 · 혼자 다시 보내지 않음 — 다음 고침 · 로그아웃 · 앱 끄기 때 한 번)' },
  'E-GIFT-04': { msg: '선물함을 불러오지 못했어요', where: 'myhome/gift-box.js — 선물함 받기(GET /v2/me/gifts — 마이홈 열기 · 💝 선물함 서브탭 · [다시 시도]) 실패(서버 신호로 받는 것은 번호 없이 조용히 · 혼자 다시 받지 않음 · 봤음 실패는 번호 없이 배지가 남음)' },
  'E-GIFT-05': { msg: '선물을 바꾸지 못했어요', where: 'myhome/gift-box.js — 선물 ⭐ · 선물함으로 치움 · 다시 부르기(PATCH /v2/me/gifts/{id}) 실패(⭐ 20개 초과 · 이미 없는 선물은 번호 없이 안내)' },
  'E-GIFT-06': { msg: '선물을 지우지 못했어요', where: 'myhome/gift-box.js — 선물함 우클릭 [삭제](DELETE /v2/me/gifts/{id}) 실패(⭐ 선물 · 이미 없는 선물은 번호 없이 안내)' },
  'E-GIFT-08': { msg: '선물을 보내지 못했어요', where: 'myhome/gift-box.js — 선물 보내기(POST /v2/gifts/{code}) 실패(그림 사본을 못 만든 503 · 누른 그림이 내 칸에 없는 409 GIFT_SLOT_CHANGED(내 칸을 다시 받음) 포함 · 하루 한도 · 상대 가득 · 친구 아님 등 서버 안내 코드는 번호 없이 서버 문구) — 격자를 다시 켬' },
  'E-GIFT-09': { msg: '그 집 선물을 불러오지 못했어요', where: 'myhome/gift-box.js — 친구 집을 구경할 때 그 집에 나온 선물 받기(GET /v2/gifts/{code}) 실패(그 사람이 없음은 번호 없이 «선물 없음»)' },
  'E-GIFT-07': { msg: '내 말랑이를 불러오지 못해 선물 창을 열지 못했어요', where: 'myhome/mallang-store.js — 친구 줄 우클릭 선물 보내기 창(mallang.js openGift)을 열 때 내 칸 받기(pullMine site sendOpen — GET /v2/me/mallangs) 실패 · 창을 열지 않음' },
  'E-FOCUS-01': { msg: '포커스 기록을 불러오지 못했어요', where: 'focus/focus-progress.js — 서버 진척 받기 실패 (reload — 내 정보 · 포커스 기록창 · 레벨 문 [다시 시도] 에서 못 받은 상태면 다시 받다 실패. 켤 때의 실패는 E-FOCUS-10)' },
  'E-FOCUS-02': { msg: '집중 시간을 서버에 올리지 못했어요. 다음에 같이 올릴게요', where: 'focus/focus-progress.js — 집중 시간 올리기 실패 (POST /v2/me/focus/accruals · 시크릿룸 안이면 POST /v2/rooms/{방}/focus/accruals(끝난 방 LICENSE_SECRET_ROOM_NOT_FOUND 포함) — 이어지는 같은 실패는 한 번만 · 혼자 다시 보내지 않고 다음 올리는 때에)' },
  'E-FOCUS-03': { msg: '별 색을 저장하지 못했어요', where: 'focus/focus-progress.js — 별 색 저장 실패 (PATCH /v2/me/focus — 서버가 아는 이전 색으로 되돌림)' },
  'E-FOCUS-04': { msg: '달성표를 불러오지 못했어요', where: 'focus/chal-store.js — 달성표 받기 실패(GET /v2/me/focus/challenges/current · 지난 주) · 사용자가 서랍을 열거나 [다시 시도] 할 때 · 못 불러온 채 서랍 단추를 눌렀을 때(weekly-challenge.js _chalWhy)만 알림(시작 · 하루 경계의 실패는 조용히 «못 불러옴»)' },
  'E-FOCUS-05': { msg: '달성표를 저장하지 못했어요', where: 'focus/chal-store.js — 달성표 시작 · 수정 · 자동 · 포기 저장 실패(PUT /v2/me/focus/challenges/{주} — 409 는 번호 없이 받아 와서 알림)' },
  'E-FOCUS-06': { msg: '오늘 달성을 적지 못했어요', where: 'focus/chal-store.js — 오늘 달성 적기 실패(POST /v2/me/focus/challenges/today — 이어지는 같은 실패는 한 번 · 혼자 다시 보내지 않고 서랍 [다시 적기] 로)' },
  'E-FOCUS-07': { msg: '달성표 보상을 받지 못했어요', where: 'focus/chal-store.js — 보상 칸 받기 실패(POST /v2/me/focus/challenges/{주}/rewards/{칸} — NOT_YET · NOTHING 은 조용히 · 이어지는 같은 실패는 한 번 · 서랍 [보상 받기] 로)' },
  'E-FOCUS-08': { msg: '폰 연결 키를 만들지 못했어요', where: 'focus/focus-api.js 길 — 폰 연결 새 키 만들기(POST /v2/me/focus/mobile-link)' },
  'E-FOCUS-09': { msg: '폰 연결을 끊지 못했어요', where: 'focus/focus-api.js 길 — 폰 연결 끊기(DELETE /v2/me/focus/mobile-link)' },
  'E-FOCUS-10': { msg: '레벨을 불러오지 못했어요. 내 정보에서 [다시 시도] 를 눌러 주세요', where: 'focus/focus-progress.js — 서버 진척 받기 첫 실패(GET /v2/me/focus · 켤 때 등 · shared/load-state.js notifyOnce) · 시작마다 한 번 · 그 뒤는 API 복귀(shared/api-health.js) 때 한 번 다시 받는다(번호 없음) · 사용자는 내 정보 · 포커스 기록창 · 레벨 문 [다시 시도](실패하면 E-FOCUS-01)' },
  'E-FOCUS-11': { msg: '달성표 오늘 시간을 서버에 올리지 못했어요. 다음에 같이 올릴게요', where: 'focus/chal-store.js — 🎯집중 오늘 초 올리기 실패(POST /v2/me/focus/challenges/today/accruals) · 이어지는 같은 실패는 한 번만 · 혼자 다시 보내지 않고 다음 올리는 때에(못 올린 초는 계정 칸에 남는다)' },
  'E-FOCUS-12': { msg: '하루 시작 시각을 불러오지 못했어요', where: 'focus/day-start.js — 설정 › 포커싱 «하루 시작 시각» 읽기 실패(GET /v2/me/focus/day-start) · 탭을 열 때마다 한 번 · [다시 시도]' },
  'E-FOCUS-13': { msg: '하루 시작 시각을 바꾸지 못했어요', where: 'focus/day-start.js — 하루 시작 시각 바꾸기 실패(PUT /v2/me/focus/day-start) · 쿨다운 거절(FOCUS_DAY_START_COOLDOWN)은 번호 없이 서버 문구 · 실패 뒤 서버 값을 다시 읽는다' },
  'E-FOCUS-14': { msg: '거절된 폰 신호가 있는지 불러오지 못했어요', where: 'focus/mobile-reject.js — 설정 › 포커싱 폰 칸 읽기 실패(GET /v2/me/focus/mobile-link) · 탭을 열 때 한 번 · [다시 확인]' },
  'E-FOCUS-15': { msg: '강의 소리를 확인하지 못해서 기록이 쌓이지 않아요', where: 'focus/lecture-focus.js — 등록한 강의 창이 앞인데 소리를 못 읽음(sound-worker.js · WASAPI 실패가 10초 넘게 이어짐) · 이번 실행에 한 번' },
  'E-FOCUS-16': { msg: '등록한 강의를 불러오지 못했어요', where: 'focus/lecture-focus.js — 설정 › 포커싱 강의 칸 읽기 실패(userData/focus-lectures.json 이 깨짐 · lecture-store.js) · 탭을 열 때마다' },
  'E-FOCUS-17': { msg: '강의 등록을 저장하지 못했어요', where: 'focus/lecture-focus.js — 강의 등록 · 해제 저장 실패(lecture-store.js)' },
  'E-FOCUS-18': { msg: '열린 창을 불러오지 못했어요', where: 'focus/lecture-focus.js — 강의 등록 창의 열린 창 목록 실패(sysinput listWindows)' },
  'E-BUG-01': { msg: '제보 목록을 불러오지 못했어요', where: 'support/bug-board-ui.js — 버그제보 탭 목록 · 필터 · [다음]/[이전] · [다시 시도](GET /v2/bugs — 기능 갈래도 공통 code(api-errors.js)도 아닌 실패 · «목록을 불러오지 못했어요 [다시 시도]» · 다시 보내지 않음 · 공지 받기 실패는 번호 없이 공지 칸만 비움)' },
  'E-BUG-02': { msg: '제보를 불러오지 못했어요', where: 'support/bug-board-ui.js — 글 열기 · 우편함 «가기» · [다시 시도](GET /v2/bugs/{number} — 없는 글 · 남의 비공개 글은 번호 없이 «없음» · «비공개» 화면)' },
  'E-BUG-03': { msg: '제보를 올리지 못했어요', where: 'support/bug-board-ui.js — 글쓰기 [등록](POST /v2/bugs — 하루 상한 · 공지 조건은 번호 없이 안내 · 입력은 그대로 · 다시 보내지 않음)' },
  'E-BUG-04': { msg: '답글을 올리지 못했어요', where: 'support/bug-board-ui.js — 내 글 [답글 등록](POST /v2/bugs/{number}/replies — 10초 간격 · 글쓴이 아님 · 공지 · 사진 요청 없음(BUG_IMAGES_NOT_ASKED)은 번호 없이 안내 · 서버가 사진 주소를 거절(BUG_IMAGE_INVALID) 포함)' },
  'E-BUG-05': { msg: '공감을 남기지 못했어요', where: 'support/bug-board-ui.js — 👍 나도 겪었어요(PUT /v2/bugs/{number}/like — 버튼 다시 켬 · 다시 보내지 않음)' },
  'E-BUG-06': { msg: '공개 범위를 바꾸지 못했어요', where: 'support/bug-board-ui.js — 내 글 «🔒 비공개로 / 🌐 공개로 바꾸기»(PATCH /v2/bugs/{number}/visibility — 답변이 달림 · 글쓴이 아님은 번호 없이 안내 · 그사이 바뀜(CONCURRENT_UPDATE)은 글 다시 받기)' },
  'E-BUG-07': { msg: '오늘 남은 제보 수를 불러오지 못했어요', where: 'support/bug-board-ui.js — 글쓰기를 열 때 «오늘 N건 남음»(GET /v2/me/bugs/quota — [등록] 은 켜 둔다 · 상한은 서버가 [등록] 때 다시 본다)' },
  'E-BUG-20': { msg: '답변을 올리지 못했어요', where: 'support/bug-board-ui.js — 관리자 [답변 등록](POST /v2/admin/bugs/{number}/answers — 다른 관리자가 먼저 답함(BUG_ANSWER_CONFLICT)은 번호 없이 글 다시 받기 · 비공개 글의 공개 답변(BUG_PRIVATE_ANSWER_ONLY)은 번호 없이 안내 · 쓴 글은 칸에 둠 · 다시 보내지 않음)' },
  'E-BUG-21': { msg: '오픈카톡 링크를 불러오지 못했어요', where: 'support/bug-board-ui.js — 관리자 [🔗 오픈카톡 링크] 폼 열기(GET /v2/admin/config 의 bug.report 줄 — 폼은 안 엶)' },
  'E-BUG-22': { msg: '오픈카톡 링크를 저장하지 못했어요', where: 'support/bug-board-ui.js — 관리자 링크 폼 [저장](PUT /v2/admin/config/bug.report — 그사이 바뀜(CONCURRENT_UPDATE)은 번호 없이 다시 받아 칸 채움 · 주소 모양이 안 맞음(OPS_INVALID_VALUE) 포함)' },
  'E-RPT-01': { msg: '신고하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'support/report.js — 신고 창 [신고] 서버 쓰기 실패(POST /v2/reports — 기능 갈래(report-api.js failOf)도 공통 code(api-errors.js)도 아닌 실패 · 숨기지 않고 [신고] 다시 켬 · 다시 보내지 않음)' },
  'E-ADM-06': { msg: '파일을 올리지 못했어요. 파일 형식 · 크기를 확인해 주세요', where: 'admin/catalog-admin-api.js — 파츠 · 책상 · 아이템 파일(GLB · 썸네일 PNG) 올리기 실패(POST /v2/admin/catalog/assets — CATALOG_INVALID_FILE · CATALOG_STORE_FULL · 그 밖 실패 · 파일을 못 올리면 물건은 쓰지 않는다)' },
  'E-ADM-07': { msg: '서버가 이 값을 받지 않았어요', where: 'admin/catalog-admin-api.js — 카탈로그 쓰기 거절(CATALOG_INVALID_ITEM · UNKNOWN_* · ALREADY_EXISTS · CATEGORY_FULL · SHELF_FULL(서버 진열 상한 #260 — 서버 글) · BUILTIN_CATEGORY · CATEGORY_IN_USE · INVALID_UNLOCK_LEVEL — 서버가 준 «어느 칸이 왜» 글을 토스트에 싣는다)' },
  'E-ADM-08': { msg: '파츠 · 책상 · 아이템을 저장하지 못했어요', where: 'admin/admin-part-register.js · admin-thumbs.js · creator/desk-setup.js — 등록 · 고치기 · 회수(PUT parts · desks · desk-props · POST listings/bulk — 갈래 표(admin-api.js ERRORS)도 공통 code 도 아닌 실패 · 판이 달라짐(CONCURRENT_UPDATE)은 번호 없이 다시 받기)' },
  'E-ADM-09': { msg: '진열 순서를 저장하지 못했어요', where: 'character/premium-assets.js · creator/desk-setup.js — 끌어서 바꾼 진열 순서(PUT /v2/admin/catalog/shelves/{scope} — 그 밖 실패 · 화면 순서는 서버 한 벌을 다시 받아 맞춘다)' },
  'E-ADM-10': { msg: '카테고리를 저장하지 못했어요', where: 'admin/admin-category.js — 이름 바꾸기 · 되돌리기 · 추가 · 삭제(PUT · POST reset · DELETE /v2/admin/catalog/categories/{code} — 그 밖 실패)' },
  'E-ADM-11': { msg: '게임 설정을 저장하지 못했어요', where: 'admin/admin-launcher.js — ⚙️ 게임 설정 [저장](PUT /v2/admin/catalog/unlocks/ANIMAL_CHARACTER/animal — 그 밖 실패)' },
  'E-ADM-12': { msg: '서버 카탈로그에 없는 파츠예요. 이 PC 에만 있는 파츠(코드로 추가)는 여기서 고칠 수 없어요', where: 'admin/admin-part-register.js — 파츠 등록 창 [수정 완료](서버 카탈로그에 없는 fromCatalog 아닌 파츠 — 서버를 부르지 않는다 · 지우기는 이 PC 목록에서만)' },
  'E-ADM-20': { msg: '발급된 키 목록을 불러오지 못했어요', where: 'admin/admin-license.js — 발급 창 열기 · 검색 · [더 보기] · [다시 시도](GET /v2/admin/licenses — 기능 갈래도 공통 code(api-errors.js)도 아닌 실패 · «못 불러왔어요 [다시 시도]» · 다시 보내지 않음)' },
  'E-ADM-21': { msg: '키를 발급하지 못했어요', where: 'admin/admin-license.js · admin-license-bulk.js — 새 키 · 친구코드로 발급 · 엑셀 일괄 발급(POST /v2/admin/licenses — 요청 실패 · 줄이 ok 가 아닌 까닭이 USER_NOT_FOUND · LICENSE_ALREADY_HAVE 가 아닌 경우 · 같은 단추를 다시 누르면 같은 요청 번호)' },
  'E-ADM-22': { msg: '키를 회수하거나 지우지 못했어요', where: 'admin/admin-license.js — 키 목록 [회수] · [삭제](PATCH · DELETE /v2/admin/licenses/{licenseId} — 판이 달라짐(CONCURRENT_UPDATE) · 이미 없음(LICENSE_NOT_FOUND)은 번호 없이 목록 다시 받기)' },
  'E-ADM-23': { msg: '대기 중인 요청을 불러오지 못했어요', where: 'admin/admin-license.js — 발급 창 열기 · [새로 고침] · [다시 시도](GET /v2/admin/license-requests — 다시 보내지 않음)' },
  'E-ADM-24': { msg: '라이선스 요청을 처리하지 못했어요', where: 'admin/admin-license.js — 요청 [발급] · [거절] · [전체 일괄 발급](POST /v2/admin/license-requests/{id}/approve · reject · bulk-approve — 이미 없음(LICENSE_REQUEST_NOT_FOUND)은 번호 없이 목록 다시 받기)' },
  'E-ADM-25': { msg: '전체 통계를 불러오지 못했어요', where: 'admin/admin-users.js — 📊 전체 통계 열기 · [새로고침](GET /v2/admin/metrics/totals — «통계를 불러오지 못했어요» 칸 · 다시 보내지 않음)' },
  'E-ADM-26': { msg: '초대권을 지급하지 못했어요', where: 'admin/admin-users.js — 초대권 지급 · 전체 지급(POST /v2/admin/invite-quotas/grants — 없는 친구코드(USER_NOT_FOUND)는 번호 없이 창 안 안내 · 같은 단추를 다시 누르면 같은 요청 번호)' },
  'E-ADM-27': { msg: '초대권을 회수하지 못했어요', where: 'admin/admin-users.js — 초대권 전체 회수(우클릭 두 번 · POST /v2/admin/invite-quotas/revocations)' },
  'E-ADM-28': { msg: '엑셀의 친구코드를 확인하지 못했어요', where: 'admin/admin-license-bulk.js — 엑셀 파일을 읽은 뒤 미리보기(POST /v2/admin/licenses/preview — 실패하면 친구코드 줄은 «조회 실패» 로 건너뜀 · 다시 보내지 않음 · 파일을 다시 골라 시도)' },
  'E-ADM-30': { msg: '신고 목록을 불러오지 못했어요', where: 'admin/admin-report.js — 🚩 신고 목록 열기 · [다시 시도] · [더 보기](GET /v2/admin/reports — 기능 갈래도 공통 code(api-errors.js)도 아닌 실패 · 열 때 · 다시 시도는 «못 불러왔어요 [다시 시도]» · 다시 보내지 않음)' },
  'E-ADM-31': { msg: '신고를 비우지 못했어요', where: 'admin/admin-report.js — [문제없음](POST /v2/admin/reports/dismissals — 그 사람 줄이 ok 가 아님 포함 · [문제없음] 다시 켬)' },
  'E-ADM-32': { msg: '자리비움 그림을 내리지 못했어요', where: 'admin/admin-report.js — [그림 내리기](POST /v2/admin/reports/{target}/take-down — REPORT_IMAGE_CHANGED 는 번호 없이 목록 다시 받기 · 그 밖 실패 · [그림 내리기] 다시 켬)' },
  'E-ADM-33': { msg: '초안 목록을 불러오지 못했어요', where: 'admin/admin-part-register.js — 📝 초안 공개 창 열기 · [새로 고침](GET /v2/admin/catalog?state=DRAFT — 기능 갈래도 공통 code 도 아닌 실패 · 창에 «못 불러왔어요» · 다시 보내지 않음)' },
  'E-ADM-34': { msg: '초안을 공개하지 못했어요', where: 'admin/admin-part-register.js — 📝 초안 공개 [선택한 것 공개](POST /v2/admin/catalog/listings/bulk PUBLISH — 요청째 실패(서버 #472 전 옛 서버의 404 · 400 포함) · 줄이 ok 가 아님(CATALOG_NOT_DRAFT 등 · 판이 달라졌거나 없는 물건은 번호 없이 다시 받기) · 같은 code 는 한 번)' },
  'E-GB-01': { msg: '방명록을 불러오지 못했어요. 창의 «다시 시도» 를 눌러 주세요', where: 'myhome/guestbook-feed.js — 방명록 받기 실패(fetchView 던짐 — 창을 열 때 · «다시 시도» 를 누를 때(연 · 누른 받기에서만) · 이어지는 동안 한 번만 알림)' },
  'E-GB-02': { msg: '방명록 글은 1~100자예요', where: 'myhome/guestbook-feed.js — 글 쓰기를 서버가 거절(GUESTBOOK_TEXT_INVALID)' },
  'E-GB-03': { msg: '친구만 방명록을 남길 수 있어요', where: 'myhome/guestbook-feed.js — 글 쓰기를 서버가 거절(GUESTBOOK_NOT_FRIEND — 받아 둔 canWrite 가 낡았을 때)' },
  'E-GB-04': { msg: '내가 쓴 글만 지울 수 있어요', where: 'myhome/guestbook-feed.js — 글 지우기를 서버가 거절(GUESTBOOK_NOT_AUTHOR)' },
  'E-GB-05': { msg: '폭죽은 이모지 한 글자예요', where: 'myhome/guestbook-feed.js — 폭죽 바꾸기를 서버가 거절(GUESTBOOK_EMOJI_INVALID)' },
  'E-GB-06': { msg: '웹박수 이미지로 쓸 수 없는 그림이에요. png · jpg · webp 그림으로 다시 골라 주세요', where: 'myhome/guestbook-feed.js — 박수 그림을 서버가 거절(IMAGE_INVALID · UNSUPPORTED_MEDIA_TYPE · GUESTBOOK_IMAGE_INVALID) 또는 형식이 맞지 않아 올리기 전에 걸러냄' },
  'E-GB-07': { msg: '웹박수 그림이 너무 커요. 512KB 이하로 다시 골라 주세요', where: 'myhome/guestbook-feed.js — 박수 그림이 상한(512KB)을 넘음(PAYLOAD_TOO_LARGE — 올리기 전 걸러냄 포함)' },
  'E-PK-01': { msg: '스티커사진 정원을 확인하지 못했어요. 잠시 뒤에 다시 눌러 주세요', where: 'purikura/purikura-ui.js — 📷 를 눌렀을 때 GET /v2/rooms/photo-quota 실패(닿지 못함 · 답 모양이 틀림)' },
  'E-PK-02': { msg: '스티커사진 자리를 잡지 못했어요. 잠시 뒤에 다시 눌러 주세요', where: 'purikura/purikura-ui.js — 자리 잡기(photoOpen) 시간 초과 · 연결 없음 · 서버 오류(촬영 중 · 자리 없음 · 방 밖은 안내만)' },
  'E-PK-03': { msg: '촬영을 시작하지 못했어요. 잠시 뒤에 다시 눌러 주세요', where: 'purikura/purikura-ui.js — [촬영 시작](photoStart) 실패: 정원을 못 물음 · 방장이 바뀜 · 방 밖 · 연결 없음 · 시간 초과 · 서버 시각을 몰라 컷을 못 엶(정원을 다 쓴 것은 안내만 — 까닭 문구는 purikura-rt.js START_MESSAGES)' },
  'E-PK-04': { msg: '방 설정을 바꾸지 못했어요. 방장이 바뀌었을 수 있어요', where: 'purikura/purikura-ui.js — 방장 일(설정 · 필터 · 카메라 · 컷 · 셔터)을 서버가 거절(ROOM_PHOTO_NOT_HOST 등 · 세션 포트 onRefused)' },
  'E-PK-05': { msg: '프레임을 방에 알리지 못했어요. 나한테만 보여요', where: 'purikura/purikura-ui.js — 프레임 주소(photoFrame)를 서버가 거절(우리 버킷 · purikura/{방}/{방장 userCode}/ 경로가 아님)' },
  'E-NET-01': { msg: '로그인이 풀렸어요. 다시 로그인해 주세요', where: 'shared/api-errors.js — 공통 AUTH_REQUIRED · 토큰 없음(NO_TOKEN)' },
  'E-NET-02': { msg: '이 작업을 할 권한이 없어요', where: 'shared/api-errors.js — 공통 ACCESS_DENIED' },
  'E-NET-03': { msg: '프리미엄에서 쓸 수 있는 기능이에요', where: 'shared/api-errors.js — 공통 PREMIUM_REQUIRED(이 기기 판정 — X-Device-Id)' },
  'E-NET-04': { msg: '요청이 너무 잦아요. 잠시 뒤 다시 해 주세요', where: 'shared/api-errors.js — 공통 TOO_MANY_REQUESTS(Retry-After)' },
  'E-NET-05': { msg: '다른 곳에서 먼저 바뀌었어요. 다시 시도해 주세요', where: 'shared/api-errors.js — 공통 CONCURRENT_UPDATE(다시 받고 한 번 더)' },
  'E-NET-06': { msg: '요청 모양이 맞지 않아 처리하지 못했어요', where: 'shared/api-errors.js — 공통 INVALID_REQUEST · METHOD_NOT_ALLOWED · UNSUPPORTED_MEDIA_TYPE · PAYLOAD_TOO_LARGE' },
  'E-NET-07': { msg: '서버에 닿지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요', where: 'shared/api-errors.js — 닿지 못함(네트워크 · 시간 초과 · 5xx · 사본 없음)' },
  'E-NET-08': { msg: '서버에서 처리하지 못했어요. 잠시 뒤 다시 해 주세요', where: 'shared/api-errors.js — 표에 없는 code(기능 표 · 공통 표 둘 다 없음)' },
  'E-NET-09': { msg: '앱이 서버에 없는 주소를 불렀어요. 이 번호로 제보해 주세요', where: 'shared/api-errors.js — 서버에 그 길 자체가 없는 404(kind noRoute · 앱 버그 · 쉬기에 넣지 않음)' },
  'E-RT-01': { msg: '로그인이 풀렸어요. 다시 로그인해 주세요', where: 'realtime/rt-status-ui.js — realtime 서버가 4001(토큰)로 두 번 닫음(ready 전 error auth 포함) → 로그인 화면' },
  'E-RT-02': { msg: '계정이 이 기기에서 로그아웃됐어요', where: 'realtime/rt-status-ui.js — realtime 서버가 4007(탈퇴 · 정지 · 관리자 강제 로그아웃)로 닫음 → 로그아웃 처리 · 로그인 화면' },
  'E-RT-03': { msg: '서버 연결이 끊겼어요', where: 'realtime/rt-status-ui.js — realtime 서버가 모르는 4000번대 번호로 닫음(멈춤) — 런처 위 띠에 [다시 연결]' },
  'E-XMAS-01': { msg: '트리를 불러오지 못했어요. 창을 닫았다 다시 열어 주세요', where: 'xmas/xmas-window.js — 크리스마스 창 열 때 지금 트리 · 내 자리 · 장식 목록 읽기 실패' },
  'E-XMAS-02': { msg: '장식을 걸지 못했어요. 잠시 후 다시 눌러 주세요', where: 'xmas/xmas-window.js — 함수 xmasHang 실패(시간 초과 · 네트워크 · 서버 오류)' },
  'E-XMAS-03': { msg: '신고를 보내지 못했어요. 잠시 후 다시 해 주세요', where: 'xmas/xmas-window.js — 장식 신고 xmasReports 쓰기 실패' },
  'E-XMAS-04': { msg: '편지를 불러오지 못했어요. 창을 닫았다 다시 열어 주세요', where: 'xmas/xmas-letter.js — 편지 창 열 때 내 편지함 · 반송 · 받은 편지 읽기 실패' },
  'E-XMAS-05': { msg: '편지를 저장하지 못했어요. 잠시 후 다시 눌러 주세요', where: 'xmas/xmas-letter.js — 편지 맡기기 · 고치기 · 거두기 · 반송 표시 치우기 xmasLetters · xmasReturned 쓰기 실패' },
  'E-XMAS-06': { msg: '편지 신고를 보내지 못했어요. 잠시 후 다시 해 주세요', where: 'xmas/xmas-letter.js — 받은 편지 신고 xmasReports(g-) 쓰기 실패' },
};
/* 걷은 번호 — { 번호: '언제 · 왜' }. 다시 쓰지 않으려고 남긴다. */
const RETIRED = {
  'E-ADM-01': '0.15 · 런처 배너 저장을 웹 관리자로 옮김(장마다 광고 여부) — 앱 배너 창은 읽기 · 안내만',
  'E-ADM-02': '0.15 · 런처 배너 저장을 웹 관리자로 옮김(장마다 광고 여부) — 앱 배너 창은 읽기 · 안내만',
  'E-ROOM-07': '0.13 · 같이 듣기 곡 칸을 realtime 으로 옮겨 구독 거부 길이 없어짐(listen-ui.js 의 «못 불러옴» 갈래도 걷음)',
  'E-DATA-01': '0.13 · 범용 데이터 통로(data-gateway.js)를 걷음 — 서버 오류는 api-errors.js(E-NET)',
  'E-DATA-02': '0.13 · 범용 데이터 통로(data-gateway.js)를 걷음 — 서버 오류는 api-errors.js(E-NET)',
  'E-DATA-03': '0.13 · 범용 데이터 통로(data-gateway.js)를 걷음 — 서버 오류는 api-errors.js(E-NET)',
  'E-DATA-04': '0.13 · 범용 데이터 통로(data-gateway.js)를 걷음 — 서버 오류는 api-errors.js(E-NET)',
};

const REPEAT_MS = 10000;   // 같은 번호를 이 안에 또 부르면 토스트는 한 번만(연타 · 일괄 처리) — 기록은 남는다
const TOAST_MS = 4000;     // 번호를 읽고 적을 시간 — 기본 토스트(1.9초)보다 길게
const KEEP = 20;           // 최근 기록 몇 개를 들고 있을지(나중에 제보에 붙일 몫)

function isCode(code){
  const m = CODE_RE.exec(String(code || ''));
  return !!(m && Object.prototype.hasOwnProperty.call(AREAS, m[1]));
}
function info(code){ return CODES[code] || null; }
function toastText(code, text){
  const c = CODES[code] ? code : 'E-SYS-01';
  return '⚠️ ' + (text || CODES[c].msg) + ' · 오류 ' + c;
}
/* 진단 기록 한 줄 — 원인 글은 짧게(남의 이름 같은 긴 글이 섞이지 않게 code · message 만). */
function diagText(code, err){
  let why = '';
  if(err != null){
    why = (typeof err === 'object') ? String(err.code || err.message || '') : String(err);
    why = why.replace(/[\r\n]+/g, ' ').slice(0, 80);
  }
  return '[오류] ' + code + (why ? ' ' + why : '');
}

/* deps: toast(msg, icon, ms) · diag(line) · now() · muted()(참이면 기록만 · 토스트 없음) — 모두 부를 때 찾는다. */
function createErrorNotice(deps){
  const d = deps || {};
  const now = d.now || (()=>Date.now());
  const lastShown = {};
  const recent = [];
  function notify(code, err, text){
    const c = CODES[code] ? code : 'E-SYS-01';
    const at = now();
    recent.push({ code: c, at });
    if(recent.length > KEEP) recent.shift();
    try{ if(d.diag) d.diag(diagText(c, err)); }catch(_){}
    try{ console.warn('[오류] ' + c, err == null ? '' : err); }catch(_){}
    if(d.muted && d.muted()) return false;   // 서버 점검 중 — 실패는 점검 창이 알린다(maintenance-gate.js)
    if(lastShown[c] && at - lastShown[c] < REPEAT_MS) return false;
    lastShown[c] = at;
    try{ if(d.toast) d.toast(toastText(c, text), null, TOAST_MS); }catch(_){}
    return true;
  }
  return { notify, recent: ()=>recent.slice() };
}

const api = {
  AREAS, CODES, RETIRED, CODE_RE, REPEAT_MS, TOAST_MS, KEEP,
  isCode, info, toastText, diagText, createErrorNotice,
};
/* 렌더러에서는 하나를 만들어 바로 쓴다 — 토스트 · 진단은 app.js · preload 가 걸어 둔 것을 부를 때 찾는다. */
if(typeof window !== 'undefined'){
  const notice = createErrorNotice({
    toast: (...a)=>window.toast(...a),   // app.js 의 전역 toast — 실패 알림은 부팅 뒤에만 난다(새 typeof 가드 금지)
    diag: (line)=>{ if(window.companion && window.companion.errorLog) window.companion.errorLog({ kind: 'CODE', src: '에러코드', msg: line }); },   // 진단 기록이 아니라 오류 기록에
    muted: ()=>window.TwMaintenance.store.on(),
  });
  api.notify = notice.notify;
  api.recent = notice.recent;
  window.TwErrorCodes = api;
}
if(typeof module !== 'undefined' && module.exports) module.exports = api;
})();
