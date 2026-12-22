import { useState, useCallback } from 'react';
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

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/generate/stream', {
        method: 'POST',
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
        raw += text;
        setPending({ id, prompt, code: displayStreamingCode(raw), createdAt });
      });

      setComponents((prev) => [{ id, prompt, code, createdAt }, ...prev]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setPending(null);
      setIsLoading(false);
    }
  }, [setComponents]);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, [setComponents]);

  const clearAll = useCallback(() => {
    setComponents([]);
  }, [setComponents]);

  return { components, pending, isLoading, error, generate, removeComponent, clearAll };
}
