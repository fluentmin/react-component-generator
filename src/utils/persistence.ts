import type { GeneratedComponent, Provider } from '../types';

export const STORAGE_KEYS = {
  apiKeys: 'rcg:apiKeys',
  provider: 'rcg:provider',
  history: 'rcg:promptHistory',
  components: 'rcg:components',
  rememberKey: 'rcg:rememberKey',
} as const;

export const MAX_HISTORY = 20;
export const MAX_STORED_COMPONENTS = 30;

const PROVIDERS: Provider[] = ['anthropic', 'google'];

export interface StoredComponent {
  id: string;
  prompt: string;
  code: string;
  createdAt: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 같은 프롬프트는 맨 앞으로 옮기고, 최대 개수를 넘으면 오래된 것부터 버린다. */
export function addToHistory(history: string[], prompt: string): string[] {
  return [prompt, ...history.filter((p) => p !== prompt)].slice(0, MAX_HISTORY);
}

export function decodeProvider(raw: unknown): Provider | undefined {
  return PROVIDERS.find((p) => p === raw);
}

export function decodeApiKeys(raw: unknown): Record<Provider, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const pick = (p: Provider) => (typeof raw[p] === 'string' ? (raw[p] as string) : '');
  return { anthropic: pick('anthropic'), google: pick('google') };
}

export function decodeHistory(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((p): p is string => typeof p === 'string').slice(0, MAX_HISTORY);
}

export function encodeComponents(list: GeneratedComponent[]): StoredComponent[] {
  return list.slice(0, MAX_STORED_COMPONENTS).map((c) => ({
    id: c.id,
    prompt: c.prompt,
    code: c.code,
    createdAt: c.createdAt.toISOString(),
  }));
}

export function decodeComponents(raw: unknown): GeneratedComponent[] | undefined {
  if (!Array.isArray(raw)) return undefined;

  const result: GeneratedComponent[] = [];
  for (const item of raw) {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.prompt !== 'string' ||
      typeof item.code !== 'string' ||
      typeof item.createdAt !== 'string'
    ) {
      continue;
    }
    const createdAt = new Date(item.createdAt);
    if (Number.isNaN(createdAt.getTime())) continue;
    result.push({ id: item.id, prompt: item.prompt, code: item.code, createdAt });
  }
  return result;
}
