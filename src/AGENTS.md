# src/

## Module Context

React 19 SPA. 프롬프트 입력, provider/API 키 설정, 생성 결과의 미리보기와 코드 보기를 제공한다. 서버와는 `/api/config`, `/api/generate/stream`(SSE)으로 통신한다.

## Tech Stack & Constraints

- 스타일은 일반 CSS (`App.css`, `index.css`). CSS 프레임워크 없음. 색, 베벨, 그림자는 `App.css` 상단 `:root` 토큰으로만 정의한다. 컴포넌트 CSS에 색상 hex를 새로 흩뿌리지 않는다.
- 폰트는 `galmuri` 패키지의 woff2 3개만 `index.css`에서 `@font-face`로 선언한다. `galmuri.css` 전체를 import하지 않는다 (번들에 TTF 수십 MB 포함됨).
- 창 모양 UI는 `components/Window.tsx`를 재사용한다. 제목줄 버튼은 장식(`aria-hidden`)이므로 동작을 붙이지 않는다.

## Implementation Patterns

- 서버 호출과 상태는 `hooks/useComponentGenerator.ts`에 모은다. 컴포넌트에서 직접 `/api/generate`를 fetch하지 않는다. (`App.tsx`의 `/api/config` 조회만 예외.)
- fetch는 상대 경로(`/api/...`)만 쓴다. Vite proxy 의존 (`vite.config.ts:8-14`).
- Provider 목록은 `App.tsx`의 `PROVIDER_CONFIG`가 단일 출처다.

- 새로고침 후에도 유지할 상태는 `hooks/usePersistentState.ts`로 선언하고, 키는 `utils/persistence.ts`의 `STORAGE_KEYS`(`rcg:` 접두어)에만 추가한다. 저장값은 `decode*` 함수로 검증한 뒤 쓴다. localStorage 값은 손상될 수 있고, `Date`는 JSON이 문자열로 바꾸기 때문이다 (`persistence.ts` 의 `encodeComponents`/`decodeComponents`). `codec`은 모듈 상수로 넘긴다.

## Testing Strategy

- 단일 파일: `bun run test src/components/PromptInput.test.tsx`
- 테스트는 접근성 이름으로 요소를 찾는다 (`PromptInput.test.tsx:9,18,27`의 `'컴포넌트 생성'`, `'생성 중...'`). 이 버튼 문구를 바꾸면 테스트도 함께 바꾼다.
- 테스트 경계: `PromptInput`만 테스트가 있다. `App.tsx`, `ComponentCard`, `LivePreview`, 훅은 테스트가 없으므로 수정 후 `bun run dev`로 화면에서 확인한다. vitest는 `css: false`라 스타일 변경은 테스트로 검증되지 않는다 (`vite.config.ts:19`).

## Local Golden Rules

- 생성 중 코드는 훅의 `pending`(첫 토큰부터 존재, 완료·실패 시 null)으로 노출된다. `pending.id`는 완료 후 컴포넌트 id와 같고, `App.tsx`는 `[pending, ...components]`를 같은 key로 그려 카드가 재마운트되지 않게 한다. `ComponentCard`는 `streaming`이 켜지면 코드 탭으로, 꺼지면 미리보기 탭으로 전환한다. 이 id 공유를 깨면 탭 전환이 사라진다. 생성은 훅의 `stop()`으로 중단할 수 있고(카드·로딩 카드의 "중지" 버튼, 언마운트, 새 생성 시작), `clearAll()`도 진행 중 생성을 함께 취소한다. 취소는 에러로 표시하지 않고 받은 코드는 버린다. 새 상태를 추가할 때 이 취소 경로에서 정리되는지 확인한다.
- API 키는 provider별로 `rcg:apiKeys`에 평문 저장된다 (`App.tsx`). 기본은 sessionStorage(탭을 닫으면 삭제)이고, "API 키 기억하기"를 켠 경우에만 localStorage에 저장한다. 이 기본값을 localStorage로 되돌리지 않는다. 키를 로그, 서버 응답, 에러 메시지에 노출하지 않는다. 같은 출처의 스크립트가 읽을 수 있으므로 사용자 입력 HTML을 렌더하는 코드를 추가하지 않는다.
- Web Storage 접근은 `utils/storage.ts`의 `readJson`/`writeJson`/`removeJson`만 쓴다. 차단·용량 초과 예외를 여기서 삼킨다.
- 생성 코드 실행은 `LivePreview.tsx`의 react-live `noInline`에 의존한다. `noInline`을 끄면 서버가 주입하는 `render(...)` 호출 방식이 깨진다 (`server/generator.ts:12-14`).
- 로딩 중 버튼 라벨은 `생성 중...`이고 `PromptInput`과 테스트가 이 문구에 묶여 있다. `ComponentCard`의 재생성 버튼은 `disabled`로 로딩을 표시한다.
- 새 상시 애니메이션을 추가하면 `App.css` 하단 `prefers-reduced-motion` 블록에 비활성화 규칙을 함께 추가한다.
- 모바일 하단은 고정 작업 표시줄이 가린다. `.app`의 하단 padding(`84px`)을 줄이지 않는다.
