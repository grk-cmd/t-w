#!/usr/bin/env bash
# ci-check-skip.sh OWNER/REPO — release-start.yml ② : main 머리에서 다시 검사(npm run check)를 돌려야 하나
#   종료 0 = 건너뜀 · 그 밖 = 돌린다(조회 실패 · 모름도 돌린다). 표준 출력에 까닭 한 줄.
#   머리에서 거슬러 올라가며 checks.yml «npm run check» job 이 success 인 가장 가까운 커밋 A 를 찾고,
#   A..머리 사이 바뀐 파일을 checks.yml 과 같은 기준(scripts/ci-app-changed.sh)으로 봐 앱 검사가 볼 파일이 없을 때만 건너뛴다.
#   --no-renames: 이름 바꾸기를 «옛 경로 지움 + 새 경로» 둘 다로 봐야 앱 코드를 건너뛰는 폴더로 옮긴 것도 잡힌다.
#   event=push: PR merge-ref 실행은 main 의 그 커밋 검사가 아니라 거른다.
#   저장소 루트(머리 커밋을 받은 곳)에서 부른다. 시험: checks/sim-ci-check-skip.js(gh 를 가짜로 바꿔 돌린다).
set -uo pipefail
REPO=${1:?OWNER/REPO}
# 거슬러 올라가는 수 — 정책이 아닌 구현 값: 커밋마다 API 를 1~2번 부르므로 작게. 넘으면 검사를 돌릴 뿐이다.
MAX=20
RUN=""

# $1 커밋에 «npm run check» 통과 기록이 있나 — 0 있음(RUN 에 주소) · 1 없음(도는 중 · 실패 · 건너뜀) · 2 조회 실패
passed() {
  local rid job
  rid=$(gh api "repos/$REPO/actions/workflows/checks.yml/runs?head_sha=$1&status=success&event=push&per_page=1" \
          -q '.workflow_runs[0].id // empty' 2>/dev/null) || return 2
  [ -n "$rid" ] || return 1
  # 실행이 success 여도 «npm run check» job 이 Skipped(문서만 바뀐 커밋)면 검사를 안 한 것이다 — job 결론까지 본다
  job=$(gh api "repos/$REPO/actions/runs/$rid/jobs" \
          -q '[.jobs[] | select(.name == "npm run check")][0].conclusion // empty' 2>/dev/null) || return 2
  [ "$job" = success ] || return 1
  RUN="https://github.com/$REPO/actions/runs/$rid"
}

HEAD_SHA=$(git rev-parse HEAD 2>/dev/null) || { echo "머리 커밋을 못 읽음 — 검사를 돌린다"; exit 1; }
SHAS=$(git rev-list --first-parent --max-count="$MAX" HEAD 2>/dev/null) || { echo "커밋 목록을 못 읽음 — 검사를 돌린다"; exit 1; }
for C in $SHAS; do
  passed "$C"; rc=$?
  [ "$rc" = 2 ] && { echo "${C::7} 의 checks 조회 실패 — 검사를 돌린다"; exit 1; }
  [ "$rc" = 0 ] || continue
  if [ "$C" = "$HEAD_SHA" ]; then echo "이 커밋(${C::7}) 검사 통과 → 건너뜀: $RUN"; exit 0; fi
  FILES=$(git diff --no-renames --name-only "$C" HEAD 2>/dev/null) || { echo "${C::7}..${HEAD_SHA::7} 바뀐 파일을 못 읽음 — 검사를 돌린다"; exit 1; }
  APP=$(printf '%s\n' "$FILES" | bash scripts/ci-app-changed.sh) || { echo "바뀐 파일 판단 실패 — 검사를 돌린다"; exit 1; }
  if [ "$APP" = false ]; then echo "${C::7} 검사 통과 · 그 뒤는 문서만 → 건너뜀: $RUN"; exit 0; fi
  echo "${C::7} 검사 통과 · 그 뒤 앱 검사가 볼 파일이 바뀜 — 검사를 돌린다"; exit 1
done
echo "최근 ${MAX} 커밋에 «npm run check» 통과 기록이 없다(도는 중 · 실패 · 건너뜀) — 검사를 돌린다"
exit 1
