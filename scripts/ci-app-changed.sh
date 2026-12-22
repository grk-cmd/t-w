#!/usr/bin/env bash
# ci-app-changed.sh — 바뀐 파일 목록(표준 입력 · 한 줄에 하나) → 앱 검사(«npm run check»)가 볼 파일이 있으면 true, 없으면 false
#   checks.yml «바뀐 폴더» 와 release-start.yml ② 가 같은 기준을 쓰도록 판단을 여기 한 곳에 둔다(시험: checks/sim-ci-app-changed.js).
#   저장소 루트에서 부른다 — 검사 코드(checks/*.js · *.py)에 이름이 나오는 문서인지 보려고 checks/ 를 읽는다.
#   이유 한 줄(«앱 검사가 볼 파일: …»)은 표준 에러로, true/false 만 표준 출력으로.
set -uo pipefail
while IFS= read -r f; do
  [ -z "$f" ] && continue
  # 워크플로 · 저장소 설정이 바뀌면 전부(checks.yml 은 이때 다른 job 도 모두 돌린다)
  case "$f" in .github/*) echo "앱 검사가 볼 파일: $f" >&2; echo true; exit 0 ;; esac
  # 건너뛰어도 되는 파일 — apps/admin/ · apps/web/ (run.js 가 스테이징에서 뺀다) · 문서(.md) 중 검사가 읽지 않는 것.
  #   검사가 읽는 문서: checks/ 안(CHECKS.md) · docs/design-system/ · 검사 코드에 따옴표로 이름이 나오는 것(예: 'docs/ERROR_CODES.md')
  case "$f" in apps/admin/*|apps/web/*) continue ;; esac
  if [[ $f == *.md && $f != checks/* && $f != docs/design-system/* ]]; then
    b=$(basename "$f")
    if ! grep -qsF -e "'$f'" -e "\"$f\"" -e "'$b'" -e "\"$b\"" checks/*.js checks/*.py; then continue; fi
  fi
  echo "앱 검사가 볼 파일: $f" >&2; echo true; exit 0
done
echo false
