/**
 * 조합 사전 (M8-07f, LOOP §8): 섞어서 만드는 것을 한 자리에서 찾는다. 지금은 음식과 섞어 심기.
 * 무엇이 들어가고 지금 할 수 있는지만 코어가 정하고, 검색·거르기·문구는 화면이 맡는다.
 */
import type { DishDef, GameData } from '../data';
import {
  cookableLots,
  dishEffects,
  dishFor,
  groupOf,
  picksValue,
  type Ingredient,
} from './cooking';
import { canGrow, canMix, freePlots, isFarmUnlocked } from './farm';
import { isUnlocked } from './progression';
import type { GameState } from './state';
import type { FarmConfig } from '../data';

export interface DishCombo {
  kind: 'dish';
  id: string;
  dish: DishDef;
  /** 만들어 봐서 아는 음식인지 */
  known: boolean;
  /** 지금 가진 것으로 만드는 가장 싼 재료 셋. 없으면 null */
  picks: Ingredient[] | null;
  /** 가장 높은 등급에서 오르는 능력치 */
  stats: string[];
}
export interface MixCombo {
  kind: 'mix';
  id: string;
  pair: FarmConfig['pairs'][number];
  known: boolean;
  /** 오늘 바로 심을 수 있는지 */
  ready: boolean;
}
export type Combo = DishCombo | MixCombo;

/** 이 음식이 나오는 가장 싼 재료. 앞선 음식에 걸리지 않게 나머지 자리를 채운다 */
export function dishPicks(state: GameState, data: GameData, dish: DishDef): Ingredient[] | null {
  const stock = cookableLots(state, data)
    .flatMap((l) =>
      Array.from({ length: Math.min(l.qty, data.cooking.slots) }, () => ({
        itemId: l.itemId,
        age: l.age,
        quality: l.quality,
      })),
    )
    .sort((a, b) => picksValue(data, [a]) - picksValue(data, [b]));
  const picks: Ingredient[] = [];
  const take = (ok: (i: Ingredient) => boolean) => {
    const at = stock.findIndex(ok);
    if (at < 0) return false;
    picks.push(...stock.splice(at, 1));
    return true;
  };
  for (const [group, n] of Object.entries(dish.needs))
    for (let i = 0; i < n; i++)
      if (!take((x) => groupOf(data, x.itemId)?.id === group)) return null;
  const makes = (list: readonly Ingredient[]) =>
    dishFor(
      data,
      list.map((p) => p.itemId),
    ).item === dish.item;
  while (picks.length < data.cooking.slots) if (!take((x) => makes([...picks, x]))) return null;
  return makes(picks) ? picks : null;
}

export function combos(state: GameState, data: GameData): Combo[] {
  const kitchen = isUnlocked(state, data, data.cooking.unlock);
  const mix = canMix(state, data);
  const farmHere = isFarmUnlocked(state, data) && state.player.regionId === data.farm.region;
  const canSow = farmHere && freePlots(state, data) >= 2;
  return [
    ...data.cooking.dishes.map((dish): DishCombo => ({
      kind: 'dish',
      id: dish.item,
      dish,
      known: state.kitchen.known[dish.item] !== undefined,
      picks: kitchen ? dishPicks(state, data, dish) : null,
      stats: dishEffects(dish, data.cooking.tiers.length - 1).map((e) => e.stat),
    })),
    ...data.farm.pairs.map((pair): MixCombo => ({
      kind: 'mix',
      id: pair.crops.join('+'),
      pair,
      known: mix,
      ready: mix && canSow && pair.crops.every((id) => canGrow(state, data, data.cropById[id]!)),
    })),
  ];
}
