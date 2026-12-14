/** 상태에서 계산하는 파생값. 저장하지 않는다 */
import type { GameData } from '../data';
import { freshnessMultiplier, referencePrice } from './market';
import type { GameState } from './state';

/** 재고 평가액(냥, 내림): 현재 지역 시세 × 신선도 × 평가 비율 */
export function inventoryValue(state: GameState, data: GameData): number {
  const ratio = data.game.netWorth.inventoryRatio;
  let total = 0;
  for (const lot of state.inventory) {
    const price = referencePrice(state, data, state.player.regionId, lot.itemId);
    total += price * freshnessMultiplier(data, lot.itemId, lot.age) * ratio * lot.qty;
  }
  return Math.floor(total);
}

/** 도구 장부가(냥, 내림): 가진 도구 구입가 × 장부가 비율 */
export function toolBookValue(state: GameState, data: GameData): number {
  const ratio = data.game.netWorth.toolBookValueRatio;
  let total = 0;
  for (const id of state.tools.owned) total += (data.toolById[id]?.price ?? 0) * ratio;
  return Math.floor(total);
}

/** 순자산 = 현금 + 예금 + 재고 평가액 + 도구 장부가 (− 대출: M3) */
export function netWorth(state: GameState, data: GameData): number {
  return (
    state.player.money +
    state.bank.deposit +
    inventoryValue(state, data) +
    toolBookValue(state, data)
  );
}

/** 물건별 보유 수량 합계 */
export function itemCount(state: GameState, itemId: string): number {
  let n = 0;
  for (const lot of state.inventory) if (lot.itemId === itemId) n += lot.qty;
  return n;
}

/** 하루에 남은 활동 시간(시) */
export function hoursLeft(state: GameState, data: GameData): number {
  return Math.max(0, data.game.calendar.dayEndHour - state.clock.hour);
}
