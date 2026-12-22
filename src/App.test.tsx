import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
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

describe('App 스트리밍', () => {
  const enc = new TextEncoder();
  const event = (e: object) => enc.encode(`data: ${JSON.stringify(e)}\n\n`);

  // /api/config는 즉시 응답하고, /api/generate/stream은 테스트가 제어하는 스트림을 돌려준다.
  const stubStreaming = () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/config') {
        return { ok: true, json: async () => ({ envKeys: { anthropic: false, google: true } }) };
      }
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
    return {
      push: (e: object) => controller.enqueue(event(e)),
      close: () => controller.close(),
    };
  };

  const PROMPT = '버튼 만들기';

  const startGeneration = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByRole('textbox'), PROMPT);
    await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));
  };

  const card = () => screen.getByText(PROMPT, { selector: '.card-prompt' }).closest('section');

  it('첫 토큰이 오기 전에는 로딩 카드를, 온 뒤에는 코드 탭의 카드를 보여준다', async () => {
    const user = userEvent.setup();
    const stream = stubStreaming();
    render(<App />);
    await startGeneration(user);

    expect(await screen.findByRole('status')).toHaveTextContent('컴포넌트를 생성하고 있습니다');
    expect(screen.queryByText(PROMPT, { selector: '.card-prompt' })).not.toBeInTheDocument();

    await act(async () => stream.push({ type: 'delta', text: 'const Btn' }));

    expect(await screen.findByText('const Btn')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '코드' })).toBeInTheDocument();
    expect(screen.queryByText('컴포넌트를 생성하고 있습니다...')).not.toBeInTheDocument();
  });

  it('완료되면 같은 카드가 유지된 채 미리보기로 전환된다', async () => {
    const user = userEvent.setup();
    const stream = stubStreaming();
    render(<App />);
    await startGeneration(user);
    await act(async () => stream.push({ type: 'delta', text: 'const Btn' }));
    await screen.findByText('const Btn');
    const streamingCard = card();

    await act(async () => {
      stream.push({ type: 'done', code: 'const Btn = () => <b>hi</b>;\nrender(<Btn />);' });
      stream.close();
    });

    expect(await screen.findByRole('heading', { name: '미리보기' })).toBeInTheDocument();
    expect(card()).toBe(streamingCard);
  });

  it('로딩 카드의 중지 버튼을 누르면 생성이 취소되고 에러 없이 빈 상태로 돌아간다', async () => {
    const user = userEvent.setup();
    stubStreaming();
    render(<App />);
    await startGeneration(user);
    await user.click(await screen.findByRole('button', { name: '중지' }));

    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('새 컴포넌트를 생성해보세요.')).toBeInTheDocument();
  });

  it('스트리밍 카드의 중지 버튼을 누르면 카드가 사라지고 목록에 남지 않는다', async () => {
    const user = userEvent.setup();
    const stream = stubStreaming();
    render(<App />);
    await startGeneration(user);
    await act(async () => stream.push({ type: 'delta', text: 'const Btn' }));
    await user.click(await screen.findByRole('button', { name: '중지' }));

    await waitFor(() => expect(screen.queryByText(PROMPT, { selector: '.card-prompt' })).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('생성 중 전체 삭제를 눌러도 완료 후 컴포넌트가 되살아나지 않는다', async () => {
    localStorage.setItem(
      STORAGE_KEYS.components,
      JSON.stringify([{ id: 'old', prompt: '이전 카드', code: 'const A = () => null;', createdAt: '2026-01-02T03:04:05.000Z' }]),
    );
    const user = userEvent.setup();
    const stream = stubStreaming();
    render(<App />);
    await startGeneration(user);
    await act(async () => stream.push({ type: 'delta', text: 'const Btn' }));
    await screen.findByText('const Btn');

    await user.click(screen.getByRole('button', { name: '전체 삭제' }));

    // 취소된 스트림이 정리될 시간을 준 뒤에도 목록과 생성 카드가 모두 비어 있어야 한다.
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByText('이전 카드')).not.toBeInTheDocument();
    expect(screen.queryByText(PROMPT, { selector: '.card-prompt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('새 컴포넌트를 생성해보세요.')).toBeInTheDocument();
  });

  it('스트림 에러는 경고로 표시하고 카드를 남기지 않는다', async () => {
    const user = userEvent.setup();
    const stream = stubStreaming();
    render(<App />);
    await startGeneration(user);
    await act(async () => stream.push({ type: 'delta', text: 'const Btn' }));
    await screen.findByText('const Btn');

    await act(async () => {
      stream.push({ type: 'error', error: '과부하' });
      stream.close();
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('과부하');
    expect(screen.queryByText(PROMPT, { selector: '.card-prompt' })).not.toBeInTheDocument();
  });
});
