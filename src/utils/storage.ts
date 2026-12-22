/** localStorage 접근 실패(차단, 손상된 값, 용량 초과)는 모두 삼켜서 앱이 멈추지 않게 한다. */
export function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 실패는 무시한다. 새로고침 시 유지되지 않을 뿐 동작에는 영향이 없다.
  }
}
