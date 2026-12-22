import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { readJson, removeJson, writeJson, type StorageArea } from '../utils/storage';

export interface PersistCodec<T> {
  /** 저장된 원본을 검증해 T로 바꾼다. 쓸 수 없는 값이면 undefined를 돌려준다. */
  decode: (raw: unknown) => T | undefined;
  /** 저장 직전 변환(예: Date를 문자열로). 생략하면 값을 그대로 저장한다. */
  encode?: (value: T) => unknown;
}

/**
 * area가 바뀌면 값을 새 저장소로 옮기고 이전 저장소의 사본은 지운다.
 * (예: 'API 키 기억하기'를 끄면 localStorage에 남은 키를 제거해야 한다.)
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  codec: PersistCodec<T>,
  area: StorageArea = 'local',
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => codec.decode(readJson(key, area)) ?? initial);

  useEffect(() => {
    writeJson(key, codec.encode ? codec.encode(value) : value, area);
    removeJson(key, area === 'local' ? 'session' : 'local');
    // codec은 모듈 상수로 넘기는 것을 전제로 하므로 의존성에서 제외한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, value, area]);

  return [value, setValue];
}
