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

describe('readGenerateStream 청크 경계', () => {
  const enc = new TextEncoder();

  it('CRLF가 청크 경계에서 갈려도 스트림이 끝나기 전에 이벤트를 전달한다', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
    const onDelta = vi.fn();
    const result = readGenerateStream(body, onDelta);

    // '\r\n\r' | '\n' 으로 빈 줄 구분자가 두 청크에 걸친다.
    controller.enqueue(enc.encode('data: {"type":"delta","text":"a"}\r\n\r'));
    controller.enqueue(enc.encode('\n'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(onDelta).toHaveBeenCalledWith('a');

    controller.enqueue(enc.encode('data: {"type":"done","code":"a"}\r\n\r\n'));
    controller.close();
    await expect(result).resolves.toBe('a');
  });

  it('멀티바이트 문자가 청크 경계에서 잘려도 복원한다', async () => {
    const bytes = enc.encode('data: {"type":"delta","text":"한글"}\n\ndata: {"type":"done","code":"한글"}\n\n');
    const cut = bytes.indexOf(0xed) + 1; // '한'의 UTF-8 첫 바이트 직후
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes.slice(0, cut));
        c.enqueue(bytes.slice(cut));
        c.close();
      },
    });
    const onDelta = vi.fn();

    await expect(readGenerateStream(body, onDelta)).resolves.toBe('한글');
    expect(onDelta).toHaveBeenCalledWith('한글');
  });

  it('마지막 이벤트가 빈 줄 없이 끝나도 처리한다', async () => {
    const body = bodyOf('data: {"type":"done","code":"x"}');
    await expect(readGenerateStream(body, vi.fn())).resolves.toBe('x');
  });

  it('JSON이 아닌 data는 원문 대신 한국어 안내로 실패한다', async () => {
    await expect(readGenerateStream(bodyOf('data: <html>oops</html>\n\n'), vi.fn())).rejects.toThrow(
      '응답을 해석하지 못했습니다',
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
