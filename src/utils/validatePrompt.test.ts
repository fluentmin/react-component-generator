import { describe, it, expect } from 'vitest';
import { MAX_PROMPT_LENGTH, validatePrompt } from './validatePrompt';

describe('validatePrompt', () => {
  it('최대 길이는 500자다', () => {
    expect(MAX_PROMPT_LENGTH).toBe(500);
  });

  it('정확히 500자면 유효하다', () => {
    const result = validatePrompt('가'.repeat(500));
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
    expect(result.error).toBeUndefined();
  });

  it('501자면 유효하지 않고 초과 안내 에러를 돌려준다', () => {
    const result = validatePrompt('가'.repeat(501));
    expect(result.valid).toBe(false);
    expect(result.length).toBe(501);
    expect(result.error).toBe('프롬프트는 500자까지 입력할 수 있습니다.');
  });

  it('앞뒤 공백은 길이에 포함하지 않는다', () => {
    const result = validatePrompt(`  ${'a'.repeat(500)}  `);
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
  });

  it('이모지 같은 서로게이트 쌍도 한 글자로 센다', () => {
    const result = validatePrompt('😀'.repeat(500));
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
  });
});
