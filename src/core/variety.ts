/**
 * 하루 첫 판 덤 (M8-02a, PLAN §4.14): 노가다마다 그날 처음 직접 한 판은 덤이 붙는다.
 * 한 가지만 되풀이하는 것보다 이것저것 하는 편이 낫게 한다. 빠른 작업에는 붙지 않는다.
 */
import type { GameData } from '../data';
import { deriveRng } from './rng';
import { onJob } from './gems';
import { statValue } from './progression';
import { STAT } from './statIds';
import type { GameState } from './state';

/** 지금 이 노가다를 직접 하면 붙는 덤 비율(없으면 0) */
export function firstRoundRate(state: GameState, data: GameData, jobId: string): number {
  if ((state.today.jobs[jobId] ?? 0) > 0) return 0;
  const rate = data.mastery.firstRound.rate[jobId] ?? 0;
  return rate && rate * statValue(onJob(state, jobId), data, STAT.firstRoundMul);
}

export interface FirstRoundBonus {
  items: { itemId: string; qty: number }[];
  money: number;
}

/** 덤: 얻은 것 × 비율(끝수는 시드로 정한 확률로 올림). 희귀품은 늘지 않는다 */
export function firstRoundBonus(
  state: GameState,
  data: GameData,
  jobId: string,
  items: readonly { itemId: string; qty: number }[],
  money: number,
): FirstRoundBonus | null {
  const rate = firstRoundRate(state, data, jobId);
  if (rate <= 0) return null;
  return bonusAt(state, data, rate, items, money, 'first-round', 0, jobId);
}

/** 손재주 덤(M8-07b): 직접 한 판에서 얻은 물건이 더 붙는다 */
export function handBonus(
  state: GameState,
  data: GameData,
  jobId: string,
  items: readonly { itemId: string; qty: number }[],
): FirstRoundBonus | null {
  const rate = statValue(state, data, STAT.roundYield);
  if (rate <= 0) return null;
  return bonusAt(state, data, rate, items, 0, 'hand', state.clock.hour, jobId);
}

function bonusAt(
  state: GameState,
  data: GameData,
  rate: number,
  items: readonly { itemId: string; qty: number }[],
  money: number,
  stream: string,
  hour: number,
  jobId: string,
): FirstRoundBonus | null {
  const rng = deriveRng(state.meta.seed, stream, state.clock.day, hour, jobId);
  const { excludeTags } = data.mastery.firstRound;
  const more = items.flatMap(({ itemId, qty }) => {
    const item = data.itemById[itemId];
    if (!item || item.keep || item.rarity || item.tags.some((t) => excludeTags.includes(t)))
      return [];
    const n = qty * rate;
    const extra = Math.floor(n) + (rng.chance(n % 1) ? 1 : 0);
    return extra > 0 ? [{ itemId, qty: extra }] : [];
  });
  const paid = Math.floor(money * rate);
  return more.length > 0 || paid > 0 ? { items: more, money: paid } : null;
}
