/**
 * 집 전시대 (M8-07e): 이웃 대패가 달아 준다. 아끼는 귀한 것을 올려 두면 그 일에서 귀한 것이 더 잘 나온다.
 * 팔거나 재료로 쓸지, 올려 두고 다음 것을 부를지 고르는 자리다. 언제든 도로 내릴 수 있다.
 */
import type { Effect, GameData } from '../data';
import { fieldOfItem } from './fame';
import { statValue } from './progression';
import { gradeRank, lotRarity } from './rarity';
import type { GameState } from './state';
import { STAT } from './statIds';

export interface ShelfItem {
  itemId: string;
  quality: number;
  /** 올려 둔 동안에는 나이를 먹지 않는다 */
  age: number;
}

export const shelfRoom = (state: GameState, data: GameData): number =>
  statValue(state, data, STAT.homeShelf);

/** 이 물건을 올려 두면 오르는 운. 그 분야의 일이 없는 것(음식)이나 흔한 것은 0 */
export function shelfLuck(data: GameData, itemId: string, quality: number): number {
  const grade = lotRarity(data, itemId, quality);
  const jobs = fieldOfItem(data, itemId)?.jobs ?? [];
  return grade && jobs.length > 0 ? data.rarity.shelf[grade] : 0;
}

/** 전시대에 올려 둘 만한 재고. 등급이 높은 것부터 */
export const shelfable = (state: GameState, data: GameData) =>
  state.inventory
    .filter((l) => l.qty > 0 && shelfLuck(data, l.itemId, l.quality) > 0)
    .sort(
      (a, b) =>
        gradeRank(data, lotRarity(data, b.itemId, b.quality)) -
        gradeRank(data, lotRarity(data, a.itemId, a.quality)),
    );

export const shelfEffects = (state: GameState, data: GameData): Effect[] =>
  state.shelf.flatMap(({ itemId, quality }) => {
    const add = shelfLuck(data, itemId, quality);
    return (fieldOfItem(data, itemId)?.jobs ?? []).flatMap((job): Effect[] => {
      const stat = data.rarity.luck[job];
      return stat && add > 0 ? [{ stat, add }] : [];
    });
  });
