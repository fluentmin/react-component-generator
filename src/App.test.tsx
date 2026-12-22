import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { STORAGE_KEYS } from './utils/persistence';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ envKeys: { anthropic: false, google: false } }) })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const providerSelect = () => screen.getByLabelText('Provider') as HTMLSelectElement;
const keyInput = () => screen.getByLabelText('API Key') as HTMLInputElement;

describe('App 영속성', () => {
  it('저장된 provider를 복원한다', () => {
    localStorage.setItem(STORAGE_KEYS.provider, JSON.stringify('anthropic'));
    render(<App />);
    expect(providerSelect().value).toBe('anthropic');
  });

  it('저장된 provider가 없으면 기본값 google을 쓴다', () => {
    render(<App />);
    expect(providerSelect().value).toBe('google');
  });

  it('provider를 바꾸면 저장된다', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(providerSelect(), 'anthropic');

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.provider)!)).toBe('anthropic');
  });

  it('입력한 API 키가 저장되고 다시 렌더링하면 복원된다', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await user.type(keyInput(), 'AIza-secret');
    first.unmount();

    render(<App />);
    expect(keyInput().value).toBe('AIza-secret');
  });

  it('provider마다 API 키를 따로 기억한다', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(keyInput(), 'google-key');
    await user.selectOptions(providerSelect(), 'anthropic');
    expect(keyInput().value).toBe('');

    await user.type(keyInput(), 'anthropic-key');
    await user.selectOptions(providerSelect(), 'google');
    expect(keyInput().value).toBe('google-key');
  });

  it('저장된 컴포넌트 목록을 화면에 복원한다', () => {
    localStorage.setItem(
      STORAGE_KEYS.components,
      JSON.stringify([
        { id: 'a', prompt: '복원된 카드', code: 'const A = () => null;\nrender(<A />);', createdAt: '2026-01-02T03:04:05.000Z' },
      ]),
    );
    render(<App />);
    expect(screen.getByText('복원된 카드')).toBeInTheDocument();
  });
});
