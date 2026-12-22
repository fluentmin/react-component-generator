#!/usr/bin/env bash
# PreToolUse(Bash) 훅: git commit 직전에 전체 테스트를 실행하고, 실패하면 exit 2로 차단한다.

input=$(cat)

# git commit 명령이 아니면 통과
if ! printf '%s' "$input" | grep -qE 'git[[:space:]]+commit'; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

output=$(bun run test 2>&1)
status=$?

if [ $status -ne 0 ]; then
  {
    echo "커밋 차단: 테스트가 실패했습니다. 모든 테스트를 통과시킨 뒤 다시 커밋하세요."
    echo "-----"
    printf '%s\n' "$output" | tail -40
  } >&2
  exit 2
fi

exit 0
