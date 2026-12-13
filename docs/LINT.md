# 앱 린트 — 우리 안티패턴만 막는다

새로 생기는 안티패턴은 린트로 막고, 이미 있던 것은 기준선으로 얼린다.
설정은 `apps/desktop/eslint.config.js`, 기준선은 `apps/desktop/eslint-suppressions.json`, 검사는 `checks/sim-lint.js`.

- 모양(띄어쓰기 · 따옴표 등) 규칙과 ESLint 기본 추천 규칙은 켜지 않는다. 렌더러는 classic script 라 전역이 많아서 «정의 안 된 변수» 같은 규칙은 쓸모없는 경고만 낸다.
- 금지마다 규칙 이름을 따로 단다(`tw/…`). 규칙 몸은 내장 `no-restricted-syntax`(구문 트리 선택자)를 그대로 쓰고, 경로를 풀어야 하는 것(메인 ↔ 렌더러 경계 · Firebase SDK 이름 따라가기)만 설정 파일 안의 작은 규칙 객체다. 기준선은 «파일 × 규칙 이름» 으로 개수를 세서, 이름을 나눠야 «타이머 하나 지우고 firebaseAPI 하나 더하기» 가 빨강이 된다.

| 규칙 | 막는 것 | 대신 할 것 | 대상 |
|---|---|---|---|
| `tw/no-timer` | `setTimeout` · `requestAnimationFrame` 새 호출 | 준비 알림(이벤트 · Promise · 모듈의 on…)을 받는다 | `app/parts/**` |
| `tw/no-firebase-api` | `firebaseAPI` · `window.firebaseAPI` 를 직접 부르기 | 도메인 provider(`…-api.js` · `…-provider.js`)를 deps 로 받는다 | `app/parts/**` (만드는 · 잇는 곳 넷은 뺀다 — 설정 파일에 까닭) |
| `tw/ls-key-prefix` | `localStorage.setItem/getItem/removeItem` 에 `tw.` 로 시작하지 않는 글자 키 | 키를 모듈 위 상수 한 곳에 `tw.…` 로 둔다 | `app/parts/**` |
| `tw/no-main-require-renderer` | 메인 쪽 파일이 `app/` (렌더러) 파일을 가져오기(`require` · `import` · `import()` — 경로를 풀어서 본다) | 두 쪽이 같이 쓰는 순수 규칙은 공용 자리로 옮긴다 | 앱 폴더 맨 위 `*.js` |
| `tw/no-renderer-import-main` | 렌더러가 `require` 를 부르기 · Node · Electron 모듈 가져오기 · `app/` 밖 메인 쪽 파일 가져오기 | 메인의 기능은 preload 가 내놓은 `window.…` 와 IPC 로 부른다 | `app/**` |
| `tw/no-firebase-data` | Firebase DB · Storage SDK 함수를 새로 가져오기 · 새로 부르기 | 서버 API(도메인 `…-api.js`)로 만든다 | `app/parts/**` |
| `tw/no-placeholder-store` | 저장 · 보내기 함수(`setItem` · `_lsSet` · `lsSet` · `emit` · `request`(realtime) · `save…` · `send…` · `post…` · `put…` · `patch…` · `upload…` · `commit…` · `write…` · `update…`) 인자에 이름 placeholder(`TwPersonName.shown()` · `getDisplayName()` · `NO_NAME` · `'이름 없음'`) | 이름 그대로(없으면 `''`)를 싣고, placeholder 는 그릴 때만 만든다 | `app/parts/**` |
| `tw/policy-constant` | 정책 값을 코드 상수로 두기: `const 대문자_이름 = 숫자식` 중 이름 마디(`LIMIT` · `MAX` · `MIN` · `DAILY` · `MS` · `SEC` · `VERSION` · `TTL` · `RETRY` · `GRACE` · `TIMEOUT` · `INTERVAL` …)나 바로 붙은 주석(상한 · 최대 · 하루 · 제한 · 재시도 · 보관 …)이 정책을 가리키는 것 | 서버 운영 설정(`SettingKey` · 기본값 + 범위)을 만들고 `shared/remote-config` 로 받는다 | `app/parts/**` (`character/` · `creator/` · `purikura/` 와 화면 · 움직임 이름은 뺀다 · 아래 «정책 상수») |

## 돌리기

```bash
npm run lint          # 기준선 밖 위반이 있으면 빨강
npm run lint:prune    # 고쳐서 줄었으면 기준선을 내린다
npm run lint:baseline # 까닭이 있는 새 위반을 기준선에 올린다 — PR «왜» 에 까닭을 적는다
node checks/run.js sim-lint
```

`sim-lint` 는 네 가지를 본다: ① 저장소를 돌려 기준선 밖 위반 0 · 기준선에 낡은 줄 없음 ② 규칙마다 나쁜 예는 빨강 · 좋은 예는 통과 ②-2 정책 상수 허용 목록의 줄 모양 · 낡은 줄 ③ 기준선이 «늘면 빨강 · 줄면 prune 하라고 빨강» 으로 도는지.

## 기준선 줄이기

손대는 파일의 위반을 고쳤으면 같은 PR 에서 `npm run lint:prune`. 고치기만 하고 prune 하지 않으면 «낡은 줄» 로 빨강이다 — 줄어든 만큼 다시 늘지 못하게.
파일을 지우거나 옮겼으면 기준선의 그 칸은 prune 이 못 지운다 — 손으로 지운다(`sim-lint` 가 «없는 파일» 로 알려 준다).
`lint:baseline` 은 기준선 파일을 통째로 다시 쓴다. PR 에서 `eslint-suppressions.json` 개수가 늘었으면 리뷰에서 까닭을 묻는다.

## 규칙 더하기

같은 지적이 리뷰에서 두 번 나오면 말로 다시 적지 말고 규칙으로 만든다.

1. `eslint.config.js` 에 선택자 묶음을 더하고, 규칙 이름(`tw/…`)을 `plugins.tw.rules` 에 단다. 정규식으로 글자를 찾지 말고 구문 트리 선택자로 쓴다.
2. 오류 문구는 «무엇을 대신 쓰라 — 까닭» 한 줄(한국어).
3. 먼저 `npm run lint` 로 실제 코드에서 몇 곳을 잡는지 세 보고, 엉뚱한 곳을 잡으면 선택자나 대상 파일을 좁힌다.
4. `npm run lint:baseline` 으로 지금 있는 것을 얼린다.
5. `checks/sim-lint.js` 의 `RULES` 와 2절 mutation test 에 나쁜 예 · 좋은 예를 더한다.

## 정책 상수 (`tw/policy-constant`)

상한 · 하루 횟수 · 기간 · 보관 · 재시도 · 속도 제한 · 최소 버전 · 폴링 간격은 **정책 값**이다. 앱 코드 상수로 두면 바꿀 때마다 앱을 다시 내야 한다. 서버 운영 설정(`SettingKey` · 기본값과 범위 · 웹 관리자에서 고침)으로 만들고 `shared/remote-config` 로 받는다. 서버 값의 사본(친구 상한 · 보관 줄 수 등)도 같은 규칙이다.

- 잡는 것: `const` 로 선언한 대문자 이름(`X_Y`)에 숫자식(`5` · `-1` · `20 * 60 * 1000`)을 넣은 것 중, 이름 마디가 정책 낱말(`LIMIT` · `CAP` · `MAX` · `MIN` · `DAILY` · `DAY(S)` · `PER` · `VERSION` · `VER` · `TTL` · `KEEP` · `RETRY` · `RETRIES` · `TRIES` · `ATTEMPT(S)` · `QUOTA` · `GRACE` · `TIMEOUT` · `INTERVAL` · `POLL` · `PERIOD` · `COOLDOWN` · `THROTTLE` · `EXPIRE` · `STALE` · `MS` · `SEC` · `HOUR(S)` · `WAIT` · `DELAY` · `WINDOW` · `IDLE`)이거나 선언 바로 위 · 같은 줄 주석에 «상한 · 하한 · 최대 · 최소 · 하루 · 제한 · 재시도 · 다시 시도 · 몇 번 · 번까지 · 보관 · 유효 기간 · 만료» 가 있는 것. 함수 안 상수도 본다.
- 빼는 것(정책이 아님): 뜻이 분명한 정책 낱말(`LIMIT` · `DAILY` · `DAY(S)` · `HOUR(S)` · `VERSION` · `TTL` · `RETRY` · `TRIES` · `ATTEMPT(S)` · `QUOTA` · `COOLDOWN` · `THROTTLE` · `EXPIRE` · `KEEP` · `GRACE`)이 없으면서 이름 마디에 화면 · 움직임 낱말(`PX` · `W` · `H` · `X` · `Y` · `SIZE` · `GAP` · `PAD` · `FPS` · `ANIM` · `FADE` · `DUR` · `EASE` · `SCALE` · `ZOOM` · `SPEED` · `FRAME` · `SCROLL` · `FONT` · `OFFSET` · `CAM` · `VOLUME` …)이 있는 것, 3D · 그림 폴더(`app/parts/character/` · `creator/` · `purikura/`), `let` · 소문자 이름 · 글자 · 객체 값.
- 글자 길이 · 크기 형식(입력칸 `maxLength` · 서버 DB 컬럼과 같은 길이)은 정책 값이 아니다(바꾸려면 마이그레이션 · 앱 판이 같이 필요한 형식 계약). 서버 값의 **사본인 상한 · 횟수 · 기간**은 정책 값이다.
- 못 보는 모양: 이름 붙은 상수를 넣은 식(`3 * DAY_MS`) · `Number(5)` · `5n` · `let` · 객체 · 배열. 이런 모양도 정책 값이면 같은 규칙이다(리뷰가 본다).
- `tw/policy-constant` 는 기준선(`eslint-suppressions.json`)에 올리지 않는다(`npm run lint:baseline` 으로 올라가면 `sim-lint` 가 빨강). 까닭은 허용 목록에만.
- 지금 있는 것은 `apps/desktop/policy-constants.allow` 에 «`파일:이름` | 분류 | 까닭» 으로 둔다. 분류 `a` = 서버 설정 키의 범위 · 기본값과 같은 값(까닭에 `` `키` ``), `b` = 옮길 정책 상수(«이전 대상 #이슈» · 지금 백로그 #1285), `c` = 앱 안 타이밍 · 화면 · 형식 값. 이 파일은 기준선(`eslint-suppressions.json`)과 따로다: 까닭을 줄마다 남기려고.
- 새로 잡히면: 정책 값이면 목록에 더하지 말고 서버 설정 키부터 만든다(서버 PR → 앱이 `remote-config` 로 받기). 정책이 아니면(앱 안 기다림 · 화면 값) 이름에서 정책 낱말을 빼거나 «`파일:이름` | c | 까닭» 을 더하고 PR «왜» 에 까닭을 적는다. 컨펌자가 `c` 까닭이 맞는지 본다.
- 옮겼으면 그 줄을 지운다. 남기면 `sim-lint` 2-2절이 «낡은 줄» 로 빨갛게 한다.
