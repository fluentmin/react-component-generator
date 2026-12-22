import { describe, it, expect } from 'vitest';
import {
  MAX_HISTORY,
  MAX_STORED_COMPONENTS,
  addToHistory,
  decodeApiKeys,
  decodeComponents,
  decodeHistory,
  decodeProvider,
  encodeComponents,
} from './persistence';
import type { GeneratedComponent } from '../types';

const make = (id: string, createdAt = new Date('2026-01-02T03:04:05.000Z')): GeneratedComponent => ({
  id,
  prompt: `prompt-${id}`,
  code: `code-${id}`,
  createdAt,
});

describe('addToHistory', () => {
  it('새 프롬프트를 맨 앞에 추가한다', () => {
    expect(addToHistory(['a'], 'b')).toEqual(['b', 'a']);
  });

  it('이미 있는 프롬프트는 중복 없이 맨 앞으로 옮긴다', () => {
    expect(addToHistory(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
  });

  it('최대 개수를 넘으면 오래된 것부터 버린다', () => {
    const full = Array.from({ length: MAX_HISTORY }, (_, i) => `p${i}`);
    const next = addToHistory(full, 'new');
    expect(next).toHaveLength(MAX_HISTORY);
    expect(next[0]).toBe('new');
    expect(next).not.toContain(`p${MAX_HISTORY - 1}`);
  });

  it('최대 개수는 20개다', () => {
    expect(MAX_HISTORY).toBe(20);
  });
});

describe('decodeProvider', () => {
  it('유효한 provider만 받아들인다', () => {
    expect(decodeProvider('google')).toBe('google');
    expect(decodeProvider('anthropic')).toBe('anthropic');
    expect(decodeProvider('openai')).toBeUndefined();
    expect(decodeProvider(1)).toBeUndefined();
  });
});

describe('decodeApiKeys', () => {
  it('provider별 키를 읽고 빠진 provider는 빈 문자열로 채운다', () => {
    expect(decodeApiKeys({ google: 'AIza-1' })).toEqual({ anthropic: '', google: 'AIza-1' });
  });

  it('문자열이 아닌 값은 빈 문자열로 바꾼다', () => {
    expect(decodeApiKeys({ anthropic: 5, google: 'g' })).toEqual({ anthropic: '', google: 'g' });
  });

  it('객체가 아니면 undefined를 돌려준다', () => {
    expect(decodeApiKeys('x')).toBeUndefined();
    expect(decodeApiKeys(null)).toBeUndefined();
  });
});

describe('decodeHistory', () => {
  it('문자열 배열만 남긴다', () => {
    expect(decodeHistory(['a', 1, 'b', null])).toEqual(['a', 'b']);
  });

  it('배열이 아니면 undefined를 돌려준다', () => {
    expect(decodeHistory({})).toBeUndefined();
  });

  it('최대 개수를 넘는 항목은 잘라낸다', () => {
    const raw = Array.from({ length: MAX_HISTORY + 5 }, (_, i) => `p${i}`);
    expect(decodeHistory(raw)).toHaveLength(MAX_HISTORY);
  });
});

describe('encodeComponents / decodeComponents', () => {
  it('저장했다가 읽으면 createdAt이 Date로 복원된다', () => {
    const original = [make('1'), make('2')];
    const restored = decodeComponents(JSON.parse(JSON.stringify(encodeComponents(original))));

    expect(restored).toEqual(original);
    expect(restored?.[0].createdAt).toBeInstanceOf(Date);
  });

  it('저장할 때 최대 개수까지만 남기고 앞쪽(최신)을 보존한다', () => {
    const many = Array.from({ length: MAX_STORED_COMPONENTS + 3 }, (_, i) => make(String(i)));
    const encoded = encodeComponents(many);

    expect(encoded).toHaveLength(MAX_STORED_COMPONENTS);
    expect(encoded[0].id).toBe('0');
  });

  it('최대 저장 개수는 30개다', () => {
    expect(MAX_STORED_COMPONENTS).toBe(30);
  });

  it('필드가 잘못되었거나 날짜가 깨진 항목은 건너뛴다', () => {
    const raw = [
      { id: '1', prompt: 'p', code: 'c', createdAt: '2026-01-02T03:04:05.000Z' },
      { id: '2', prompt: 'p', code: 'c', createdAt: 'not-a-date' },
      { id: 3, prompt: 'p', code: 'c', createdAt: '2026-01-02T03:04:05.000Z' },
      null,
    ];
    expect(decodeComponents(raw)?.map((c) => c.id)).toEqual(['1']);
  });

  it('배열이 아니면 undefined를 돌려준다', () => {
    expect(decodeComponents('x')).toBeUndefined();
  });
});
