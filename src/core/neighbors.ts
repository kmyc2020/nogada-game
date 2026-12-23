/**
 * 이웃 (PLAN §4.12, M8-01): 이름 있는 사람들의 부탁 셋으로 이어지는 짧은 이야기.
 *
 * - 부탁은 늘 다른 일의 것이다. 기한이 없고, 안 들어줘도 사이가 식지 않는다.
 * - 다음 부탁은 하루 지난 뒤에 한다. 다 들어주면 돈으로 못 사는 능력을 늘 얻는다(능력치 효과).
 */
import type { Effect, FavorDef, GameData, NeighborDef } from '../data';
import type { RejectReason } from './events';
import { isSpoiled } from './market';
import { companion } from './pets';
import { isUnlocked } from './progression';
import { allStocks } from './region';
import type { GameState } from './state';

export interface NeighborRecord {
  /** 들어준 부탁 수 */
  step: number;
  /** 들은 부탁 수. step보다 크면 지금 부탁을 들은 것 */
  heard: number;
  /** 마지막 부탁을 들어준 날(다음 부탁은 그다음 날부터) */
  day: number;
}
export type NeighborsState = Record<string, NeighborRecord>;

const NEW: NeighborRecord = { step: 0, heard: 0, day: 0 };
export const neighborRecord = (state: GameState, id: string): NeighborRecord =>
  state.neighbors[id] ?? NEW;

export const isNeighborDone = (state: GameState, def: NeighborDef) =>
  neighborRecord(state, def.id).step >= def.favors.length;

/** 만날 수 있는 이웃인지(한번 말을 나눴으면 늘 있다) */
export const isNeighborMet = (state: GameState, data: GameData, def: NeighborDef) =>
  state.neighbors[def.id] !== undefined || isUnlocked(state, data, def.unlock);

/** 지금 마을에 나와 있는 이웃 */
export const neighborsHere = (state: GameState, data: GameData): NeighborDef[] =>
  data.neighbors.people.filter(
    (n) => n.region === state.player.regionId && isNeighborMet(state, data, n),
  );

/** 지금 하고 있는 부탁(오늘은 쉬는 날이거나 다 들어줬으면 null) */
export function currentFavor(state: GameState, def: NeighborDef): FavorDef | null {
  const { step, day } = neighborRecord(state, def.id);
  if (step > 0 && state.clock.day <= day) return null;
  return def.favors[step] ?? null;
}

export const isFavorHeard = (state: GameState, def: NeighborDef) => {
  const { step, heard } = neighborRecord(state, def.id);
  return heard > step;
};

const freshLots = (state: GameState, data: GameData, itemId: string) =>
  state.inventory.filter((l) => l.itemId === itemId && !isSpoiled(data, l.itemId, l.age));

/** 부탁 물건마다 지금 가진 수 */
export const favorCounts = (state: GameState, data: GameData, favor: FavorDef): number[] =>
  favor.needs.map((need) =>
    need.items.reduce((n, id) => n + freshLots(state, data, id).reduce((m, l) => m + l.qty, 0), 0),
  );

export function favorBlock(state: GameState, data: GameData, favor: FavorDef): RejectReason | null {
  if (favor.withPet && !companion(state, data)) return 'no-companion';
  const have = favorCounts(state, data, favor);
  return favor.needs.some((need, i) => have[i]! < need.qty) ? 'not-enough-items' : null;
}

/** 물건을 건넨다. 섞어 낼 수 있으면 적힌 차례로, 오래된 것부터 */
export function giveFavor(
  draft: GameState,
  data: GameData,
  favor: FavorDef,
): { itemId: string; qty: number }[] {
  const given: { itemId: string; qty: number }[] = [];
  for (const need of favor.needs) {
    let left = need.qty;
    for (const itemId of need.items) {
      let qty = 0;
      const lots = freshLots(draft, data, itemId).sort(
        (a, b) => b.age - a.age || a.quality - b.quality,
      );
      for (const lot of lots) {
        const take = Math.min(lot.qty, left);
        lot.qty -= take;
        left -= take;
        qty += take;
      }
      if (qty > 0) given.push({ itemId, qty });
    }
    if (left > 0) throw new Error('부탁 물건이 모자랍니다');
  }
  draft.inventory = draft.inventory.filter((l) => l.qty > 0);
  return given;
}

/** 다 들어준 이웃이 주는 효과 */
export const neighborEffects = (state: GameState, data: GameData): Effect[] =>
  data.neighbors.people.flatMap((n) => (isNeighborDone(state, n) ? n.reward.effects : []));

/** 이 산길에서 찾을 수 있는 잃은 물건(부탁을 들었고 아직 못 찾았을 때) */
export function lostItemAt(state: GameState, data: GameData, siteId: string): string | null {
  for (const def of data.neighbors.people) {
    const lost = def.favors[neighborRecord(state, def.id).step]?.lost;
    if (lost?.site !== siteId || !isFavorHeard(state, def)) continue;
    if (!allStocks(state).some((s) => s.lots.some((l) => l.itemId === lost.item))) return lost.item;
  }
  return null;
}
