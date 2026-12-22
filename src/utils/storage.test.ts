import { describe, it, expect, vi, afterEach } from 'vitest';
import { readJson, writeJson } from './storage';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('readJson', () => {
  it('저장된 값이 없으면 undefined를 돌려준다', () => {
    expect(readJson('missing')).toBeUndefined();
  });

  it('저장한 값을 그대로 읽는다', () => {
    writeJson('k', { a: [1, 2] });
    expect(readJson('k')).toEqual({ a: [1, 2] });
  });

  it('JSON이 깨져 있으면 undefined를 돌려준다', () => {
    localStorage.setItem('k', '{broken');
    expect(readJson('k')).toBeUndefined();
  });

  it('localStorage 접근이 막혀 있어도 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readJson('k')).toBeUndefined();
  });
});

describe('writeJson', () => {
  it('용량 초과 등으로 저장이 실패해도 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => writeJson('k', 1)).not.toThrow();
  });
});
