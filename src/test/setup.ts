import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// 각 테스트 후 렌더된 DOM을 정리해 테스트 간 격리를 보장한다.
afterEach(() => {
  cleanup();
});

// localStorage 기반 상태가 테스트 간에 새지 않도록 매번 비운다.
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
