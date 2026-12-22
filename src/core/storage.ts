/**
 * 창고 용량 (PLAN §4.4 장터 매매 '창고', M2-06).
 *
 * 쓰는 칸 = 가진 물건의 부피(items.json volume) × 수량의 합. 용량은 능력치 `storage.capacity`(창고 도구로 늘어남).
 * 칸이 넘치면 장터에서 사거나 소모품을 사거나 물건이 나오는 노가다를 시작할 수 없다.
 * 창고는 지역마다 따로다(M4-01). 지역 인자를 빼면 지금 있는 지역을 본다.
 * 이미 가진 물건을 버리지는 않는다(판 하나의 성과는 용량을 넘어도 다 받는다).
 */
import type { GameData } from '../data';
import { statValue } from './progression';
import type { GameState } from './state';
import { STAT } from './statIds';

export function storageUsed(
  state: GameState,
  data: GameData,
  regionId: string = state.player.regionId,
): number {
  const lots = regionId === state.player.regionId ? state.inventory : state.depots[regionId];
  return (lots ?? []).reduce((n, lot) => n + lot.qty * (data.itemById[lot.itemId]?.volume ?? 1), 0);
}

/** 그 지역 창고의 용량: 능력치 × 지역 창고 비율(regions.json storageRatio) */
export function storageCapacity(
  state: GameState,
  data: GameData,
  regionId: string = state.player.regionId,
): number {
  const ratio = data.regionById[regionId]?.storageRatio ?? 1;
  return Math.max(0, Math.floor(statValue(state, data, STAT.storageCapacity) * ratio));
}

/** 남은 칸(넘쳤으면 음수) */
export function storageFree(
  state: GameState,
  data: GameData,
  regionId: string = state.player.regionId,
): number {
  return storageCapacity(state, data, regionId) - storageUsed(state, data, regionId);
}

/** 부피 volume을 그 지역 창고에 더 들일 수 있는지 */
export function canStoreVolume(
  state: GameState,
  data: GameData,
  volume: number,
  regionId: string = state.player.regionId,
): boolean {
  return volume <= storageFree(state, data, regionId);
}

/** 지금 있는 지역 창고에 itemId를 qty개 더 들일 수 있는지 */
export function canStore(state: GameState, data: GameData, itemId: string, qty: number): boolean {
  return canStoreVolume(state, data, qty * (data.itemById[itemId]?.volume ?? 1));
}
