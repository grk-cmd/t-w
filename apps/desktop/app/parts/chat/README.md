# chat/ — 대화(투게더룸 · 시크릿룸 대화창)

## `chat-rt.js` — 💬 대화 포트(realtime 연결 하나 + API)
- 책임: 대화창의 서버 경로 한 곳 — 보내기(`chatSay{ requestId, tab, text | game }` → `chatSaid` · 방 전원 `chatLine`) · 지난 기록(`GET /v2/rooms/{코드}/chats?tab=&since=&limit=` → `{ lines, hasMore }`) · 방장 지우기(`chatClear{ tab }` — 지우기 표시 줄은 서버가 만든다) · 내 이모티콘 8칸(`GET · PUT · DELETE /v2/me/emojis`).
- 서버가 정하는 것: 워킹룸 대화 없음(`CHAT_NOT_AVAILABLE`) · 잠금(`CHAT_OFF`) · 5초 8줄(`CHAT_TOO_FAST`) · 글 상한 · 방장 판정 · 주사위 · 날리기 문장. 여기서 다시 판단하지 않는다.
- 모양 바꾸기는 이 파일 한 곳: 서버 줄 `{ id, tab:'GENERAL'|'S1'|'S2', kind, userCode?, name, text, ts }` → 앱 줄 `{ id, uid(=userCode), name, text, ts(ms), tab('general'|'s1'|'s2'), sys:'clr'(CLEAR) }`(대화창 · `chat-history.js` 가 읽던 모양). 탭 이름은 `room/room-rt.js` 의 `historyTabOf` · `tabFromWire` 한 벌.
- 만드는 법: classic script(`window.TwChatRt`) — `rt-hub.js` · `room-rt.js` · `api-client.js` · `request-id.js` 다음 · app.js 보다 먼저. 앱 한 벌 `TwChatRt.store` 를 대화창 · 주사위 · 날리기가 deps `chatNet` 으로 받는다. `firebase-init.js` 의 `chatHistory`(이 PC 화면 캐시 · `chat-history.js`)가 `subscribeSince` · `clear` 를 이 포트에 잇는다.
- 내놓는 것: `sendText(room, text, tab)` · `sendGame(room, { dice:[a,b] } | { fly: userCode }, tab)` → `{ ok, id, ts }` | `{ ok:false, code }` · `clear(room, tab)` · `subscribeSince(room, tab, since, onMsg, onReady)` · `subscribeLog(room, cb, limit, tab, onFail)`(안 읽은 수 · 처음 받기 실패는 onFail 한 번) · `onReconnect(fn)`(방 안에서 연결이 ready 를 벗어났다가 같은 방 `welcome` 이 오면 `fn(방)` 한 번 — 첫 입장 welcome 은 아니다 · 대화창이 방을 나간 것을 보면 `leftRoom()` 으로 끊긴 방 기억을 지운다 · 서버는 끊긴 동안의 `chatLine` 을 다시 보내 주지 않는다) · `getEmojis()` · `putEmoji(slot, cmd, imageUrl)` · `deleteEmoji(slot)`.
- 시크릿룸도 지난 기록을 서버에서 읽는다(서버 3일 보관 · 사용자 결정 11-09 — 이 PC 저장분(IndexedDB)은 그대로 두고 그 뒤만 이어 받는다). `subscribeSince` 는 받기가 끝나면 `onReady(cover)` — `cover = { complete, until }`(쪽 상한 `PAGE_MAX` 에서 멈추면 `complete: false` · `until` = 마지막으로 받은 ts · since 없이 최근 쪽만 받으면 `until: null`). 지난 기록을 못 받으면 `subscribeSince` 의 `onFail` 이 불리고 빈 대화로 끝내지 않는다(E-CHAT-02). 대화창은 맨 위에 «지난 대화를 불러오지 못했어요 + [다시 시도]» 한 줄을 그리고, 누르면 같은 방 · 탭을 처음부터 다시 받는다(`_chatRetryHistory` — 실패하면 E-CHAT-02 를 다시 알린다 · 사람이 연 때 · 누른 때만). 내 이모티콘을 못 받으면 `getEmojis` 가 던진다(E-CHAT-04 · 칸을 잠근다). 글 보내기는 자동으로 다시 보내지 않는다 — 시간 초과(`timeout`) 뒤 사용자가 같은 글을 다시 누르면 같은 `requestId`. `reset()` — 계정이 바뀔 때(`session.onReset`) 줄 · 기다리던 요청을 비운다.
- 함정: `chatLine` 에는 방 코드가 없다 — 지금 방(`roomCode`)의 줄로 본다. `chatSaid` 를 못 받으면(시간 초과) 실패로 끝낸다 — 자동으로 다시 보내지 않는다. 사용자가 같은 글을 같은 방에서 60초 안에 다시 보내면 같은 `requestId`(서버가 처음 줄을 돌려준다). 이모티콘 그림은 Storage `users/{내 Storage 폴더}/emojis/{칸}.png|gif` 에 올린 주소만 서버가 받는다(`firebaseAPI.uploadEmojiImage` — 폴더를 모르면 던지고 `E-CHAT-05`).
- 검사: `checks/sim-chat-rt.js`.

## `chat-ui.js` — 대화창 화면
- 이 PC 저장(`chat-history.js` · 워킹룸 · 시크릿룸): 저장 칸 = DB 주소 + 계정 코드(`accountScope`) — 세션 시작에 `setAccount(code)`, 끝에 `setAccount(null)`(app.js `roomInvite` 시작 칸). 걸기 전에는 저장하지 않는다. 계정 코드 없던 옛 칸은 업데이트 뒤 대화를 처음 여는 계정이 한 트랜잭션으로 옮기고 지운다(`adopt` — 그 계정 칸에 표시 줄 `[scope, '', 'adopted']` 를 남겨 다시 안 한다). 계정 놓기는 `wipeAccount(코드)`(account.js `_wipeAccountLocal` 이 코드를 지우기 전에 읽어 넘긴다) — 옛 칸을 먼저 그 계정으로 옮긴 뒤 같이 지운다(안 열고 놓아도 다음 계정에 넘어가지 않게).
- 저장분 맞추기(`staleLocal` — 방에 들어와 그 탭의 저장분을 읽은 뒤 처음 끝난 받기에서 한 번): 이어 받은 구간 `[since, 받은 끝)` 안에서 받기 전 저장분에 있었는데 받는 동안 안 온 줄은 화면 · 저장에서 지운다 — 받은 지 `CHAT_STORE_GRACE_MS`(2분) 안 된 줄(서버가 묶어서 늦게 저장 · 실패하면 다시)은 두고 — ⚠️ 이 값은 서버 설정 `room.chatStoreRetry` 의 최대 재시도 시간(n 번째 intervalMs×n · 범위상 최대 27.5분)보다 커야 맞다. 정책 상수 b(이전 대상 #1285 — 설정을 받아 계산하는 것은 다음), 구간 앞 줄 · 받기 실패 · 범위를 모름(cover 없음)이면 하나도 지우지 않는다. 줄마다 `at`(이 PC 가 받은 시각)을 같이 저장한다.
- 지난 기록은 deps `chatHistory`(읽는 함수 — `chat-history.js` 의 `open` · `syncTabs` · `reconnected`) 한 길로 받는다. 공용 투게더룸 · 시크릿룸 모두 방에 있는 동안 메모리에 두고 방 · 탭마다 처음 한 번만 받는다(시크릿룸은 이 PC 저장(IndexedDB) 뒤만 서버에서 · 저장은 껐다 켤 때를 위한 것) — 대화창을 닫아도 그 구독은 열어 두고, 방을 나가거나(`doLeaveRoom` — 튕김 포함) 계정이 바뀌면(`session.onReset`) `dropMemory()` 로 버린다. realtime 이 다시 붙으면(`chatNet.onReconnect`) `reconnected(방)` — 보고 있는 탭은 마지막 시각 뒤(`since`)만 지금 받고, 닫힌 탭은 다음에 열 때 받는다. 탭마다 «아직 못 채운 가장 이른 since»(`gap`)를 두고 받기는 늘 그 값부터 한다 — 받기가 onReady 에 닿을 때만 지우고, 받는 중에 다시 붙거나 받기가 바뀌어도 둔다(목록의 마지막 시각으로만 재면 다시 붙은 뒤 온 줄 때문에 끊긴 동안 줄을 건너뛴다). 시크릿룸은 `gap` 이 있는 동안 온 줄을 메모리에만 두고 채운 뒤 한꺼번에 저장한다 — 저장에 구멍이 생기지 않아, 채우기 전에 방을 나가거나 앱을 꺼도 다음에 저장 뒤부터 다시 받는다(저장 칸에 gap 을 따로 적는 방법보다 IndexedDB 모양을 바꾸지 않아도 된다). 지난 기록 실패 알림(E-CHAT-02)은 방에 한 번 머무는 동안 방 · 탭마다 한 번(사람이 [다시 시도]를 누르면 다시 · 방에 다시 들어오거나 계정이 바뀌면 다시). 기록 모듈이 없거나 열다 던지거나 서버에서 못 받으면 같은 «지난 대화를 불러오지 못했어요 + [다시 시도]» 줄 + `E-CHAT-02` + `console.warn` — 다른 길(최근 줄 구독 `subscribeLog`)로 돌리지 않는다. `subscribeLog` 는 안 읽은 수 세기(뱃지 · 탭 숫자)에만 쓴다 — 방에 들어오면(매 프레임 `_syncChatBadgeSub` 가 방 · 계정이 바뀐 것을 볼 때) 탭마다(#일반 + 방장이 만든 탭) 하나씩 최근 30줄을 한 번 받고, 그 뒤는 새 줄(`chatLine`)로만 센다. 창을 열고 닫아도 끊지 않는다(닫을 때 다시 받지 않는다 · 읽음 표시로 메모리에서 다시 센다). 탭 목록이 바뀌면 새 탭만 받고 지운 탭만 끊는다. 실패는 `subscribeLog(…, onFail)` 로 알려 와 그 탭 구독을 끊고 뱃지 · 탭 숫자를 «?»(모름 — 0 이 아니다)로 보이고 `console.warn` 을 남기며 `E-CHAT-02` 를 방마다 한 번 알린다. 시간으로 다시 묻지 않고, 다음 사건(창 열기 · 탭 바꾸기)에 못 받은 탭만 한 번, realtime 다시 붙음에는 탭마다 한 번 다시 받는다.
- 내 이모티콘은 계정마다 처음 대화창을 열 때 한 번만 받는다(등록 · 지우기는 메모리를 바로 고친다). 못 받으면 ↻ 칸 + `E-CHAT-04` 한 번 — 다시 받기는 ↻ · 칸을 누를 때만. 계정(`getMyUserId`)이 바뀌면 비우고 다시.
- 📢 공지 구독은 시크릿룸에 있는 동안 둔다 — 창을 닫으면 `chatNotice.closeView()`(#공지 보기 · 숨긴 고정 줄만 접음), 방을 나가면 `chatNotice.start()` 가 시크릿룸이 아님을 보고 끊는다. 📊 #집중 은 그대로(창을 닫으면 `stop` · 0.15 에서 서버 알림).
- 검사: `checks/sim-chat-request-flow.js`(진짜 chat-ui · chat-history · chat-rt 를 잇고 GET 수를 센다).

## `chat-name-color.js` — 채팅창 이름 색

- 책임: [설정] › 이름 색 ▶ 의 고르기(`me` 나만 강조 · `level` 레벨 색 · `each` 사람마다 다른 색) 저장(`tw.chatNameColor` — 이 PC) · 색 표 · 대화 줄 이름 칠하기.
- deps: `myCode()` · `lvTierNum`. 내놓는 것: `mode` · `setMode` · `applyMenu` · `paint(칸, 줄들, 좌석들)` · `seatsChanged` · `setMine(레벨, 별)`(내 진척이 바뀔 때 app.js 가 알려 준다 — 좌석 · 레벨 모듈을 deps 로 받으면 순환).
- 함정: 대화 줄에는 레벨이 없다. 방을 나간 사람 · 못 받은 레벨은 «모름» 이라 칠하지 않는다. 새 색을 넣을 땐 흰 바탕 대비 4.5 이상(검사가 본다).

## `chat-notice.js` · `chat-notice-api.js` — 📢 시크릿룸 공지(#공지 탭 · 고정 한 줄)
- deps `enabled` — `TwServerFeatures.on('chatNotice')` 가 꺼지면 `available()` false(탭 · 구독 없음). 0.14.2 부터 켜짐 — provider 는 서버 `chat-notice-api.js`(#1098).

**책임** — 시크릿룸 방장이 채팅창의 «#공지» 탭에서 공지를 쓰고 · 고치고 · 지우고 · 📌 하나를 고정한다. 고정한 공지는 모든 채팅 탭 위에 한 줄로 뜨고(길면 마우스를 올려 흘려 읽는다) 누르면 숨고(다른 공지를 고정하거나 고치면 · 채팅창을 다시 열면 다시 뜬다) 다시 보려면 #공지 탭. 공지는 채팅 말풍선 · 기록으로 나가지 않고, 시크릿룸이 아닌 방에는 탭도 줄도 없다. 참여자는 읽기만.

**데이터** — 서버(api `RoomNoticeController`): `GET /v2/rooms/{방}/notices` → `{ notices: [{ id(UUID), text(1~300자), pinned, createdAt }] }`(고정 먼저 · 새 글 먼저 · 비어도 `[]`) · `POST …/notices { text, requestId? }` · `PATCH …/notices/{id} { text?, pinned? }` · `DELETE …/notices/{id}`. 방마다 20개(`CHAT_NOTICE_FULL`) · 고정은 하나(서버가 새로 고정할 때 다른 고정을 푼다) · 방이 끝나면 서버가 지운다. 읽기는 그 방에 있는 사람 · 방장(`CHAT_NOT_IN_ROOM`), 쓰기는 방장만(`CHAT_HOST_ONLY`). 바뀌면 realtime 이 그 방 좌석의 연결에 `notify{ kind:'roomNotices', subject: 방 코드 }` — 앱은 목록을 다시 GET.

**provider `chat-notice-api.js`**(`window.TwChatNoticeApi`) — `subscribe(room, cb)`: 한 번 GET · `roomNotices`(subject 가 그 방) · `resync` 때 다시 GET · 내가 쓴 뒤에도 다시 GET(방장이 좌석에 없으면 알림이 안 온다). 늦게 온 답은 버린다(순번). 읽기 실패면 `cb(null)` 한 번 뒤 그 구독을 끝낸다(알림도 뗀다) — 다음 `start()` 가 다시 건다. 쓰기는 던지지 않고 `{ ok:false, code, reason?, err }` — 번역은 공통 장치 `TwApiErrors.translate(err, ERRORS)` — 기능 표(꽉 참 · 방장 아님 · 이미 지워짐 · 시크릿룸 아님 · 끝난 방)는 `reason` 토스트, 공통 code(로그인 · 너무 잦음 · 잘못된 요청 등)는 `TwApiErrors.store.notify` 공통 번호, 그 밖(닿지 못함 · 모르는 code)은 `E-CHAT-06`. `POST` 의 `requestId` 는 «방 + 글» 마다 하나 — 닿지 못했을 때(`unavailable`)만 같은 번호를 남겨 다시 보내도 두 번 안 올라간다.

**만드는 법** — app.js 가 채팅 모듈보다 먼저 만들어 값으로 넘긴다:

```js
const chatNoticeMod = TwChatNotice.createChatNotice({ document, escHtml, toast, getMyUserId, roomState: TwRoomState, roomCode: ()=>Presence.roomCode(), notifyError, enabled,
  apiErrors: TwApiErrors.store,
  provider: TwChatNoticeApi.createChatNoticeApi({ authed: TwApi.authed, rtOn, pending: ()=>TwRequestId.createPending(), errs: TwApiErrors, warn }) });
const chatUiMod = TwChatUi.createChatUi({ …, chatNotice: chatNoticeMod, … });
```

**내놓는 것** — 순수: `list` · `pinnedOf` · `cleanText` · `timeText` · `pinHtml` · `itemHtml` · `listHtml`. 컨트롤러: `start`(방에 들어올 때 · 창 열 때 · 메타 — 같은 방이면 그대로 · 못 받았으면 다시) · `stop`(시크릿룸을 벗어날 때 — start 가 부른다) · `closeView`(채팅창 닫을 때 — 보기만 접고 구독은 둔다) · `open` · `close` · `isActive` · `available` · `count` · `hint` · `submit(inp)`(Enter 가 공지면 true) · `act(name, id)` · `onChange(fn)`.

**함정**
- 공지 모듈은 채팅 · 잠금 모듈을 **부르지 않는다**(순환 — `sim-dep-cycles`). 채팅 모듈이 `onChange` 로 «탭 줄 · 입력칸 안내문 다시 그리기» 를 걸어 둔다. 방장 · 시크릿룸 판정은 `room-state.js` 한 곳.
- 남이 쓰는 글이라 화면에는 반드시 `escHtml`(`TwSafeHtml.text`)을 거친다 — 단추 안에 변수째 넣지 않고 그 자리에서 부른다(`audit` 검사 19).
- «방장만 쓴다» 는 서버가 지킨다(`CHAT_HOST_ONLY`) — 앱은 단추를 안 그리고 입력칸에서 안내만 한다.
- #공지 는 채팅 탭이 아니라 «보기 상태» — 저장 · 방송 · 안 읽음 숫자가 없고, 채팅 쪽 탭(presence)은 그대로 둔다.
검사: `checks/sim-chat-notice.js`.

## `chat-focus.js` — 📊 시크릿룸 #집중 탭(방 전체 집중 기록)
- deps `enabled` — `TwServerFeatures.on('chatFocus')` 가 꺼지면 탭 · 읽기 없음. 0.14.2 부터 켜짐 — provider 는 서버 `focus/room-focus-api.js`(#1099).

**책임** — 채팅창의 «#집중» 탭(#공지 다음 · 시크릿룸에서만)을 열면 방 사람들이 «이 방 기록에 올리기» 를 켜고 쌓은 집중 시간이 보인다 — 방 전체 누적(큰 글씨) · 오늘 / 이번 주 · 사람별 순위(오늘 · 이번 주 · 누적 단추). 내 올리기 켜기 · 끄기 · «내 기록 지우기» 도 여기. 채팅 탭이 아니라 «보기 상태» — 저장 · 방송 · 안 읽음이 없다.

**데이터** — 주인은 서버(api). 오늘 · 이번 주 · 누적은 서버가 센다(사람마다 자기 하루 시작 시각 경계 · 월요일 시작 — `focus/day-start.js`). 탭을 보는 동안만 열 때 한 번 + 60초마다(`POLL_MS`) `GET /v2/rooms/{방}/focus`. 늦게 온 앞 답 · 다른 방의 답은 순번으로 버린다. 켬 표시(`optedIn`)도 서버 값 — 받기 전 · 못 받았으면 «모름» 이라 체크칸을 눌 수 없게 그린다. 쌓기는 이 파일 몫이 아니다(`focus/README.md` `room-focus-api.js` 절).

**옛 켬 표시 옮기기** — 0.13.2 베타(Firebase 판)는 켬 표시를 이 PC `localStorage` `tw.roomFocus.{내 id}.{방}='1'` 에 두었다. `migrateOptIn()` 이 그 방에 있을 때(방 바뀜 알림 `roomEntryMod.onRoomChanged` · 탭 열기) 한 번 `PUT optedIn=true` 로 옮기고 키를 지운다. 방에 아직 안 잡혔거나(`CHAT_NOT_IN_ROOM`) 닿지 못하면 키를 두고 다음에 다시, 시크릿룸 아님 · 끝난 방이면 지운다.

**만드는 법** — app.js 가 채팅 모듈보다 먼저 `chatFocusMod` 를 만들고 `chatFocus: chatFocusMod` 로 넘긴다: `TwChatFocus.createChatFocus({ …, provider: TwRoomFocusApi.createRoomFocusApi({ authed, errs: TwApiErrors, warn }), apiErrors: TwApiErrors.store, storage: localStorage, setTimer, clearTimer })`.

**내놓는 것** — 순수: `stats` · `rank` · `fmtDur` · `viewHtml`. 컨트롤러: `start`(방이 바뀌면 다시) · `stop`(창 닫을 때) · `open` · `close` · `isActive` · `available` · `hint` · `submit` · `paint` · `onChange` · `act(name, arg)` · `migrateOptIn()`.

**함정** — ① 켠 사람의 **이름과 시간이 방 사람들에게 보인다**(화면에 그렇게 안내한다). ② 쌓인 시간은 깎이지 않고, 지우려면 «내 기록 지우기»(서버가 방에 없어도 내 몫은 지운다). ③ 이름은 남이 쓴 값 · 화면에 넣을 때 반드시 `escHtml`.

