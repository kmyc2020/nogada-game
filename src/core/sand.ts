/**
 * 모래 고장(M9-60c, IDEAS 37나): 솔재에서 낙타 행렬을 따라 다녀온다. 물이 돈이라 냥은 들지도 생기지도 않는다.
 * 하루 첫걸음에만 시간이 들고, 물이 나오는 일은 저마다 하루 한 번이다. 놀이는 몇 번이든 다시 한다.
 */
import type { GameData } from '../data';
import { SAND } from '../data/sand';
import pieces from '../data/sandPieces.json';
import type { RejectReason } from './events';
import { isUnlocked } from './progression';
import type { SandState } from './sandState';
import type { GameState } from './state';
import { storageFree } from './storage';
import { canSpendHours } from './time';

export type SandWork = 'well' | 'run' | 'star' | 'dig';
export const SAND_PIECES = pieces;
export const RUINS = SAND.ruins.length;

export const wentToday = (state: GameState): boolean => state.sand.day === state.clock.day;

export function sandBlock(state: GameState, data: GameData): RejectReason | null {
  if (state.player.regionId !== SAND.region) return 'wrong-region';
  if (!isUnlocked(state, data, SAND.unlock)) return 'locked';
  if (state.jobs.active) return 'job-in-progress';
  return wentToday(state) || canSpendHours(state, data, SAND.hours) ? null : 'not-enough-time';
}

/** 물병 수 → 그날 첫 달리기에 받는 물 */
export const runWater = (score: number): number =>
  SAND.run[score >= SAND.bottles * 0.8 ? 2 : score >= SAND.bottles * 0.4 ? 1 : 0]!;

/** 지금 털 수 있는지: 첫 자리는 보이고, 다음부터는 별자리가 알려 준다. 하루에 한 자리 */
export const digWait = (s: SandState): 'all' | 'star' | 'rest' | null =>
  s.dug >= RUINS
    ? 'all'
    : s.did.includes('dig')
      ? 'rest'
      : s.dug > 0 && s.stars < s.dug
        ? 'star'
        : null;
/** 새 별자리가 떠 있는지. 드러낸 자리보다 하나만 앞서 간다 */
export const starIsNew = (s: SandState): boolean => s.stars <= s.dug && s.stars < SAND.stars.length;
/** 오늘 밤 이을 별자리: 새것, 없으면 날마다 돌아가며 */
export const starNext = (s: SandState): number =>
  starIsNew(s) ? s.stars : s.day % Math.max(1, s.stars);

/** 그 일을 마친 뒤. 화면과 규칙이 함께 쓴다. 할 수 없는 일이면 null */
export function sandAfter(s: SandState, what: SandWork, score = 0): SandState | null {
  const first = !s.did.includes(what);
  const next = { ...s, did: first ? [...s.did, what] : s.did };
  if (what === 'well') return first ? { ...next, water: s.water + SAND.well } : null;
  if (what === 'run') {
    if (!Number.isInteger(score) || score < 0 || score > SAND.bottles) return null;
    return {
      ...next,
      best: Math.max(s.best, score),
      water: s.water + (first ? runWater(score) : 0),
    };
  }
  if (what === 'star')
    return {
      ...next,
      stars: s.stars + (starIsNew(s) ? 1 : 0),
      water: s.water + (first ? SAND.star : 0),
    };
  return digWait(s) ? null : { ...next, dug: s.dug + 1 };
}

/** 물로 바꾸기: 장식은 하나씩, 먹을 것은 하루에 하나 */
export function swapBlock(s: SandState, id: string): RejectReason | null {
  const food = SAND.foods.find((f) => f.id === id);
  const piece = SAND_PIECES.find((p) => p.id === id && p.water > 0);
  const price = (food ?? piece)?.water;
  if (price === undefined) return 'nothing-here';
  if (food ? s.did.includes('food') : s.got.includes(id)) return 'already-done';
  return s.water < price ? 'not-enough-items' : null;
}
export function sandSwap(s: SandState, id: string): SandState | null {
  if (swapBlock(s, id)) return null;
  const food = SAND.foods.find((f) => f.id === id);
  const price = (food ?? SAND_PIECES.find((p) => p.id === id))!.water;
  return food
    ? { ...s, water: s.water - price, did: [...s.did, 'food'] }
    : { ...s, water: s.water - price, got: [...s.got, id] };
}
/** 먹을 것을 넣을 자리가 있는지 */
export const canCarry = (state: GameState, data: GameData): boolean => storageFree(state, data) > 0;
