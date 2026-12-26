/**
 * 수레 길(M9-84): 창고의 물건을 보따리로 묶어 싣고 숲길을 끌고 가 판다.
 * 값은 싣는 때 정해지고(파는 고을의 지금 시세), 닿았을 때 남은 보따리만큼 받는다. 판은 어떻게 갔는지만 돌려준다.
 */
import type { GameData } from '../data';
import { cartData, type CartDef, type CartStep } from '../data/cart';
import type { RejectReason } from './events';
import { isSpoiled, quoteSale } from './market';
import { companions, petForm, petGrade, petLevel, type Pet } from './pets';
import { isUnlocked } from './progression';
import { cargoCapacity, type CargoLot } from './region';
import { roadTo } from './road';
import type { GameState } from './state';
import { minutesLeftOf } from './time';

export const CART_MARKET = 'market';
/** 짐을 지키는 펫의 기세. 싸움 펫이 없으면 none */
export type CartPower = 'none' | 'cower' | CartStep;

export interface CartRoute {
  /** 'market'(고개 너머 장)이거나 고장 */
  to: string;
  /** 지나는 숲, 차례로 */
  fields: string[];
  /** 물빛나루 쪽으로 되짚어 온다 */
  back: boolean;
  minutes: number;
  /** 값을 매기는 고을과 덤 */
  region: string;
  mul: number;
}
export interface CartBundle extends CargoLot {
  worth: number;
}
export interface CartReport {
  to: string;
  cart: string;
  /** 고른 물건 */
  items: readonly string[];
  /** 실은 수와, 그 가운데 남은 보따리(아래에서 위로 0부터) */
  layers: number;
  kept: readonly number[];
  /** 주운 돈주머니 */
  sacks: number;
  /** 끝까지 갔는가 */
  done: boolean;
}

export function cartRoutes(state: GameState, data: GameData): CartRoute[] {
  const here = state.player.regionId;
  const { market, road } = cartData;
  const out: CartRoute[] = [];
  if (here === market.from && isUnlocked(state, data, data.fieldById[market.field]!.unlock))
    out.push({
      to: CART_MARKET,
      fields: [market.field],
      back: false,
      minutes: market.minutes,
      region: here,
      mul: market.mul,
    });
  for (const { to } of data.regionById[here]?.travel ?? []) {
    const region = data.regionById[to]!;
    const way =
      !region.deprecated && isUnlocked(state, data, region.unlock) && roadTo(state, data, to);
    if (way) out.push({ ...way, to, back: here !== market.from, region: to, mul: road.mul });
  }
  return out;
}

export const canPull = (data: GameData, pet: Pet): boolean => {
  const { grown, any } = cartData.pullers;
  const grade = petGrade(pet.def);
  return (
    grade === 'legend' ||
    grade === 'mythic' ||
    any.includes(pet.own.kind) ||
    (grown.includes(pet.own.kind) && cartForm(data, pet) > 0)
  );
};
/** 수레를 끌 펫: 곁의 둘 가운데 약한 쪽. 센 녀석은 지킨다 */
export const pullerOf = (state: GameState, data: GameData): Pet | null =>
  companions(state, data)
    .filter((p) => p.own.hp > 0 && canPull(data, p))
    .sort((a, b) => guardMight(data, a) - guardMight(data, b))[0] ?? null;

export const ownedCarts = (state: GameState): CartDef[] =>
  cartData.carts.filter((c) => !c.tool || state.tools.owned.includes(c.tool));

/** 자란 단계(0부터). 전설까지는 두 번, 초전설은 네 번 */
export function cartForm(data: GameData, pet: Pet): number {
  // 강아지는 국을 먹고 자란 모습 그대로(M9-75)
  if (pet.own.kind === 'pet.puppy') return Math.min(2, pet.own.form);
  const grade = petGrade(pet.def);
  if (grade === 'mythic') return petForm(data, pet);
  const { steps } = data.pets.grades[grade];
  const level = petLevel(data, pet);
  return [steps[2]!, steps[4]!].filter((n) => level >= n).length;
}

const might = (data: GameData, pet: Pet): number =>
  cartData.power[petGrade(pet.def)][cartForm(data, pet)]!;

/** 짐을 지키는 펫. 싸움 펫만 나선다. 센 녀석이 앞에 */
export const cartGuards = (state: GameState, data: GameData): Pet[] =>
  companions(state, data)
    .filter((p) => p.own.hp > 0 && cartData.fighters.includes(p.own.kind))
    .sort((a, b) => might(data, b) - might(data, a));

const guardMight = (data: GameData, pet: Pet): number =>
  cartData.fighters.includes(pet.own.kind) ? might(data, pet) : 0;

export interface CartTeam {
  puller: Pet | null;
  guards: Pet[];
  /** 끄는 녀석이 혼자 지키기까지 한다. 도적이 나오면 수레를 세우고 나선다 */
  lone: boolean;
  power: CartPower;
}
/** 누가 끌고 누가 지키는가 */
export function cartTeam(state: GameState, data: GameData, pull: boolean): CartTeam {
  const puller = pull ? pullerOf(state, data) : null;
  const all = cartGuards(state, data);
  const rest = all.filter((p) => p.own.no !== puller?.own.no);
  const lone = rest.length === 0 && all.length > 0;
  const guards = lone ? all : rest;
  return { puller, guards, lone, power: cartPower(data, guards) };
}

export function cartPower(data: GameData, guards: readonly Pet[]): CartPower {
  if (guards.length === 0) return 'none';
  const k = guards.reduce((n, p) => n + might(data, p), 0) / cartData.foe;
  const { steps } = cartData;
  // 더한 값이 끝자리에서 어긋나지 않게
  const over = (n: number) => k > n + 1e-9;
  if (k >= steps.bow - 1e-9) return 'bow';
  if (k >= steps.sweep - 1e-9) return 'sweep';
  return over(steps.block) ? 'block' : over(steps.hold) ? 'hold' : 'cower';
}

/** 실을 수 있는 물건의 종류(상한 것과 못 파는 것은 뺀다) */
export const cartItems = (state: GameState, data: GameData): string[] => [
  ...new Set(
    state.inventory
      .filter((l) => !data.itemById[l.itemId]!.keep && !isSpoiled(data, l.itemId, l.age))
      .map((l) => l.itemId),
  ),
];
export const cartPicked = (state: GameState, data: GameData): string[] =>
  cartItems(state, data).filter((id) => cartData.trade.includes(data.itemById[id]!.category));

/** 보따리 하나에 드는 부피. 좋은 수레가 있으면 커진다 */
function roomOf(state: GameState, data: GameData): number {
  const best = Math.max(...ownedCarts(state).map((c) => c.layers));
  return Math.max(cartData.room, Math.floor(cargoCapacity(state, data) / best));
}

/**
 * 보따리로 묶는다: 지금 가장 값나가는 것부터 층 수만큼. 같은 물건을 거듭 고르면 값이 떨어진 채로 다시 견준다.
 * 아래가 싸고 위가 비싸다.
 */
export function packCart(
  state: GameState,
  data: GameData,
  route: Pick<CartRoute, 'region' | 'mul'>,
  layers: number,
  items: readonly string[],
): CartBundle[] {
  const room = roomOf(state, data);
  const sold = new Map<string, number>();
  const lots = state.inventory
    .filter((l) => items.includes(l.itemId) && cartItems(state, data).includes(l.itemId))
    .filter((l) => !isSpoiled(data, l.itemId, l.age))
    .map((l) => ({ ...l, left: l.qty }));
  const offer = (lot: (typeof lots)[number]): CartBundle => {
    const { itemId, age, quality } = lot;
    const each = Math.max(1, Math.floor(room / data.itemById[itemId]!.volume));
    const qty = Math.min(lot.left, each);
    const before = sold.get(itemId) ?? 0;
    const upTo = (n: number) => quoteSale(state, data, itemId, age, n, route.region, quality).net;
    const worth = Math.max(1, Math.round((upTo(before + qty) - upTo(before)) * route.mul));
    return { itemId, age, quality, qty, worth };
  };
  const offers = lots.map(offer);
  const out: CartBundle[] = [];
  while (out.length < layers) {
    let best = -1;
    for (const [i, o] of offers.entries())
      if (o.qty > 0 && (best < 0 || o.worth > offers[best]!.worth)) best = i;
    if (best < 0) break;
    const got = offers[best]!;
    out.push(got);
    lots[best]!.left -= got.qty;
    sold.set(got.itemId, (sold.get(got.itemId) ?? 0) + got.qty);
    for (const [i, lot] of lots.entries()) if (lot.itemId === got.itemId) offers[i] = offer(lot);
  }
  return out.sort((a, b) => a.worth - b.worth);
}

/** 도둑이 떨군 돈주머니 하나의 값: 실은 것이 값질수록 크다 */
export const sackOf = (worth: number): number =>
  Math.max(cartData.sack.min, Math.round(worth * cartData.sack.share));

export function cartBlock(
  state: GameState,
  data: GameData,
  to: string,
  cart: string,
): RejectReason | null {
  const route = cartRoutes(state, data).find((r) => r.to === to);
  if (!route) return 'no-route';
  if (state.jobs.active || state.fields.out) return 'job-in-progress';
  const def = ownedCarts(state).find((c) => c.id === cart);
  if (!def) return 'tool-not-owned';
  if (def.pull && !pullerOf(state, data)) return 'unknown-pet';
  return minutesLeftOf(state, data) < route.minutes ? 'not-enough-time' : null;
}
