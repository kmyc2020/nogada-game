/**
 * 지역과 이동 (M4-01, PLAN §③ 보따리 장사).
 *   재고는 지역마다 따로 있다: `state.inventory`는 지금 있는 지역의 창고, `state.depots`는 다른 지역 창고.
 *     → 장터·의뢰·공방·노가다는 지금 있는 지역의 창고만 본다. 가게는 자리가 있는 지역의 창고에서 판다.
 *   이동: 길마다 시간과 운임이 있다. 운임 = 기본 운임 + 실은 부피 × 부피당 운임.
 *     실을 수 있는 부피는 능력치 `cargo.capacity`(운송 수단). 판 도중에는 떠날 수 없다.
 *   다른 지역의 시세는 떠날 때 본 값(`state.visits`)만 안다.
 */
import type { GameData } from '../data';
import { addToInventory, removeFromInventory } from './inventory';
import {
  freshnessMultiplier,
  marketCell,
  marketDepth,
  qualityMultiplier,
  referencePrice,
} from './market';
import { routeCut } from './hunts';
import { palsFor, palUses } from './jobs/pal';
import { favorsOf } from './petFavor';
import { soarOf, petNewsItems } from './pets';
import { isUnlocked, statValue } from './progression';
import type { RejectReason } from './events';
import type { GameState, Lot } from './state';
import { deriveRng } from './rng';
import { STAT } from './statIds';
import { canStoreVolume } from './storage';
import { canSpendHours, spend, spendHours } from './time';

/** 그 지역 창고의 묶음들(읽기). 가 본 적 없으면 빈 목록 */
export function stockAt(state: GameState, regionId: string): readonly Lot[] {
  return regionId === state.player.regionId ? state.inventory : (state.depots[regionId] ?? []);
}

/** 초안에서 그 지역 창고를 고쳐 쓴다(없으면 만든다) */
export function draftStockAt(draft: GameState, regionId: string): Lot[] {
  return regionId === draft.player.regionId ? draft.inventory : (draft.depots[regionId] ??= []);
}

/** 물건이 있는 지역과 그 창고 전부(지금 있는 지역 먼저) */
export function allStocks(
  state: GameState,
): { regionId: string; lots: readonly Lot[]; away?: true }[] {
  return [
    { regionId: state.player.regionId, lots: state.inventory },
    ...Object.entries(state.depots).map(([regionId, lots]) => ({ regionId, lots })),
    // 지고 가는 장삿짐(core/road)과 숲의 노가다 자리에서 얻은 것
    { regionId: state.player.regionId, lots: state.fields.out?.load ?? [] },
    { regionId: state.player.regionId, lots: state.fields.out?.haul ?? [] },
    // 길에 있는 내 상단의 짐(core/trade). 나이를 먹지 않는다
    ...Object.entries(state.trade.runs).map(([regionId, run]) => ({
      regionId,
      lots: run.load,
      away: true as const,
    })),
  ];
}

/** 시세표에 보일 물건인지: 어느 지역의 특산물이면 그 지역이 열린 뒤부터 */
export function isItemKnown(state: GameState, data: GameData, itemId: string): boolean {
  const category = data.itemById[itemId]?.category;
  if (category === undefined || data.itemById[itemId]!.keep) return false;
  const homes = data.regions.filter((r) => r.specialties.includes(category));
  return homes.length === 0 || homes.some((r) => isUnlocked(state, data, r.unlock));
}

export interface CargoLot {
  itemId: string;
  age: number;
  quality: number;
  qty: number;
}

export interface TripPlan {
  to: string;
  hours: number;
  /** 실은 부피와 실을 수 있는 부피 */
  volume: number;
  capacity: number;
  fare: number;
}

export function cargoVolume(data: GameData, cargo: readonly CargoLot[]): number {
  return cargo.reduce((n, c) => n + c.qty * (data.itemById[c.itemId]?.volume ?? 1), 0);
}

export function cargoCapacity(state: GameState, data: GameData): number {
  // 천마는 장삿짐을 두 배로 싣는다(M8-06d)
  const times = 1 + palUses({ pals: palsFor(state, data, data.jobs.explore.id) }, 'load');
  return Math.max(0, Math.floor(statValue(state, data, STAT.cargoCapacity) * times));
}

/** 지금 지역에서 그 지역으로 가는 길의 시간·운임. 길이 없으면 null */
export function planTrip(
  state: GameState,
  data: GameData,
  to: string,
  cargo: readonly CargoLot[] = [],
): TripPlan | null {
  const route = data.regionById[state.player.regionId]?.travel.find((r) => r.to === to);
  if (!route) return null;
  const volume = cargoVolume(data, cargo);
  const cut =
    Math.floor(statValue(state, data, STAT.travelHoursCut)) +
    routeCut(state, data, state.player.regionId, to);
  // 천마에게 부탁한 날에는 세 번까지 단숨에 난다(M9-05)
  if (favorsOf(state).flights > 0)
    return { to, hours: 0, volume, capacity: cargoCapacity(state, data), fare: 0 };
  // 새끼 용의 하늘길(M8-06e): 삯이 없고, 짐이 없으면 시간도 들지 않는다
  const soar = soarOf(state, data)?.soar;
  if (soar)
    return {
      to,
      hours: volume > 0 ? soar.hours : 0,
      volume,
      capacity: cargoCapacity(state, data),
      fare: 0,
    };
  return {
    to,
    hours: Math.max(1, route.hours - cut),
    volume,
    capacity: cargoCapacity(state, data),
    fare: Math.ceil(
      (route.fare + volume * route.farePerVolume) * statValue(state, data, STAT.travelFareMul),
    ),
  };
}

/** 떠날 수 없는 까닭(없으면 null) */
export function tripBlock(
  state: GameState,
  data: GameData,
  to: string,
  cargo: readonly CargoLot[] = [],
): RejectReason | null {
  const region = data.regionById[to];
  const plan = planTrip(state, data, to, cargo);
  if (!region || !plan) return 'no-route';
  if (region.deprecated || !isUnlocked(state, data, region.unlock)) return 'locked';
  if (state.jobs.active) return 'job-in-progress';
  if (cargo.some((c) => !Number.isInteger(c.qty) || c.qty <= 0)) return 'invalid-amount';
  if (plan.volume > plan.capacity) return 'cargo-limit';
  if (cargo.length > 0 && !canStoreVolume(state, data, plan.volume, to)) return 'depot-full';
  if (!canSpendHours(state, data, plan.hours)) return 'not-enough-time';
  if (state.player.money < plan.fare) return 'not-enough-money';
  return null;
}

// ── 다른 지역 시세 (M4-03) ─────────────────────────────────

/** 가장 최근 소식지가 나온 날(없으면 null) */
export function newsletterDay(data: GameData, day: number): number | null {
  const issued = day - (day % data.market.newsletter.interval);
  return issued > 0 ? issued : null;
}

/** 이번 소식지에 실린 그 지역 물건(시드와 날로 정해진다) */
export function newsletterItems(state: GameState, data: GameData, regionId: string): string[] {
  const issued = newsletterDay(data, state.clock.day);
  if (issued === null) return [];
  const pool = data.items
    .filter((i) => !i.deprecated && !i.keep && i.category !== 'supply' && i.category !== 'junk')
    .map((i) => i.id);
  const rng = deriveRng(state.meta.seed, 'newsletter', issued, 0, regionId);
  const picked: string[] = [];
  while (picked.length < data.market.newsletter.items && pool.length > 0) {
    picked.push(...pool.splice(rng.int(0, pool.length - 1), 1));
  }
  return picked;
}

export interface KnownPrice {
  price: number;
  /** 이 값을 본 날 */
  day: number;
  source: 'visit' | 'news' | 'bird';
}

/** 플레이어가 아는 다른 지역 시세: 까치가 물어 온 오늘 값, 떠날 때 본 값과 소식지 가운데 더 최근 것. 아는 것이 없으면 null */
export function knownPrice(
  state: GameState,
  data: GameData,
  regionId: string,
  itemId: string,
): KnownPrice | null {
  if (petNewsItems(state, data, regionId).includes(itemId)) {
    const today = marketCell(state, regionId, itemId)?.history.at(-1);
    if (today !== undefined) return { price: today, day: state.clock.day, source: 'bird' };
  }
  const visit = state.visits[regionId];
  const seen = visit?.prices[itemId];
  const issued = newsletterDay(data, state.clock.day);
  if (issued !== null && (!visit || issued > visit.day)) {
    const history = marketCell(state, regionId, itemId)?.history ?? [];
    const price = history[history.length - 1 - (state.clock.day - issued)];
    if (price !== undefined && newsletterItems(state, data, regionId).includes(itemId))
      return { price, day: issued, source: 'news' };
  }
  return visit && seen !== undefined ? { price: seen, day: visit.day, source: 'visit' } : null;
}

/**
 * 짐을 아는 시세로 판다면 받을 돈 어림(수수료·한꺼번에 팔 때 값이 떨어지는 것·품질 반영, 그 사이 시세 변화는 모름).
 * 시세를 모르는 물건은 unknown에 센다.
 */
export function estimateSale(
  state: GameState,
  data: GameData,
  regionId: string,
  cargo: readonly CargoLot[],
): { revenue: number; unknown: number } {
  let revenue = 0;
  let unknown = 0;
  const pressure = new Map<string, number>();
  for (const c of cargo) {
    const known = knownPrice(state, data, regionId, c.itemId);
    if (!known) {
      unknown += c.qty;
      continue;
    }
    const depth = marketDepth(state, data, c.itemId);
    const q = pressure.get(c.itemId) ?? 0;
    pressure.set(c.itemId, q + c.qty);
    revenue +=
      known.price *
      freshnessMultiplier(data, c.itemId, c.age) *
      qualityMultiplier(data, c.quality) *
      depth *
      (Math.exp(-q / depth) - Math.exp(-(q + c.qty) / depth)) *
      (1 - data.market.fee);
  }
  return { revenue: Math.floor(revenue), unknown };
}

/** 그 지역의 오늘 시세를 적어 둔다(떠날 때는 지금 있는 지역, 길에서 소문을 들으면 다른 지역) */
export function seePrices(
  draft: GameState,
  data: GameData,
  regionId: string = draft.player.regionId,
): void {
  const prices: Record<string, number> = {};
  for (const item of data.items) {
    if (!item.deprecated && !item.keep)
      prices[item.id] = Math.round(referencePrice(draft, data, regionId, item.id));
  }
  draft.visits[regionId] = { day: draft.clock.day, prices };
}

/** 다른 마을에 닿는다(초안 상태를 바꾼다): 떠나온 곳의 시세를 적고 창고를 바꿔 쓴다 */
export function arriveAt(draft: GameState, data: GameData, to: string): void {
  seePrices(draft, data);
  const arriving = draft.depots[to] ?? [];
  delete draft.depots[to];
  if (draft.inventory.length > 0) draft.depots[draft.player.regionId] = draft.inventory;
  draft.inventory = arriving;
  draft.player.regionId = to;
}

/** 이동한다(초안 상태를 바꾼다). tripBlock을 통과한 뒤에 부른다. 짐이 모자라면 false */
export function travel(
  draft: GameState,
  data: GameData,
  plan: TripPlan,
  cargo: readonly CargoLot[],
): boolean {
  for (const c of cargo) {
    const ok = removeFromInventory(
      draft.inventory,
      c.itemId,
      c.qty,
      (l) => l.age === c.age && l.quality === c.quality,
    );
    if (!ok) return false;
  }
  spend(draft, plan.fare);
  spendHours(draft, data, plan.hours);
  if (favorsOf(draft).flights > 0) draft.pets.favor.flights -= 1;
  arriveAt(draft, data, plan.to);
  for (const c of cargo) addToInventory(draft.inventory, c.itemId, c.qty, c.age, c.quality);
  return true;
}
