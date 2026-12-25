#!/usr/bin/env bash
# 그 커밋의 '전체 검사'를 기다렸다가, 통과하면 같은 커밋을 main에 올리고 배포를 본다. 쓰는 법: scripts/ship.sh [커밋]
# 끝날 때까지 세션 브랜치에 코드를 더 올리지 않는다(돌던 검사가 취소된다). 다른 워크플로의 결과를 섞어 보지 않는다.
set -uo pipefail
cd "$(dirname "$0")/.."
SHA=$(git rev-parse "${1:-HEAD}")
API=repos/kmyc2020/nogada-game/actions
last() { gh api "$API/workflows/$1/runs?head_sha=$SHA&per_page=1$2" -q '.workflow_runs[0] | [.id, .status, .conclusion] | @tsv'; }
wait_for() {
  for _ in $(seq 160); do
    RUN=$(last "$1" "$2")
    [[ $RUN == *completed* ]] && break
    sleep 20
  done
  echo "$1: $RUN"
  [[ $RUN == *success ]]
}
if ! wait_for verify.yml ''; then
  for job in $(gh api "$API/runs/${RUN%%$'\t'*}/jobs?per_page=50" -q '.jobs[] | select(.conclusion == "failure") | .id'); do
    gh api "$API/jobs/$job/logs" | cut -c30-230 | grep -E '✘|×|Error:|##\[error\]|^실패' | head -15
  done
  exit 1
fi
git push origin "$SHA:main" 2>&1 | tail -1
sleep 20
wait_for deploy.yml '&branch=main'
