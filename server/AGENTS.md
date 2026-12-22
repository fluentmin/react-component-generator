# server/

## Module Context

Bun 런타임의 AI API 프록시. 브라우저가 `/api/*`로 호출하고(Vite proxy), 서버가 Anthropic/Google에 요청해 코드를 정규화해 돌려준다.

## Tech Stack & Constraints

- 런타임은 Bun (`Bun.serve`, `process.env`). Node 전용 API에 의존하지 않는다.
- 외부 HTTP는 SDK 없이 `fetch`만 사용한다 (`server/index.ts:69,101`). 의존성을 추가하지 않는다.
- Google 모델 우선순위는 `GOOGLE_MODELS` 배열 순서 (`server/index.ts:5`).

## Implementation Patterns

- 순수 함수는 `generator.ts`/`fallback.ts`에 두고 같은 이름의 `.test.ts`를 옆에 둔다.
- 새 엔드포인트는 `fetch` 핸들러에서 `CORS_HEADERS`를 모든 응답(에러 포함)에 붙인다 (`server/index.ts:155,172,190`).
- 요청 검증은 `server/request.ts`의 `validateGenerateRequest`가 담당한다. 두 엔드포인트가 함께 쓰며, 순서는 형식 → provider → API 키 → prompt다. `MAX_PROMPT_LENGTH`(500)는 `src/utils/validatePrompt.ts`와 같은 값이므로 함께 바꾼다.

## Testing Strategy

- 단일 파일: `bun run test server/fallback.test.ts`
- 테스트 대상은 순수 모듈뿐이다. `index.ts`의 HTTP 핸들러와 provider 호출은 테스트가 없으므로(경계: `server/index.ts` 대 `generator.ts`/`fallback.ts`) 수정 후 `bun run dev`로 `/api/config`와 `/api/generate`를 직접 호출해 확인한다.

## Local Golden Rules

- 화면은 `POST /api/generate/stream`(SSE)을 쓴다. 이벤트는 `delta`/`done`/`error` 세 가지이고, `done.code`만 `stripCodeFences`+`ensureRenderCall`로 정규화된다. `/api/generate`(비스트리밍)는 남아 있다. 응답 규약을 바꾸면 `src/utils/generateStream.ts`와 양쪽 테스트를 함께 바꾼다.
- 모델 폴백(`openGoogleStream`)은 스트림을 열기 전 단계(HTTP 상태)에만 적용된다. 첫 토큰이 나간 뒤 실패는 `error` 이벤트로만 전달된다. 스트리밍은 Anthropic도 `max_tokens` 잘림을 에러로 처리한다(비스트리밍 `callAnthropic`은 아직 없음).
- 에러 응답은 `toErrorPayload`를 거친다. 메시지의 `key=` 쿼리 값은 `***`로 가려지고 `SyntaxError`는 일반 안내로 바뀐다. Google 키가 URL에 있으므로 이 함수를 우회해 `err.message`/`err`를 응답·로그에 직접 쓰지 않는다.
- SSE 해석(`splitSseEvents`, `extract*Delta`, `iterateDeltas`)은 `server/stream.ts`에 두고 `stream.test.ts`로 검증한다.
- `withModelFallback`은 모든 실패(인증 오류 포함)에 다음 모델로 넘어가고 마지막 에러만 던진다 (`server/fallback.ts:11-18`). 4xx 즉시 중단이 필요하면 호출부가 아닌 이 함수의 계약과 테스트(`server/fallback.test.ts`)를 함께 바꾼다.
- `MAX_TOKENS` 에러 메시지는 사용자에게 그대로 표시된다 (`server/index.ts:124`, `toErrorPayload`의 500 경로). 한국어 안내 문구를 유지한다.
- `ensureRenderCall`은 `render(` 존재 여부만 정규식으로 본다 (`server/generator.ts:12`). 정규식을 바꾸면 `generator.test.ts`의 4개 케이스를 먼저 확인한다.
