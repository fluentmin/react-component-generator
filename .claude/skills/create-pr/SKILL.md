---
name: create-pr
description: 현재 브랜치의 커밋을 분석해 PR 템플릿에 맞는 본문을 작성하고 GitHub Pull Request를 생성한다. "PR 만들어줘", "PR 올려줘", "풀리퀘 생성", "pull request 열어줘", "create a PR" 같은 요청이나, 작업을 마치고 리뷰를 받으려는 맥락이면 명시적으로 PR이라고 말하지 않아도 반드시 이 스킬을 사용한다. 커밋 자체(commit 스킬), 기존 PR의 리뷰 코멘트 처리(autofix)에는 쓰지 않는다.
context: fork
allowed-tools: Read Glob Grep Bash
---

# create-pr

현재 브랜치의 변경을 읽고, 선택한 언어의 템플릿으로 본문을 채워 GitHub PR을 만든다. 서브에이전트(`context: fork`)에서 실행되므로 사용자에게 되묻지 못한다. 판단이 필요한 지점은 아래의 기본 동작을 따르고, 결과와 함께 무엇을 골랐는지 보고한다.

## 프로젝트 설정

```
PR_TEMPLATE_LANG: ko
```

이 프로젝트는 **ko**(한국어) 템플릿을 쓴다. 인자로 `en`, `ko`(또는 `lang=en`)가 오면 그 값이 설정보다 우선한다. `kr`이 오면 `ko`로 취급한다. 다른 언어를 쓰려면 위 값만 바꾼다.

## 절차

### 1. 사전 점검

```bash
git rev-parse --is-inside-work-tree
git branch --show-current
git status --short
gh auth status
gh repo view --json defaultBranchRef -q .defaultBranchRef.name
```

- 현재 브랜치가 기본 브랜치면 PR을 만들 수 없다. 이유를 보고하고 중단한다. 브랜치를 임의로 만들지 않는다.
- 커밋되지 않은 변경이 있으면 PR에 포함되지 않는다는 점을 최종 보고에 적는다. 이 스킬은 커밋하지 않는다(`commit` 스킬의 역할).
- `gh`가 로그인되어 있지 않거나 원격이 없으면 이유를 보고하고 중단한다.
- 이미 열린 PR이 있는지 확인한다: `gh pr view --json url,state 2>/dev/null`. 있으면 URL만 보고하고 중단한다. 본문을 덮어쓰면 사람이 다듬은 내용이 사라진다.

### 2. 변경 분석

```bash
git fetch origin <base> --quiet
git log origin/<base>..HEAD --format='%h %s%n%b'
git diff origin/<base>...HEAD --stat
git diff origin/<base>...HEAD
```

- 커밋이 0개면 "PR로 보낼 변경이 없습니다"라고 보고하고 중단한다.
- diff가 크면 `--stat`으로 구조를 잡고 핵심 파일만 읽는다.
- 무엇을 바꿨는지는 diff에서, 왜 바꿨는지는 커밋 메시지와 본문에서 가져온다. 이유를 추측해서 쓰지 않는다. 알 수 없으면 비워 두지 말고 "Not specified"처럼 명시한다.
- 테스트/린트/빌드 명령은 `AGENTS.md`나 `package.json`에서 찾고, Test plan에는 실제로 실행해 결과를 확인한 것만 체크 표시한다. 실행하지 않은 것은 체크하지 않는다.

### 3. 템플릿 선택

언어별로 파일이 나뉘어 있다. 필요한 파일 하나만 읽어 컨텍스트를 아낀다.

- 영어: `references/pr-template.en.md`
- 한국어: `references/pr-template.ko.md`

1. 사용할 언어 코드를 정한다(인자 > 프로젝트 설정, `kr`은 `ko`로 변환).
2. `.claude/skills/create-pr/references/pr-template.<lang>.md` 하나만 `Read`한다. 다른 언어 파일은 읽지 않는다.
3. 파일이 없으면 `Glob`으로 `references/pr-template.*.md`를 조회해 사용 가능한 언어 코드를 보고하고 중단한다.

### 4. 제목과 본문 작성

- 제목은 템플릿 언어로, 70자 이내, 변경의 효과가 드러나게 쓴다. 커밋이 하나면 그 요약을 다듬어 쓰고, 여러 개면 전체를 아우르는 문장으로 쓴다. 저장소 커밋이 `feat:`, `fix:` 같은 접두어를 쓰면 같은 규칙을 따른다.
- 템플릿의 섹션 제목과 순서를 그대로 유지하고 각 섹션을 채운다. 해당 사항이 없는 섹션도 지우지 않고 `N/A`로 둔다. 리뷰어가 항상 같은 위치에서 같은 정보를 찾을 수 있어야 한다.
- 본문 끝에는 세션 안내가 지정한 PR attribution 줄이 있으면 그대로 붙인다.
- 비밀 정보, 토큰, 개인 정보를 본문에 넣지 않는다.

### 5. 푸시와 PR 생성

```bash
git push -u origin HEAD
gh pr create --base <base> --title "<제목>" --body-file <임시 본문 파일>
```

- 본문은 임시 파일에 써서 `--body-file`로 전달한다. 따옴표와 줄바꿈이 깨지지 않는다.
- 인자에 `draft`가 있으면 `--draft`를 붙인다.
- 푸시가 거절되면 `--force`로 해결하지 말고 이유를 보고하고 중단한다.
- PR을 merge하지 않는다.

### 6. 보고

사용자에게 다음만 간단히 돌려준다.
- PR URL, base 브랜치, 사용한 템플릿 언어
- 포함된 커밋 수
- 점검 중 건너뛰었거나 주의할 점(미커밋 변경, 실행하지 못한 테스트 등)
