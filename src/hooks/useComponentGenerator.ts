import { useState, useCallback, useRef, useEffect } from 'react';
import { usePersistentState } from './usePersistentState';
import { STORAGE_KEYS, decodeComponents, encodeComponents } from '../utils/persistence';
import { readGenerateStream, displayStreamingCode } from '../utils/generateStream';
import type { GeneratedComponent, Provider } from '../types';

const componentsCodec = { decode: decodeComponents, encode: encodeComponents };

interface UseComponentGeneratorReturn {
  components: GeneratedComponent[];
  /** 스트리밍으로 생성 중인 컴포넌트. 첫 토큰이 도착하면 생기고, 완료·실패 시 사라진다. */
  pending: GeneratedComponent | null;
  isLoading: boolean;
  error: string | null;
  generate: (prompt: string, apiKey: string | undefined, provider: Provider) => Promise<void>;
  /** 진행 중인 생성을 중단한다. 에러는 표시하지 않고 받은 코드는 버린다. */
  stop: () => void;
  removeComponent: (id: string) => void;
  clearAll: () => void;
}

export function useComponentGenerator(): UseComponentGeneratorReturn {
  const [components, setComponents] = usePersistentState<GeneratedComponent[]>(
    STORAGE_KEYS.components,
    [],
    componentsCodec,
  );
  const [pending, setPending] = useState<GeneratedComponent | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  // 언마운트 시 진행 중인 요청을 끊는다.
  useEffect(() => stop, [stop]);

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/generate/stream', {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ...(apiKey && { apiKey }), provider }),
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to generate component');
      }

      // pending과 최종 컴포넌트가 같은 id를 써서, 완료 시 카드가 다시 마운트되지 않는다.
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const createdAt = new Date();
      let raw = '';

      const code = await readGenerateStream(res.body, (text) => {
        if (signal.aborted) return;
        raw += text;
        setPending({ id, prompt, code: displayStreamingCode(raw), createdAt });
      });

      if (signal.aborted) return;
      setComponents((prev) => [{ id, prompt, code, createdAt }, ...prev]);
    } catch (err) {
      // 사용자가 중단한 경우는 에러가 아니다.
      if (!signal.aborted) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      }
    } finally {
      // 새 생성이 이미 시작됐다면 그쪽 상태를 건드리지 않는다.
      if (abortRef.current === controller) {
        abortRef.current = null;
        setPending(null);
        setIsLoading(false);
      }
    }
  }, [setComponents]);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, [setComponents]);

  const clearAll = useCallback(() => {
    // 생성 중이면 함께 취소해야 완료 후 비운 목록에 결과가 되살아나지 않는다.
    abortRef.current?.abort();
    setComponents([]);
  }, [setComponents]);

  return { components, pending, isLoading, error, generate, stop, removeComponent, clearAll };
}
