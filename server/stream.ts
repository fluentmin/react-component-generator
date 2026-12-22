// provider 스트리밍 응답(SSE)을 해석하는 순수 함수들. 부수효과가 없어 단위 테스트가 가능하다.

export interface Delta {
  text: string;
  truncated?: true;
}

/**
 * SSE 버퍼에서 완결된 이벤트(빈 줄로 끝나는 블록)의 data 페이로드를 꺼낸다.
 * 아직 완결되지 않은 꼬리는 rest로 돌려주어 다음 청크와 이어 붙인다.
 */
export function splitSseEvents(buffer: string): { payloads: string[]; rest: string } {
  const blocks = buffer.replace(/\r\n/g, '\n').split('\n\n');
  const rest = blocks.pop() ?? '';

  const payloads: string[] = [];
  for (const block of blocks) {
    const data = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (data) payloads.push(data);
  }
  return { payloads, rest };
}

export function extractAnthropicDelta(data: string): Delta {
  const event = JSON.parse(data) as {
    type: string;
    delta?: { type?: string; text?: string; stop_reason?: string };
    error?: { message?: string };
  };

  if (event.type === 'error') {
    throw new Error(event.error?.message ?? 'Claude stream error');
  }
  if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
    return { text: event.delta.text ?? '' };
  }
  if (event.type === 'message_delta' && event.delta?.stop_reason === 'max_tokens') {
    return { text: '', truncated: true };
  }
  return { text: '' };
}

export function extractGoogleDelta(data: string): Delta {
  const event = JSON.parse(data) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };

  const candidate = event.candidates?.[0];
  const text = candidate?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
  return candidate?.finishReason === 'MAX_TOKENS' ? { text, truncated: true } : { text };
}

/** provider SSE 본문을 읽어 의미 있는 delta(텍스트가 있거나 잘림 표시)만 차례로 내보낸다. */
export async function* iterateDeltas(
  body: ReadableStream<Uint8Array>,
  extract: (data: string) => Delta,
): AsyncGenerator<Delta> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  function* parse(payloads: string[]): Generator<Delta> {
    for (const payload of payloads) {
      if (payload === '[DONE]') continue;
      const delta = extract(payload);
      if (delta.text || delta.truncated) yield delta;
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { payloads, rest } = splitSseEvents(buffer);
      buffer = rest;
      yield* parse(payloads);
    }
    // 마지막 이벤트가 빈 줄 없이 끝난 경우를 처리한다.
    buffer += decoder.decode();
    if (buffer.trim()) {
      yield* parse(splitSseEvents(`${buffer}\n\n`).payloads);
    }
  } finally {
    reader.releaseLock();
  }
}
