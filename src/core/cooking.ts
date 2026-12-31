/**
 * 요리 (PLAN §4.15, M8-02b): 부뚜막에서 재료 셋을 끓인다.
 *
 * - 재료의 **종류**(생선·해물·채소·산나물·밥)가 음식을 정하고, 재료 **값의 합**이 등급을 정한다.
 * - 불을 잘 볼수록 값을 더 쳐 준다. 불을 못 봐도 재료 값만큼은 나오므로 실패가 없다.
 * - 음식은 하루에 하나 먹고, 그날 내내 능력치가 오른다(`mealEffects`).
 */
import type { DishDef, Effect, GameData, GroupDef, SecretDish } from '../data';
import type { BodyId } from './body';
import { cookTier, fameTier, fameTitle } from './fame';
import { selfStat } from './growth';
import { palsFor, palUses } from './jobs/pal';
import { isSpoiled, qualityMultiplier } from './market';
import { withOwn } from './ownDish';
import { deriveRng } from './rng';
import { STAT } from './statIds';
import type { GameState, Lot } from './state';

export interface KitchenState {
  /** 만들어 본 음식 → 가장 높은 등급 */
  known: Record<string, number>;
  /** 마지막으로 먹은 음식. 먹은 날에만 듣는다 */
  meal: EatenMeal | null;
  /** 두 그릇 상(M8-10a): 같은 날 먹은 둘째 그릇 */
  second: EatenMeal | null;
  /** 내 요리(M9-20a): 자리마다 지은 것. 규칙은 core/ownDish */
  own: ({ name: string; emoji: string; items: string[] } | null)[];
  /** 내 요리에 넣어 봐서 맛을 아는 재료 */
  tasted: string[];
  /** 음식 → 마지막 솥이 정한 몸(M9-107). 규칙은 core/mealBody */
  brews: Record<string, BodyId>;
  /** 먹고 바뀐 몸. 그날만 간다 */
  body: { day: number; id: BodyId } | null;
}
export interface EatenMeal {
  day: number;
  itemId: string;
  tier: number;
}
export const NEW_KITCHEN: KitchenState = {
  known: {},
  meal: null,
  second: null,
  own: [],
  tasted: [],
  brews: {},
  body: null,
};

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

// ── 비법 음식 (M8-10a) ──────────────────────────────────────

/** 비법 재료 가운데 넣은 것과 맞는 자리들(1·2·4를 더한 수). 셋 다 맞으면 7 */
export function secretMatch(secret: SecretDish, itemIds: readonly string[]): number {
  const left = [...itemIds];
  return secret.items.reduce((mask, id, i) => {
    const at = left.indexOf(id);
    if (at < 0) return mask;
    left.splice(at, 1);
    return mask | (1 << i);
  }, 0);
}
export const FULL_MATCH = 7;
const matched = (mask: number) => [1, 2, 4].filter((b) => mask & b).length;
export const secretRecord = (secret: SecretDish) => `recipe.${secret.item}`;

/** 쪽지를 받았는지: 문의 주인을 이겼거나, 이웃의 부탁을 다 들어주었거나, 그 분야에 이름이 났다 */
export function hasNote(state: GameState, data: GameData, { note }: SecretDish): boolean {
  if (!note) return false;
  if ('door' in note) return (state.fields.doors[note.door] ?? 0) > 0;
  if ('fame' in note) return fameTier(state, data, note.fame) >= note.tier;
  const who = data.neighbors.people.find((n) => n.id === note.neighbor);
  return !!who && (state.neighbors[note.neighbor]?.step ?? 0) >= who.favors.length;
}

/** 아는 재료 자리들. 만들어 봤거나 쪽지가 있으면 모두 */
export const secretKnown = (state: GameState, data: GameData, secret: SecretDish): number =>
  state.kitchen.known[secret.item] !== undefined || hasNote(state, data, secret)
    ? FULL_MATCH
    : (state.stats[secretRecord(secret)] ?? 0);

/** 이 비법을 끓일 솜씨가 되는지 */
export const secretSkill = (state: GameState, data: GameData, secret: SecretDish): boolean =>
  cookTier(state, data) >= (data.cooking.fame[data.cooking.tiers[secret.tier]?.rarity ?? ''] ?? 0);

/** 이 비법을 끓일 수 있는 요리사의 이름(이름난 요리사 같은) */
export const secretTitle = (data: GameData, secret: SecretDish): string =>
  fameTitle(
    data,
    data.fameByCategory.meal!,
    data.cooking.fame[data.cooking.tiers[secret.tier]?.rarity ?? ''] ?? 1,
  ) ?? '';

export interface CookPlan {
  item: string;
  /** 비법 음식이면 정해진 등급 */
  secret?: SecretDish;
  /** 이 등급보다 낮아지지 않는다(비법 음식과 하늘 상) */
  least: number;
  /** 새로 알게 된 실마리: 재료 둘이 맞은 비법과, 셋이 맞았지만 솜씨가 모자란 비법 */
  hints: { secret: SecretDish; mask: number }[];
}

/** 이 재료로 무엇이 되는지. 바꿔 넣기를 하면 비법은 나오지 않는다 */
export function planCook(
  state: GameState,
  data: GameData,
  itemIds: readonly string[],
  swap?: Swap,
): CookPlan {
  // 초전설 재료가 하나라도 들어가면 무엇과 끓여도 하늘 상이다(M8-11a)
  const { sky } = data.cooking;
  if (itemIds.some((id) => data.itemById[id]?.rarity === sky.grade))
    return { item: sky.dish.item, least: sky.tier, hints: [] };
  const { item } = dishFor(data, itemIds, swap);
  if (swap) return { item, least: 0, hints: [] };
  const all = data.cooking.secrets.map((secret) => ({
    secret,
    mask: secretMatch(secret, itemIds),
  }));
  const exact = all.find((x) => x.mask === FULL_MATCH);
  const done = exact && secretSkill(state, data, exact.secret) ? exact.secret : undefined;
  const hints = all.filter(({ secret, mask }) => {
    if (secret === exact?.secret) return !done;
    if (matched(mask) < 2) return false;
    const known = secretKnown(state, data, secret);
    return (known | mask) !== known;
  });
  return done
    ? { item: done.item, secret: done, least: done.tier, hints }
    : { item, least: 0, hints };
}

/** 천하일미(요리사 비법 3단): 귀한 음식부터 가끔 가장 높은 등급이 된다 */
export function feastTier(
  state: GameState,
  data: GameData,
  item: string,
  tier: number,
  score: number,
): number {
  const { feast, tiers } = data.cooking;
  if (cookTier(state, data) < 3 || tier < feast.from) return tier;
  // 끓이는 데는 시간이 들지 않아, 그릇마다 다르게 하려면 지금까지 끓인 수를 섞어야 한다
  const nth = `${item}/${state.stats['cooked.meals'] ?? 0}`;
  const rng = deriveRng(state.meta.seed, 'feast', state.clock.day, 0, nth);
  return rng.next() < feast.base + feast.perFire * score ? tiers.length - 1 : tier;
}

/** 달 토끼와 함께 끓이면 한 등급 위로 나온다(M8-06d) */
export const relished = (state: GameState, data: GameData, tier: number): number =>
  Math.min(
    data.cooking.tiers.length - 1,
    tier + palUses({ pals: palsFor(state, data, data.jobs.workshop.id) }, 'relish'),
  );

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
export function dishEffects(dish: Pick<DishDef, 'effects'>, tier: number): Effect[] {
  return dish.effects.flatMap((e): Effect[] => {
    if ('add' in e) return e.add[tier] ? [{ stat: e.stat, add: e.add[tier] }] : [];
    return (e.mul[tier] ?? 1) !== 1 ? [{ stat: e.stat, mul: e.mul[tier]! }] : [];
  });
}

/** 오늘 먹은 음식들(한 그릇, 두 그릇 상이면 둘) */
export const todaysMeals = (state: GameState): EatenMeal[] =>
  [state.kitchen.meal, state.kitchen.second].filter(
    (m): m is EatenMeal => m?.day === state.clock.day,
  );

/** 오늘 처음 먹은 음식(없으면 null) */
export const todaysMeal = (state: GameState): EatenMeal | null => todaysMeals(state)[0] ?? null;

/** 이 음식을 지금 더 먹을 수 있는지. 둘째 그릇은 두 그릇 상을 배운 뒤, 첫 그릇과 다른 음식으로 */
export function eatBlock(
  state: GameState,
  data: GameData,
  itemId?: string,
): 'already-ate' | 'same-dish' | null {
  const eaten = todaysMeals(state);
  if (eaten.length >= (cookTier(state, data) >= 2 ? 2 : 1)) return 'already-ate';
  return eaten.some((m) => m.itemId === itemId) ? 'same-dish' : null;
}

export function mealEffects(state: GameState, data: GameData): Effect[] {
  const meals = todaysMeals(state);
  if (meals.length === 0) return [];
  const live = withOwn(state, data);
  const effects = meals.flatMap((meal) => {
    const dish = dishOf(live, meal.itemId);
    return dish ? dishEffects(dish, meal.tier) : [];
  });
  if (effects.length === 0) return [];
  // 손재주만큼 음식의 효과가 세진다(M8-07b). 정수로 더하는 것은 다 찼을 때 하나씩 오른다
  const power = 1 + selfStat(state, data, STAT.mealPower);
  return effects.map((e): Effect => {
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
