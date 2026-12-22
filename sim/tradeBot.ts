/**
 * 보따리 장사와 일꾼 고용의 판단(M4-08): 봇이 G4부터 쓴다. 상태를 바꾸지 않는 순수 계산만 둔다.
 * - 짐 고르기: 살 때 값·팔 때 값이 살수록·팔수록 나빠지므로, 부피당 이익이 가장 큰 물건부터 한 개씩 담는다.
 * - 다른 지역 시세는 플레이어가 아는 값(마지막 방문·소식지)만 쓰고, 모르면 평소 값(지역 기준가)으로 본다.
 */
import type { GameData, WorkSite } from '../src/data';
import { isCropInSeason } from '../src/core/farm';
import {
  freshnessMultiplier,
  isBuyable,
  marketCell,
  marketDepth,
  qualityMultiplier,
  referencePrice,
  regionalBasePrice,
} from '../src/core/market';
import { knownPrice, stockAt, type CargoLot } from '../src/core/region';
import type { GameState, Lot } from '../src/core/state';
import { steadyState } from '../src/core/workers';

export interface LegPlan {
  /** 가진 물건 중 실을 것 */
  own: CargoLot[];
  /** 출발지에서 사서 실을 것(물건 ID → 수량) */
  buy: Map<string, number>;
  buyCost: number;
  volume: number;
  /** 여기서 팔거나 두는 것보다 더 버는 돈(부피당 운임까지 뺌) */
  profit: number;
}

/** 그 지역에서 지금(또는 아는 대로) 받을 단가 */
export function priceSeen(state: GameState, data: GameData, regionId: string, itemId: string) {
  if (regionId === state.player.regionId) return referencePrice(state, data, regionId, itemId);
  return (
    knownPrice(state, data, regionId, itemId)?.price ?? regionalBasePrice(data, regionId, itemId)
  );
}

export function planLeg(
  state: GameState,
  data: GameData,
  opts: {
    from: string;
    to: string;
    capacity: number;
    farePerVolume: number;
    /** 물건을 사는 데 쓸 수 있는 돈 */
    budget: number;
    /** 싣지 않고 남길 물건 */
    keep: ReadonlySet<string>;
  },
): LegPlan {
  const { from, to, capacity, farePerVolume, keep } = opts;
  const day = state.clock.day;
  const fee = 1 - data.market.fee;
  const plan: LegPlan = { own: [], buy: new Map(), buyCost: 0, volume: 0, profit: 0 };
  // 살 수 있는지는 출발지에 있을 때의 규칙(특산물)으로 본다
  const atFrom =
    from === state.player.regionId
      ? state
      : { ...state, player: { ...state.player, regionId: from } };
  type Option = {
    itemId: string;
    volume: number;
    depth: number;
    lot: Lot | null;
    here: number;
    there: number;
    pHere: number;
    used: number;
  };
  const options: Option[] = [];
  /** 물건마다 도착지에 이미 팔기로 한 수(같은 물건의 여러 묶음이 값을 함께 떨어뜨린다) */
  const sent = new Map<string, number>();
  const pressureThere = (id: string) => marketCell(state, to, id)?.pressure ?? 0;
  const add = (itemId: string, lot: Lot | null) => {
    const item = data.itemById[itemId];
    if (!item || item.deprecated || keep.has(itemId) || item.category === 'supply') return;
    const quality = qualityMultiplier(data, lot?.quality ?? 0);
    const fresh = freshnessMultiplier(data, itemId, lot?.age ?? 0);
    if (fresh === 0) return;
    options.push({
      itemId,
      volume: item.volume,
      depth: marketDepth(data, itemId, day),
      lot,
      here: priceSeen(state, data, from, itemId) * quality * fresh,
      there: priceSeen(state, data, to, itemId) * quality * fresh * fee,
      pHere: marketCell(state, from, itemId)?.pressure ?? 0,
      used: 0,
    });
  };
  for (const lot of stockAt(state, from)) add(lot.itemId, lot);
  for (const item of data.items) if (isBuyable(atFrom, data, item.id)) add(item.id, null);

  for (;;) {
    let best: { o: Option; gain: number; cost: number } | null = null;
    for (const o of options) {
      if (o.lot && o.used >= o.lot.qty) continue;
      if (plan.volume + o.volume > capacity) continue;
      const n = sent.get(o.itemId) ?? 0;
      const revenue = o.there * Math.exp(-(pressureThere(o.itemId) + n + 0.5) / o.depth);
      const left = o.lot ? o.lot.qty - o.used : 0;
      // 가진 것은 여기서 팔 때의 마지막 한 개 값, 사는 것은 다음 한 개 값과 견준다
      const cost = o.lot
        ? o.here * fee * Math.exp(-(o.pHere + left - 0.5) / o.depth)
        : o.here * (1 + data.market.buy.spread) * Math.exp(-(o.pHere - o.used - 0.5) / o.depth);
      if (!o.lot && plan.buyCost + cost > opts.budget) continue;
      const gain = revenue - cost - o.volume * farePerVolume;
      if (gain > 0 && (!best || gain / o.volume > best.gain / best.o.volume))
        best = { o, gain, cost };
    }
    if (!best) break;
    const { o, gain, cost } = best;
    o.used += 1;
    sent.set(o.itemId, (sent.get(o.itemId) ?? 0) + 1);
    plan.volume += o.volume;
    plan.profit += gain;
    if (!o.lot) plan.buyCost += cost;
  }
  for (const o of options) {
    if (o.used === 0) continue;
    if (o.lot)
      plan.own.push({ itemId: o.itemId, age: o.lot.age, quality: o.lot.quality, qty: o.used });
    else plan.buy.set(o.itemId, o.used);
  }
  return plan;
}

/**
 * 채취 일터에 crewSize명(새내기)이 오래 일할 때 하루 판매액 어림: 자리 잡은 생산량을 날마다 팔 때 값이 떨어지는 것까지.
 * 날마다 q개씩 팔면 판매 압력이 쌓여 파는 동안 평균 (q + q/2)만큼 눌린다(하루 회복률 50%).
 */
export function gatherRevenue(
  data: GameData,
  site: Extract<WorkSite, { kind: 'gather' }>,
  crewSize: number,
  sellRegion: string,
  day: number,
  farePerVolume = 0,
): number {
  if (crewSize <= 0) return 0;
  const products = site.products.filter((p) => {
    const crop = data.farm.crops.find((c) => c.item === p.item);
    return !crop || isCropInSeason(data, crop, day);
  });
  const total = products.reduce((n, p) => n + p.weight, 0);
  if (total === 0) return 0;
  const crew = Array.from({ length: crewSize }, () => ({ days: 0 }));
  const { output } = steadyState(data, site, crew);
  const recovery = data.market.pressureRecovery;
  return products.reduce((sum, p) => {
    const q = (output * p.weight) / total;
    const depth = data.market.baseDepth * categoryDepth(data, p.item);
    const pressure = (q * (1 - recovery)) / recovery + q / 2;
    const unit =
      regionalBasePrice(data, sellRegion, p.item) *
      (1 - data.market.fee) *
      Math.exp(-pressure / depth);
    return sum + q * Math.max(0, unit - (data.itemById[p.item]?.volume ?? 1) * farePerVolume);
  }, 0);
}

function categoryDepth(data: GameData, itemId: string): number {
  const category = data.itemById[itemId]?.category;
  return category === undefined ? 1 : (data.market.categories[category]?.depthMultiplier ?? 1);
}

/** 그 일터에 한 명 더 두면 하루에 더 버는 돈(일당을 뺀 몫) */
export function hireGain(
  data: GameData,
  site: WorkSite,
  crewSize: number,
  day: number,
  homeRegion: string,
): number {
  if (site.kind !== 'gather') return -site.wage;
  const fare =
    site.region === homeRegion
      ? 0
      : (data.regionById[site.region]?.travel.find((r) => r.to === homeRegion)?.farePerVolume ?? 0);
  const at = (n: number) => gatherRevenue(data, site, n, homeRegion, day, fare);
  return at(crewSize + 1) - at(crewSize) - site.wage;
}
