# AGENTS.md

## Operational Commands

- 패키지 매니저는 `bun` 고정. npm/yarn/pnpm 사용 금지 (`bun.lock` 사용 중).
- 개발 서버 (API + Vite 동시): `bun run dev`
- 테스트: `bun run test` (vitest run, `src/**`와 `server/**` 테스트 모두 포함: `vite.config.ts` test.include)
- 린트: `bun run lint`
- 타입체크 + 빌드: `bun run build` (`tsc -b && vite build`). 완료 전 lint, test, build를 모두 통과시킨다.
- 빌드 산출물 `dist/`는 커밋하지 않는다.

## Project Context

프롬프트를 받아 AI가 React 컴포넌트 코드를 생성하고 react-live로 미리보기하는 도구.
Stack: React 19, TypeScript, Vite, Bun(API 서버), react-live, Vitest.

## Golden Rules

Immutable:
- API 키 값을 클라이언트 응답, 로그, 커밋에 노출하지 않는다. `/api/config`는 boolean만 반환한다 (`server/index.ts:148-156`). 키는 `.env`(gitignore됨, `.gitignore:32`)에만 둔다.
- API 포트 `3002`는 `server/index.ts:139`와 `vite.config.ts:11`(proxy target)에 중복 정의되어 있다. 바꾸면 두 곳을 함께 바꾼다.

Do:
- 테스트가 필요한 서버 로직은 부수효과 없는 모듈(`server/generator.ts`, `server/fallback.ts`, `server/stream.ts`, `server/request.ts`)에 두고 테스트를 함께 추가한다. `server/index.ts`는 import 시 `Bun.serve`가 실행되어 단위 테스트가 불가능하다 (`server/index.ts:138`, `server/generator.ts:1-2`).
- 서버 에러 매핑은 메시지 문자열에 `503`/`429`가 포함되는지로 판정한다 (`server/request.ts`의 `toErrorPayload`). 새 provider 호출부의 에러 메시지에는 HTTP 상태 코드를 포함시킨다 (`server/index.ts:85,112`).
- Provider를 추가할 때는 `src/types/index.ts`의 `Provider`, `server/request.ts`의 `PROVIDERS`, `server/index.ts`의 `ENV_KEYS`, `src/App.tsx`의 `PROVIDER_CONFIG`를 모두 갱신한다. 타입이 두 곳에 따로 선언되어 있어 컴파일러가 불일치를 잡아주지 않는다.
- Provider 호출부는 비대칭이다. Google은 모델 폴백(`withModelFallback`)과 `MAX_TOKENS` 잘림 검사가 있고(`server/index.ts:123,135`), Anthropic은 둘 다 없다(`server/index.ts:68-96`). 한쪽 수정 시 다른 쪽 필요 여부를 함께 판단한다.
- 코드 생성·수정 작업을 마치면 사용자에게 완료를 보고하기 전에 `evaluator` 서브 에이전트(`.claude/agents/evaluator.md`)를 호출한다. 변경 파일 목록과 작업 의도를 함께 넘기고, 결함 판정을 받으면 수정 후 다시 평가받는다. 문서·설정만 바꾼 경우는 생략할 수 있다.

Don't:
- 시스템 프롬프트의 생성 규칙을 임의로 바꾸지 않는다. react-live `noInline` 제약(import 불가, `render(<X />)` 호출 필수, TypeScript 문법 불가)에 묶여 있다 (`server/index.ts:11-12,20`, `server/generator.ts:12-14`).
- `ensureRenderCall`/`stripCodeFences`를 프롬프트 규칙이 있다는 이유로 제거하지 않는다. 모델이 규칙을 어길 때를 위한 이중 방어다 (`server/index.ts:12,16` 규칙 + `server/generator.ts` 후처리).
- Google API 키는 URL 쿼리로 전달된다 (`server/index.ts:99`). 이 URL이나 에러 객체를 로그에 출력하지 않는다.
- 민감 파일(`.env`, `.env.*`, `*credential*`, `*secret*`, `*.pem`, `*.key`, `~/.ssh`, `~/.aws` 등)을 읽거나 수정하지 않는다. 셸(`cat`, `type`, `grep`, `source`, `printenv`)로 우회하는 것도 금지다. `.claude/settings.json`의 `permissions.deny`가 이를 강제하며, 규칙을 완화하거나 삭제하지 않는다. 키 설정이 필요하면 사용자에게 `.env` 직접 편집을 안내한다.

## Standards

- 사용자 노출 문구는 한국어. 코드 식별자는 영어.
- 커밋: `<feat|fix|refactor|chore>: 한국어 요약` (`.claude/skills/commit` 참고).
- 규칙과 코드가 어긋난 것을 발견하면 이 파일의 갱신을 제안한다.

## Context Map

- **[서버 코드 수정 (Bun API)](./server/AGENTS.md)** — AI provider 호출, 응답 정규화, 폴백 작업 시.
- **[프론트엔드/테마 수정 (React UI)](./src/AGENTS.md)** — 컴포넌트, 스타일, 테스트 작업 시.
