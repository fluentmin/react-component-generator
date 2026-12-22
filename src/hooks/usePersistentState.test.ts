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

  describe('저장소 영역', () => {
    it('session 영역이면 sessionStorage에만 저장한다', () => {
      const { result } = renderHook(() => usePersistentState('k', 'init', stringCodec, 'session'));
      act(() => result.current[1]('secret'));

      expect(JSON.parse(sessionStorage.getItem('k')!)).toBe('secret');
      expect(localStorage.getItem('k')).toBeNull();
    });

    it('session 영역이면 sessionStorage에서 복원한다', () => {
      sessionStorage.setItem('k', JSON.stringify('from-session'));
      const { result } = renderHook(() => usePersistentState('k', 'init', stringCodec, 'session'));
      expect(result.current[0]).toBe('from-session');
    });

    it('영역을 session에서 local로 바꾸면 값을 옮기고 이전 저장소에서 지운다', () => {
      const { result, rerender } = renderHook(
        ({ area }: { area: 'local' | 'session' }) => usePersistentState('k', 'init', stringCodec, area),
        { initialProps: { area: 'session' as 'local' | 'session' } },
      );
      act(() => result.current[1]('moving'));

      rerender({ area: 'local' });
      expect(JSON.parse(localStorage.getItem('k')!)).toBe('moving');
      expect(sessionStorage.getItem('k')).toBeNull();
    });

    it('영역을 local에서 session으로 바꾸면 localStorage에서 지운다', () => {
      const { result, rerender } = renderHook(
        ({ area }: { area: 'local' | 'session' }) => usePersistentState('k', 'init', stringCodec, area),
        { initialProps: { area: 'local' as 'local' | 'session' } },
      );
      act(() => result.current[1]('moving'));

      rerender({ area: 'session' });
      expect(JSON.parse(sessionStorage.getItem('k')!)).toBe('moving');
      expect(localStorage.getItem('k')).toBeNull();
    });
  });
});
