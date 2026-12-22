/**
 * 원본 JSON을 검증해 GameData를 만든다. 데이터가 잘못되었으면 예외를 던진다.
 * 배포판에서는 `vite.config.ts`가 이 파일을 '이미 검증해 싸 둔 데이터를 푸는 코드'로 바꾼다(M7-06).
 */
import { rawGameData } from './raw';
import type { RawGameData } from './schema';
import { formatIssues, validateGameData, type GameData } from './validate';

export class DataValidationError extends Error {
  constructor(readonly issues: ReturnType<typeof validateGameData> & { ok: false }) {
    super(`콘텐츠 데이터 검증 실패\n${formatIssues(issues.issues)}`);
    this.name = 'DataValidationError';
  }
}

export function loadGameData(raw: RawGameData = rawGameData): GameData {
  const result = validateGameData(raw);
  if (!result.ok) throw new DataValidationError(result);
  return result.data;
}
