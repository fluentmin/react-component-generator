// 요청 검증과 에러 매핑을 담은 순수 모듈. Bun.serve가 없어 단위 테스트가 가능하다.

// 클라이언트의 src/utils/validatePrompt.ts와 같은 값이다. 한쪽을 바꾸면 다른 쪽도 바꾼다.
export const MAX_PROMPT_LENGTH = 500;
export const PROVIDERS = ['anthropic', 'google'] as const;
export type Provider = (typeof PROVIDERS)[number];

const ENV_KEY_NAMES: Record<Provider, string> = {
  anthropic: 'ANTHROPIC_API_KEY',
  google: 'GOOGLE_API_KEY',
};

export type ValidatedRequest =
  | { ok: true; prompt: string; provider: Provider; apiKey: string }
  | { ok: false; status: number; error: string };

const bad = (error: string): ValidatedRequest => ({ ok: false, status: 400, error });

/** 입력 검증 순서: 형식 → provider → API 키 → prompt (키 확인이 prompt 확인보다 먼저다). */
export function validateGenerateRequest(
  body: unknown,
  envKeys: Record<Provider, string | undefined>,
): ValidatedRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return bad('요청 본문이 올바른 JSON 객체가 아닙니다.');
  }
  const { prompt, apiKey, provider = 'anthropic' } = body as Record<string, unknown>;

  if (!PROVIDERS.includes(provider as Provider)) {
    return bad(`지원하지 않는 provider입니다. (${PROVIDERS.join(', ')})`);
  }
  if (apiKey !== undefined && typeof apiKey !== 'string') {
    return bad('apiKey는 문자열이어야 합니다.');
  }

  const resolvedProvider = provider as Provider;
  const resolvedKey = (typeof apiKey === 'string' ? apiKey.trim() : '') || envKeys[resolvedProvider];
  if (!resolvedKey) {
    return bad(
      `API key is required. Set ${ENV_KEY_NAMES[resolvedProvider]} in .env or enter it manually.`,
    );
  }

  if (typeof prompt !== 'string' || !prompt.trim()) {
    return bad('Prompt is required');
  }
  if (Array.from(prompt.trim()).length > MAX_PROMPT_LENGTH) {
    return bad(`프롬프트는 ${MAX_PROMPT_LENGTH}자까지 입력할 수 있습니다.`);
  }

  return { ok: true, prompt: prompt.trim(), provider: resolvedProvider, apiKey: resolvedKey };
}

/** 메시지에 섞인 `key=값`(쿼리, apiKey= 포함)과 JSON의 "key": "값"을 가린다. */
function maskSecrets(message: string): string {
  return message
    .replace(/(key=)[^&\s"']+/gi, '$1***')
    .replace(/("(?:api)?key"\s*:\s*")[^"]*(")/gi, '$1***$2');
}

/**
 * 에러를 클라이언트에 보낼 { error, status }로 바꾼다.
 * 503/429는 메시지에 상태 코드가 포함되는지로 판정한다 (provider 호출부가 코드를 메시지에 넣는다).
 * Google 키는 URL 쿼리(key=)로 전달되므로, 메시지에 섞여 나가지 않게 가린다.
 */
export function toErrorPayload(err: unknown): { error: string; status: number } {
  if (err instanceof SyntaxError) {
    return { error: '응답을 해석하지 못했습니다. 잠시 후 다시 시도해주세요.', status: 500 };
  }

  const message = err instanceof Error ? err.message : 'Unknown error';

  if (message.includes('503')) {
    return { error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.', status: 503 };
  }
  if (message.includes('429')) {
    return { error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.', status: 429 };
  }
  return { error: maskSecrets(message), status: 500 };
}
