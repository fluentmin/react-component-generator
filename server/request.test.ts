import { describe, it, expect } from 'vitest';
import { validateGenerateRequest, toErrorPayload, MAX_PROMPT_LENGTH } from './request';

const noEnv = { anthropic: undefined, google: undefined };

describe('validateGenerateRequest', () => {
  it('유효한 요청이면 해석된 값을 돌려준다', () => {
    const result = validateGenerateRequest({ prompt: '버튼', apiKey: 'k', provider: 'google' }, noEnv);
    expect(result).toEqual({ ok: true, prompt: '버튼', provider: 'google', apiKey: 'k' });
  });

  it('provider를 생략하면 anthropic으로 본다', () => {
    const result = validateGenerateRequest({ prompt: '버튼', apiKey: 'k' }, noEnv);
    expect(result).toMatchObject({ ok: true, provider: 'anthropic' });
  });

  it('apiKey가 없으면 서버 환경변수 키를 쓴다', () => {
    const result = validateGenerateRequest(
      { prompt: '버튼', provider: 'google' },
      { anthropic: undefined, google: 'env-key' },
    );
    expect(result).toMatchObject({ ok: true, apiKey: 'env-key' });
  });

  it('직접 입력한 키가 환경변수 키보다 우선한다', () => {
    const result = validateGenerateRequest(
      { prompt: '버튼', apiKey: 'mine', provider: 'google' },
      { anthropic: undefined, google: 'env-key' },
    );
    expect(result).toMatchObject({ ok: true, apiKey: 'mine' });
  });

  it('알 수 없는 provider는 400이다', () => {
    const result = validateGenerateRequest({ prompt: '버튼', apiKey: 'k', provider: 'foo' }, noEnv);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('키가 어디에도 없으면 400이고 해당 환경변수 이름을 안내한다', () => {
    const result = validateGenerateRequest({ prompt: '버튼', provider: 'google' }, noEnv);
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(result.ok === false && result.error).toContain('GOOGLE_API_KEY');
  });

  it('키 검사가 prompt 검사보다 먼저다', () => {
    const result = validateGenerateRequest({ provider: 'anthropic' }, noEnv);
    expect(result.ok === false && result.error).toContain('ANTHROPIC_API_KEY');
  });

  it('prompt가 없으면 400이다', () => {
    const result = validateGenerateRequest({ apiKey: 'k' }, noEnv);
    expect(result).toEqual({ ok: false, status: 400, error: 'Prompt is required' });
  });

  it('prompt가 문자열이 아니면 400이다', () => {
    const result = validateGenerateRequest({ prompt: { a: 1 }, apiKey: 'k' }, noEnv);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('공백뿐인 prompt는 400이다', () => {
    const result = validateGenerateRequest({ prompt: '   ', apiKey: 'k' }, noEnv);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('최대 길이를 넘는 prompt는 400이다', () => {
    const result = validateGenerateRequest({ prompt: 'a'.repeat(MAX_PROMPT_LENGTH + 1), apiKey: 'k' }, noEnv);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('최대 길이 이내의 prompt는 통과한다', () => {
    const result = validateGenerateRequest({ prompt: '가'.repeat(MAX_PROMPT_LENGTH), apiKey: 'k' }, noEnv);
    expect(result.ok).toBe(true);
  });

  it('apiKey가 문자열이 아니면 400이다', () => {
    const result = validateGenerateRequest({ prompt: '버튼', apiKey: { a: 1 } }, noEnv);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('공백뿐인 apiKey는 없는 것으로 보고 환경변수 키를 쓴다', () => {
    const result = validateGenerateRequest(
      { prompt: '버튼', apiKey: '   ', provider: 'google' },
      { anthropic: undefined, google: 'env-key' },
    );
    expect(result).toMatchObject({ ok: true, apiKey: 'env-key' });
  });

  it('공백뿐인 apiKey에 환경변수 키도 없으면 400이다', () => {
    const result = validateGenerateRequest({ prompt: '버튼', apiKey: '  ', provider: 'google' }, noEnv);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('prompt 길이는 코드 포인트 기준이라 이모지 500자는 통과하고 501자는 거부한다', () => {
    expect(validateGenerateRequest({ prompt: '😀'.repeat(MAX_PROMPT_LENGTH), apiKey: 'k' }, noEnv).ok).toBe(true);
    expect(validateGenerateRequest({ prompt: '😀'.repeat(MAX_PROMPT_LENGTH + 1), apiKey: 'k' }, noEnv).ok).toBe(false);
  });

  it('반환하는 prompt는 앞뒤 공백이 제거된다', () => {
    const result = validateGenerateRequest({ prompt: '  버튼  ', apiKey: 'k' }, noEnv);
    expect(result).toMatchObject({ ok: true, prompt: '버튼' });
  });

  it('본문이 객체가 아니면 400이다', () => {
    expect(validateGenerateRequest(null, noEnv)).toMatchObject({ ok: false, status: 400 });
    expect(validateGenerateRequest('x', noEnv)).toMatchObject({ ok: false, status: 400 });
  });
});

describe('toErrorPayload', () => {
  it('메시지에 503이 있으면 과부하 안내와 503을 돌려준다', () => {
    expect(toErrorPayload(new Error('Gemini API error: 503'))).toEqual({
      error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
      status: 503,
    });
  });

  it('메시지에 429가 있으면 요청 과다 안내와 429를 돌려준다', () => {
    expect(toErrorPayload(new Error('Claude API error: 429'))).toEqual({
      error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
      status: 429,
    });
  });

  it('그 밖의 에러는 메시지를 그대로 담아 500으로 돌려준다', () => {
    expect(toErrorPayload(new Error('Gemini API error: 400'))).toEqual({
      error: 'Gemini API error: 400',
      status: 500,
    });
  });

  it('메시지에 섞인 key= 쿼리 값을 가린다', () => {
    const { error } = toErrorPayload(
      new Error('fetch failed: https://x.test/v1:stream?alt=sse&key=AIzaSECRET123&z=1'),
    );
    expect(error).not.toContain('AIzaSECRET123');
    expect(error).toContain('key=***');
  });

  it('대소문자, URL 인코딩, 여러 개의 key= 값도 가린다', () => {
    const { error } = toErrorPayload(
      new Error('a?KEY=AAA111 b%26key=BBB222 c&apiKey=CCC333'),
    );
    for (const secret of ['AAA111', 'BBB222', 'CCC333']) expect(error).not.toContain(secret);
  });

  it('JSON 형태의 "key": "값"도 가린다', () => {
    const { error } = toErrorPayload(new Error('upstream said {"key": "AIzaSECRET", "x": 1}'));
    expect(error).not.toContain('AIzaSECRET');
  });

  it('JSON 파싱 오류는 원문 대신 일반 안내를 돌려준다', () => {
    const { error, status } = toErrorPayload(new SyntaxError('Unexpected token < in JSON at position 0'));
    expect(error).toBe('응답을 해석하지 못했습니다. 잠시 후 다시 시도해주세요.');
    expect(status).toBe(500);
  });

  it('Error가 아닌 값은 Unknown error로 처리한다', () => {
    expect(toErrorPayload('boom')).toEqual({ error: 'Unknown error', status: 500 });
  });
});
