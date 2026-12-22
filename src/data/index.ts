/** 콘텐츠 데이터의 입구. 화면·코어·시뮬은 여기서만 가져온다 */
import { loadGameData } from './load';
import type { GameData } from './validate';

export type { GameData, DataIssue, JobDef, SlotDef } from './validate';
export type * from './schema';

let cached: GameData | undefined;

/** 기본 콘텐츠 데이터(한 번만 읽는다) */
export function getGameData(): GameData {
  cached ??= loadGameData();
  return cached;
}
