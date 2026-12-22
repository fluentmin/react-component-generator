// /api/generate/stream의 SSE 응답을 읽는 함수들.
// 이벤트: { type: 'delta', text } | { type: 'done', code } | { type: 'error', error }

type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; code: string }
  | { type: 'error'; error: string };

function payloadsOf(block: string): string[] {
  return block
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trimStart());
}

/** 스트림을 끝까지 읽어 delta마다 onDelta를 호출하고, done 이벤트의 정규화된 코드를 반환한다. */
export async function readGenerateStream(
  body: ReadableStream<Uint8Array>,
  onDelta: (text: string) => void,
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let code: string | null = null;

  const handle = (block: string) => {
    for (const payload of payloadsOf(block)) {
      const event = JSON.parse(payload) as StreamEvent;
      if (event.type === 'delta') onDelta(event.text);
      else if (event.type === 'done') code = event.code;
      else if (event.type === 'error') throw new Error(event.error);
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      blocks.forEach(handle);
    }
    if (buffer.trim()) handle(buffer);
  } finally {
    reader.releaseLock();
  }

  if (code === null) throw new Error('응답이 중간에 끊겼습니다. 다시 시도해주세요.');
  return code;
}

/** 생성 도중의 원문에서 마크다운 코드펜스를 숨긴다. 최종 코드는 서버가 정규화해 done으로 보낸다. */
export function displayStreamingCode(raw: string): string {
  return raw.replace(/^\s*```\w*\n?/, '').replace(/\n?```\s*$/, '');
}
