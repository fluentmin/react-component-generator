import { useState, useEffect } from 'react';
import { usePersistentState } from './hooks/usePersistentState';
import { STORAGE_KEYS, decodeApiKeys, decodeProvider } from './utils/persistence';
import { PromptInput } from './components/PromptInput';
import { Window } from './components/Window';
import { ComponentCard } from './components/ComponentCard';
import { useComponentGenerator } from './hooks/useComponentGenerator';
import type { Provider } from './types';
import './App.css';

const PROVIDER_CONFIG = {
  anthropic: { label: 'Anthropic', placeholder: 'sk-ant-...' },
  google: { label: 'Google', placeholder: 'AIza...' },
} as const;

const providerCodec = { decode: decodeProvider };
const apiKeysCodec = { decode: decodeApiKeys };
const rememberCodec = {
  decode: (raw: unknown) => (typeof raw === 'boolean' ? raw : undefined),
};
const EMPTY_KEYS: Record<Provider, string> = { anthropic: '', google: '' };

function App() {
  // 기본은 탭 세션 동안만(sessionStorage) 키를 유지하고, 사용자가 동의하면 localStorage에 저장한다.
  const [rememberKey, setRememberKey] = usePersistentState<boolean>(
    STORAGE_KEYS.rememberKey,
    false,
    rememberCodec,
  );
  const [apiKeys, setApiKeys] = usePersistentState<Record<Provider, string>>(
    STORAGE_KEYS.apiKeys,
    EMPTY_KEYS,
    apiKeysCodec,
    rememberKey ? 'local' : 'session',
  );
  const [showKey, setShowKey] = useState(false);
  const [provider, setProvider] = usePersistentState<Provider>(
    STORAGE_KEYS.provider,
    'google',
    providerCodec,
  );
  const apiKey = apiKeys[provider];
  const setApiKey = (value: string) => setApiKeys((prev) => ({ ...prev, [provider]: value }));
  const [envKeys, setEnvKeys] = useState<Record<Provider, boolean>>({
    anthropic: false,
    google: false,
  });
  const { components, pending, isLoading, error, generate, stop, removeComponent, clearAll } =
    useComponentGenerator();
  // 생성 중인 카드는 완료 후 같은 id의 컴포넌트가 되므로, 같은 목록·같은 key로 그려 카드가 유지되게 한다.
  const visibleComponents = pending ? [pending, ...components] : components;

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setEnvKeys(data.envKeys))
      .catch(() => {});
  }, []);

  const hasEnvKey = envKeys[provider];

  const handleGenerate = (prompt: string) => {
    if (!apiKey.trim() && !hasEnvKey) {
      alert(`${PROVIDER_CONFIG[provider].label} API 키를 입력하거나 .env에 설정해주세요.`);
      return;
    }
    generate(prompt, apiKey || undefined, provider);
  };

  const handleProviderChange = (newProvider: Provider) => {
    setProvider(newProvider);
  };

  const activeProvider = PROVIDER_CONFIG[provider].label;

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand-mark" aria-hidden="true">RC</div>
        <div className="header-copy">
          <h1>프롬프트로 만드는 UI 워크벤치</h1>
          <p>요청을 입력하면 React 컴포넌트를 만들어 바로 미리보고, 코드로 확인합니다.</p>
        </div>
      </header>

      <main className="workspace">
        <Window title="프롬프트.txt" label="컴포넌트 생성" className="composer-panel">
          <PromptInput onGenerate={handleGenerate} isLoading={isLoading} />
        </Window>

        <Window title="실행 설정" label="실행 설정" className="settings-panel">
          <div className="settings-header">
            <h2>어디에 요청할까요?</h2>
          </div>
          <div className="provider-select">
            <label htmlFor="provider">Provider</label>
            <select
              id="provider"
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value as Provider)}
            >
              {Object.entries(PROVIDER_CONFIG).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="api-key-input">
            <label htmlFor="api-key">API Key</label>
            <div className="api-key-field">
              <input
                id="api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  hasEnvKey
                    ? '서버 키 사용 중'
                    : PROVIDER_CONFIG[provider].placeholder
                }
              />
              <button
                className="btn-toggle-key"
                onClick={() => setShowKey(!showKey)}
                type="button"
              >
                {showKey ? '숨기기' : '보기'}
              </button>
            </div>
            <label className="remember-key" htmlFor="remember-key">
              <input
                id="remember-key"
                type="checkbox"
                checked={rememberKey}
                onChange={(e) => setRememberKey(e.target.checked)}
              />
              API 키 기억하기
            </label>
            <p className="remember-hint">
              {rememberKey
                ? '이 브라우저에 키를 저장합니다. 공용 PC에서는 끄세요.'
                : '끄면 이 탭을 닫을 때 키가 지워집니다.'}
            </p>
            <p className={`key-status ${hasEnvKey ? 'key-status--ready' : ''}`}>
              {hasEnvKey ? '.env 키가 연결되어 있습니다. 직접 입력하면 그 키를 우선 사용합니다.' : '직접 입력하거나 서버 환경변수를 설정하세요.'}
            </p>
          </div>
        </Window>
      </main>

      {error && (
        <div className="error-banner" role="alert">
          <span className="error-icon" aria-hidden="true">!</span>
          <p>{error}</p>
        </div>
      )}

      <section className="results-section">
        {visibleComponents.length > 0 && (
          <div className="results-header">
            <h2>생성된 컴포넌트</h2>
            <button className="btn-clear" onClick={clearAll}>
              전체 삭제
            </button>
          </div>
        )}

        {isLoading && !pending && (
          <div className="loading-card" role="status">
            <p>컴포넌트를 생성하고 있습니다...</p>
            <div className="progress" aria-hidden="true">
              <div className="progress-fill" />
            </div>
            <button className="btn-stop" onClick={stop}>
              중지
            </button>
          </div>
        )}

        {visibleComponents.length === 0 && !isLoading && (
          <Window title="새 컴포넌트" label="빈 작업 영역" className="empty-state" active={false}>
            <div className="empty-body">
              <div className="empty-preview" aria-hidden="true">
                <div className="empty-card empty-card--primary" />
                <div className="empty-card" />
                <div className="empty-card empty-card--wide" />
              </div>
              <div className="empty-copy">
                <h2>새 컴포넌트를 생성해보세요.</h2>
                <p>위 입력창에 만들고 싶은 UI를 적고 Ctrl+Enter를 누르세요.</p>
              </div>
            </div>
          </Window>
        )}

        <div className="results-grid">
          {visibleComponents.map((component) => (
            <ComponentCard
              key={component.id}
              component={component}
              streaming={component.id === pending?.id}
              onStop={stop}
              onRemove={removeComponent}
              onRegenerate={handleGenerate}
              isLoading={isLoading}
            />
          ))}
        </div>
      </section>

      <footer className="taskbar" aria-label="현재 작업 상태">
        <span className="taskbar-start">
          <span className="taskbar-logo" aria-hidden="true" />
          생성기
        </span>
        <span className="taskbar-cell">Provider: {activeProvider}</span>
        <span className="taskbar-cell">컴포넌트 {components.length}개</span>
        <span className="taskbar-cell taskbar-cell--status">
          {isLoading ? '생성 중' : '대기 중'}
        </span>
        <Clock />
      </footer>
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="taskbar-cell taskbar-clock">
      {now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
    </span>
  );
}

export default App;
