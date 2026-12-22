export type StorageArea = 'local' | 'session';

const getArea = (area: StorageArea): Storage => (area === 'session' ? sessionStorage : localStorage);

/** 저장소 접근 실패(차단, 손상된 값, 용량 초과)는 모두 삼켜서 앱이 멈추지 않게 한다. */
export function readJson(key: string, area: StorageArea = 'local'): unknown {
  try {
    const raw = getArea(area).getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown, area: StorageArea = 'local'): void {
  try {
    getArea(area).setItem(key, JSON.stringify(value));
  } catch {
    // 저장 실패는 무시한다. 새로고침 시 유지되지 않을 뿐 동작에는 영향이 없다.
  }
}

export function removeJson(key: string, area: StorageArea): void {
  try {
    getArea(area).removeItem(key);
  } catch {
    // 삭제 실패도 무시한다.
  }
}
