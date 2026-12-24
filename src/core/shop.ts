/**
 * 가게 (M3-06, PLAN §가게·§5.3 (5)).
 * - 자리를 빌리면 진열 칸마다 물건(품질)과 값을 정한다. 물건은 창고 재고에서 바로 나간다(옮겨 두지 않음).
 * - 점원이 있으면 정산 1단계에서 자동으로 판다: 손님 수 N ~ 포아송(λ), λ = 기본 × 유동 인구 × 평판 × 장날.
 *   손님은 진열 칸 하나를 고르고(빈 칸이면 그냥 간다), 지불 의사 W = 지금 장터 한계 값 × 품질 × 신선도
 *   × exp(μ + σZ)가 값 이상이면 1~3개를 산다. 판 만큼 장터 판매 압력이 오른다(장터와 같은 수요).
 * - 비싸게 받으면 개당 이익↑·판매량↓ → 가격에 대해 이익의 내부 최적점이 생긴다(expectedSlotSales).
 * - 정산 6단계에서 임대료·일당을 낸다: 현금 → 모자라면 예금. 그래도 모자라면 가게를 비운다(빚을 만들지 않음).
 */
import type { GameData, ShopSpot } from '../data';
import { isMarketDay } from './calendar';
import { regularCrowd } from './guests';
import { nightShop } from './hunts';
import { removeFromInventory } from './inventory';
import {
  addSalePressure,
  freshnessMultiplier,
  isSpoiled,
  marketCell,
  marketDepth,
  qualityMultiplier,
  referencePrice,
} from './market';
import { isUnlocked, priced, statValue } from './progression';
import { postCustomers } from './posts';
import { draftStockAt, stockAt } from './region';
import { changeReputation } from './reputation';
import type { Rng } from './rng';
import type { GameState, ShopDayReport, ShopSlot, ShopSlotReport } from './state';
import { STAT } from './statIds';
import { earn, spend, type SettleStep } from './time';
import { recordCraftSale } from './workshop';

export function isShopUnlocked(state: GameState, data: GameData): boolean {
  return isUnlocked(state, data, data.shop.unlock);
}

/** 빌린 가게 자리(없으면 null) */
export function currentSpot(state: GameState, data: GameData): ShopSpot | null {
  return state.shop.spotId ? (data.spotById[state.shop.spotId] ?? null) : null;
}

/** 진열 칸에 정할 수 있는 값의 상한(냥): 기준가 × 상한 배율 × 품질 배율 */
export function maxShopPrice(data: GameData, itemId: string, quality: number): number {
  const item = data.itemById[itemId];
  if (!item) return 0;
  return Math.max(
    1,
    Math.ceil(item.basePrice * data.shop.maxPriceRatio * qualityMultiplier(data, quality)),
  );
}

/** 진열 칸이 팔 수 있는 재고(상하지 않은 같은 물건·품질 묶음의 합) */
export function shopStock(
  state: GameState,
  data: GameData,
  itemId: string,
  quality: number,
): number {
  const region = currentSpot(state, data)?.region ?? state.player.regionId;
  return stockAt(state, region)
    .filter((l) => l.itemId === itemId && l.quality === quality && !isSpoiled(data, itemId, l.age))
    .reduce((n, l) => n + l.qty, 0);
}

/** 하루 평균 손님 수 λ */
export function shopCustomerRate(
  state: GameState,
  data: GameData,
  spot: ShopSpot,
  day: number = state.clock.day,
): number {
  const { sales } = data.shop;
  const marketDay = isMarketDay(data, day) ? sales.marketDay : 1;
  return (
    sales.customers *
    spot.traffic *
    statValue(state, data, STAT.shopCustomersMul) *
    marketDay *
    postCustomers(state, data) *
    regularCrowd(state, data) *
    nightShop(state, data)
  );
}

/**
 * 지금 장터에서 이 물건 한 개의 값(품질·신선도·판매 압력 반영, 실수): 손님 지불 의사의 기준.
 * 장터에 많이 풀린 물건은 가게 손님도 덜 쳐준다.
 */
export function shopReferenceUnit(
  state: GameState,
  data: GameData,
  regionId: string,
  itemId: string,
  quality: number,
  age: number,
): number {
  const pressure = marketCell(state, regionId, itemId)?.pressure ?? 0;
  const depth = marketDepth(state, data, itemId);
  return (
    referencePrice(state, data, regionId, itemId) *
    qualityMultiplier(data, quality) *
    freshnessMultiplier(data, itemId, age) *
    Math.exp(-pressure / depth)
  );
}

/** 표준정규 누적분포(Abramowitz–Stegun 7.1.26, 오차 1.5e-7) */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t *
    (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** 값 price를 부른 칸에서 손님 한 명이 살 확률(기준 값 unit일 때) */
export function buyProbability(data: GameData, unit: number, price: number): number {
  if (unit <= 0) return 0;
  const { wtpMu, wtpSigma } = data.shop.sales;
  return 1 - normalCdf((Math.log(price / unit) - wtpMu) / wtpSigma);
}

/**
 * 한 진열 칸의 하루 기대 판매량(재고 제한 없음): 칸에 오는 손님 × 평균 개수 × 살 확률.
 * 가격-이익 곡선 확인(시뮬·테스트)용. 화면에는 보여 주지 않는다(판매 보고서로 찾는 퍼즐).
 */
export function expectedSlotSales(
  state: GameState,
  data: GameData,
  spot: ShopSpot,
  unit: number,
  price: number,
): number {
  const [lo, hi] = data.shop.sales.qty;
  const perSlot = shopCustomerRate(state, data, spot) / spot.slots;
  return perSlot * ((lo + hi) / 2) * buyProbability(data, unit, price);
}

/** 포아송 난수(크누스) */
export function poisson(rng: Rng, mean: number): number {
  if (mean <= 0) return 0;
  const limit = Math.exp(-mean);
  let k = 0;
  let p = rng.next();
  while (p > limit) {
    k += 1;
    p *= rng.next();
  }
  return k;
}

function emptySlotReport(slot: ShopSlot): ShopSlotReport {
  return {
    itemId: slot.itemId,
    quality: slot.quality,
    price: slot.price,
    visitors: 0,
    sold: 0,
    revenue: 0,
    missedPrice: 0,
    missedStock: 0,
  };
}

/** 가게 하루 판매(초안 상태를 바꾼다). 점원이 없으면 문을 열지 않는다 */
export function runShopDay(draft: GameState, data: GameData, rng: Rng): ShopDayReport | null {
  const spot = currentSpot(draft, data);
  if (!spot) return null;
  const slots = draft.shop.slots;
  const report: ShopDayReport = {
    spotId: spot.id,
    open: draft.shop.clerk,
    customers: 0,
    browsed: 0,
    slots: slots.flatMap((s) => (s ? [emptySlotReport(s)] : [])),
    revenue: 0,
    rent: 0,
    wage: 0,
    reputation: 0,
    evicted: false,
  };
  if (!draft.shop.clerk) return report;

  // 칸 번호 → 보고서 줄
  const lineOf: (ShopSlotReport | null)[] = [];
  let line = 0;
  for (const s of slots) lineOf.push(s ? report.slots[line++]! : null);

  const { sales } = data.shop;
  // 가게가 있는 지역의 창고에서 판다(M4-01: 주인이 다른 지역에 있어도)
  const stock = draftStockAt(draft, spot.region);
  const n = poisson(rng, shopCustomerRate(draft, data, spot));
  report.customers = n;
  let fairValue = 0;
  let soldValue = 0;
  let soldQty = 0;
  for (let c = 0; c < n; c++) {
    const index = rng.int(0, spot.slots - 1);
    const slot = slots[index];
    const rep = lineOf[index];
    const z = rng.normal();
    const want = rng.int(sales.qty[0], sales.qty[1]);
    if (!slot || !rep) {
      report.browsed += 1;
      continue;
    }
    rep.visitors += 1;
    // 가장 오래된(상하지 않은) 묶음부터 판다
    const lot = stock
      .filter(
        (l) =>
          l.qty > 0 &&
          l.itemId === slot.itemId &&
          l.quality === slot.quality &&
          !isSpoiled(data, l.itemId, l.age),
      )
      .sort((a, b) => b.age - a.age)[0];
    if (!lot) {
      rep.missedStock += 1;
      continue;
    }
    const unit = shopReferenceUnit(draft, data, spot.region, slot.itemId, slot.quality, lot.age);
    const wtp = unit * Math.exp(sales.wtpMu + sales.wtpSigma * z);
    if (slot.price > wtp) {
      rep.missedPrice += 1;
      continue;
    }
    const have = shopStock(draft, data, slot.itemId, slot.quality);
    const qty = Math.min(want, have);
    const age = lot.age;
    removeFromInventory(
      stock,
      slot.itemId,
      qty,
      (l) => l.quality === slot.quality && !isSpoiled(data, l.itemId, l.age),
    );
    addSalePressure(draft, data, spot.region, slot.itemId, qty);
    recordCraftSale(draft, data, slot.itemId, qty);
    const revenue = slot.price * qty;
    rep.sold += qty;
    rep.revenue += revenue;
    report.revenue += revenue;
    soldQty += qty;
    soldValue += revenue;
    fairValue +=
      referencePrice(draft, data, spot.region, slot.itemId) *
      qualityMultiplier(data, slot.quality) *
      freshnessMultiplier(data, slot.itemId, age) *
      qty;
  }
  if (report.revenue > 0) {
    earn(draft, report.revenue);
    draft.stats['earned.shop'] = (draft.stats['earned.shop'] ?? 0) + report.revenue;
    draft.stats['shop.sold'] = (draft.stats['shop.sold'] ?? 0) + soldQty;
  }

  // 평판: 많이 팔았을 때만, 판 값 ÷ 시세
  const repRule = data.shop.reputation;
  if (soldQty >= repRule.minSold && fairValue > 0) {
    const ratio = soldValue / fairValue;
    const delta =
      ratio >= repRule.gougeRatio
        ? repRule.gougeLoss
        : ratio <= repRule.fairRatio
          ? repRule.fairGain
          : 0;
    if (delta !== 0) {
      const before = draft.player.reputation;
      report.reputation = changeReputation(draft, data, delta) - before;
    }
  }
  return report;
}

/** 오늘 밤 낼 임대료·일당 */
export function shopUpkeep(state: GameState, data: GameData): { rent: number; wage: number } {
  const spot = currentSpot(state, data);
  if (!spot) return { rent: 0, wage: 0 };
  return {
    rent: priced(state, data, STAT.priceRent, spot.rent),
    wage: state.shop.clerk ? data.shop.clerk.wage : 0,
  };
}

/** 가게를 비운다(진열·점원도 없어진다) */
export function closeShop(draft: GameState): void {
  draft.shop = { spotId: null, slots: [], clerk: false };
}

/** 정산 1단계: 가게 자동 판매 */
export const shopSalesStep: SettleStep = {
  order: 1,
  name: '가게 판매',
  run(draft, { data, report, rng }) {
    report.shop = runShopDay(draft, data, rng('shop'));
  },
};

/** 정산 6단계: 임대료·일당. 현금 → 예금 순으로 내고, 모자라면 가게를 비운다 */
export const shopUpkeepStep: SettleStep = {
  order: 6,
  name: '가게 임대료·일당',
  run(draft, { data, report }) {
    const spot = currentSpot(draft, data);
    if (!spot || !report.shop) return;
    const { rent, wage } = shopUpkeep(draft, data);
    const due = rent + wage;
    const cash = Math.max(0, draft.player.money);
    if (cash + draft.bank.deposit < due) {
      report.shop.evicted = true;
      closeShop(draft);
      return;
    }
    const fromDeposit = Math.max(0, due - cash);
    draft.bank.deposit -= fromDeposit;
    draft.player.money += fromDeposit;
    spend(draft, due);
    report.shop.rent = rent;
    report.shop.wage = wage;
    draft.stats['spent.shop'] = (draft.stats['spent.shop'] ?? 0) + due;
  },
};
