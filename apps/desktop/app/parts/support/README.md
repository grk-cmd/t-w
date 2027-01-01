# app/parts/support — 🐞 버그 제보 · 🚩 신고

## report-api.js — 🚩 신고 provider(classic script `window.TwReportApi`)
- 책임: 신고 서버 endpoint(`POST /v2/reports`) · 관리자 신고 목록 길(`GET /v2/admin/reports` · `POST …/dismissals` · `POST …/{target}/take-down`) 한 벌. 경로 · 본문 모양 · 서버 종류 이름(`CHARACTER` · `AWAY_IMAGE` · `NICKNAME` · `ETC`) · 서버 줄 → 화면 줄 바꾸기는 여기만 안다.
- deps: `authed`(로그인 통로 `TwApi.authed` — `post(path, body)`) · `errs`(`TwApiErrors` — `translate` · `COMMON`).
- 내놓는 것: `createReportApi(deps)` → `{ file(target, kind, note), failOf(err) }` — `target` 은 신고할 사람의 사용자 코드, `kind` 는 신고 창 사유 이름(`char` · `away` · `nick` · `etc`).
  `failOf` 는 실패 하나 → 갈래(`self` · `noAwayImage` · `noteRequired` · `common` · `site`). 서버 거절 code 는 기능 표 `ERRORS` 에만 있다(공통 표보다 먼저 본다).
  순수: `bodyOf(target, kind, note)`(보낼 본문 `{ target, kind, note? }`) · `failOf(err, errs)` · `KIND` · `FAIL` · `ERRORS` · `NOTE_MAX`(40) · `PATHS`.
  `createAdminReportApi(deps)`(같은 deps — `authed.get` 도 씀) → `{ page(cursor), dismiss(target), takeDown(target, url), failOf(err) }` — 관리자 신고 목록(`admin/admin-report.js`)이 부른다.
  `page` 는 `{ items:[{ target, name, friendCode, awayImg, count, reporters:[{ code, friendCode, name, kind, note, at }] }], next, total }`(신고자는 최근 것이 위 · 신고자 `name` 은 신고할 때 이름 `nameSnapshot` 이 먼저 · `kind` 는 신고 창 사유 이름 · 모르면 null · `total` 은 첫 쪽에만) · 관리자 갈래는 `imageChanged` · `common` · `site`.
  순수(관리자): `targetOf` · `pageOf` · `adminFailOf(err, errs)` · `KIND_OF` · `ADMIN_FAIL` · `ADMIN_ERRORS`.
- 함정:
  - 신고한 사람은 서버가 토큰에서 정한다 — 본문에 내 이름 · 코드를 싣지 않는다.
  - 실패는 ApiError 를 그대로 던진다. 다시 보내지 않는다(다시 하는 길은 사용자가 [신고] 를 다시 누르는 것뿐).
  - 틀린 값(대상 없음 · 모르는 사유 · 40자 넘는 글)은 요청 없이 code `INVALID` 로 던진다.
  - 같은 사람을 다시 신고하면 서버가 열린 신고를 고친다 — 그래서 `requestId` field 가 없다.
  - 관리자 목록에 `minReporters` 를 싣지 않는다 — 서버 기본(3)이 신고 창 안내 «서로 다른 3명» 과 같다.
  - 관리자 응답 모양이 틀리면 code `SHAPE` 로 던진다(빈 목록으로 돌리지 않는다 — 실패 ≠ 없음). `dismiss` 는 그 사람 줄이 `ok` 가 아니면 그 줄의 code 로 던진다.
- 검사: `checks/sim-report.js`.

## report.js — 🚩 신고 창 · 공용 도우미(classic script `window.TwReport`)
- 책임: 좌석 · 책상 · 이름표 우클릭 «🚩 신고하기…» 창(사유 넷 · 기타 40자) → `report-api.js` 로 보내기 → 성공하면 내 화면에서 숨김(`hidden-seats.js` 의 같은 Set) · 창 닫기.
  관리자 신고 목록(`admin/admin-report.js`)과 함께 쓰는 창 틀 · 닫기 · 팝업 칸(한 번에 하나)을 가진다.
- deps: `toast` · `getMyUserId` · `seatLabelName` · `awayUrlOk` · `reportHiddenSave` · `reportHiddenUids` · `reportApi`(`TwReportApi.createReportApi`) · `apiErrors`(`TwApiErrors.store`) · `notifyError`(`TwErrorCodes.notify`).
- 내놓는 것: `openDialog(seat)` · 관리자 목록용 `close` · `box` · `KINDS` · `ADMIN_MIN` · `ov` · `setOv` · `esc` · `setEsc`.
- 실패: `reportApi.failOf` 의 갈래만 본다 — `self` 는 조용히 닫기 · `noAwayImage` · `noteRequired` 는 안내 문구 · `common`(로그인 풀림 · 점검 · 닿지 못함 등)은 공통 표(`apiErrors.notify`) · 그 밖은 `E-RPT-01`. 실패하면 숨기지 않고 [신고] 를 다시 켠다 · 다시 보내지 않는다.
- 함정: 보내는 동안 [신고] 는 꺼져 있다(연타로 두 번 보내지 않게). `ADMIN_MIN`(3)은 창 안내 문구 «서로 다른 3명» · 관리자 목록 머리 글에만 쓴다 — 거르기는 서버 기본(3)이 한다(서버 기본이 바뀌면 같이 고친다).
- 검사: `checks/sim-report.js` · `checks/sim-report-away.js`.

## bug-board.js — 🐞 버그제보 규칙(classic script `window.TwBugBoard`)
- 책임: 게시판 화면 · provider 가 같이 보는 상수 · 순수 함수 — 한 쪽 크기(`BUG_PAGE` 8 · 서버 `limit` 로 보냄) · 입력 상한(제목 60 · 본문 2000 · 환경 120 · 답글 1000 — 서버와 같음) · 분류 일곱(`BUG_CATS` — «건의» 포함) · 상태 여섯(`BUG_STATUS` — «검토중» 포함) · 글쓴이 상태 셋 · 오픈카톡 주소 판정 · 공개 범위 안내 문구 · 서버 거절 code 별 안내 문구(`GUIDE_TEXT`).
- 내놓는 것: 위 상수 · `checkPost(p)`(새 글 입력 확인 — 문제없으면 null) · `canChangeVis(post)`(내 글 · 공지 아님 · 댓글 0 — 서버 공개 범위 바꾸기와 같은 조건).
  📎 답글 사진 — 원본 `BUG_IMG_SRC_MAX` 5MB · 줄인 JPG `BUG_IMG_OUT_MAX` 2MB(Storage 규칙과 짝 · provider 도 이 값) · 장 수는 앱에 없다(서버가 글마다 `imagesMax`) · 긴 변 `BUG_IMG_SIDE` 1600 · 화질 차례 `BUG_IMG_QUALITY` · 받는 종류 `BUG_IMG_TYPES` · 문구 `BUG_IMG_TEXT` · `fitSize(w, h, side)` · `checkPick(file, have, max)`.
- 함정: 분류 · 상태 열쇠는 서버 이름(`BUG` · `REVIEW` …)의 소문자다 — 하나 늘리면 서버 값과 같이. 요청 · DOM · 저장을 모른다.
- 검사: `checks/sim-bug-board.js` 2절.

## bug-api.js — 🐞 버그제보 provider(classic script `window.TwBugApi`)
- 책임: 게시판 서버 경로 한 벌 — 목록(`GET /v2/bugs?filter=&limit=&cursor=` · 공지 `filter=notices`) · 글(`GET /v2/bugs/{number}`) · 새 글(`POST /v2/bugs`) · 답글(`POST …/{number}/replies`) · 관리자 답변(`POST /v2/admin/bugs/{number}/answers`) · 오픈카톡 기본 링크(`GET /v2/admin/config` 의 `bug.report` 줄 · `PUT /v2/admin/config/bug.report`) · 공개 범위(`PATCH …/{number}/visibility`) · 👍(`PUT …/{number}/like`) · 봤음(`PUT /v2/me/bugs/{number}/seen`) · 오늘 남은 수(`GET /v2/me/bugs/quota`) · 새 답변 배지 수(`GET /v2/me/bugs/unseen-count`).
  서버 모양(대문자 이름 · ISO 시각 · `author`) → 화면 모양(`vis` 'pub'|'prv' · 소문자 `cat` · `status` · ms · `anon` · `authorReplied`)은 여기 한 곳(`rowOf` · `postOf`).
- deps: `authed`(`TwApi.authed`) · `errs`(`TwApiErrors` — `translate` · `COMMON`) · `pending`(요청 번호 기억 만들기 — `TwRequestId.createPending`) · `imageBytes`(`TwImageBytes`) · `ownImage`(`TwOwnImage` 인스턴스 — 📎 답글 사진) · `lib`(`TwBugBoard` — 줄인 사진 파일 상한).
- 내놓는 것: `createBugApi(deps)` → `{ KIND, ERRORS, list, notices, detail, write, reply, uploadImage, answer, reportConfig, saveReportLink, setVis, like, seen, quota, refreshBadge, badgeCount, failOf, reset }`. 순수: `rowOf` · `postOf` · `pageOf` · `quotaOf` · `writeBody` · `failOf(err, errs)` · `PATHS` · `KIND` · `ERRORS` · `LIMIT_MAX`.
  `failOf` 갈래 — `guide`(안내 문구 · 번호 없음) · `missing`(없는 글) · `private`(남의 비공개 글) · `conflict`(그사이 바뀜) · `common`(공통 code · 닿지 못함) · `site`(그 자리 번호).
- 함정:
  - 글쓴이 · 공감한 사람 · 읽은 사람은 서버가 토큰에서 정한다 — 본문에 내 이름 · 코드 · uid 를 싣지 않는다.
  - 새 글 · 답글은 요청 번호를 싣는다 — 닿지 못해 다시 누르면 같은 번호(두 번 안 올라감), 서버가 답했으면(성공 · 거절) 다음엔 새 번호.
  - 실패는 ApiError 를 그대로 던진다(빈 목록으로 돌리지 않는다). 다시 보내지 않는다. 응답 모양이 틀리면 code `SHAPE`, 보내기 전 틀린 값은 `INVALID`(요청 0).
  - 배지 수는 `reset` 마다 오르는 epoch 로 묶는다 — 계정을 놓기 전에 보낸 받기의 늦은 답이 새 계정 수를 덮지 않게.
  - 👍 는 응답의 `{ likeCount, liked }` 로 그린다(본 수 + 1 이 아니다 — 본 뒤 다른 사람이 누른 것까지 맞게). 모양이 틀리면 던진다.
  - 📎 답글 사진(서버 작업 요청 #1382) — 관리자 답변 `askImages`(켤 때만 실음) · 글 `canAttachImages` → `canAttach` · `imagesMax` → `imageMax`(붙일 수 있는데 장 수가 없으면 SHAPE — 모르는 상한으로 칸을 열지 않는다 · 답글 사진 수도 이 값까지) · 글쓴이 답글 `images:[{url}]`(글쓴이 · 운영자에게만) · `imageCount`(남에게는 수만) · `imagesExpired`(해결 뒤 30일이면 글째 지우므로, 지우지 않는 공지 글에서만 온다) → `images` · `imageN` · `imagesGone`. 답글 본문 `images` 는 있을 때만 싣는다.
    `uploadImage(number, dataUrl)` 는 그 글을 읽을 때 쓴 토큰의 주인(`onOwner`)으로만 올린다(own-image.js `bug` — `users/{폴더}/bug_{id}.jpg`) — 글을 안 읽었으면 요청 없이 `NOT_RECEIVED`, JPG 2MB 가 아니면 요청 없이 `IMAGE_UPLOAD`.
    ⚠️ 사진을 올린 뒤 답글이 끝내 실패하면 그 파일은 Storage 에 남는다(글쓴이는 `bug_` 파일을 지울 수 없다 — 규칙이 만들기만 받는다). 서버가 답글에 달리지 않은 `bug_` 파일을 하루 뒤 지운다(서버 작업 요청 #1382).
- 검사: `checks/sim-bug-api.js`.

## bug-images.js — 📎 버그제보 답글 사진 화면 조각(classic script `window.TwBugImages`)
- 책임: 답글 칸의 사진 고르기 칸(누르기 · 끌어다 놓기 · 빼기 · «n / 장 수»(장 수는 서버 `imagesMax`)) · 원본을 긴 변 1600px JPG 로 줄이기 · 차례로 올리기(올린 주소는 칸이 기억) · 글쓴이 답글의 작은 그림 줄 · 크게 보기(◀ ▶ · ← → · Esc).
- deps: `lib`(`TwBugBoard`) · `safeHtml`(`TwSafeHtml` — 주소는 `safeUrl(…, 'image')` 를 지난 것만) · `shrink`(`TwBugImages.shrink` — 검사는 바꿔 끼운다) · `warn`.
- 내놓는 것: `createBugImages(deps)` → `{ picker(root, errEl, max) → { count, busy, upload(send, onStep) }, thumbsHtml(cid, urls), openViewer(urls, i), closeViewer, viewerOpen }`. 순수: `pickQuality(encode, qualities, max)` · `dataUrlBytes(u)`.
- 함정: 서버 경로를 모른다(올리기는 부르는 쪽이 넘긴 `send` — `bugApi.uploadImage`). 크게 보기 `#bbImgView` 는 `.bb-sim` 칸이라 ESC 스택(`ESC_YIELD_SEL`)이 양보하고 이 파일의 캡처 키 처리가 닫는다. 작은 그림 · 크게 보기는 같은 `safeList` 번호를 쓴다. 올리는 동안은 칸을 잠근다(× · ＋ · 끌어 놓기) — 그새 뺀 사진이 실리거나 새로 고른 사진이 빠지지 않게. `max` 는 서버 값(`post.imageMax`).
- 검사: `checks/sim-bug-images.js`.

## bug-logs.js — 🩺 버그제보 진단 기록 보관 · 자동 보내기(classic script `window.TwBugLogs`)
- 책임: 동의한 제보를 올린 직후 그 PC 에 기록을 보관하고(main `log-keep.js` — `userData/bug-logs/<내 코드>/` · 최근 5건 · 30일 · 사용자 이름 가림), 운영자가 요청하면 올려 자동 답글로 붙인다. 서버 기능 표 `bugLogs` 가 꺼져 있으면 보관도 확인도 하지 않는다.
- deps: `api`(`bugApi`) · `store(op, a)`(`companion.bugLogs`) · `lib` · `toast` · `keepFailed` · `note` · `wait`. app.js 는 `wireBugLogs(...)` 한 번으로 `{ bugLogs, bugLogUi }` 를 받는다.
- 내놓는 것: `start(owner)` · `reset` · `keepFor(number)` · `checkOne(number)` · `checkAll` · `settle(number, post)` · `revoke(number)` · `has(number)` · `onSent(fn)`.
- 실패: 자동으로 하는 일(확인 · 올리기 · 자동 답글)의 실패는 진단 기록에 한 줄 남기고 보관본을 둔 채 **다음 신호**(앱 켬 · realtime 다시 붙음 · 답변 알림 · 글 열기) 때 다시 본다. 같은 자리에서 되풀이하지 않고, 보관은 30일에 끝난다. 다시 보는 까닭 — 운영자가 요청했을 때 그 PC 의 인터넷이 끊겨 있을 수 있고, 사용자가 누른 일이 아니라 [다시 시도] 를 물을 자리가 없다. 보관 실패는 `E-BUG-12`.
- 한 번 다시 보내기: 자동 답글이 `BUG_REPLY_TOO_SOON`(서버는 답글을 10초 안에 이어 받지 않는다)이면 `REPLY_GAP_MS`(11초) 뒤 그 답글만 한 번 더 보낸다. 까닭 — 켤 때 요청이 열린 글이 여럿이면 잇달아 보내다 걸리고, 다음 신호까지 두면 한 번 켤 때 한 글씩만 간다. 또 걸리면 위 «실패» 대로. 기다리는 동안 줄은 멈춘다([그만두기] 는 그 뒤에 간다).
- 함정: 보내는 조건은 올리기 직전에 받은 글의 `canLog` · `logsConsent` 둘 다 true. `logsConsent` 가 null(모름)이면 보내지도 지우지도 않는다. 자동 답글은 손 답글과 요청 번호를 나눈다(`bug-api.js` `logsKey`).
- 검사: `checks/sim-bug-logs.js` · `checks/sim-log-keep.js`.

## bug-log-ui.js — 🩺 진단 기록 화면 조각(classic script `window.TwBugLogUi`)
- 책임: 글쓰기 동의 칸 · «오류 · 멈춤» 에서 끌 때 묻는 창 · 답글 [파일 고르기](자동으로 보낼 글 — 보관본 + 동의 — 이 아닐 때) · 글쓴이 줄([그만두기]) · 운영자의 동의 표시 · 요청 칸 · 받은 기록 줄.
- deps: `lib` · `safeHtml` · `enabled()` · `packText(text, maxBytes)` · `warn`. 내놓는 것: `{ consent, picker, askNote, canPick, authorHtml, adminHtml, logsHtml }`.
- 함정: 동의 문구는 html 에 있고 처리방침과 짝이다 — 하나만 바꾸지 않는다. 앱은 받은 기록의 크기 · 기간만 보이고 파일은 웹 관리자에서 받는다.
- 검사: `checks/sim-bug-logs.js` · `checks/sim-bug-board.js`.

## bug-help.js — 📘 올리기 전 도움말 안내(classic script `window.TwBugHelp`)
- 책임: 제보 제목에 맞는 FAQ 하나 찾기 · 그 자리로 도움말 탭 열기. 창(`#bbSimilar` 안 `#bbHelp`)은 bug-board-ui.js 가 «비슷한 제보» 와 한 창으로 그린다.
- 데이터: 도움말 사이트의 `search.json`(`TwHelpSite.SEARCH_URL`)을 [등록] 때 받아 앱을 켠 동안 기억한다. 찾기는 이 PC 안에서만 하고 제목은 보내지 않는다. 규칙은 `vendor/help-search/help-search.js` — `firebase/hosting/help/search.js` 의 사본(`npm run help:build` 가 만들고 `sim-help-search` 가 견준다).
- deps: `search`(`TwHelpSearch`) · `fetchIndex(signal)` · `isMac` · `openAt(편, 자리)` · `note`(진단 기록). 앱에서는 `wireBugHelp({ twNav })` 가 잇는다(도움말 탭은 창 열기 통로 `NAV.HELP` 로 연다 — 직접 부르면 순환이 된다).
- 내놓는 것: `find(제목)` → `{ title, text, page, anchor }` 또는 `null` · `open(찾은 것)`.
- 실패: 안내라서 제보를 막지 않는다. 못 받거나 모양이 틀리면 진단 기록에 한 줄 남기고 `null`(창 없음) — 오류 번호는 없다. 기다림은 3초까지. 실패는 기억하지 않아 다음 [등록] 때 다시 받는다.
- 함정: `search.json` 에 `Access-Control-Allow-Origin` 이 있어야 앱(file://)이 받는다(`firebase/firebase.json`) — 이 헤더는 앱 공개 뒤 도움말 사이트를 배포할 때 올라간다(`docs/RELEASE.md` 0-2). 그때까지는 안내가 안 뜨고 제보는 그대로 된다. `HELP_MIN` 을 낮추면 진짜 버그 제목에 엉뚱한 답이 붙는다.
- 검사: `checks/sim-bug-help.js` · 흐름은 `checks/sim-bug-board.js` §4.

## bug-status-board.js — 📋 버그 현황판 창(classic script `window.TwBugStatusBoard`)
- 책임: [제보하기] 를 누르면 글쓰기보다 먼저 나오는 «이미 알고 있는 문제» 창(`#bbStatus`) — 신호 공(대기 중 · 작업 중 · 작업 완료) · 제목 · 올린 날, 제목을 누르면 내용. 글은 관리자가 웹 관리자에서 채택하며 적은 것이고 원본은 서버다.
- deps: `api`(`{ board() }` 서버 답 그대로 — endpoint 가 생기기 전엔 `noServer('bugStatusBoard')` · #1498) · `lib`(`TwBugBoard` — `BUG_SIGNALS`) · `safeHtml`(`TwSafeHtml`).
- 내놓는 것: `createBugStatusBoard(deps)` → `{ load, show(items, write), hide, isOpen }`. 순수: `itemsOf(답, signals)`(완료 → 작업 중 → 대기 · 최근 순).
- 실패: 모양이 틀리면 `SHAPE` 로 던진다(빈 현황판으로 돌리지 않는다). 알림 · 다음 화면은 bug-board-ui.js `startWrite` — `E-BUG-13` 을 알리고 글쓰기로 간다(현황판은 안내라 제보를 막지 않는다).
- 함정: 서버는 원래 제보의 번호 · 글쓴이 · 본문을 주지 않는다(비공개 · 익명 제보도 채택할 수 있다). 화면에 더하지 말 것. 올라간 것이 없으면 창 없이 바로 글쓰기.
- 검사: `checks/sim-bug-status-board.js` · 흐름은 `checks/sim-bug-board.js` §4.

## bug-board-ui.js — 🐞 버그제보 게시판 화면(classic script `window.TwBugBoardUi`)
- 책임: 마이홈 «버그제보» 탭의 목록 → 상세 → 글쓰기 세 화면 · 탭 «새 답변» 배지. 관리자(앱 창 그대로 · 속만 서버)의 답변 칸 · 🔗 오픈카톡 기본 링크 폼도 이 파일 안이다.
- deps: `bugApi`(`createBugApi` 인스턴스) · `bugReportLink`(원격 설정 `bugReport.link` 읽는 함수 — 답변 칸 [💬 오픈카톡] 기본 주소) · `lib`(`TwBugBoard`) · `apiErrors`(`TwApiErrors.store`) · `notifyError`(`TwErrorCodes.notify`) · `toast` · `escHtml` · `safeHtml`(`TwSafeHtml`) · `isAdmin`(읽는 함수) · `rtOn`(`TwRtHub.store.on`) · `serverFeatures`(`TwServerFeatures` — 📎 `bugImages` · 🙈 `bugAnon`) · `bugImages`(`createBugImages` 인스턴스) · `statusBoard`(`createBugStatusBoard` 인스턴스).
- 내놓는 것: `createBugBoardUi(deps)` → `{ start, reset, refreshBadge }` — `start` 는 app-boot STEPS 의 `bugBadge`(배지 한 번 · realtime resync 때 한 번 다시), `reset` 은 계정을 놓을 때(account.js). 우편함 고리 `window._bugBoardOpen(번호)` · `window._bugBoardRefreshBadge(번호)` 를 만들 때 건다.
- 실패: 갈래로 — 안내는 그 칸 문구 · 공통은 공통 번호 · 그 밖은 `E-BUG-01`(목록) · `02`(글) · `03`(등록) · `04`(답글) · `05`(👍) · `06`(공개 범위) · `07`(오늘 남은 수) · `09`(답글 앞 📎 사진 올리기) · `13`([제보하기] 앞 📋 현황판) · 관리자 `20`(답변) · `21`(링크 폼 열기) · `22`(링크 저장). 없는 글 · 남의 비공개 글은 번호 없이 그 화면.
- 함정:
  - 목록 · 글 · 남은 수 받기마다 번호(gen)를 쥔다 — 그사이 다른 필터 · 다른 글 · reset 이면 늦은 답을 버린다. 쓰기는 한 번에 하나(busy).
  - 시작 전 · reset 뒤엔 받지 않는다(«로그인 뒤에 볼 수 있어요»). 배지를 타이머로 되풀이하지 않는다.
  - 관리자 [답변 등록] 은 글을 열 때 받은 `lastAnswerIso`(서버 글자 그대로)를 `seenLastAnswerAt` 으로 보낸다. 겹치면(409) 글을 다시 받고 쓴 글은 칸에 둔다. 알림은 서버가 글쓴이에게 보낸다(앱이 우편을 쓰지 않는다).
  - 📎 답글 사진은 `serverFeatures.on('bugImages')` 가 참일 때만 — 관리자 답변 칸 «사진 첨부 요청» 칸 · 요청 표시 · 글쓴이 답글 칸의 고르기 칸(`post.canAttach` 일 때) · 사진 줄. [답글 등록] 은 사진을 먼저 다 올리고(하나라도 실패면 `E-BUG-09` · 답글은 안 보냄) 그 주소를 답글에 싣는다.
  - 🙈 공개 제보 익명은 `serverFeatures.on('bugAnon')` 가 참이고 · 공개를 골랐고 · 공지가 아닐 때만 쓰기 칸에 «게시판에 이름 숨기기» 체크(`bbWAnon` · 처음 값 끔)가 보인다. 숨으면 체크도 끈다(숨은 체크로 올라가지 않게). 고른 것만 `write({ anon: true })` → provider 가 `anonymous: true`(비공개 · 공지와 함께면 요청 없이 던짐). 쓸 때만 고르고 나중에 못 바꾼다. 임시저장에도 남긴다(`draftOf` — 다시 불러와 이름이 보이는 채로 올라가지 않게).
  - 익명으로 올린 공개 글은 본인 · 관리자에게도 이름 자리에 «익명» 만 보인다(서버는 둘에게 실명 + `postedAnonymously` 를 준다 — 실명은 웹 관리자에서). 내 글은 제목 끝 ★ · 굵은 제목으로 알아본다.
  - 링크 폼은 열 때 받은 설정의 판(`version`) · 안내 글(`notice`)을 저장 때 그대로 싣는다(서버가 두 칸을 한 키로 받는다). 겹치면 다시 받아 칸을 채운다. 관리자 판정은 서버 — `isAdmin` 은 화면 깃발이다.
- 검사: `checks/sim-bug-board.js`.
