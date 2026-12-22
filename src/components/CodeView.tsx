import { useState, useRef, useEffect } from 'react';

interface CodeViewProps {
  code: string;
  /** 생성 중이면 새 코드가 도착할 때마다 끝으로 스크롤한다. */
  streaming?: boolean;
}

export function CodeView({ code, streaming = false }: CodeViewProps) {
  const [copied, setCopied] = useState(false);
  const blockRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const block = blockRef.current;
    if (streaming && block) block.scrollTop = block.scrollHeight;
  }, [code, streaming]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="code-panel">
      <div className="panel-header">
        <h3>코드</h3>
        {streaming ? (
          <span className="stream-badge" role="status">실시간 작성 중</span>
        ) : (
          <button className="btn-copy" onClick={handleCopy}>
            {copied ? '복사됨!' : '복사'}
          </button>
        )}
      </div>
      <pre className="code-block" ref={blockRef}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
