/**
 * 수상한 사건 여섯 편 (M9-40f, IDEAS 28가): 마을 사람이 하나씩 부탁해 온다.
 * 기한이 없고 시간도 돈도 들지 않는다. 자국과 말과 답은 `ui/caseText.ts`, 판은 `minigames/case`.
 */
import type { GameData } from '../data';
import type { CaseDef } from '../data/schema';
import { isNeighborMet } from './neighbors';
import { isUnlocked } from './progression';
import type { GameState } from './state';

export interface CasesState {
  /** 이 날부터 다음 사건을 만날 수 있다 */
  day: number;
  /** 푼 사건 → 가장 잘 푼 별(1~3) */
  done: Record<string, number>;
}
export const NEW_CASES: CasesState = { day: 0, done: {} };
export const CASE_STARS = 3;

/** 틀린 수 → 별. 찍는 것보다 읽는 것이 낫다 */
export const caseStars = (misses: number): number => (misses === 0 ? 3 : misses <= 2 ? 2 : 1);

/** 다음에 만날 사건과, 아직 못 만나는 까닭(null이면 지금 기다리고 있다) */
export function nextCase(
  state: GameState,
  data: GameData,
): { def: CaseDef; wait: 'known' | 'rest' | 'folk' | null } | null {
  const { list, unlock } = data.cases;
  const left = list.filter((c) => !state.cases.done[c.id]);
  if (!left[0]) return null;
  if (!isUnlocked(state, data, unlock)) return { def: left[0], wait: 'known' };
  const def = left.find((c) =>
    c.folk.every((id) => isNeighborMet(state, data, data.neighborById[id]!)),
  );
  if (!def) return { def: left[0], wait: 'folk' };
  return { def, wait: state.clock.day < state.cases.day ? 'rest' : null };
}

/** 지금 이 마을에서 기다리는 사건 */
export function caseHere(state: GameState, data: GameData): CaseDef | null {
  if (state.player.regionId !== data.cases.region) return null;
  const next = nextCase(state, data);
  return next && next.wait === null ? next.def : null;
}
