import { describe, it, expect } from 'vitest';
import { splitSseEvents, extractAnthropicDelta, extractGoogleDelta, iterateDeltas } from './stream';

describe('splitSseEvents', () => {
  it('완결된 이벤트의 data를 추출하고 나머지는 남긴다', () => {
    const { payloads, rest } = splitSseEvents('data: {"a":1}\n\ndata: {"b":2}\n\ndata: {"c"');
    expect(payloads).toEqual(['{"a":1}', '{"b":2}']);
    expect(rest).toBe('data: {"c"');
  });

  it('CRLF 구분자도 처리한다', () => {
    const { payloads, rest } = splitSseEvents('event: x\r\ndata: hello\r\n\r\n');
    expect(payloads).toEqual(['hello']);
    expect(rest).toBe('');
  });

  it('data 줄이 없는 이벤트는 무시한다', () => {
    const { payloads } = splitSseEvents('event: ping\n\n');
    expect(payloads).toEqual([]);
  });
});

describe('extractAnthropicDelta', () => {
  it('text_delta의 텍스트를 반환한다', () => {
    const data = JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'const' } });
    expect(extractAnthropicDelta(data)).toEqual({ text: 'const' });
  });

  it('텍스트가 없는 이벤트는 빈 문자열을 반환한다', () => {
    expect(extractAnthropicDelta(JSON.stringify({ type: 'message_start' }))).toEqual({ text: '' });
  });

  it('max_tokens로 끝나면 truncated를 표시한다', () => {
    const data = JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } });
    expect(extractAnthropicDelta(data)).toEqual({ text: '', truncated: true });
  });

  it('error 이벤트는 예외를 던진다', () => {
    const data = JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
    expect(() => extractAnthropicDelta(data)).toThrow('Overloaded');
  });
});

describe('extractGoogleDelta', () => {
  it('parts의 텍스트를 이어 붙인다', () => {
    const data = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] } }] });
    expect(extractGoogleDelta(data)).toEqual({ text: 'ab' });
  });

  it('MAX_TOKENS로 끝나면 truncated를 표시한다', () => {
    const data = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'MAX_TOKENS' }] });
    expect(extractGoogleDelta(data)).toEqual({ text: 'x', truncated: true });
  });

  it('candidates가 없으면 빈 문자열을 반환한다', () => {
    expect(extractGoogleDelta('{}')).toEqual({ text: '' });
  });
});

describe('iterateDeltas', () => {
  const bodyOf = (...chunks: string[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        const enc = new TextEncoder();
        for (const chunk of chunks) controller.enqueue(enc.encode(chunk));
        controller.close();
      },
    });

  const collect = async (body: ReadableStream<Uint8Array>) => {
    const out: Array<{ text: string; truncated?: true }> = [];
    for await (const delta of iterateDeltas(body, extractGoogleDelta)) out.push(delta);
    return out;
  };

  const event = (text: string) =>
    `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\n\n`;

  it('청크 경계에 걸린 이벤트를 이어 붙여 해석한다', async () => {
    const full = event('abc') + event('def');
    const cut = 15;
    const deltas = await collect(bodyOf(full.slice(0, cut), full.slice(cut)));
    expect(deltas.map((d) => d.text)).toEqual(['abc', 'def']);
  });

  it('빈 텍스트 delta는 건너뛴다', async () => {
    const deltas = await collect(bodyOf(event(''), event('x')));
    expect(deltas.map((d) => d.text)).toEqual(['x']);
  });

  it('마지막 이벤트에 빈 줄이 없어도 처리한다', async () => {
    const deltas = await collect(bodyOf(event('a').trimEnd()));
    expect(deltas.map((d) => d.text)).toEqual(['a']);
  });

  it('truncated 표시를 그대로 전달한다', async () => {
    const data = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'z' }] }, finishReason: 'MAX_TOKENS' }] });
    const deltas = await collect(bodyOf(`data: ${data}\n\n`));
    expect(deltas).toEqual([{ text: 'z', truncated: true }]);
  });
});
