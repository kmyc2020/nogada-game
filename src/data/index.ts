/**
 * 데이터 로더: 원본 JSON을 검증해 GameData를 만든다.
 * 데이터가 잘못되었으면 예외를 던진다(배포 전에 `npm run validate:data`와 테스트가 먼저 잡는다).
 */
import { rawGameData } from './raw';
import type { RawGameData } from './schema';
import { formatIssues, validateGameData, type GameData } from './validate';

export type { GameData, DataIssue, JobDef, SlotDef } from './validate';
export type * from './schema';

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

let cached: GameData | undefined;

/** 기본 콘텐츠 데이터(한 번만 검증) */
export function getGameData(): GameData {
  cached ??= loadGameData();
  return cached;
}
