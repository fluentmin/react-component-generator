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

  describe('API 키 기억하기', () => {
    const remember = () => screen.getByLabelText('API 키 기억하기') as HTMLInputElement;
    const keysIn = (area: Storage) => area.getItem(STORAGE_KEYS.apiKeys);

    it('기본값은 체크 해제 상태다', () => {
      render(<App />);
      expect(remember().checked).toBe(false);
    });

    it('체크하지 않으면 키는 sessionStorage에만 저장된다', async () => {
      const user = userEvent.setup();
      render(<App />);
      await user.type(keyInput(), 'AIza-secret');

      expect(keysIn(sessionStorage)).toContain('AIza-secret');
      expect(keysIn(localStorage)).toBeNull();
    });

    it('체크하면 키가 localStorage로 옮겨지고 sessionStorage에서는 지워진다', async () => {
      const user = userEvent.setup();
      render(<App />);
      await user.type(keyInput(), 'AIza-secret');
      await user.click(remember());

      expect(keysIn(localStorage)).toContain('AIza-secret');
      expect(keysIn(sessionStorage)).toBeNull();
    });

    it('체크를 해제하면 localStorage에서 키가 지워진다', async () => {
      const user = userEvent.setup();
      render(<App />);
      await user.click(remember());
      await user.type(keyInput(), 'AIza-secret');
      await user.click(remember());

      expect(keysIn(localStorage)).toBeNull();
      expect(keysIn(sessionStorage)).toContain('AIza-secret');
    });

    it('기억하기 선택은 새로고침 후에도 유지되고 localStorage의 키를 복원한다', async () => {
      const user = userEvent.setup();
      const first = render(<App />);
      await user.click(remember());
      await user.type(keyInput(), 'AIza-secret');
      first.unmount();

      render(<App />);
      expect(remember().checked).toBe(true);
      expect(keyInput().value).toBe('AIza-secret');
    });

    it('기억하기를 선택하지 않았다면 localStorage에 남은 키는 복원하지 않는다', () => {
      localStorage.setItem(STORAGE_KEYS.apiKeys, JSON.stringify({ anthropic: '', google: 'stale' }));
      render(<App />);
      expect(keyInput().value).toBe('');
    });
  });
});
