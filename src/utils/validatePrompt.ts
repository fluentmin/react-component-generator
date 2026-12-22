export const MAX_PROMPT_LENGTH = 500;

export interface PromptValidation {
  valid: boolean;
  length: number;
  error?: string;
}

/** 앞뒤 공백을 뺀 프롬프트가 최대 길이 이내인지 검증한다. 글자 수는 코드 포인트 기준이다. */
export function validatePrompt(prompt: string): PromptValidation {
  const length = Array.from(prompt.trim()).length;

  if (length > MAX_PROMPT_LENGTH) {
    return {
      valid: false,
      length,
      error: `프롬프트는 ${MAX_PROMPT_LENGTH}자까지 입력할 수 있습니다.`,
    };
  }

  return { valid: true, length };
}
