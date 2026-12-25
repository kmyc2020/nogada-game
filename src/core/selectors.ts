/** 상태에서 계산하는 파생값. 저장하지 않는다 */
import type { GameData } from '../data';
import { freshnessMultiplier, qualityMultiplier, referencePrice } from './market';
import type { GameState, Lot } from './state';
import { assetBookValue } from './works';

/** 재고 평가액(냥, 내림): 물건이 있는 지역의 시세 × 신선도 × 품질 × 평가 비율. 모든 지역 창고의 합 */
export function inventoryValue(state: GameState, data: GameData): number {
  let total = stockValue(state, data, state.player.regionId, state.inventory);
  for (const [regionId, lots] of Object.entries(state.depots))
    total += stockValue(state, data, regionId, lots);
  const { out } = state.fields;
  for (const lots of out ? [out.load, out.haul] : [])
    total += stockValue(state, data, state.player.regionId, lots);
  // 길에 있는 내 상단의 짐은 닿을 마을의 값으로
  for (const [to, run] of Object.entries(state.trade.runs))
    total += stockValue(state, data, to, run.load);
  return total;
}

/** 한 지역 창고의 평가액(냥, 내림) */
export function stockValue(
  state: GameState,
  data: GameData,
  regionId: string,
  lots: readonly Lot[],
): number {
  const ratio = data.game.netWorth.inventoryRatio;
  let total = 0;
  for (const lot of lots) {
    const price = referencePrice(state, data, regionId, lot.itemId);
    total +=
      price *
      freshnessMultiplier(data, lot.itemId, lot.age) *
      qualityMultiplier(data, lot.quality) *
      ratio *
      lot.qty;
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

/** 순자산 = 현금 + 예금(자유·정기 원금) + 재고 평가액 + 도구·설비 장부가 − 대출(원금 + 쌓인 이자, M3-08) */
export function netWorth(state: GameState, data: GameData): number {
  const loan = state.bank.loan;
  return (
    state.player.money +
    state.bank.deposit +
    state.bank.terms.reduce((n, t) => n + t.amount, 0) +
    inventoryValue(state, data) +
    toolBookValue(state, data) +
    assetBookValue(state, data) -
    (loan ? loan.principal + loan.interest : 0)
  );
}

/** 지금 있는 지역의 물건별 보유 수량 합계 */
export function itemCount(state: GameState, itemId: string): number {
  let n = 0;
  for (const lot of state.inventory) if (lot.itemId === itemId) n += lot.qty;
  return n;
}

export { hoursLeftOf as hoursLeft } from './time';
