/**
 * 장터 시세 모델 (PLAN §5.3)
 *
 *   시세      P = 기준가 × 지역 배율 × 장날 배율 × 사건 배율 × clamp(exp(X))   (계절 배율은 M3)
 *   변동      X(d+1) = (1 − θ)·X(d) + σ·ε,  ε ~ N(0,1) 시드 난수 → 플레이어 행동과 무관
 *   판매 포화 q개를 한 번에 팔 때 수입 R = P·f·D·(e^(−Q/D) − e^(−(Q+q)/D))·(1 − 수수료)
 *             f 신선도 배율, Q 최근 판매 압력(판 수량만큼 증가), D 시장 깊이
 *   회복      정산 때 Q ← Q·(1 − ρ)
 */
import type { GameData } from '../data';
import { isMarketDay, seasonPriceMultiplier } from './calendar';
import type { Fate } from './calendar';
import { createRng } from './rng';
import type { GameState, MarketCell } from './state';
import type { SettleStep } from './time';
import { isUnlocked } from './progression';
import { STAT } from './statIds';
import { worksStat } from './works';
import { eventPriceMultiplier, weatherPriceMultiplier } from './world';

// ── 신선도 ─────────────────────────────────────────────────

/** 경과 일수별 신선도 배율. 상하지 않는 물건은 1, 상했으면 0 */
export function freshnessMultiplier(data: GameData, itemId: string, age: number): number {
  const item = data.itemById[itemId];
  if (!item) return 0;
  if (item.perish === undefined) return 1;
  const profile = data.market.freshness[item.perish];
  if (!profile) return 1;
  return profile.multipliers[Math.max(0, Math.floor(age))] ?? 0;
}

/** 품질 단계 배율(M3-02). 정의되지 않은 단계는 가장 가까운 단계로 본다 */
export function qualityMultiplier(data: GameData, quality: number): number {
  const tiers = data.market.quality;
  const i = Math.max(0, Math.min(tiers.length - 1, Math.floor(quality)));
  return tiers[i]?.mul ?? 1;
}

export function isSpoiled(data: GameData, itemId: string, age: number): boolean {
  return freshnessMultiplier(data, itemId, age) === 0;
}

// ── 시세 ───────────────────────────────────────────────────

function categoryOf(data: GameData, itemId: string) {
  const item = data.itemById[itemId];
  return item ? data.market.categories[item.category] : undefined;
}

/** X의 허용 구간 [ln 최소, ln 최대] */
function xBounds(data: GameData): [number, number] {
  const [lo, hi] = data.market.priceFactorRange;
  return [Math.log(lo), Math.log(hi)];
}

/** 저장이 길어지지 않게 소수 여섯 자리까지만 둔다(값으로는 백만 분의 일) */
const trim = (n: number) => Math.round(n * 1e6) / 1e6 || 0;

function clampX(data: GameData, x: number): number {
  const [lo, hi] = xBounds(data);
  return Math.min(hi, Math.max(lo, x));
}

/** 무작위 변동 배율 exp(X) (구간으로 제한) */
export function priceFactor(data: GameData, x: number): number {
  const [lo, hi] = data.market.priceFactorRange;
  return Math.min(hi, Math.max(lo, Math.exp(x)));
}

/** 변동 없는 지역 기준가: 기준가 × 지역 배율 */
export function regionalBasePrice(data: GameData, regionId: string, itemId: string): number {
  const item = data.itemById[itemId];
  if (!item) return 0;
  const regional = data.regionById[regionId]?.priceMultipliers[item.category] ?? 1;
  return item.basePrice * regional;
}

/** 특정 날의 시세(실수, 포화·신선도·수수료 반영 전). 사건 배율은 저장 시드로 정해진다 */
export function priceOn(
  data: GameData,
  fate: Fate,
  regionId: string,
  itemId: string,
  x: number,
  day: number,
): number {
  const marketDay = isMarketDay(data, day) ? data.market.marketDay.priceMultiplier : 1;
  return (
    regionalBasePrice(data, regionId, itemId) *
    marketDay *
    seasonPriceMultiplier(data, day, itemId) *
    eventPriceMultiplier(data, fate.seed, day, itemId) *
    weatherPriceMultiplier(data, fate, day, itemId) *
    priceFactor(data, x)
  );
}

export function marketCell(
  state: GameState,
  regionId: string,
  itemId: string,
): MarketCell | undefined {
  return state.market[regionId]?.[itemId];
}

/** 오늘 시세(실수). 시세 상태가 아직 없는 물건(새로 추가된 콘텐츠)은 변동 0으로 본다 */
export function referencePrice(
  state: GameState,
  data: GameData,
  regionId: string,
  itemId: string,
): number {
  const x = marketCell(state, regionId, itemId)?.x ?? 0;
  return priceOn(data, state.meta, regionId, itemId, x, state.clock.day);
}

/** 화면에 보여 줄 오늘 시세(냥, 반올림) */
export function displayPrice(
  state: GameState,
  data: GameData,
  regionId: string,
  itemId: string,
): number {
  return Math.round(referencePrice(state, data, regionId, itemId));
}

/** 시장 깊이 D: 클수록 많이 팔아도 값이 덜 떨어진다 */
/** 장터가 하루에 받아 주는 깊이. 장터 지붕(마을 사업)이 있으면 깊어진다 */
export function marketDepth(state: GameState, data: GameData, itemId: string): number {
  const { day } = state.clock;
  const category = categoryOf(data, itemId)?.depthMultiplier ?? 1;
  const marketDay = isMarketDay(data, day) ? data.market.marketDay.depthMultiplier : 1;
  const roof = worksStat(state, data, STAT.marketDepthMul);
  return data.market.baseDepth * category * marketDay * roof;
}

// ── 판매 ───────────────────────────────────────────────────

export interface SaleQuote {
  qty: number;
  /** 수수료 전 수입(냥, 내림) */
  gross: number;
  /** 수수료(냥) */
  fee: number;
  /** 실제로 받는 돈(냥, 내림) */
  net: number;
  /** 1개당 평균 실수령(냥, 실수) */
  averageUnit: number;
  /** 첫 1개·마지막 1개의 한계 단가(수수료 전, 신선도 반영, 실수) */
  firstUnit: number;
  lastUnit: number;
  /** 포화가 없을 때 대비 비율(0~1) */
  saturation: number;
}

/**
 * q개를 지금 한꺼번에 팔 때의 수입(판매 포화 적분).
 * 화면의 '예상 수입'과 실제 판매가 같은 함수를 쓴다.
 */
export function quoteSale(
  state: GameState,
  data: GameData,
  itemId: string,
  age: number,
  qty: number,
  regionId: string = state.player.regionId,
  quality = 0,
): SaleQuote {
  const price =
    referencePrice(state, data, regionId, itemId) *
    freshnessMultiplier(data, itemId, age) *
    qualityMultiplier(data, quality);
  const depth = marketDepth(state, data, itemId);
  const pressure = marketCell(state, regionId, itemId)?.pressure ?? 0;
  const before = Math.exp(-pressure / depth);
  const after = Math.exp(-(pressure + qty) / depth);
  const rawGross = qty > 0 ? price * depth * (before - after) : 0;
  const gross = Math.floor(rawGross);
  const net = Math.floor(rawGross * (1 - data.market.fee));
  return {
    qty,
    gross,
    fee: gross - net,
    net,
    averageUnit: qty > 0 ? net / qty : 0,
    firstUnit: price * before,
    lastUnit: price * Math.exp(-(pressure + Math.max(0, qty - 1)) / depth),
    saturation: qty > 0 && price > 0 ? rawGross / (price * qty) : 1,
  };
}

/** 지금 있는 지역 장터에서 사들일 수 있는 물건인지(분류·지역 특산물·해금) */
export function isBuyable(state: GameState, data: GameData, itemId: string): boolean {
  const item = data.itemById[itemId];
  if (!item || item.deprecated || item.wild) return false;
  const { buy } = data.market;
  const local = data.regionById[state.player.regionId]?.specialties ?? [];
  if (!buy.categories.includes(item.category) && !local.includes(item.category)) return false;
  return isUnlocked(state, data, buy.unlock);
}

export interface BuyQuote {
  qty: number;
  /** 내는 돈(올림) */
  cost: number;
  averageUnit: number;
  /** 첫 개·마지막 개의 한계 단가 */
  firstUnit: number;
  lastUnit: number;
}

/**
 * qty개를 사들일 때 값(PLAN §5.3): 한계 단가 = 시세 × (1 + 스프레드) × exp(−압력 / 깊이).
 * 사들이면 압력이 qty만큼 줄어(음수로도) 값이 오른다. 사서 바로 팔면 스프레드와 수수료만큼 손해다.
 */
export function quoteBuy(
  state: GameState,
  data: GameData,
  itemId: string,
  qty: number,
  regionId: string = state.player.regionId,
): BuyQuote {
  const price = referencePrice(state, data, regionId, itemId) * (1 + data.market.buy.spread);
  const depth = marketDepth(state, data, itemId);
  const pressure = marketCell(state, regionId, itemId)?.pressure ?? 0;
  const before = Math.exp(-pressure / depth);
  const after = Math.exp(-(pressure - qty) / depth);
  const raw = qty > 0 ? price * depth * (after - before) : 0;
  const cost = Math.ceil(raw - 1e-9);
  return {
    qty,
    cost,
    averageUnit: qty > 0 ? cost / qty : 0,
    firstUnit: price * before,
    lastUnit: price * Math.exp(-(pressure - Math.max(0, qty - 1)) / depth),
  };
}

/** draft에 판매 압력을 더한다(사들일 때는 음수. 시세 상태가 없으면 만든다) */
export function addSalePressure(
  draft: GameState,
  data: GameData,
  regionId: string,
  itemId: string,
  qty: number,
): void {
  const region = (draft.market[regionId] ??= {});
  const cell = (region[itemId] ??= newCell(data, draft.meta, regionId, itemId, 0, draft.clock.day));
  cell.pressure += qty;
}

// ── 시세 상태 초기화·갱신 ───────────────────────────────────

function newCell(
  data: GameData,
  fate: Fate,
  regionId: string,
  itemId: string,
  x: number,
  day: number,
): MarketCell {
  const first = trim(x);
  return {
    x: first,
    pressure: 0,
    history: [Math.round(priceOn(data, fate, regionId, itemId, first, day))],
  };
}

/** 정상 상태에서의 X 표준편차: σ / √(1 − (1 − θ)²) */
function stationarySd(volatility: number, meanReversion: number): number {
  const keep = 1 - meanReversion;
  const denom = 1 - keep * keep;
  return denom > 0 ? volatility / Math.sqrt(denom) : volatility;
}

/** 새 게임의 시세: 지역·물건마다 정상 분포에서 첫 변동값을 뽑는다(시드 결정론) */
export function initMarket(
  data: GameData,
  seed: string,
  day = 1,
): Record<string, Record<string, MarketCell>> {
  const market: Record<string, Record<string, MarketCell>> = {};
  for (const region of data.regions) {
    const cells: Record<string, MarketCell> = {};
    for (const item of data.items) {
      if (item.deprecated || item.keep) continue; // 팔지 않는 물건은 시세가 없다
      const category = data.market.categories[item.category];
      const sd = category ? stationarySd(category.volatility, category.meanReversion) : 0;
      const eps = createRng(seed, 'market.init', region.id, item.id).normal();
      cells[item.id] = newCell(
        data,
        { seed, called: null },
        region.id,
        item.id,
        clampX(data, sd * eps),
        day,
      );
    }
    market[region.id] = cells;
  }
  return market;
}

/**
 * 7. 시세 갱신: 판매 압력 회복 → 평균 회귀 무작위 변동 → 다음 날 시세 기록.
 * 난수는 (시드, 날짜, 지역, 물건)으로만 정해져 플레이어 행동과 무관하다.
 */
/** 디버그 '시세 고정' 깃발(state.flags). 켜져 있으면 정산 때 시세 변동(X)을 멈춘다 */
export const MARKET_FROZEN_FLAG = 'debug.marketFrozen';

export const marketStep: SettleStep = {
  order: 7,
  name: '시세',
  run(draft, { data, day, rng }) {
    const keepPressure = 1 - data.market.pressureRecovery;
    const nextDay = day + 1;
    for (const region of data.regions) {
      const cells = (draft.market[region.id] ??= {});
      for (const item of data.items) {
        if (item.deprecated || item.keep) continue; // 팔지 않는 물건은 시세가 없다
        const cell = (cells[item.id] ??= newCell(data, draft.meta, region.id, item.id, 0, day));
        const category = data.market.categories[item.category];
        cell.pressure = trim(cell.pressure * keepPressure);
        if (category && !draft.flags[MARKET_FROZEN_FLAG]) {
          const eps = rng('market', `${region.id}|${item.id}`).normal();
          cell.x = trim(
            clampX(data, (1 - category.meanReversion) * cell.x + category.volatility * eps),
          );
        }
        cell.history.push(
          Math.round(priceOn(data, draft.meta, region.id, item.id, cell.x, nextDay)),
        );
        const extra = cell.history.length - data.market.historyDays;
        if (extra > 0) cell.history.splice(0, extra);
      }
    }
  },
};
