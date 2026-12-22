import { describe, it, expect, vi } from 'vitest';
import { readGenerateStream, displayStreamingCode } from './generateStream';

const bodyOf = (...chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      for (const chunk of chunks) controller.enqueue(enc.encode(chunk));
      controller.close();
    },
  });

const ev = (event: object) => `data: ${JSON.stringify(event)}\n\n`;

describe('readGenerateStream', () => {
  it('delta마다 콜백을 호출하고 done의 코드를 반환한다', async () => {
    const onDelta = vi.fn();
    const code = await readGenerateStream(
      bodyOf(ev({ type: 'delta', text: 'const ' }), ev({ type: 'delta', text: 'A' }), ev({ type: 'done', code: 'const A = 1;' })),
      onDelta,
    );

    expect(onDelta.mock.calls.map((c) => c[0])).toEqual(['const ', 'A']);
    expect(code).toBe('const A = 1;');
  });

  it('청크 경계에 걸린 이벤트도 해석한다', async () => {
    const full = ev({ type: 'delta', text: 'xyz' }) + ev({ type: 'done', code: 'xyz' });
    const onDelta = vi.fn();
    const code = await readGenerateStream(bodyOf(full.slice(0, 10), full.slice(10)), onDelta);

    expect(onDelta).toHaveBeenCalledWith('xyz');
    expect(code).toBe('xyz');
  });

  it('error 이벤트는 해당 메시지로 예외를 던진다', async () => {
    await expect(
      readGenerateStream(bodyOf(ev({ type: 'delta', text: 'a' }), ev({ type: 'error', error: '과부하' })), vi.fn()),
    ).rejects.toThrow('과부하');
  });

  it('done 없이 끝나면 예외를 던진다', async () => {
    await expect(readGenerateStream(bodyOf(ev({ type: 'delta', text: 'a' })), vi.fn())).rejects.toThrow(
      '응답이 중간에 끊겼습니다',
    );
  });
});

describe('displayStreamingCode', () => {
  it('앞쪽 코드펜스 줄을 숨긴다', () => {
    expect(displayStreamingCode('```jsx\nconst A = 1;')).toBe('const A = 1;');
  });

  it('언어 표기가 아직 덜 온 펜스도 숨긴다', () => {
    expect(displayStreamingCode('```js')).toBe('');
  });

  it('뒤쪽 코드펜스를 숨긴다', () => {
    expect(displayStreamingCode('const A = 1;\n```')).toBe('const A = 1;');
  });

  it('펜스가 없는 코드는 그대로 둔다', () => {
    expect(displayStreamingCode('const A = 1;\n')).toBe('const A = 1;\n');
  });
});
