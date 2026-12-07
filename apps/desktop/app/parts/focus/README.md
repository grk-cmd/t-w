# app/parts/focus — 포커스(집중 기록 · 레벨 · 태블릿·폰)

이 폴더 모듈의 책임 · deps · 함정. 아직 절이 없는 모듈은 파일 머리 주석이 정본이다.

## focus-gate.js — 😴 «투게더워킹 창이 앞이면 안 잠듦» 규칙

- **책임**: 앞 창이 바뀔 때 포커싱 어플 게이트(`focusGateSleep`)를 어떻게 둘지, 게이트가 닫혔을 때 어떤 자세로 둘지 정한다. 순수 함수만 있고 DOM · firebase는 쓰지 않는다. 활성 창 처리(`_applyActiveAppState`)와 자세 판정(`seatState`)이 같은 판단을 쓰니까 한 곳에 둔다.
- **만드는 법**: 만들지 않는다 — 얼린 표 `window.TwFocusGate`. app.js 가 `const focusGate = TwFocusGate;` 로 받는다.
- **내보내는 것**: `selfFront(state)`(투게더워킹 창이 맨 앞 · 자기를 등록했으면 아님) · `nextGateSleep(state, { figureMode, mobOn })` → `true` · `false` · `null`(직전 값을 둔다) · `gatedPose(selfFront, idleMs, sleepMs)` → `'idle'` · `'sleep'`.
- **함정**
  - `null` 은 «열기» 가 아니다 — 포커싱 어플에서 넘어오면 깨어 있고, 다른 앱에서 넘어오면 닫힌 채로 둔다.
  - `idleMs` 는 `lastActivity` · `lastAnyInput` 중 늦은 것부터 잰다 — 게이트가 닫혀 있으면 전역 키 · 클릭은 `lastAnyInput` 만 올린다.
  - 피규어 모드 · 폰 켜짐은 투게더워킹 창이 앞이어도 게이트를 연다.
  - 검사: `checks/sim-focus-gate.js`(규칙 · 옛 두 식과 모든 경우 대조 · 연결) · `sim-focus-gate-self.js` · `sim-figure-mode.js` 4절(진짜 함수를 돌림).

## focus-api.js — ⏱ 포커스 · 👑 달성표 · 📱 폰 연결 서버 경로 provider

**책임** — 서버 `/v2/me/focus*`(진척 · 집중 시간 올리기 · 별 색 · 달성표 한 주 · 오늘 달성 · 보상 칸 · 폰 키)를 요청 하나씩 보내고 답을 화면 모양으로 맞추는 한 곳(날 경계 `dayEndsAt` 은 ms). 줄 세우기 · 미전송분 · 상태 주인은 부르는 쪽(D5 다음 단계) 몫이다.
**deps** — `authed`(`TwApi.authed`) · `warn`.
**내놓는 것** — `createFocusApi(deps)` → `fetchProgress` · `accrue` · `setStarColor` · `fetchChallenge` · `saveChallenge` · `markToday` · `claimReward` · `issueMobileKey` · `unlinkMobile` · `reset`. 순수: `progressOf` · `challengeOf` · `editBody` · `failOf`(`PREMIUM_REQUIRED` 등 갈래) · `PATHS` · `LIMITS`. 읽기는 못 읽으면 던지고, 쓰기는 `{ status: 'ok'|'stale'|'failed', err? }`.
**함정** — 쓰기는 읽은 토큰의 주인(`expectOwner`)과 묶는다(읽은 적 없으면 요청 0). 레벨 · 보상 양은 서버가 센다 — 앱이 센 값을 보내지 않는다.
검사: `checks/sim-focus-api.js`.

## focus-progress.js — ⏱ 포커스 진척(서버 값 · 못 올린 초)

**책임** — 레벨 · 회차 · 별 색은 서버가 준 값 그대로 들고(`load`: idle · loading · ready · failed), 이 PC 는 «아직 못 올린 초»(`pendingSec` · 계정 칸 `tw.focusPendingSec`)만 쌓아 정해진 때 한 번에 올린다. 앱이 누적에서 레벨을 다시 세지 않는다 — 레벨 막대만 `shownTotalSec()`(서버 누적 + 못 올린 몫).
**deps** — `focusApi`(`createFocusApi`) · `focusStore`(계정 칸) · `notifyError` · `setServerDay`(서버 «오늘» → `focus-total.js`) · `addQuitListener` · `health`(API 복귀 알림 `TwApi.health` — `shared/api-health.js`) · `createLoadState`(받기 틀 `shared/load-state.js`) · `note`(진단 한 줄 `[집중]` — 시작 · 받기 시작 · 받음 · 못 받음(오류 code · 이름만)).
**내놓는 것** — `startFocus(code, me, session)`(app-boot `focusLevel` 차례 — `session.onReset` 으로 reset) · `blockStart(tell)`(app-boot 가 계정 기능을 못 시작함 — `failed` 로 두고 [다시 시도] 는 `tell()` 로 그 까닭(E-ACC-07)을 다시 알림 · 요청 0) · `progress()` · `isReady()` · `getFocusLevel()`(모르면 null) · `focusHours()`(서버가 받은 누적 시간 · 정수 시간 · 999 상한 없음 · 모르면 null — 가챠 다시 받기) · `myFocusShow()` · `getStarColor()` · `setStarColor(hex)` · `shownTotalSec()` · `unsentSec()` · `addSeconds(sec)` · `focusEnded()` · `flushPending()`(로그아웃 올리기) · `reload(userOpened)` · `whenReady()`(폰 키 만들기 · 끊기가 먼저 부른다 — 받는 중이면 기다리고 못 받았으면 한 번 더 받아 true/false) · `refreshDay()`(하루가 바뀐 때 새 날 한 번) · `legacyAccrue(sec)`(첫 실행의 옛 누적) · `onChange(fn)`.
**올리는 때** — 주기 · 재시도 타이머 없음. ① 미전송분이 600초 칸을 넘을 때 ② 더해서 3600초(다음 레벨) 경계를 넘을 때 ③ 집중이 끝날 때(60초 이상) ④ 켤 때 · 로그아웃 올리기 · 앱 끄기. 실패하면 다음 때까지 기다린다.
**함정**
- 한 줄: 올리는 중이면 `again` 만 켠다. `sent` 를 잡고 답이 오면 `pendingSec -= sent` — 서버가 덜 받아도(`acceptedSec < sent`) 보낸 만큼 뺀다(서버 상한이 원본). 보내는 동안 쌓인 몫은 남는다.
- 늦은 답: `session.onReset` 이 `gen` 을 올려 옛 계정 답은 아무것도 못 바꾼다. 요청 순번(`reqSeq`)이 앞선 요청의 늦은 답이 진척을 덮는 것을 막는다 — 다만 늦게 온 답의 누적이 더 크면 그 몫은 받고(누적은 서버에서 줄지 않는다), 별 색 답의 색은 늘 받는다.
- 새 날 받기(`refreshDay`): `ready` 일 때만, 겹치면 하나로, 실패하면 번호 없이 `failed` 로만 두고 되풀이하지 않는다(설계 7절 — 다음에 창을 열 때 다시 받는다).
- 받기 전(idle · loading · failed)에는 레벨 배지 · 경험치 바를 그리지 않는다(`isReady()` · 막대 null). **`getFocusLevel()` 도 null(모름)** — 레벨 1 로 치지 않는다(B-1128-2: 서버 레벨 297 인 사람이 받기 전 1 로 잠겨 💣 · 색 · 춤이 «레벨 N 필요» 로 막혔다). 기능 문은 `focus-level.js` `levelGate` 가 «모름» 을 따로 가른다.
- 받기는 `shared/load-state.js` 틀 위에 있다(겹친 받기 하나 · 늦은 답 버림 · 받기 전 값 null). 첫 실패(켤 때 등)는 번호 `E-FOCUS-10` 한 번, 사용자가 연 창 · [다시 시도](`reload(true)`)의 실패는 `E-FOCUS-01`.
- **API 복귀 때 한 번 다시 받기**(설계된 것): API 배포 중(30초~1분)에 켜면 켤 때 받기가 실패하고 앱은 서버가 돌아온 때를 몰라 레벨 1 로 남았다(B-1128-2 · 여러 사용자). 이 모듈은 타이머를 두지 않는다 — 닿지 않는 동안 확인 요청 하나를 간격(10초 · 30초 · 1분 · 2분 · 5분, 그 뒤 5분마다)으로 보내는 것은 `shared/api-health.js` 한 곳이고, 복귀 알림이 오면 `load === 'failed'` 일 때만 한 번 다시 받는다(진단 `[집중] 진척 복귀로 다시 받음` · 번호 없음 · 실패 한 묶음에 한 번 — 복귀로 다시 받다 또 실패하면 [다시 시도] 전까지 다시 안 받는다). 서버가 봉투로 500 을 주는 것은 «닿지 않음» 이 아니라서 확인 · 복귀가 생기지 않는다. ready · loading 이면 아무것도 안 한다. 새 날 받기(`refreshDay`) 실패도 failed 로 두고(번호 없음 — 설계 7절) 복귀 때 다시 받는다.
- 번호: `E-FOCUS-10`(켤 때 받기 실패) · `E-FOCUS-01`(사용자가 연 창에서 다시 받기 실패) · `-02`(올리기 실패 — 이어지면 한 번) · `-03`(별 색 실패 — 이전 색으로).
검사: `checks/sim-focus-progress.js`.

## chal-store.js — 👑 달성표 상태(서버 한 주 한 벌)

**책임** — 이번 주 한 벌(`GET …/challenges/current`)을 받아 들고, 쓰기 셋(PUT 한 벌 · POST 오늘 달성 · POST 보상 칸)을 **주 한 줄**로 세워 보내고, «오늘 목표를 채웠나»(이 PC 만 아는 앱 사용 시간 · 🔁 [했다] · 📋 체크)를 판정하고, 서버가 열어 준 보상 칸(`claimable`)을 받는다. 오늘 · 주 · 단계 · 보상 양 · 쉬는 날 · «안 센 날» · 다음 날 목표 적용은 모두 서버 값이다.
**상태** — `load`: idle · loading · ready · failed · locked(`PREMIUM_REQUIRED` — 실패 아님). 받기 전에는 쓰지도 판정하지도 않는다. 오늘 진행은 계정 칸 `tw.chalToday`(`{ day, sec, done, checks, anchor, fail, posted }` — 서버 날이 달라지면 새로 시작).
**deps** — `chalApi`(`createFocusApi`) · `focusPure`(`TwFocusApi`) · `chalCell`(계정 칸) · `notifyError` · `premiumOn` · `serverDay` · `rolloverToday` · `now` · `appMode` · `addQuitListener`.
**내놓는 것** — `startChal(code, me, session)` · `view()` · `arcView(단계)` · `start` · `edit` · `setAutoNext` · `giveUp` · `retryPost` · `claimNow` · `addFocusSec` · `check` · `repeatAnswer` · `openDrawer` · `reload` · `dayEnded` · `tick` · `adoptLegacyToday` · `flush` · `onChange` · `onEvent`. 순수 셈(`TwChalStore`): 날 글자 → 요일 · 단계 · 주의 월요일 · 지난 주 이름 · 칸 · 서버 목표 ↔ 화면 목표 · `FOCUS_APPS`(🎯 앱 상한 · 폰 키 접두사 · `ALL_COUNTS_MOBILE`) · `isMobileKey`.
**🎯 집중 목표 모양** — 서버(v0.3.6) `{ kind: 'FOCUS', hours, app, label, apps?: [{ key, label }], all? }`. 앱 하나 · 전체 아님이면 옛 모양 그대로 보낸다(`apps` · `all` 없음: 0.13 앱의 `sameGoal` 과 같게). 여러 개 · 전체면 `apps`(PC 앱 먼저 · 폰 앱 뒤 · 겹친 key 하나로 · 8개 · 키 100자 · 이름 40자)와 첫째 앱 값의 `app` · `label`: 0.13 앱은 `app` 하나로 센다. 전체도 고른 그때 PC 목록을 `apps` 에 적는다. 자동 · 포기 같은 다른 칸만 고치는 PUT 은 서버 목표를 받은 그대로 다시 싣는다(`apps` · `all` 이 지워지지 않는다).
**지난 주 보상** — 새 주를 받으면 지난 주를 한 번 받아 열린 칸(월 06:00 에 열리는 주말 정산 · 앱을 못 켠 토 · 일의 평일 정산 · 0.12 에서 못 받은 것)을 지난 주 경로로 받는다. 서버 `claimable` 은 물은 주 것만 담기 때문이다.
**함정** — 409 는 덮지 않고 잠근 뒤 그 주를 받아 온다(다시 보내지 않음). 같은 하루 경계에서 이번 주를 다시 받는 것은 3번까지다(PC 시계가 서버보다 빠를 때). 목표를 «포기» 하면 목표를 지우지 않고 그 단계를 쉬게 한다 — 다음 주 자동 시작이 이어받는다. 20초 틱은 요청을 되풀이하지 않는다(판정 · 반복 알림 · 경계 훑기만).
검사: `checks/sim-chal-store.js`.

## weekly-challenge.js — 👑 달성표 화면

**책임** — 서랍(불러오는 중 · 못 불러옴 [다시 시도] · 프리미엄 잠김 · 종류 고르기 · 설정 · 진행 중 · 지난 기록) · 팝업(🔁 반복 · 🏅 정산) · 🎯 집중 시간 쌓기(`_chalFocusCounts` 가 참일 때만 `store.addFocusSec`). 상태는 `chal-store.js`.
**🎯 여러 앱 · 전체 · 폰** — 고르기 목록은 «포커싱 어플 전체» 한 줄 · F1 포커싱 어플 줄 · 폰 줄(이 PC 가 폰을 연결했을 때만: `mobile:*` 폰 아무 앱 · 마지막 신호의 앱 `mobile:{앱}`)이다. 고른 것은 `cfg.keys` · `cfg.labels`(같은 차례) · 전체는 `cfg.all`. 세는 규칙은 `_chalFocusCounts` 한 곳: 여러 개는 하나라도 맞으면 그 시간을 한 번 센다 · 전체는 main 의 `isFocusedAppRegistered`(레벨과 같은 기준) · 폰 키는 이 PC 가 폰 시간을 세는 때(`_mobileCountsHere`)만 · **«전체» 는 폰을 세지 않는다**(`TwChalStore.FOCUS_APPS.ALL_COUNTS_MOBILE` 거짓: 폰은 줄을 따로 골라야 센다 · 주인 확인 전 기본값). «오늘 달성» 은 이렇게 쌓인 초로만 판정한다(`chal-store.js isMet`). 이름은 «첫째 외 n개» · «포커싱 어플 전체». 상한 8개(서버 `APPS_MAX`).
**deps** — `chalStore` · `toast` · `escHtml` · `formatHMS` · `premiumOn` · `appMode` · `mobileState`(`focus-level.js _mobileChalState`: `{ linked, app, counting }`). app.js 가 저장소를 먼저 만들어 넘긴다.
**내놓는 것** — `startChallenge` · `dayEnded` · `flush` · `open` · `isOpen` · `focusTick` · `setKeyPlatform` · `calc`.
**함정** — 설정 화면은 틱이 다시 그리지 않는다(입력 중 글자가 사라짐). 서버에 못 적은 것은 서랍 버튼으로만 다시 보낸다(`[다시 적기]` · `[보상 받기]`). `_chalKeysOf` 는 `main.js keysOf` 와 같은 규칙의 한 벌이다(`sim-keysof-twin.js`).
검사: `checks/sim-weekly-challenge.js`.

## focus-level.js — ⭐ 레벨 표시 이름 · 오늘치 쌓기 · 태블릿

**책임** — `addFocusSeconds`(오늘 시간 · 이번 실행 시간에 더하고 올릴 몫으로 넘김) · 서버 값을 읽는 이름(`getFocusLevel` · `shownFocusLevel` — 같은 값 · 받기 전 · 받는 중 · 못 받으면 null · `myFocusShow` · `myStarOut` · `getStarColor` · `setStarColor` — 값의 주인은 `focus-progress.js`) · 남의 별 모양(`starFromRemote`) · 별 문자열(`lvStarStr`) · 📱 폰 연결(서버 경로 — 아래).
**🔓 레벨 문** — 레벨로 여는 기능(💣 날리기 · 날리기 색 · 춤 · 상호작용 책상 · 동물 캐릭터)은 `levelGate(min)` → `'ok'` · `'low'`(모자람 — 원래 «Lv.N 필요» 안내) · `'unknown'`(서버 레벨을 모름) 으로 가른다. `'unknown'` 이면 `tellLevelUnknown()` — 못 받았으면 «레벨을 불러오지 못했어요 [다시 시도]»(`reload(true)`), 받기 전 · 받는 중이면 «레벨을 불러오는 중이에요». 받은 뒤의 동작은 그대로다. 춤 · 책상은 `room/interaction-desk.js` `unlockGate(def)` 가 같은 세 값을 돌려준다.
**📱 폰 연결** — 폰 상태는 realtime `mobileFocus{ on, app, at }` 그대로(`startMobile(code, me, session)` 이 `onMessage` 를 걸고 1분 표시 틱을 세션 타이머로 둔다 · `ready` 뒤 서버가 4시간 안의 마지막을 다시 보내 주므로 따로 묻지 않는다). 4시간 상한은 `at`(서버 시각) 기준. 키는 서버가 만들고(`POST /v2/me/focus/mobile-link` · 원문은 그 답에만) 계정 칸 `tw.mobileKey` 에 둔다(QR 다시 보기 · 0.12 의 `{ u, k }` 도 읽음). 만들기 · 끊기(`DELETE`)는 읽은 진척의 주인과 묶이므로 `progress.whenReady()` 뒤에 부르고, 못 받았으면 요청 없이 `E-FOCUS-08` · `-09`. 단추는 끝날 때까지 잠근다.
**함정** — Firebase 프로필 · 마크 · 해금 안내 우편은 걷었다(해금 안내는 서버 알림). 계정 확인 전에는 쌓지 않는다(`_focusTotalStarted`).
검사: `checks/sim-focus-level.js`(모양) · `checks/sim-mobile-focus.js`(폰 연결 동작).

## focus-total.js — ⏱ 오늘 · 이번 실행 시간 · 서버 «오늘»

**책임** — 오늘 시간(계정 칸 `tw.focusTodaySec` · `tw.focusTodayDate`) · 이번 실행 시간 · 진척 답이 준 서버 «오늘»(`serverDay()` — `{ day, isoWeek, dayEndsAt }`). 누적은 서버 값이라 여기 없다.
**하루 경계** — 앱이 날짜를 셈하지 않는다. 날 글자는 서버 `today.day`, 오늘 시간이 0 으로 돌아가는 때는 서버 `dayEndsAt`(한국 06:00 — PC 시간대와 무관). 지나면 요청 없이 0 · 날 글자 비움 · `onDayEnd` 구독자에게 한 번 알림(app.js 가 `focus-progress.js` 의 새 날 받기에 잇는다 — 서로 deps 로 부르면 순환). 서버 답이 오면 날이 같을 때만 이어 쌓는다(0 채움 없는 옛 글자 `2026-11-4` 도 같은 날).
**함정** — 앱 날짜 셈(`_dayShifted` · `_focusDayStr` · `DAY_START_HOUR`)은 없다 — 오늘 시간 · 달성표 모두 서버 날(`serverDay()`)을 읽는다.
검사: `checks/sim-focus-total.js`(모양) · `checks/sim-focus-day.js`(경계 동작).

## `room-focus-sync.js` · `room-focus-net.js` — 📊 시크릿룸 집중 기록 올리기

**책임** — 포커스 누적(`focus-level.js addFocusSeconds`)이 알려 주는 초를, 이 방이 시크릿룸이고 내가 «이 방 기록에 올리기» 를 켠 때만 모았다가 1분에 한 번 서버에 더한다(`room-focus-sync.js`). 서버 읽기 · 쓰기는 `room-focus-net.js`(하루 합 트랜잭션 · 이름 · 12주 합치기 한 묶음 · 내 기록 지우기 · 구독). 보여 주는 쪽은 `chat/chat-focus.js`(#집중 탭).

**데이터** — `rooms/{방}/_focus/{내 id}/{n, d/YYYYMMDD, o}` — 자세한 것은 `chat/README.md` 의 chat-focus 절.

**만드는 법** — `room-focus-net.js` 는 firebase-init.js 가 `firebaseAPI.roomFocus` 로 연결만 한다. app.js: `const roomFocusSync = TwRoomFocusSync.createRoomFocusSync({ provider: { add, setName }, roomCode, isSecretRoom, getMyUserId, getMyName, dayKey, now, storage: localStorage })` · 포커스 모듈 deps `onFocusAdded: (sec)=>roomFocusSync.add(sec)`.

**내놓는 것** — `isOn(room)` · `setOn(room, on)` · `add(sec)` · `forgetName(room)`(내 기록을 지운 뒤 이름을 다시 쓰게).

**함정** — ⓪ TODO: 서버 포트 필요 — 0.13 은 Firebase DB 쓰기를 잠갔다. 지금은 `rooms/{방}/_focus` 를 Firebase 로 직접 쓴다(서버 경로로 옮겨야 동작한다). ① 켜는 것은 사람마다 · 방마다(`tw.roomFocus.{내 id}.{방}` — 같은 PC 의 다른 계정은 켜져 있지 않다). ② 끄면 모으던 몫은 버린다(다시 켜면 그때부터). ③ 실패한 몫은 다음 때 얹지만 600초를 넘기면 버린다. ④ 방이 바뀌거나 6시를 넘기면 앞 몫은 그 방 · 그 날 칸에 마무리한다. ⑤ 서버가 «하루 합은 줄지 않고 86400 이하» 를 지킨다.
