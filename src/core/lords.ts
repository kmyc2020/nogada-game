/**
 * 물의 주인(M9-20a): 낚시터마다 배보다 큰 고기가 하나씩 산다.
 *
 * - 좋아하는 하늘과 미끼가 맞아야 올라온다. 틀리면 무엇이 맞았는지는 남아 다음에 좁혀진다.
 * - 하루에 한 자리에서 한 번. 바로 불러낸 날에는 놓쳐도 다시 부를 수 있다.
 * - 겨루기의 규칙은 lordFight.ts(판과 함께 받는다). 여기서는 부르는 것과 얻는 것만 정한다.
 */
import type { Effect, GameData } from '../data';
import type { LordDef } from '../data/schema';
import type { RejectReason } from './events';
import { createRng } from './rng';
import type { GameState } from './state';
import { canSpendHours } from './time';
import { isJobClosedByWeather, weatherOn } from './world';

export interface LordsState {
  /** 마지막으로 불러 본 날 */
  tried: Record<string, number>;
  /** 알아낸 것(1 = 좋아하는 미끼, 2 = 좋아하는 하늘) */
  known: Record<string, number>;
  /** 가장 큰 것(cm) */
  best: Record<string, number>;
  /** 끌어 올린 횟수 */
  wins: Record<string, number>;
  /** 지금 겨루는 자리 */
  at: string | null;
}
export const NEW_LORDS: LordsState = { tried: {}, known: {}, best: {}, wins: {}, at: null };
export const KNOWS_BAIT = 1;
export const KNOWS_SKY = 2;

export const lordOf = (data: GameData, zoneId: string): LordDef | undefined =>
  data.jobs.fishing.lords.find((l) => l.zone === zoneId);

/** 오늘 하늘이 그 주인의 마음에 드는지 */
export const lordSkyToday = (state: GameState, data: GameData, lord: LordDef): boolean =>
  lord.skies.includes(weatherOn(data, state.meta, state.clock.day).id);

export function lordBlock(
  state: GameState,
  data: GameData,
  zoneId: string,
  bait: string,
): RejectReason | null {
  const lord = lordOf(data, zoneId);
  const zone = data.zoneById[zoneId];
  if (!lord || !zone) return 'unknown-zone';
  if (zone.region !== state.player.regionId) return 'wrong-region';
  if (state.jobs.active) return 'job-in-progress';
  if (state.lords.at) return 'lord-waiting';
  if (!state.tools.equipped[data.jobs.fishing.toolSlot]) return 'no-tool';
  if (isJobClosedByWeather(data, state.meta, state.clock.day, data.jobs.fishing.id))
    return 'weather-closed';
  if (state.lords.tried[zoneId] === state.clock.day) return 'already-done';
  if (!data.jobs.fishing.baits.some((b) => b.item === bait)) return 'unknown-item';
  if (!state.inventory.some((l) => l.itemId === bait && l.qty > 0)) return 'not-enough-items';
  return canSpendHours(state, data, data.jobs.fishing.lordHours) ? null : 'not-enough-time';
}

/** 판의 씨앗. 하다 나가도 같은 판을 처음부터 다시 한다 */
export const lordSeed = (state: GameState, zoneId: string): string =>
  `${state.meta.seed}/${state.stats['lords.calls'] ?? 0}/${zoneId}`;

/** 이번에 올라온 주인의 크기(cm). 이길수록 더 큰 것이 온다 */
export function lordSize(state: GameState, lord: LordDef): number {
  const [min, max] = lord.size;
  const wins = Math.min(4, state.lords.wins[lord.zone] ?? 0);
  const at = createRng(lordSeed(state, lord.zone), 'size').next();
  return Math.round(min + (max - min) * (wins * 0.12 + at * 0.52));
}

/** 이긴 주인이 남긴 힘. 한 번만 이겨도 늘 듣는다 */
export const lordEffects = (state: GameState, data: GameData): Effect[] =>
  data.jobs.fishing.lords.filter((l) => state.lords.wins[l.zone]).flatMap((l) => l.power);
