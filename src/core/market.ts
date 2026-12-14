/**
 * 시세·신선도 (PLAN §5.3). M1-05에서는 순자산 계산에 필요한 기본 함수만 둔다.
 * 시세 변동·장날·판매 포화·기록은 M1-07에서 채운다.
 */
import type { GameData } from '../data';
import type { GameState } from './state';

/** 경과 일수별 신선도 배율. 상하지 않는 물건은 1, 상했으면 0 */
export function freshnessMultiplier(data: GameData, itemId: string, age: number): number {
  const item = data.itemById[itemId];
  if (!item) return 0;
  if (item.perish === undefined) return 1;
  const profile = data.market.freshness[item.perish];
  if (!profile) return 1;
  return profile.multipliers[Math.max(0, Math.floor(age))] ?? 0;
}

export function isSpoiled(data: GameData, itemId: string, age: number): boolean {
  return freshnessMultiplier(data, itemId, age) === 0;
}

/** 지역의 오늘 기준 시세(판매 포화·수수료 반영 전, 실수) */
export function referencePrice(
  state: GameState,
  data: GameData,
  regionId: string,
  itemId: string,
): number {
  const item = data.itemById[itemId];
  if (!item) return 0;
  const region = data.regionById[regionId];
  const regional = region?.priceMultipliers[item.category] ?? 1;
  const x = state.market[regionId]?.[itemId]?.x ?? 0;
  return item.basePrice * regional * Math.exp(x);
}
