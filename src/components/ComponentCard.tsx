import { useState } from 'react';
import type { GeneratedComponent } from '../types';
import { LivePreview } from './LivePreview';
import { Window } from './Window';
import { CodeView } from './CodeView';

interface ComponentCardProps {
  component: GeneratedComponent;
  onRemove: (id: string) => void;
  onRegenerate: (prompt: string) => void;
  isLoading: boolean;
  /** 코드가 스트리밍으로 생성되는 중이면 코드 탭을 고정하고, 끝나면 미리보기로 전환한다. */
  streaming?: boolean;
  /** 스트리밍 중 "중지" 버튼을 눌렀을 때 호출한다. */
  onStop?: () => void;
}

type Tab = 'preview' | 'code';

export function ComponentCard({ component, onRemove, onRegenerate, isLoading, streaming = false, onStop }: ComponentCardProps) {
  const [activeTab, setActiveTab] = useState<Tab>(streaming ? 'code' : 'preview');
  const [wasStreaming, setWasStreaming] = useState(streaming);
  if (wasStreaming !== streaming) {
    // 렌더 중 상태 조정: 스트리밍 시작 시 코드 탭, 완료 시 미리보기 탭으로 전환한다.
    setWasStreaming(streaming);
    setActiveTab(streaming ? 'code' : 'preview');
  }
  const [previewKey, setPreviewKey] = useState(0);
  const createdAt = component.createdAt.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <Window title={`${createdAt}.jsx`} label="생성된 컴포넌트" className="component-card">
      <div className="card-header">
        <div className="card-title-group">
          <p className="card-prompt">{component.prompt}</p>
        </div>
        <div className="card-actions">
          <button
            className="btn-refresh"
            onClick={() => setPreviewKey((k) => k + 1)}
            title="미리보기 새로고침"
            aria-label="미리보기 새로고침"
            disabled={streaming}
          >
            ↻
          </button>
          {streaming && (
            <button className="btn-stop" onClick={onStop}>
              중지
            </button>
          )}
          <button
            className="btn-regenerate"
            onClick={() => onRegenerate(component.prompt)}
            disabled={isLoading || streaming}
          >
            재생성
          </button>
          <button
            className="btn-remove"
            onClick={() => onRemove(component.id)}
            disabled={streaming}
          >
            삭제
          </button>
        </div>
      </div>
      <div className="card-tabs">
        <button
          className={`tab ${activeTab === 'preview' ? 'tab--active' : ''}`}
          onClick={() => setActiveTab('preview')}
          disabled={streaming}
        >
          미리보기
        </button>
        <button
          className={`tab ${activeTab === 'code' ? 'tab--active' : ''}`}
          onClick={() => setActiveTab('code')}
        >
          코드
        </button>
      </div>
      <div className="card-content">
        {activeTab === 'preview' ? (
          <LivePreview key={previewKey} code={component.code} />
        ) : (
          <CodeView code={component.code} streaming={streaming} />
        )}
      </div>
    </Window>
  );
}
