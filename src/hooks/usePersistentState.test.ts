import { describe, it, expect } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { usePersistentState } from './usePersistentState';

const stringCodec = {
  decode: (raw: unknown) => (typeof raw === 'string' ? raw : undefined),
};

describe('usePersistentState', () => {
  it('저장된 값이 없으면 초기값을 쓴다', () => {
    const { result } = renderHook(() => usePersistentState('k', 'init', stringCodec));
    expect(result.current[0]).toBe('init');
  });

  it('저장된 값이 있으면 초기값 대신 복원한다', () => {
    localStorage.setItem('k', JSON.stringify('saved'));
    const { result } = renderHook(() => usePersistentState('k', 'init', stringCodec));
    expect(result.current[0]).toBe('saved');
  });

  it('저장된 값이 디코드에 실패하면 초기값을 쓴다', () => {
    localStorage.setItem('k', JSON.stringify(123));
    const { result } = renderHook(() => usePersistentState('k', 'init', stringCodec));
    expect(result.current[0]).toBe('init');
  });

  it('값을 바꾸면 localStorage에 저장된다', () => {
    const { result } = renderHook(() => usePersistentState('k', 'init', stringCodec));
    act(() => result.current[1]('changed'));

    expect(result.current[0]).toBe('changed');
    expect(JSON.parse(localStorage.getItem('k')!)).toBe('changed');
  });

  it('encode가 있으면 변환한 값을 저장한다', () => {
    const codec = { ...stringCodec, encode: (v: string) => v.toUpperCase() };
    const { result } = renderHook(() => usePersistentState('k', 'init', codec));
    act(() => result.current[1]('abc'));

    expect(JSON.parse(localStorage.getItem('k')!)).toBe('ABC');
  });

  it('다시 마운트하면 마지막으로 저장한 값을 복원한다', () => {
    const first = renderHook(() => usePersistentState('k', 'init', stringCodec));
    act(() => first.result.current[1]('persisted'));
    first.unmount();

    const second = renderHook(() => usePersistentState('k', 'init', stringCodec));
    expect(second.result.current[0]).toBe('persisted');
  });
});
