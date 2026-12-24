/**
 * 내 요리 (M9-20a): 재료 셋의 맛을 섞어 새 음식을 짓고 이름을 붙인다.
 *
 * - 재료마다 맛이 하나 있다. 같은 맛이 많을수록 그 힘이 세지고, 어울리는 두 맛이 만나면 힘이 하나 더 붙는다.
 * - 등급은 여느 요리처럼 재료 값과 불이 정한다.
 * - 지은 음식은 여섯 자리(`cooking.own.items`) 가운데 하나에 남는다. 이름과 힘은 상태에 있으므로
 *   `withOwn`이 콘텐츠의 빈자리를 채운 사본을 만들어 규칙과 화면이 여느 음식처럼 쓰게 한다.
 */
import { isDraft } from 'immer';
import type { DishDef, GameData, ItemDef, TasteDef } from '../data';
import { cookableLots, groupOf, todaysMeals, type Ingredient } from './cooking';
import type { RejectReason } from './events';
import type { GameState } from './state';

export interface OwnDish {
  name: string;
  emoji: string;
  /** 재료 셋(가나다 차례) */
  items: string[];
}

export const OWN_NAME_MAX = 10;
/** 불 보기 계획의 이름(makeFirePlan) */
export const OWN_FIRE = 'own';
const tidy = (name: string) =>
  [...name.replace(/\s+/g, ' ').trim()].slice(0, OWN_NAME_MAX).join('').trim();

/** 재료의 맛. 맛을 따로 적지 않은 재료는 첫 맛(새 재료를 넣어도 다른 데이터를 고치지 않게) */
export const tasteOf = (data: GameData, itemId: string): TasteDef | null =>
  data.cooking.own.tastes.find((t) => t.items.includes(itemId)) ??
  (groupOf(data, itemId) ? data.cooking.own.tastes[0]! : null);

/** 든 맛과 그 수(많은 것부터) */
export function tastesIn(data: GameData, itemIds: readonly string[]) {
  const { tastes } = data.cooking.own;
  return tastes
    .map((taste) => ({ taste, n: itemIds.filter((id) => tasteOf(data, id) === taste).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
}

/** 만난 맛 짝 */
export function tastePairs(data: GameData, itemIds: readonly string[]) {
  const ids = new Set(tastesIn(data, itemIds).map((x) => x.taste.id));
  return data.cooking.own.pairs.filter((p) => p.tastes.every((t) => ids.has(t)));
}

type TierEffect = DishDef['effects'][number];
const WHOLE = 1e-9;

/** 능력치가 본디 정수인지(하나 더 던지기 같은 것) */
const isWhole = (data: GameData, stat: string) => {
  const like = data.cooking.dishes.flatMap((d) => d.effects).find((e) => e.stat === stat);
  return !!like && 'add' in like && like.add.every(Number.isInteger);
};

function scaled(data: GameData, e: TierEffect, n: number): TierEffect {
  if ('mul' in e)
    return { stat: e.stat, mul: e.mul.map((x) => Math.round((1 + (x - 1) * n) * 1000) / 1000) };
  const whole = isWhole(data, e.stat);
  return {
    stat: e.stat,
    add: e.add.map((x) =>
      whole ? Math.floor(x * n + 0.35 + WHOLE) : Math.round(x * n * 100) / 100,
    ),
  };
}

/** 이 재료로 지은 음식의 힘(등급마다) */
export function ownEffects(data: GameData, itemIds: readonly string[]): TierEffect[] {
  const { pure } = data.cooking.own;
  return [
    ...tastesIn(data, itemIds).map(({ taste, n }) =>
      scaled(data, taste.effect, n === data.cooking.slots ? n * pure : n),
    ),
    ...tastePairs(data, itemIds).map((p) => p.effect),
  ];
}

const sorted = (itemIds: readonly string[]) => [...itemIds].sort();

/** 같은 재료로 지어 둔 자리. 없으면 -1 */
export const ownSlotOf = (state: GameState, itemIds: readonly string[]): number => {
  const key = sorted(itemIds).join();
  return state.kitchen.own.findIndex((d) => d?.items.join() === key);
};

/** 새 요리를 남길 빈자리. 없으면 -1 */
export function freeOwnSlot(state: GameState, data: GameData): number {
  return data.cooking.own.items.findIndex((_, i) => !state.kitchen.own[i]);
}

/** 이름을 붙이기 전의 이름: 가장 짙은 맛 + 가장 많은 재료 종류 */
export function plainName(data: GameData, itemIds: readonly string[]): string {
  const taste = tastesIn(data, itemIds)[0]?.taste.name ?? '';
  const groups = itemIds.map((id) => groupOf(data, id)?.name ?? '');
  const main = [...groups].sort(
    (a, b) => groups.filter((x) => x === b).length - groups.filter((x) => x === a).length,
  )[0]!;
  return tidy(`${taste} ${main.replace(/·.*/, '')} 요리`);
}

/** 솥에 넣은 재료를 요리로 적는다. 자리는 부르는 쪽이 정한다 */
export const makeOwn = (data: GameData, itemIds: readonly string[]): OwnDish => ({
  name: plainName(data, itemIds),
  emoji: data.cooking.own.emojis[0]!,
  items: sorted(itemIds),
});

/** 이름과 그림을 고친 것. 빈 이름이나 없는 그림이면 그대로 둔다 */
export const renamed = (data: GameData, dish: OwnDish, name: string, emoji: string): OwnDish => ({
  ...dish,
  name: tidy(name) || dish.name,
  emoji: data.cooking.own.emojis.includes(emoji) ? emoji : dish.emoji,
});

/** 지우지 못하는 까닭: 남은 그릇이 있거나(다른 고을 창고까지) 오늘 먹었다 */
export function forgetBlock(state: GameState, data: GameData, slot: number): RejectReason | null {
  const itemId = data.cooking.own.items[slot];
  if (!itemId || !state.kitchen.own[slot]) return 'unknown-item';
  const left = [state.inventory, ...Object.values(state.depots)].some((lots) =>
    lots.some((l) => l.itemId === itemId && l.qty > 0),
  );
  return left || todaysMeals(state).some((m) => m.itemId === itemId) ? 'own-in-use' : null;
}

/** 지어 둔 요리의 재료를 창고에서 고른다. 모자라면 null */
export function ownPicks(state: GameState, data: GameData, dish: OwnDish): Ingredient[] | null {
  const stock = cookableLots(state, data)
    .map((l) => ({ ...l }))
    .sort((a, b) => a.quality - b.quality || b.age - a.age);
  const picks: Ingredient[] = [];
  for (const id of dish.items) {
    const lot = stock.find((l) => l.itemId === id && l.qty > 0);
    if (!lot) return null;
    lot.qty -= 1;
    picks.push({ itemId: id, age: lot.age, quality: lot.quality });
  }
  return picks;
}

type Own = GameState['kitchen']['own'];
const cache = new WeakMap<GameData, WeakMap<Own, GameData>>();
/** 채운 콘텐츠 → 무엇으로 채웠는지 */
const filled = new WeakMap<GameData, { base: GameData; own: Own }>();

/**
 * 지은 음식이 제 이름과 힘을 갖춘 콘텐츠. 지은 것이 없으면 받은 것을 그대로 돌려준다.
 * 이미 채운 콘텐츠를 다시 넣어도 된다.
 */
export function withOwn(state: GameState, data: GameData): GameData {
  const { own } = state.kitchen;
  const from = filled.get(data);
  // 규칙이 고치는 중인 상태(immer draft)에서는 처음에 채운 것을 그대로 쓴다
  if (from && (from.own === own || isDraft(own))) return data;
  const base = from?.base ?? data;
  if (!own.some(Boolean)) return base;
  let made = cache.get(base);
  if (!made) cache.set(base, (made = new WeakMap()));
  const seen = made.get(own);
  if (seen) return seen;
  const itemById: Record<string, ItemDef> = { ...base.itemById };
  const dishByItem: Record<string, DishDef> = { ...base.dishByItem };
  base.cooking.own.items.forEach((id, i) => {
    const dish = own[i];
    if (!dish) return;
    itemById[id] = { ...base.itemById[id]!, name: dish.name, emoji: dish.emoji };
    const needs: Record<string, number> = {};
    for (const item of dish.items) {
      const g = groupOf(base, item)?.id;
      if (g) needs[g] = (needs[g] ?? 0) + 1;
    }
    dishByItem[id] = {
      ...base.dishByItem[id]!,
      way: tastesIn(base, dish.items)[0]?.taste.way ?? base.dishByItem[id]!.way,
      needs,
      items: dish.items,
      effects: ownEffects(base, dish.items),
    };
  });
  const out: GameData = {
    ...base,
    itemById,
    dishByItem,
    items: base.items.map((x) => itemById[x.id]!),
  };
  made.set(own, out);
  filled.set(out, { base, own });
  return out;
}
