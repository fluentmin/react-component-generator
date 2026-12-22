import { describe, it, expect, vi, afterEach } from 'vitest';
import { readJson, removeJson, writeJson } from './storage';

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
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

describe('저장소 영역', () => {
  it('session 영역에 쓰면 sessionStorage에만 저장된다', () => {
    writeJson('k', 'v', 'session');
    expect(sessionStorage.getItem('k')).toBe('"v"');
    expect(localStorage.getItem('k')).toBeNull();
  });

  it('session 영역에서 읽으면 localStorage 값은 보지 않는다', () => {
    localStorage.setItem('k', JSON.stringify('local-only'));
    expect(readJson('k', 'session')).toBeUndefined();

    sessionStorage.setItem('k', JSON.stringify('session-only'));
    expect(readJson('k', 'session')).toBe('session-only');
  });

  it('영역을 생략하면 localStorage를 쓴다', () => {
    writeJson('k', 'v');
    expect(localStorage.getItem('k')).toBe('"v"');
  });

  it('removeJson은 지정한 영역의 값만 지운다', () => {
    localStorage.setItem('k', '1');
    sessionStorage.setItem('k', '2');
    removeJson('k', 'local');

    expect(localStorage.getItem('k')).toBeNull();
    expect(sessionStorage.getItem('k')).toBe('2');
  });

  it('removeJson이 실패해도 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => removeJson('k', 'local')).not.toThrow();
  });
});
