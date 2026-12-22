#!/usr/bin/env bash
# PostToolUse(Edit|Write|MultiEdit) 훅: src/ 하위 소스 수정 시 대응 테스트 파일이 없으면 stderr로 경고한다.
# 테스트는 소스 옆에 둔다 (예: foo.ts -> foo.test.ts 또는 foo.test.tsx).

input=$(cat)

file=$(printf '%s' "$input" | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
  try{const j=JSON.parse(s);process.stdout.write(String((j.tool_input&&j.tool_input.file_path)||""))}catch(e){}
})')

[ -z "$file" ] && exit 0

# 경로 구분자 통일 후 프로젝트 루트 기준 상대 경로로 변환
file=${file//\\//}
root=${CLAUDE_PROJECT_DIR:-$PWD}
root=${root//\\//}
rel=${file#"$root"/}
# 드라이브 표기(C:/ vs /c/)가 달라 루트 제거에 실패하면 첫 /src/ 이후로 대체
if [ "$rel" = "$file" ] && [[ "$file" == */src/* ]]; then
  rel="src/${file#*/src/}"
fi

# src/ 하위 .ts/.tsx 소스만 대상 (테스트, 타입 정의, 테스트 셋업, 진입점 제외)
case "$rel" in
  src/*.ts|src/*.tsx) ;;
  *) exit 0 ;;
esac
case "$rel" in
  *.test.ts|*.test.tsx|*.d.ts|src/types/*|src/test/*|src/main.tsx) exit 0 ;;
esac

base=${file%.*}
if [ -f "$base.test.ts" ] || [ -f "$base.test.tsx" ]; then
  exit 0
fi

echo "TDD 경고: ${rel}에 대응하는 테스트 파일(${rel%.*}.test.ts 또는 .test.tsx)이 없습니다. 동작 로직이 있다면 RED(실패 테스트)부터 작성하세요. 순수 UI/타입 변경이면 무시해도 됩니다." >&2
exit 2
