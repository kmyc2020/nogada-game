/**
 * 요리 (PLAN §4.15, M8-02b): 부뚜막에서 재료 셋을 끓인다.
 *
 * - 재료의 **종류**(생선·해물·채소·산나물·밥)가 음식을 정하고, 재료 **값의 합**이 등급을 정한다.
 * - 불을 잘 볼수록 값을 더 쳐 준다. 불을 못 봐도 재료 값만큼은 나오므로 실패가 없다.
 * - 음식은 하루에 하나 먹고, 그날 내내 능력치가 오른다(`mealEffects`).
 */
import type { DishDef, Effect, GameData, GroupDef } from '../data';
import { selfStat } from './growth';
import { isSpoiled, qualityMultiplier } from './market';
import { deriveRng } from './rng';
import { STAT } from './statIds';
import type { GameState, Lot } from './state';

export interface KitchenState {
  /** 만들어 본 음식 → 가장 높은 등급 */
  known: Record<string, number>;
  /** 마지막으로 먹은 음식. 먹은 날에만 듣는다 */
  meal: { day: number; itemId: string; tier: number } | null;
}
export const NEW_KITCHEN: KitchenState = { known: {}, meal: null };

/** 고른 재료 하나(창고의 묶음에서 하나) */
export interface Ingredient {
  itemId: string;
  age: number;
  quality: number;
}

/** 바꿔 넣기(M8-07d): at번째 재료를 group 종류로 친다 */
export interface Swap {
  at: number;
  group: string;
}

/** 재료의 종류. 요리에 못 쓰는 물건이면 null */
export function groupOf(data: GameData, itemId: string): GroupDef | null {
  const item = data.itemById[itemId];
  if (!item || item.keep || item.deprecated) return null;
  const { groups } = data.cooking;
  return (
    groups.find((g) => g.items.includes(itemId)) ??
    groups.find((g) => g.categories.includes(item.category)) ??
    null
  );
}

/** 이 재료들로 나오는 음식: 위에서부터 needs가 모두 들어맞는 첫 음식 */
export function dishFor(data: GameData, itemIds: readonly string[], swap?: Swap): DishDef {
  const have: Record<string, number> = {};
  itemIds.forEach((id, i) => {
    const g = swap?.at === i ? swap.group : groupOf(data, id)?.id;
    if (g) have[g] = (have[g] ?? 0) + 1;
  });
  const { dishes } = data.cooking;
  return (
    dishes.find((d) => Object.entries(d.needs).every(([g, n]) => (have[g] ?? 0) >= n)) ??
    dishes.at(-1)!
  );
}

export const picksValue = (data: GameData, picks: readonly Ingredient[]) =>
  picks.reduce(
    (n, p) => n + (data.itemById[p.itemId]?.basePrice ?? 0) * qualityMultiplier(data, p.quality),
    0,
  );

/** 재료 값과 불 점수(0~1)로 정해지는 등급(0부터) */
export function tierFor(data: GameData, value: number, score: number): number {
  const total = value * (1 + data.cooking.fire.bonus * score);
  return data.cooking.tiers.filter((t) => total >= t.min).length - 1;
}

/** 요리에 쓸 수 있는 창고 묶음(상한 것 빼고) */
export const cookableLots = (state: GameState, data: GameData): Lot[] =>
  state.inventory.filter((l) => groupOf(data, l.itemId) && !isSpoiled(data, l.itemId, l.age));

// ── 불 보기 ─────────────────────────────────────────────────

export interface FirePlan {
  ticks: number;
  /** 고르게 나눈 때마다 알맞은 불의 세기(사이는 곧게 잇는다) */
  marks: number[];
  fire: GameData['cooking']['fire'];
}

export interface Fire {
  tick: number;
  heat: number;
  v: number;
  /** 알맞은 불이던 틱 수 */
  good: number;
}

/** 부채질을 시작하고 멈춘 틱을 번갈아 적은 것 */
export interface CookResult {
  presses: number[];
}

/** 알맞은 불은 (시드, 날, 시각, 음식)으로 정해진다 */
export function makeFirePlan(state: GameState, data: GameData, dishId: string): FirePlan {
  const { fire } = data.cooking;
  const rng = deriveRng(state.meta.seed, 'cook', state.clock.day, state.clock.hour, dishId);
  const marks = [0.35];
  while (marks.length < 7) {
    const last = marks.at(-1)!;
    marks.push(
      Math.min(0.8, Math.max(0.25, last + rng.range(0.12, 0.3) * (rng.chance(0.5) ? 1 : -1))),
    );
  }
  return { ticks: fire.ticks, marks, fire };
}

export function fireTarget(plan: FirePlan, tick: number): number {
  const at = (Math.min(tick, plan.ticks) / plan.ticks) * (plan.marks.length - 1);
  const i = Math.min(plan.marks.length - 2, Math.floor(at));
  const a = plan.marks[i]!;
  return a + (plan.marks[i + 1]! - a) * (at - i);
}

export const startFire = (): Fire => ({ tick: 0, heat: 0.2, v: 0, good: 0 });

export function stepFire(plan: FirePlan, f: Fire, fanning: boolean): Fire {
  const { up, down, drag, band } = plan.fire;
  let v = (f.v + (fanning ? up : -down)) * drag;
  let heat = f.heat + v;
  if (heat < 0 || heat > 1) {
    heat = Math.min(1, Math.max(0, heat));
    v = 0;
  }
  const tick = f.tick + 1;
  const ok = Math.abs(heat - fireTarget(plan, tick)) <= band;
  return { tick, heat, v, good: f.good + (ok ? 1 : 0) };
}

/** 0~1. need만큼 알맞은 불이면 만점 */
export const fireScore = (plan: FirePlan, f: Fire) =>
  Math.min(1, f.good / (plan.ticks * plan.fire.need));

/** 적힌 대로 다시 끓여 본 점수. 말이 안 되는 기록이면 null */
export function replayFire(plan: FirePlan, result: unknown): number | null {
  const presses = (result as CookResult | null)?.presses;
  if (!Array.isArray(presses) || presses.length > plan.ticks) return null;
  let last = -1;
  for (const t of presses as unknown[]) {
    if (!Number.isInteger(t) || (t as number) <= last || (t as number) > plan.ticks) return null;
    last = t as number;
  }
  let f = startFire();
  let i = 0;
  while (f.tick < plan.ticks) {
    while (i < presses.length && (presses[i] as number) <= f.tick) i += 1;
    f = stepFire(plan, f, i % 2 === 1);
  }
  return fireScore(plan, f);
}

// ── 먹기 ────────────────────────────────────────────────────

export const dishOf = (data: GameData, itemId: string): DishDef | undefined =>
  data.dishByItem[itemId];

/** 그 등급에서 얻는 효과(아무 변화가 없는 것은 뺀다) */
export function dishEffects(dish: DishDef, tier: number): Effect[] {
  return dish.effects.flatMap((e): Effect[] => {
    if ('add' in e) return e.add[tier] ? [{ stat: e.stat, add: e.add[tier] }] : [];
    return (e.mul[tier] ?? 1) !== 1 ? [{ stat: e.stat, mul: e.mul[tier]! }] : [];
  });
}

/** 오늘 먹은 음식(없으면 null) */
export function todaysMeal(state: GameState) {
  const { meal } = state.kitchen;
  return meal && meal.day === state.clock.day ? meal : null;
}

export function mealEffects(state: GameState, data: GameData): Effect[] {
  const meal = todaysMeal(state);
  const dish = meal && dishOf(data, meal.itemId);
  if (!dish) return [];
  // 손재주만큼 음식의 효과가 세진다(M8-07b). 정수로 더하는 것은 다 찼을 때 하나씩 오른다
  const power = 1 + selfStat(state, data, STAT.mealPower);
  return dishEffects(dish, meal.tier).map((e): Effect => {
    if ('mul' in e) return { ...e, mul: 1 + (e.mul - 1) * power };
    const add = e.add * power;
    return { ...e, add: Number.isInteger(e.add) ? Math.trunc(add + 1e-9) : add };
  });
}

/** 음식으로만 바뀌는 능력치(다른 능력치를 다 셈하지 않는다) */
export function mealStat(state: GameState, data: GameData, statId: string, base: number): number {
  return mealEffects(state, data).reduce(
    (n, e) => (e.stat !== statId ? n : 'add' in e ? n + e.add : n * e.mul),
    base,
  );
}
