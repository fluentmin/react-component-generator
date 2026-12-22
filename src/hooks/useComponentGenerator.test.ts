import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';
import { STORAGE_KEYS } from '../utils/persistence';

const stored = [
  { id: 'a', prompt: '카드', code: 'const A = 1;', createdAt: '2026-01-02T03:04:05.000Z' },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

const ev = (event: object) => new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);

const streamBody = (...events: object[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      events.forEach((event) => controller.enqueue(ev(event)));
      controller.close();
    },
  });

const stubFetch = (code: string) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      body: streamBody({ type: 'delta', text: code }, { type: 'done', code }),
    })),
  );

const savedComponents = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.components) ?? 'null');

describe('useComponentGenerator 영속성', () => {
  it('저장된 컴포넌트 목록을 복원하고 createdAt을 Date로 되돌린다', () => {
    localStorage.setItem(STORAGE_KEYS.components, JSON.stringify(stored));
    const { result } = renderHook(() => useComponentGenerator());

    expect(result.current.components).toHaveLength(1);
    expect(result.current.components[0].prompt).toBe('카드');
    expect(result.current.components[0].createdAt).toBeInstanceOf(Date);
  });

  it('컴포넌트를 생성하면 저장소에도 반영된다', async () => {
    stubFetch('const B = 2;');
    const { result } = renderHook(() => useComponentGenerator());

    await act(async () => {
      await result.current.generate('버튼', undefined, 'google');
    });

    await waitFor(() => expect(savedComponents()).toHaveLength(1));
    expect(savedComponents()[0]).toMatchObject({ prompt: '버튼', code: 'const B = 2;' });
  });

  it('삭제하면 저장소에서도 사라진다', () => {
    localStorage.setItem(STORAGE_KEYS.components, JSON.stringify(stored));
    const { result } = renderHook(() => useComponentGenerator());

    act(() => result.current.removeComponent('a'));
    expect(savedComponents()).toEqual([]);
  });

  it('전체 삭제하면 저장소도 비워진다', () => {
    localStorage.setItem(STORAGE_KEYS.components, JSON.stringify(stored));
    const { result } = renderHook(() => useComponentGenerator());

    act(() => result.current.clearAll());
    expect(savedComponents()).toEqual([]);
  });
});

describe('useComponentGenerator 스트리밍', () => {
  const stubControlledFetch = () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
    // 실제 fetch처럼 signal이 abort되면 본문 스트림이 AbortError로 끊긴다.
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      init?.signal?.addEventListener('abort', () => {
        try {
          controller.error(new DOMException('aborted', 'AbortError'));
        } catch {
          // 이미 닫힌 스트림이다.
        }
      });
      return { ok: true, body };
    });
    vi.stubGlobal('fetch', fetchMock);
    return { fetchMock, push: (event: object) => controller.enqueue(ev(event)), close: () => controller.close() };
  };

  it('스트림 엔드포인트로 요청한다', async () => {
    stubFetch('const B = 2;');
    const { result } = renderHook(() => useComponentGenerator());

    await act(async () => {
      await result.current.generate('버튼', undefined, 'google');
    });

    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/generate/stream');
  });

  it('생성 중에는 지금까지 받은 코드를 pending으로 노출한다', async () => {
    const { push, close } = stubControlledFetch();
    const { result } = renderHook(() => useComponentGenerator());

    let done!: Promise<void>;
    act(() => {
      done = result.current.generate('버튼', undefined, 'google');
    });
    expect(result.current.pending).toBeNull();

    await act(async () => push({ type: 'delta', text: 'const ' }));
    await waitFor(() => expect(result.current.pending?.code).toBe('const '));

    await act(async () => push({ type: 'delta', text: 'B' }));
    await waitFor(() => expect(result.current.pending?.code).toBe('const B'));
    expect(result.current.pending?.prompt).toBe('버튼');
    expect(result.current.components).toHaveLength(0);

    await act(async () => {
      push({ type: 'done', code: 'const B = 2;' });
      close();
      await done;
    });
  });

  it('완료되면 pending과 같은 id로 컴포넌트가 추가되고 pending은 비워진다', async () => {
    const { push, close } = stubControlledFetch();
    const { result } = renderHook(() => useComponentGenerator());

    let done!: Promise<void>;
    act(() => {
      done = result.current.generate('버튼', undefined, 'google');
    });
    await act(async () => push({ type: 'delta', text: 'x' }));
    await waitFor(() => expect(result.current.pending).not.toBeNull());
    const pendingId = result.current.pending!.id;

    await act(async () => {
      push({ type: 'done', code: 'const B = 2;' });
      close();
      await done;
    });

    expect(result.current.pending).toBeNull();
    expect(result.current.components[0]).toMatchObject({ id: pendingId, code: 'const B = 2;' });
  });

  it('스트림 도중 에러가 나면 pending을 지우고 에러를 노출하며 컴포넌트를 추가하지 않는다', async () => {
    const { push, close } = stubControlledFetch();
    const { result } = renderHook(() => useComponentGenerator());

    let done!: Promise<void>;
    act(() => {
      done = result.current.generate('버튼', undefined, 'google');
    });
    await act(async () => push({ type: 'delta', text: 'x' }));

    await act(async () => {
      push({ type: 'error', error: '과부하' });
      close();
      await done;
    });

    expect(result.current.pending).toBeNull();
    expect(result.current.error).toBe('과부하');
    expect(result.current.components).toHaveLength(0);
    expect(result.current.isLoading).toBe(false);
  });

  it('done 없이 스트림이 끊기면 에러를 노출하고 컴포넌트를 추가하지 않는다', async () => {
    const { push, close } = stubControlledFetch();
    const { result } = renderHook(() => useComponentGenerator());

    let done!: Promise<void>;
    act(() => {
      done = result.current.generate('버튼', undefined, 'google');
    });
    await act(async () => {
      push({ type: 'delta', text: 'x' });
      close();
      await done;
    });

    expect(result.current.error).toBe('응답이 중간에 끊겼습니다. 다시 시도해주세요.');
    expect(result.current.components).toHaveLength(0);
    expect(result.current.pending).toBeNull();
  });

  it('HTTP 에러 응답이면 서버 메시지를 에러로 노출한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({ error: 'API key is required' }) })),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(async () => {
      await result.current.generate('버튼', undefined, 'google');
    });

    expect(result.current.error).toBe('API key is required');
    expect(result.current.pending).toBeNull();
  });

  describe('취소', () => {
    const startStreaming = async (stub: ReturnType<typeof stubControlledFetch>) => {
      const hook = renderHook(() => useComponentGenerator());
      let done!: Promise<void>;
      act(() => {
        done = hook.result.current.generate('버튼', undefined, 'google');
      });
      await act(async () => stub.push({ type: 'delta', text: 'const ' }));
      await waitFor(() => expect(hook.result.current.pending).not.toBeNull());
      return { ...hook, done };
    };

    it('fetch에 abort signal을 넘긴다', async () => {
      const stub = stubControlledFetch();
      const { result, done } = await startStreaming(stub);

      const init = stub.fetchMock.mock.calls[0][1] as RequestInit;
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(init.signal?.aborted).toBe(false);

      await act(async () => {
        result.current.stop();
        await done;
      });
    });

    it('stop()하면 연결을 끊고 에러 없이 pending을 지우며 컴포넌트를 추가하지 않는다', async () => {
      const stub = stubControlledFetch();
      const { result, done } = await startStreaming(stub);

      await act(async () => {
        result.current.stop();
        await done;
      });

      expect((stub.fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
      expect(result.current.pending).toBeNull();
      expect(result.current.error).toBeNull();
      expect(result.current.components).toHaveLength(0);
      expect(result.current.isLoading).toBe(false);
    });

    it('생성 중 clearAll()하면 생성을 취소하고 비운 목록이 되살아나지 않는다', async () => {
      localStorage.setItem(STORAGE_KEYS.components, JSON.stringify(stored));
      const stub = stubControlledFetch();
      const { result, done } = await startStreaming(stub);
      expect(result.current.components).toHaveLength(1);

      await act(async () => {
        result.current.clearAll();
        await done;
      });

      expect(result.current.components).toHaveLength(0);
      expect(result.current.pending).toBeNull();
      expect(result.current.error).toBeNull();
    });

    it('abort를 무시하고 done이 도착해도 clearAll 이후 목록이 되살아나지 않는다', async () => {
      // 완료 직전에 clearAll이 호출된 경합: 스트림은 끊기지 않고 done까지 흘러온다.
      let controller!: ReadableStreamDefaultController<Uint8Array>;
      const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, body })));
      const { result } = renderHook(() => useComponentGenerator());

      let done!: Promise<void>;
      act(() => {
        done = result.current.generate('버튼', undefined, 'google');
      });
      await act(async () => controller.enqueue(ev({ type: 'delta', text: 'x' })));
      await waitFor(() => expect(result.current.pending).not.toBeNull());

      act(() => result.current.clearAll());
      await act(async () => {
        controller.enqueue(ev({ type: 'done', code: 'const B = 2;' }));
        controller.close();
        await done;
      });

      expect(result.current.components).toHaveLength(0);
      expect(result.current.pending).toBeNull();
      expect(result.current.isLoading).toBe(false);
    });

    it('생성 중 새 생성을 시작해도 이전 생성의 정리가 새 생성 상태를 지우지 않는다', async () => {
      const first = stubControlledFetch();
      const { result, done: firstDone } = await startStreaming(first);

      const second = stubControlledFetch();
      let secondDone!: Promise<void>;
      act(() => {
        secondDone = result.current.generate('두번째', undefined, 'google');
      });
      await act(async () => {
        await firstDone;
      });

      // 첫 생성이 정리된 뒤에도 두 번째 생성은 계속 로딩 중이어야 한다.
      expect(result.current.isLoading).toBe(true);
      await act(async () => second.push({ type: 'delta', text: 'y' }));
      await waitFor(() => expect(result.current.pending?.prompt).toBe('두번째'));

      await act(async () => {
        second.push({ type: 'done', code: 'const D = 4;' });
        second.close();
        await secondDone;
      });
      expect(result.current.components).toHaveLength(1);
      expect(result.current.components[0]).toMatchObject({ prompt: '두번째', code: 'const D = 4;' });
      expect(result.current.error).toBeNull();
    });

    it('언마운트하면 진행 중인 요청을 끊는다', async () => {
      const stub = stubControlledFetch();
      const { unmount, done } = await startStreaming(stub);

      unmount();
      await done;

      expect((stub.fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
    });

    it('stop() 뒤 새 생성은 정상 동작한다', async () => {
      const first = stubControlledFetch();
      const { result, done } = await startStreaming(first);
      await act(async () => {
        result.current.stop();
        await done;
      });

      stubFetch('const C = 3;');
      await act(async () => {
        await result.current.generate('다시', undefined, 'google');
      });

      expect(result.current.components[0]).toMatchObject({ prompt: '다시', code: 'const C = 3;' });
      expect(result.current.error).toBeNull();
    });
  });
});
