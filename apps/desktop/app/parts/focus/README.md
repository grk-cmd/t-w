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

**책임** — 서버 `/v2/me/focus*`(진척 · 집중 시간 올리기 · 별 색 · 달성표 한 주 · 오늘 달성 · 보상 칸 · 폰 키 · 하루 시작 시각)를 요청 하나씩 보내고 답을 화면 모양으로 맞추는 한 곳(날 경계 `dayEndsAt` 은 ms · `today.endHour` 는 끝나는 시각 0~23, 안 오면 null). 줄 세우기 · 미전송분 · 상태 주인은 부르는 쪽(D5 다음 단계) 몫이다.
**deps** — `authed`(`TwApi.authed`) · `warn`.
**내놓는 것** — `createFocusApi(deps)` → `fetchProgress` · `accrue` · `setStarColor` · `fetchChallenge` · `saveChallenge` · `markToday` · `claimReward` · `issueMobileKey` · `unlinkMobile` · `fetchDayStart` · `saveDayStart` · `reset`. 순수: `progressOf` · `challengeOf` · `dayStartOf` · `editBody` · `failOf`(`PREMIUM_REQUIRED` 등 갈래) · `PATHS` · `LIMITS`. 읽기는 못 읽으면 던지고, 쓰기는 `{ status: 'ok'|'stale'|'failed', err? }`.
**함정** — 쓰기는 읽은 토큰의 주인(`expectOwner`)과 묶는다(읽은 적 없으면 요청 0). 레벨 · 보상 양은 서버가 센다 — 앱이 센 값을 보내지 않는다.
검사: `checks/sim-focus-api.js`.

## day-start.js — 🌅 하루 시작 시각(설정 › 포커싱)

**책임** — 내 하루 시작 시각을 서버에서 읽어(`GET /v2/me/focus/day-start`) 설정 › 포커싱 탭 «포커싱 어플» 오른쪽 [⚙️ 관리] 가 여는 창(`#fsDay`)에서 [−] 시각 [+] · [바꾸기] 로 고르게 하고, 바꾸기 전에 한 번 묻고 보낸다(`PUT`). 범위(`minHour` · `maxHour`) · 쿨다운 날 수 · 다음에 바꿀 수 있는 때 · 적용 전 시각은 모두 서버 값이다. 하루 경계는 앱이 셈하지 않는다 — 바꾼 시각은 서버가 다음 날부터 «오늘»(`dayEndsAt` · `endHour`)에 반영한다.
**deps** — `api`(`createFocusApi`) · `me` · `enabled`(서버 기능 표 `dayStart` — 꺼져 있으면 버튼째 숨는다) · `el` · `now` · `toast` · `notifyError`.
**내놓는 것** — `createDayStart(deps)` → `tabShown()`(버튼 그리기 · 열린 창 닫기 — app.js 가 `settingsMod.onTabShown` 구독으로 건다 — deps 로 받으면 설정 창 모듈과 순환) · `escWindow`(app.js 가 `winStackMod.escRegisterWindow` 에 건다 — 같은 까닭) · `render` · `state`(검사용). 순수: `hourText(h)`(0 → «0시» · 오전 · 낮 12시 · 오후) · `endText(today, on)`(포커스 기록창 · 👑 달성표 문구 — 꺼짐이면 «오전 6시», 켜짐이면 `today.endHour`, 모르면 null → 시각 없는 문구) · `viewOf(st, now)`.
**함정** — 늦은 답은 버린다(`gen` · 계정이 바뀌었으면 앞 계정 답도). 읽기는 창을 열 때만(탭을 여는 것만으로는 요청 0) · 보내는 중엔 창을 다시 열어도 읽지 않는다. 창은 설정 창(`#focusSettingsPanel`) 안 · `.fs-body` 밖에 둔다 — 설정 창이 transform 이라 fixed 도 그 안에 갇히고, `.fs-body` 안이면 스크롤에 잘린다. 쿨다운 거절(`FOCUS_DAY_START_COOLDOWN`)은 서버 문구를 번호 없이, 그 밖의 실패는 `E-FOCUS-13` — 둘 다 서버 값을 다시 읽는다. 못 읽으면 `E-FOCUS-12` · [다시 시도](6시로 그리지 않는다).
검사: `checks/sim-day-start.js`.

## mobile-reject.js — 📱 거절된 폰 신호 알림(설정 › 포커싱)

**책임** — 폰이 보낸 신호를 서버가 거절했을 때 까닭과 고칠 것을 폰 칸에 보인다. 마지막 거절 하나는 서버가 갖고(`GET /v2/me/focus/mobile-link` → `{ linked, lastReject: { at, reason } | null }`), 받아들인 신호가 오면 서버가 지운다. 서버 기능 표 `mobileReject` 가 꺼져 있으면 요청하지 않고 아무것도 안 보인다.
**deps** — `api`(`createFocusApi`) · `enabled` · `el` · `now`(서버 시각 · 모르면 null → 시간 말을 뺀다) · `agoText`(`TwAgoText.agoText`) · `notifyError`.
**내놓는 것** — `createMobileReject(deps)` → `load(uid)` · `signal(at)` · `clear()` · `render()`. 부르는 쪽은 `focus-level.js` 하나다: 탭을 열 때(`mobileTabShown` — 이 PC 에 폰 키가 있을 때만) · realtime `mobileFocus` · 계정 · 키가 바뀔 때 · 폰 칸을 다시 그릴 때(1분마다). 순수: `viewOf(st, now, agoText)`.
**함정** — 읽기는 포커싱 탭을 열 때와 [다시 확인] 뿐(반복 요청 없음). 못 읽으면 `E-FOCUS-14` 와 함께 «불러오지 못했어요» 를 따로 보인다(거절 없음으로 치지 않는다). 모르는 까닭 코드면 거절 사실만 보인다. 까닭 문구를 고치면 도움말 `firebase/hosting/help/link.html` 의 같은 문구도 고친다.
검사: `checks/sim-mobile-reject.js`.

## lecture-focus.js — 🎧 강의 듣는 동안 포커스 기록(설정 › 포커싱)

**책임** — 등록한 강의 창이 앞이고 그 프로그램에서 소리가 나는 동안 입력이 없어도 «집중 중» 으로 본다. 앞 창 · 소리는 main 이 500ms 마다 `activeAppState.lecture`(`{ word, sound }` · 강의가 아니면 null)로 보내고, `launcher/window-mode.js` 가 `step()` 을 불러 쌓을지 정한다.
**deps** — `companion` · `el` · `doc` · `now`(performance.now) · `toast` · `notifyError`.
**내놓는 것** — `step(lec, { lastInput, figure })` · `on()`(좌석 자세 `status/seat-state.js` · 자동 자리비움 `room/presence.js`) · `tabShown()` · `escWindow` · 순수 `createListen` · `statusOf`.
**판정** — 소리가 끊겨도 30초는 듣는 중(강의 중 조용한 구간) · 1시간 손을 안 대면 묻고(`#lecAsk`) 처음 물은 때부터 5분 안에 답이 없으면 멈춘다(묻는 5분은 쌓인다) · 멈춘 뒤에는 [이어서 듣기]를 눌러야 다시 쌓인다. 피규어 모드면 쌓지 않는다.
**main 쪽** — 창 제목 견주기 · 등록할 말 확인은 `lecture-match.js`(순수) · 등록은 `lecture-store.js`(userData/focus-lectures.json · 이 PC 에만 · 창 제목은 저장하지 않음) · 소리는 `sound-wasapi.js` 를 일꾼 `sound-worker.js` 에서(등록한 강의 창이 앞일 때만 묻는다). Windows 만 — 맥은 창 제목 · 소리를 못 읽어 칸을 숨긴다(`soundSupported`).
**함정** — 소리는 프로그램 단위로만 안다(강의를 멈춰도 같은 브라우저의 다른 탭에서 음악이 나오면 쌓인다). 못 읽는 소리 장치가 있는 PC 에서는 강의 소리가 보이면 쌓고, 안 보이면 «멈춤» 이 아니라 «모름» 이라 10초 뒤 E-FOCUS-15 로 알린다. 창 제목 · 등록한 말은 진단 기록에 적지 않는다. `on()` 은 앞 창 소식이 5초 끊기면 거짓 — 자리비움이 막힌 채 남지 않게.
검사: `checks/sim-lecture-focus.js` · `checks/sim-lecture-sound.js`.

## focus-progress.js — ⏱ 포커스 진척(서버 값 · 못 올린 초)

**책임** — 레벨 · 회차 · 별 색은 서버가 준 값 그대로 들고(`load`: idle · loading · ready · failed), 이 PC 는 «아직 못 올린 초»(`pendingSec` · 계정 칸 `tw.focusPendingSec`)만 쌓아 정해진 때 한 번에 올린다. 앱이 누적에서 레벨을 다시 세지 않는다 — 레벨 막대만 `shownTotalSec()`(서버 누적 + 못 올린 몫).
**deps** — `focusApi`(`createFocusApi`) · `focusStore`(계정 칸) · `notifyError` · `setServerDay`(서버 «오늘» → `focus-total.js`) · `addQuitListener` · `health`(API 복귀 알림 `TwApi.health` — `shared/api-health.js`) · `createLoadState`(받기 틀 `shared/load-state.js`) · `note`(진단 한 줄 `[집중]` — 시작 · 받기 시작 · 받음 · 못 받음(오류 code · 이름만)).
**내놓는 것** — `startFocus(code, me, session)`(app-boot `focusLevel` 차례 — `session.onReset` 으로 reset) · `blockStart(tell)`(app-boot 가 계정 기능을 못 시작함 — `failed` 로 두고 [다시 시도] 는 `tell()` 로 그 까닭(E-ACC-07)을 다시 알림 · 요청 0) · `progress()` · `isReady()` · `getFocusLevel()`(모르면 null) · `focusHours()`(서버가 받은 누적 시간 · 정수 시간 · 999 상한 없음 · 모르면 null — 가챠 다시 받기) · `myFocusShow()` · `getStarColor()` · `setStarColor(hex)` · `shownTotalSec()` · `unsentSec()` · `addSeconds(sec)` · `flushPending()`(로그아웃 올리기) · `reload(userOpened)` · `whenReady()`(폰 키 만들기 · 끊기가 먼저 부른다 — 받는 중이면 기다리고 못 받았으면 한 번 더 받아 true/false) · `refreshDay()`(하루가 바뀐 때 새 날 한 번) · `legacyAccrue(sec)`(첫 실행의 옛 누적) · `onChange(fn)`.
**올리는 때** — 주기 · 재시도 타이머 없음. ① 미전송분이 600초 칸을 넘을 때 ② 더해서 3600초(다음 레벨) 경계를 넘을 때 ③ 켤 때 · 로그아웃 올리기 · 앱 끄기. 실패하면 다음 때까지 기다린다. 집중이 잠깐 끊길 때(입력이 멈춰 집중 자세를 벗어남)는 보내지 않는다(쉼마다 보내면 요청이 쉼 수만큼 는다). 못 올린 초는 계정 칸(`tw.focusPendingSec`)에 남아 위 때에 간다.
**함정**
- 한 줄: 올리는 중이면 `again` 만 켠다. `sent` 를 잡고 답이 오면 `pendingSec -= sent` — 서버가 덜 받아도(`acceptedSec < sent`) 보낸 만큼 뺀다(서버 상한이 원본). 보내는 동안 쌓인 몫은 남는다.
- 늦은 답: `session.onReset` 이 `gen` 을 올려 옛 계정 답은 아무것도 못 바꾼다. 요청 순번(`reqSeq`)이 앞선 요청의 늦은 답이 진척을 덮는 것을 막는다 — 다만 늦게 온 답의 누적이 더 크면 그 몫은 받고(누적은 서버에서 줄지 않는다), 별 색 답의 색은 늘 받는다.
- 새 날 받기(`refreshDay`): `ready` 일 때만, 겹치면 하나로, 실패하면 번호 없이 **`ready` · 받아 둔 레벨 그대로**(load-state `stale`) 두고 되풀이하지 않는다(설계 7절 — 다음에 창을 열 때 · API 복귀 때 다시 받는다). 레벨 배지 · 경험치 바 · 레벨 기능 문은 그 서버 값을 계속 쓴다 — 예전엔 `failed` 로 바뀌어 절전에서 깬 직후 레벨 표시가 숨고 기능이 잠겼다(B-1202-2 · B-1203-3). 올리기는 계속되고 올리기 답이 진척 · 서버 날을 새로 준다.
- 받기 전(idle · loading · failed)에는 레벨 배지 · 경험치 바를 그리지 않는다(`isReady()` · 막대 null). **`getFocusLevel()` 도 null(모름)** — 레벨 1 로 치지 않는다(B-1128-2: 서버 레벨 297 인 사람이 받기 전 1 로 잠겨 💣 · 색 · 춤이 «레벨 N 필요» 로 막혔다). 기능 문은 `focus-level.js` `levelGate` 가 «모름» 을 따로 가른다.
- 받기는 `shared/load-state.js` 틀 위에 있다(겹친 받기 하나 · 늦은 답 버림 · 받기 전 값 null). 첫 실패(켤 때 등)는 번호 `E-FOCUS-10` 한 번, 사용자가 연 창 · [다시 시도](`reload(true)`)의 실패는 `E-FOCUS-01`.
- **API 복귀 때 한 번 다시 받기**(설계된 것): API 배포 중(30초~1분)에 켜면 켤 때 받기가 실패하고 앱은 서버가 돌아온 때를 몰라 레벨 1 로 남았다(B-1128-2 · 여러 사용자). 이 모듈은 타이머를 두지 않는다 — 닿지 않는 동안 확인 요청 하나를 간격(10초 · 30초 · 1분 · 2분 · 5분, 그 뒤 5분마다)으로 보내는 것은 `shared/api-health.js` 한 곳이고, 복귀 알림이 오면 `load === 'failed'` 일 때만 한 번 다시 받는다(진단 `[집중] 진척 복귀로 다시 받음` · 번호 없음 · 실패 한 묶음에 한 번 — 복귀로 다시 받다 또 실패하면 [다시 시도] 전까지 다시 안 받는다). 서버가 봉투로 500 을 주는 것은 «닿지 않음» 이 아니라서 확인 · 복귀가 생기지 않는다. ready · loading 이면 아무것도 안 한다. 새 날 받기(`refreshDay`) 실패는 `ready` 로 두고(`stale` · 번호 없음 — 설계 7절) 복귀 때 값을 숨기지 않은 채 다시 받는다.
- 번호: `E-FOCUS-10`(켤 때 받기 실패) · `E-FOCUS-01`(사용자가 연 창에서 다시 받기 실패) · `-02`(올리기 실패 — 이어지면 한 번) · `-03`(별 색 실패 — 이전 색으로).
검사: `checks/sim-focus-progress.js`.

## chal-store.js — 👑 달성표 상태(서버 한 주 한 벌)

**책임** — 이번 주 한 벌(`GET …/challenges/current`)을 받아 들고, 쓰기 셋(PUT 한 벌 · POST 오늘 달성 · POST 보상 칸)을 **주 한 줄**로 세워 보내고, «오늘 목표를 채웠나»(이 PC 만 아는 앱 사용 시간 · 🔁 [했다] · 📋 체크)를 판정하고, 서버가 열어 준 보상 칸(`claimable`)을 받는다. 오늘 · 주 · 단계 · 보상 양 · 쉬는 날 · «안 센 날» · 다음 날 목표 적용은 모두 서버 값이다.
**상태** — `load`: idle · loading · ready · failed · locked(`PREMIUM_REQUIRED` — 실패 아님). 받기 전에는 쓰지도 판정하지도 않는다. 오늘 진행은 계정 칸 `tw.chalToday`(`{ day, sec, done, checks, anchor, fail, posted }` — 서버 날이 달라지면 새로 시작).
**deps** — `chalApi`(`createFocusApi`) · `focusPure`(`TwFocusApi`) · `chalCell`(계정 칸) · `notifyError` · `premiumOn` · `serverDay` · `rolloverToday` · `now` · `appMode` · `addQuitListener` · `sendStepSec`(못 올린 🎯집중 초를 올리는 간격 — `TwFocusProgress.SEND_STEP_SEC` 와 같은 값) · `health`(API 복귀 알림 `TwApi.health`) · `note`(진단 한 줄 `[달성표]`) · `createRecoverOnce`(복귀 다시 받기 규칙 `TwLoadState.createRecoverOnce`).
**내놓는 것** — `startChal(code, me, session)` · `view()` · `arcView(단계)` · `start` · `edit` · `setAutoNext` · `giveUp` · `retryPost` · `claimNow` · `addFocusSec` · `check` · `repeatAnswer` · `openDrawer` · `reload` · `dayEnded` · `tick` · `adoptLegacyToday` · `flush` · `onChange` · `onEvent`. 순수 셈(`TwChalStore`): 날 글자 → 요일 · 단계 · 주의 월요일 · 지난 주 이름 · 칸 · 서버 목표 ↔ 화면 목표 · `FOCUS_APPS`(🎯 앱 상한 · 폰 키 접두사 · `ALL_COUNTS_MOBILE`) · `isMobileKey`.
**🎯 집중 목표 모양** — 서버(v0.3.6) `{ kind: 'FOCUS', hours, app, label, apps?: [{ key, label }], all? }`. 앱 하나 · 전체 아님이면 옛 모양 그대로 보낸다(`apps` · `all` 없음: 0.13 앱의 `sameGoal` 과 같게). 여러 개 · 전체면 `apps`(PC 앱 먼저 · 폰 앱 뒤 · 겹친 key 하나로 · 8개 · 키 100자 · 이름 40자)와 첫째 앱 값의 `app` · `label`: 0.13 앱은 `app` 하나로 센다. 전체도 고른 그때 PC 목록을 `apps` 에 적는다. 자동 · 포기 같은 다른 칸만 고치는 PUT 은 서버 목표를 받은 그대로 다시 싣는다(`apps` · `all` 이 지워지지 않는다).
**🎯 오늘 초(모든 PC 합)** — 주인은 서버(`todayFocusSec` · 두 PC 가 같은 시각에 쌓으면 한 번만 · #1146). `rec.sec` 는 이 PC 가 «아직 못 올린 초» 뿐이고, 화면 · 판정은 `todayFocusSec + rec.sec`(서버 값을 모르면 `view().todaySec` 이 null — «불러오는 중»). 올리기는 `POST …/challenges/today/accruals { deltaSec, day }` — 못 올린 초가 `sendStepSec` 칸을 넘을 때 · 목표를 넘는 순간 · 서랍을 열 때 · 목표 저장 뒤 · 하루 끝 직전 틱 · 켤 때 · 앱 끌 때(기다리지 않음). 답의 `acceptedSec` 가 보낸 몫보다 적어도 보낸 만큼 뺀다(다시 보내지 않음). 목표를 채우면 서버가 같은 답에서 «오늘 달성» 을 적는다 — 🎯집중은 앱이 `POST …/today` 를 보내지 않는다(📋 · 🔁 만). 실패는 `E-FOCUS-11` 한 번 · 못 올린 초는 계정 칸에 남는다.
**[수정] 적용 때** — `edit` 은 `{ ok, when }` 을 돌려준다. 📋 규칙 → 📋 규칙은 오늘 요일 줄만 지금 것으로 두고 나머지 요일을 바로 목표에 적는다(`ruleKeepToday` · `when: 'now'` · 바뀐 줄이 없으면 `'same'`) — 다음 날 목표로 미루면 단계 마지막 날의 수정은 다음 날이 다른 단계라 들어가지 않는다. 같은 단계의 다음 날 목표는 지운다(06:00 에 덮지 않게). 그 밖(🎯 · 🔁 · 종류 바꿈)은 하루 전체가 오늘 판정에 쓰여 다음 날 목표(`pendingGoal` · `when: 'next'`), 같으면 `when: 'same'`. 단계 마지막 날의 🎯 · 🔁 수정이 다음 단계로 넘어가는 문제는 아직 그대로다.
**API 복귀 때 한 번 다시 받기**(설계된 것 — 규칙은 `shared/load-state.js` `createRecoverOnce` 한 벌을 포커스 진척과 같이 쓴다): 절전에서 깬 직후 하루 경계 받기가 닿지 못하면 `failed` 로 남아, 서랍을 열거나 앱을 다시 켜기 전까지 🎯 시간이 쌓이지 않고 ✓ 도 적히지 않았다(B-1209-5). 타이머를 두지 않는다 — 닿지 않는 동안의 확인 요청은 `shared/api-health.js` 한 곳이고, 복귀 알림이 오면 `load === 'failed'` 일 때만 한 번 다시 받는다(번호 없음 · 진단 `[달성표] API 복귀로 이번 주 다시 받음`). 실패 한 묶음에 한 번 — 복귀로 다시 받다 또 실패하면 서랍을 열거나 [다시 시도] 전까지 다시 받지 않는다(그 endpoint 만 계속 실패할 때 끝없이 돌지 않게). 서버가 봉투로 500 을 주는 것은 «닿지 않음» 이 아니라 복귀가 생기지 않는다 — 서랍의 «못 불러옴 [다시 시도]» 가 남는다.
**지난 주 보상** — 새 주를 받으면 지난 주를 한 번 받아 열린 칸(월 06:00 에 열리는 주말 정산 · 앱을 못 켠 토 · 일의 평일 정산 · 0.12 에서 못 받은 것)을 지난 주 경로로 받는다. 서버 `claimable` 은 물은 주 것만 담기 때문이다.
**함정** — 409 는 덮지 않고 잠근 뒤 그 주를 받아 온다(다시 보내지 않음). 같은 하루 경계에서 이번 주를 다시 받는 것은 3번까지다(PC 시계가 서버보다 빠를 때). 목표를 «포기» 하면 목표를 지우지 않고 그 단계를 쉬게 한다 — 다음 주 자동 시작이 이어받는다. 20초 틱은 요청을 되풀이하지 않는다(판정 · 반복 알림 · 경계 훑기만).
검사: `checks/sim-chal-store.js`.

## weekly-challenge.js — 👑 달성표 화면

**책임** — 서랍(불러오는 중 · 못 불러옴 [다시 시도] · 프리미엄 잠김 · 종류 고르기 · 설정 · 진행 중 · 지난 기록) · 팝업(🔁 반복 · 🏅 정산) · 🎯 집중 시간 쌓기(`_chalFocusCounts` 가 참일 때만 `store.addFocusSec`). 상태는 `chal-store.js`.
**🎯 여러 앱 · 전체 · 폰** — 고르기 목록은 «포커싱 어플 전체» 한 줄 · F1 포커싱 어플 줄 · 폰 줄(이 PC 가 폰을 연결했을 때만: `mobile:*` 폰 아무 앱 · 마지막 신호의 앱 `mobile:{앱}`)이다. 고른 것은 `cfg.keys` · `cfg.labels`(같은 차례) · 전체는 `cfg.all`. 세는 규칙은 `_chalFocusCounts` 한 곳: 여러 개는 하나라도 맞으면 그 시간을 한 번 센다 · 전체는 main 의 `isFocusedAppRegistered`(레벨과 같은 기준) · 폰 키는 이 PC 가 폰 시간을 세는 때(`_mobileCountsHere`)만 · **«전체» 는 폰을 세지 않는다**(`TwChalStore.FOCUS_APPS.ALL_COUNTS_MOBILE` 거짓: 폰은 줄을 따로 골라야 센다 · 주인 확인 전 기본값). «오늘 달성» 은 이렇게 쌓인 초로만 판정한다(`chal-store.js isMet`). 이름은 «첫째 외 n개» · «포커싱 어플 전체». 상한 8개(서버 `APPS_MAX`).
**deps** — `chalStore` · `toast` · `notifyError`(`TwErrorCodes.notify`) · `escHtml` · `formatHMS` · `premiumOn` · `appMode` · `mobileState`(`focus-level.js _mobileChalState`: `{ linked, app, counting }`). app.js 가 저장소를 먼저 만들어 넘긴다.
**내놓는 것** — `startChallenge` · `dayEnded` · `flush` · `open` · `isOpen` · `focusTick` · `setKeyPlatform` · `calc`.
**함정** — 설정 화면은 틱이 다시 그리지 않는다(입력 중 글자가 사라짐). 서버에 못 적은 것은 서랍 버튼으로만 다시 보낸다(`[다시 적기]` · `[보상 받기]`). `_chalKeysOf` 는 `main.js keysOf` 와 같은 규칙의 한 벌이다(`sim-keysof-twin.js`). 팝업(`_chalPopup`)은 한 번에 하나 — 떠 있는 동안 온 것은 줄에 세우고 같은 key 는 다시 안 띄우며, 세션 reset 이면 줄을 버린다. 저장 실패 번호(E-FOCUS-05 · 06 · 07)는 store 가 알린다 — 화면(`_chalWhy`)은 못 불러온 상태(E-FOCUS-04)와 idle · stale 안내만.
검사: `checks/sim-weekly-challenge.js`.

## focus-level.js — ⭐ 레벨 표시 이름 · 오늘치 쌓기 · 태블릿

**책임** — `addFocusSeconds`(오늘 시간 · 이번 실행 시간에 더하고 올릴 몫으로 넘김) · 서버 값을 읽는 이름(`getFocusLevel` · `shownFocusLevel` — 같은 값 · 받기 전 · 받는 중 · 못 받으면 null · `myFocusShow` · `myStarOut` · `getStarColor` · `setStarColor` — 값의 주인은 `focus-progress.js`) · 남의 별 모양(`starFromRemote`) · 📱 폰 연결(서버 경로 — 아래).
**🔓 레벨 문** — 레벨로 여는 기능(💣 날리기 · 날리기 색 · 춤 · 상호작용 책상 · 동물 캐릭터)은 `levelGate(min)` → `'ok'` · `'low'`(모자람 — 원래 «Lv.N 필요» 안내) · `'unknown'`(서버 레벨을 모름) 으로 가른다. `'unknown'` 이면 `tellLevelUnknown()` — 못 받았으면 «레벨을 불러오지 못했어요 [다시 시도]»(`reload(true)`), 받기 전 · 받는 중이면 «레벨을 불러오는 중이에요». 받은 뒤의 동작은 그대로다. 춤 · 책상은 `room/interaction-desk.js` `unlockGate(def)` 가 같은 세 값을 돌려준다.
**📱 폰 연결** — 폰 상태는 realtime `mobileFocus{ on, app, at }` 그대로(`startMobile(code, me, session)` 이 `onMessage` 를 걸고 1분 표시 틱을 세션 타이머로 둔다 · `ready` 뒤 서버가 4시간 안의 마지막을 다시 보내 주므로 따로 묻지 않는다). 4시간 상한은 `at`(서버 시각) 기준. 키는 서버가 만들고(`POST /v2/me/focus/mobile-link` · 원문은 그 답에만) 계정 칸 `tw.mobileKey` 에 둔다(QR 다시 보기 · 0.12 의 `{ u, k }` 도 읽음). 만들기 · 끊기(`DELETE`)는 읽은 진척의 주인과 묶이므로 `progress.whenReady()` 뒤에 부르고, 못 받았으면 요청 없이 `E-FOCUS-08` · `-09`. 단추는 끝날 때까지 잠근다.
**함정** — Firebase 프로필 · 마크 · 해금 안내 우편은 걷었다(해금 안내는 서버 알림). 계정 확인 전에는 쌓지 않는다(`_focusTotalStarted`).
검사: `checks/sim-focus-level.js`(모양) · `checks/sim-mobile-focus.js`(폰 연결 동작).

## lv-tier.js — 레벨 티어 · 레벨 배지

**책임** — 레벨 → 티어 표(`LV_TIERS`) · 배지 · 경험치 바 클래스 · 레벨 배지에 적을 것.
**배지** — `lvBadgeParts(lv, star)`(순수 — 모르는 레벨은 null) · `fillLvBadge(el, lv, star)` · `lvBadgeEl(lv, star)`(새 요소 | null) · `lvStarStr(cyc)`(회차 별 글자). 마이홈 친구 목록 · 플레이리스트 명함 · 내 정보 · 친구 초대 창 · 로비 친구 목록이 모두 이것을 쓴다.
**deps** — 없음. 남의 회차(`star`)는 부르는 쪽이 `starFromRemote`(focus-level.js)로 만들어 넘긴다 — 이 파일이 focus-level.js 를 부르면 모듈 순환이 생긴다(`sim-dep-cycles.js`).
**함정** — 남의 `level` 은 누적 레벨이라 999 에서 멈춘다. 그대로 적지 말고 이 배지로 그린다(회차면 별 + 이번 바퀴 레벨).
검사: `checks/sim-lv-tier.js`.

## focus-total.js — ⏱ 오늘 · 이번 실행 시간 · 서버 «오늘»

**책임** — 오늘 시간(계정 칸 `tw.focusTodaySec` · `tw.focusTodayDate`) · 이번 실행 시간 · 진척 답이 준 서버 «오늘»(`serverDay()` — `{ day, isoWeek, dayEndsAt }`). 누적은 서버 값이라 여기 없다.
**하루 경계** — 앱이 날짜를 셈하지 않는다. 날 글자는 서버 `today.day`, 오늘 시간이 0 으로 돌아가는 때는 서버 `dayEndsAt`(그 사람의 하루 시작 시각 · 처음 값 한국 06:00 — PC 시간대와 무관 · `day-start.js`). 지나면 요청 없이 0 · 날 글자 비움 · `onDayEnd` 구독자에게 한 번 알림(app.js 가 `focus-progress.js` 의 새 날 받기에 잇는다 — 서로 deps 로 부르면 순환). 서버 답이 오면 날이 같을 때만 이어 쌓는다(0 채움 없는 옛 글자 `2026-11-4` 도 같은 날).
**함정** — 앱 날짜 셈(`_dayShifted` · `_focusDayStr` · `DAY_START_HOUR`)은 없다 — 오늘 시간 · 달성표 모두 서버 날(`serverDay()`)을 읽는다.
검사: `checks/sim-focus-total.js`(모양) · `checks/sim-focus-day.js`(경계 동작).

## `room-focus-api.js` — 📊 시크릿룸 #집중 서버 provider

**책임** — 방 집중 기록 읽기 `GET /v2/rooms/{방}/focus` → `{ today, optedIn, rows:[{ userCode, name, todaySec, weekSec, totalSec }] }` 을 화면 모양 `{ today, optedIn, rows:[{ id, name, today, week, total }] }` 으로 · 켜고 끄기 `PUT …/focus/me { optedIn }` · 내 기록 지우기 `DELETE …/focus/me`. 서버 v0.3.6 `RoomFocusController`.

**쌓기는 여기에 없다** — 시크릿룸 안의 집중 시간은 `focus-progress.js` 가 내 집중 쌓기와 **한 요청**으로 `POST /v2/rooms/{방}/focus/accruals { deltaSec }` 에 보낸다(`focus-api.js accrue(uid, sec, room)` · deps `accrualRoom`). 서버가 내 집중을 먼저 쌓고 받아들인 초만 방에 더한다(켜지 않았거나 방에 없으면 방에는 0 · 답의 `roomAcceptedSec`). 그래서 같은 초가 `/v2/me/focus/accruals` 와 방 endpoint 둘로 나가지 않는다. «방 밖 몫»(방 밖에서 쌓은 초 · 켤 때 되살린 몫)은 따로 세어 늘 `/v2/me` 로 먼저 보내고(방에 들어가는 순간 곧바로 한 번), 나가거나 방을 옮길 때는 따로 보내지 않는다(남은 몫은 보내는 순간의 곳으로 · 방에서 방으로 바로 옮기면 앞 방 몫은 `/v2/me` 로). 시크릿룸 안에서는 올리는 칸을 60초로 줄인다(`ROOM_SEND_STEP_SEC` · #집중 탭이 60초마다 읽는다).

**실패** — 던지지 않고 `{ ok:false, code, reason?, common?, err }`. 번역은 `TwApiErrors.translate(err, ERRORS)` — 기능 표(방에 없음 · 시크릿룸 아님 · 끝난 방)는 `reason` 토스트, 공통 code 는 공통 번호, 그 밖은 화면의 자리 번호(`E-CHAT-07` 지우기 · `E-CHAT-08` 켜고 끄기).

검사: `checks/sim-chat-focus.js`(provider 절) · `checks/sim-focus-progress.js`(쌓는 곳 · 두 길 없음).

