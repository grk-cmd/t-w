# 릴리스 방법: 버전 올리기부터 배포까지

> 릴리스 순서는 **① 규칙 → ② 최신화 → ③ 빌드**입니다. 이 문서는 ②와 ③을 다룹니다.
> ①(Firebase 규칙)은 0.12 판까지 dev 만 자동입니다. 규칙 파일을 바꿔 push하면 **dev에 자동 반영**되고(`deploy-dev.yml` — 0.13 판은 push 로 올리지 않음), **운영은 태그 전에 사람이 직접** `firebase deploy --only database --project together-working` 합니다. `release.yml` 은 규칙을 확인하거나 배포하지 않습니다.
>
> **0.13 부터는 다릅니다.** 기본 설정(`firebase/firebase.json`)은 컷오버 규칙(`firebase/firebase-database-rules-cutover.json` — `config/maintenance` · `minAppVer` · `minRoomVer` 읽기와 점검 칸 관리자 쓰기만)을 올리고 `functions` 칸이 없습니다. 운영 규칙은 **컷오버 날 T+2 에 한 번** 올리고(tw-docs `docs/design/06-cutover.md` 8장 ②), Functions 는 T+8 에 지운 뒤 다시 올리지 않습니다. 컷오버 **전**에 «태그 전 규칙 배포» 로 `firebase deploy --only database` 를 치면 운영 RTDB 쓰기가 바로 잠기니 치지 않습니다. 컷오버 뒤 RTDB 에는 점검 · 최소 버전 · `admins` 만 남고, 큰 규칙(`firebase-database-rules.json`)은 0.12 호환 검사 · 판끼리 견주기가 읽는 파일로만 남습니다(배포하지 않음).

---

## 한눈에 보기

**0. 내보내기 전 한 장 보기**: `python3 .claude/hooks/risk.py --release release/X.Y.Z` — 그 판에 머지된 PR 중 위험도 높았던 것(규칙 · 데이터 경로 · 서버 · 빌드 · apps/desktop/main.js · 새 모듈 …)과 이유. PR 은 머지 때 승인을 받지 않으니(가드 자리를 바꾸는 하네스 PR 만 받는다), 승인자가 여기서 한 번 보고 내보낸다(이상하면 그 PR 을 열어 보고 고친 뒤에). 웹 관리자 길(`admin` 으로 가는 PR)은 판을 거치지 않아 이 한 장에 안 나온다 — 그 길의 위험도 높은 PR 은 머지 전에 승인을 받는다.

**0-1. 공지 글 쓰기(정식만)**: 판 브랜치에 `docs/release-notes/X.Y.Z.md` 를 넣는다 — 사용자가 읽는 말로 몇 줄(무엇이 생겼고 · 나아졌고 · 고쳐졌나). 이 글이 Releases 본문이 되고, PR 목록은 그 아래 «자세한 변경» 접기 안에 자동으로 붙는다. **없으면 정식 릴리스는 태그 전에 멈춘다**(release-start · release.yml 둘 다 `scripts/release-notes.js check`). 베타는 보지 않는다.

**0-2. 도움말 사이트 배포(정식 · 도움말이 바뀐 판만)**: 앱 마이홈 «도움말» 탭은 도움말 사이트(`help.together-working.com`)를 그대로 불러오고, 그 사이트는 **모든 버전이 같이 쓴다** — 그래서 앱이 **공개된 뒤에** 사람이 직접 배포한다(먼저 올리면 옛 버전 사용자가 자기 화면과 다른 설명을 본다). 워크플로는 Hosting 을 다루지 않는다. 베타는 배포하지 않는다.
```bash
git diff --stat v<이전 판> vX.Y.Z -- firebase/hosting/help hosting/help   # 바뀐 것이 있는가(비면 건너뜀 · 옛 판은 hosting/help 자리)
cd firebase && firebase deploy --only hosting:help --project together-working   # 공개 확인 뒤
```
배포 뒤 이미 켜 둔 앱은 다시 켜야 새 도움말이 보인다(도움말 탭은 한 번 연 화면을 실행 중에 다시 불러오지 않는다).

**버튼으로 (추천)**: GitHub → **Actions** → 왼쪽 **release-start** → **Run workflow** → 버전 종류(`patch` · `minor` · `beta`)와 공개 방식 고르기 → **Run workflow**.
검사 · 버전 올리기 · 태그 · 빌드 · 설치 파일 검사 · **공개까지 자동**입니다. 10분쯤 뒤 Releases 에 올라옵니다(아래 5번).

| 공개 방식 | 하는 일 |
|---|---|
| `자동 공개` (기본) | 검사를 모두 통과하면 바로 공개 |
| `초안으로 대기` | 빌드 · 검사 · 업로드까지 똑같이 하고 **초안에서 멈춤**. Releases 에서 사람이 Publish 를 누르면 공개(5번 «초안으로 대기» 참고) |

- **검사 건너뛰기**: 버튼은 main 의 지금 커밋에 `checks` 워크플로가 **이미 초록으로 끝났으면** 검사(`npm run check`, 약 2분 30초)를 다시 돌리지 않습니다. 같은 커밋 · 같은 검사라 결과가 같기 때문입니다. 지금 커밋이 문서만 바꿔 `checks` 가 검사를 건너뛰었으면, 최근 20 커밋 안에서 검사가 통과한 가장 가까운 커밋을 찾아 그 뒤가 모두 `checks` 가 건너뛰는 파일일 때만 건너뜁니다(판단은 `scripts/ci-app-changed.sh` — `checks` 와 같은 기준). 아직 도는 중이거나 · 실패했거나 · 찾지 못하면 버튼이 직접 검사를 돌립니다. 건너뛰었는지는 실행 요약(Summary)에 나옵니다.

**명령으로**:

```bash
git pull --rebase                  # 1. 최신 받기
npm run check                      # 2. 검사 (마지막 줄 «빨강 0» 확인)
npm run version:bump -- patch   # 3. 버전 올리기 (숫자 수정 + 커밋 + 태그)
git push --follow-tags             # 4. 올리기 → 자동 빌드 시작
```
5. 10~15분 뒤 검사를 모두 통과하면 GitHub **Releases**에 **자동으로 공개**됩니다. 하나라도 빨강이면 초안으로 남고 사용자에게 가지 않습니다.

**사람이 정하는 건 3번의 `patch` 자리 하나뿐입니다.** 나머지는 자동입니다.

---

## 1. 어떤 버전으로 올릴지 고르기

버전은 `MAJOR.MINOR.PATCH` 형식입니다(예: `0.10.1`). **지금 `package.json`의 버전**에서 고른 자리만 +1 됩니다.

지금 버전이 `0.10.1`일 때:

| 명령 | 결과 | 언제 고르나 |
|---|---|---|
| `npm run version:bump -- patch` | **0.10.2** | 버그 수정, 작은 개선, 비용 최적화 |
| `npm run version:bump -- minor` | **0.11.0** | 새 기능 추가 |
| `npm run version:bump -- major` | **1.0.0** | 큰 변경, 옛 버전과 데이터·규칙 호환이 깨질 때 |
| `npm run version:bump -- 0.12.0` | **0.12.0** | 원하는 번호를 직접 지정 |

- 애매하면 **`patch`**를 고르면 됩니다.
- `-m "chore: %s"`는 커밋 메시지 형식입니다. `%s`가 버전 번호로 바뀌어 `chore: 0.10.2`가 됩니다.

---

## 2. `npm run version:bump`이 하는 일

명령 한 줄이 아래를 **한 번에** 합니다.

1. 앱의 `apps/desktop/package.json`과 `package-lock.json`의 `version`을 새 번호로 고칩니다.
2. 그 두 파일로 **커밋**을 만듭니다: `chore: 0.10.2`
3. 그 커밋에 **태그**를 붙입니다: `v0.10.2`

결과 확인:
```bash
git log --oneline --decorate -1
# 예) a1b2c3d (HEAD -> main, tag: v0.10.2) chore: 0.10.2
```

**실행 전 조건**
- **커밋 안 된 변경이 있으면 거부됩니다**(`Git working directory not clean`). 먼저 커밋하거나 정리하세요.
- `main` 브랜치에서 실행합니다.

**push하지 않으면 아무 일도 일어나지 않습니다.** 커밋과 태그는 아직 내 PC에만 있습니다.

---

## 3. 올리기: `git push --follow-tags`

- 커밋과 **그 커밋에 붙은 태그**를 함께 GitHub에 올립니다.
- 그냥 `git push`는 **태그를 올리지 않습니다.** 그러면 빌드가 시작되지 않습니다.
- GitHub에 `v0.10.2` 태그가 도착하면 `.github/workflows/release.yml`이 **자동으로** 실행됩니다. yml을 고치거나 버튼을 누를 필요가 없습니다(`v*` 패턴의 태그면 무엇이든 실행됨).

---

## 4. 자동 빌드 (`release.yml`)

GitHub → **Actions** → **release**에서 진행 상황을 볼 수 있습니다.

| 단계 | 내용 | 실패하면 |
|---|---|---|
| 버전 확인 | 태그와 `apps/desktop/package.json` 버전이 같은가 | `npm run version:bump`을 안 쓰고 태그만 달았을 때 |
| | 마지막 공개 릴리스보다 **높은가** (같아도 막음) | 이미 나간 번호를 또 쓰려 할 때 |
| Windows 빌드 | exe, `.blockmap`, `latest.yml` | |
| Mac 빌드 | dmg · zip · zip `.blockmap` × 2 (arm64, x64) · `latest-mac.yml`(두 arch 를 합친 한 파일) — Developer ID 서명 · 애플 공증(환경 `release` 의 secret) | 잡마다 자기 arch 만 빌드한다(`mac.target` 에 arch 를 박지 않음) — 내 맥에서 `npm run dist` 는 그 맥의 arch 하나만, 둘 다는 `--mac --arm64 --x64` |
| Windows 검사 | `latest.yml` 버전 · sha512 가 exe 와 맞는가 · 앱이 켜져 20초 살아 있는가 | 자동 업데이트가 깨질 파일 · 켜자마자 꺼지는 앱 |
| Mac 검사 | 빌드한 앱 · dmg 안 앱 · zip 안 앱이 우리 팀 Developer ID 로 서명되고 공증 티켓이 붙었는가(`scripts/mac-verify-signed.sh` — `codesign` · `stapler validate`) · dmg 가 열리는가(`hdiutil verify`) · 버전 · arch · 켜져 20초 살아 있는가 · `latest-mac.yml` 버전 · arch · sha512 가 zip 과 맞는가 | 공증 값이 비어 공증을 건너뛴 빌드(electron-builder 는 말없이 넘어간다) · 손상된 dmg(0.10.2 때) · 서명이 어긋난 앱(애플 실리콘 «손상됨» — 0.13.1 때) · 버전이 섞인 dmg |
| Releases 초안 | arm64 · x64 의 맥 yml 을 하나로 합치기 · 파일이 정확히 10개인가 · 모든 파일을 **한 초안**에 업로드 · 올라간 파일 sha256 = 원본 | 한쪽 arch 가 빠진 맥 업데이트 정보 · 이름 겹침 · 업로드 중 손상. 이미 **공개된** 릴리스는 덮어쓰지 않음 |
| 공개 | 위가 전부 통과하면 Publish. 정식은 «Latest», 베타는 Pre-release. `초안으로 대기` 면 이 단계만 건너뛰고 요약에 초안 주소를 남김 | |

---

## 5. 공개: 자동

검사를 모두 통과하면 `release.yml` 이 **바로 공개**합니다. **이때부터 사용자에게 배포됩니다.**
- Windows: 앱이 자동으로 내려받고 「업데이트 설치」 버튼이 뜹니다.
- Mac: Windows 와 같습니다 — 앱이 뒤에서 받고, 끌 때 또는 [지금 재시작] 으로 설치합니다(0.14 부터 · Developer ID 서명 · 공증). 0.13 까지의 맥 앱은 새 버전 안내만 띄우므로 0.14 한 번은 사용자가 dmg를 직접 받습니다. 응용 프로그램 폴더 밖에서 켜면 처음 한 번 옮기기를 묻습니다.
- 릴리스 설명은 공지 글(`docs/release-notes/X.Y.Z.md`, 0-1번) + 그 아래 접은 PR 목록입니다. 베타는 «테스트 빌드» 안내 한 줄입니다.

검사는 «파일이 멀쩡하고 앱이 켜지는가» 까지만 봅니다. 로그인 · 방 입장 같은 기능은 **베타(5-1)로 먼저 써 보고** 정식을 누릅니다.

**초안으로 남는 경우**
- 검사가 빨강: Actions › release 에서 원인을 보고 고친 뒤 새 버전으로 다시 냅니다. 초안은 지웁니다.
- **`초안으로 대기` 를 골랐을 때**: 검사는 모두 통과했고 파일(`latest.yml` · `latest-mac.yml` 포함 10개)도 다 올라가 있습니다. Actions › release 실행 요약에 «초안 대기 — GitHub Releases 에서 Publish 를 누르면 공개» 와 초안 주소가 나옵니다. 그 초안의 ✏️(Edit) → 맨 아래 **Publish release** 를 누르면 공개됩니다.
  - 정식 버전은 누르기 전에 **«Set as the latest release»** 가 체크돼 있는지 봅니다(보통 기본으로 체크돼 있음). Latest 가 아니면 Windows 앱이 업데이트를 받지 않습니다.
  - 베타 초안은 이미 Pre-release 로 표시돼 있어 그대로 누르면 됩니다.
  - 공개를 접으려면 초안을 지우고, 필요하면 태그도 지웁니다(6번 표).
  - Actions › release › **Run workflow** 로 태그를 다시 빌드할 때도 `publish` 칸에서 `auto` / `draft` 를 고를 수 있습니다. 태그를 직접 push 하면 늘 `auto`(자동 공개)입니다.

**최소 버전 원칙 — 최신이 아니라 «안정된 버전» 으로만 올린다**: `minRoomVer` · `minAppVer` 는 방금 낸 버전으로 올리지 않는다. 한 버전을 낸 뒤 며칠 동안 제보 · 지표에 회귀가 없어 «안정» 으로 판단된 버전만 최소 버전 후보가 된다. 새 버전에 문제가 생기면 사용자가 그 전 안정 버전에 머물 수 있어야 하기 때문이다. 0.12 전까지는 최소 버전을 올리지 않고, 옛 앱이 읽는 Firebase `config/*` 칸은 그대로 유지한다.

**공개 후 (해당할 때만)**: 방 통신 형식이 바뀐 버전이면, 사용자 대부분이 업데이트한 뒤 `config/minRoomVer`를 새 버전으로 바꿉니다. 웹 관리자(https://together-working.web.app/admin/) → ⚙️ 설정 → **방 입장 최소 버전** → 숫자 세 칸에 버전(예: `0 . 10 . 2`) → 저장 → 확인. 공개된 최신 릴리스보다 높은 값은 막힌다. 올리면 그보다 낮은 앱은 업데이트 전까지 방에 못 들어가니, 맥(직접 설치)까지 고려해 공지 뒤 며칠 두고 올린다.

**앱 최소 버전 (`config/minAppVer`)**: 옛 앱이 **앱 전체**를 못 쓰게 해야 할 때만(예: 규칙을 잠가 옛 앱의 쓰기가 깨질 때). 같은 ⚙️ 설정의 **앱 최소 버전** 카드에서 같은 방식으로 저장한다. 올리면 그보다 낮은 앱은 켜자마자 닫기 없는 «업데이트해 주세요» 화면만 보인다(윈도우 · 맥 0.14+ 는 자동 업데이트 → 재시작 단추, 0.13 까지의 맥은 다운로드 페이지). 읽기에 실패하면(오프라인) 막지 않는다. **0.10.3 부터 든 장치**라 그보다 옛 앱은 이 값을 읽지 않는다.

**새 버전 알리기 (`app.notifyVersion` · 앱 0.15+)**: 켜 둔 앱은 평소 4~5시간마다 새 판을 확인한다. 공개 뒤 더 빨리 받게 하려면 웹 관리자 ⚙️ 설정에서 `app.notifyVersion` 에 방금 공개한 버전을 넣는다(공개된 최신 릴리스보다 높으면 막힌다). 켜져 있는 앱(0.15+)이 그보다 낮으면 0~10분 흩어 확인을 한 번 하고, 새 판을 받으면 런처 띠가 뜬다. 막지는 않는다(막는 것은 최소 버전). 이미 받아 둔 앱 · 같은 판을 이미 알린 앱은 다시 묻지 않는다. 0.14 이하는 이 칸을 읽지 않는다. 앱 쪽 규칙은 `apps/desktop/app/parts/shared/README.md` «update-flow.js».

---

## 5-1. 테스트 빌드 (dev 서버에 붙는 앱)

정식 배포 전에 내부에서 먼저 써 볼 때 씁니다. 버전에 `-beta.N` 꼬리를 붙이면 됩니다.

```bash
npm run version:bump -- prerelease --preid=beta   # 0.10.1 → 0.10.2-beta.0 (다시 하면 -beta.1, -beta.2 …)
git push --follow-tags
```

| | 테스트 빌드 (`v0.10.2-beta.0`) | 정식 빌드 (`v0.10.2`) |
|---|---|---|
| 앱이 접속하는 Firebase | 운영 (`together-working`) — **실제 데이터** | 운영 (`together-working`) |
| 운영 규칙 배포 | 하지 않음 | 하지 않음(0.12 까지는 태그 전에 사람이 직접 · 0.13 부터는 컷오버 날 T+2 에 한 번) |
| Releases 표시 | **Pre-release** | Latest |
| 일반 사용자 자동 업데이트 | **받지 않음** | 받음 |
| 설치 | 내부 사람이 Releases 페이지에서 직접 받음 | 자동 |

- 테스트 빌드도 **운영 데이터를 씁니다**(10-17 바뀜). 시험하는 동작이 실제 사용자 데이터에 남으니, 큰 변경은 미리 설정(`config/`) 백업을 받아 두세요. dev Firebase 는 아래 «내 PC에서 dev로 실행» 에서만 씁니다.
- **내 PC에서 dev로 실행**: `npm run start:dev` (설치본에는 영향 없음)
- 테스트가 끝나면 `npm run version:bump -- patch`로 정식 버전을 냅니다(`0.10.2-beta.N` → `0.10.2`).
- dev 서버에서 **안 되는 기능**: 비밀번호 변경(Cloud Functions 없음), 폰 연결 QR(운영 호스팅 주소 고정). 구글 로그인은 dev 콘솔에서 허용 설정을 해야 됩니다.
- dev DB는 운영과 **데이터가 분리**돼 있습니다. 계정도 따로 가입해야 하고, 카탈로그(파츠·책상·아이템)는 운영에서 복사해 둬야 보입니다.

---

## 6. 문제가 생겼을 때

| 상황 | 해결 |
|---|---|
| `npm run version:bump`이 `Git working directory not clean`으로 거부 | `git status`로 확인 → 커밋하거나 정리한 뒤 다시 실행 |
| push가 `rejected` | 원격에 새 커밋이 있음 → `git pull --rebase` → `git push --follow-tags` |
| 빌드가 중간에 실패 | 원인을 고친 뒤 Actions → release → **Run workflow** → 태그(예: `v0.10.2`) 입력해서 다시 빌드. «Use workflow from» 은 **`main`** 그대로 — 맥 서명 · 공증 값(환경 `release`)은 태그 `v*` · 브랜치 `main` 에서만 열린다 |
| 태그를 잘못 만들었다 (push 전) | `git tag -d v0.10.2` 후 `git reset --hard HEAD~1`로 버전 커밋 취소 |
| 태그를 잘못 만들었다 (push 후, 공개 전) | Actions 실행 취소 → `git push origin :refs/tags/v0.10.2` → Releases 초안 삭제 → 버전 커밋은 되돌리는 커밋으로 정리 |
| 이미 공개한 버전에 문제가 있다 | **같은 번호를 다시 쓰지 않습니다.** 고친 뒤 다음 번호(`patch`)로 새로 릴리스 |

---

## 7. 하지 않는 것

- **`apps/desktop/package.json`의 `version`을 손으로 고치지 않습니다.** 항상 `npm run version:bump`을 씁니다(`scripts/bump-version.js`).
- **개발자 PC에서 `npm run release`를 쓰지 않습니다.** 같은 버전 초안에 파일이 섞이고 버전이 어긋날 수 있습니다. 빌드는 `release.yml`이 합니다.
- 공개된 릴리스의 파일을 바꾸거나 태그를 옮기지 않습니다.
