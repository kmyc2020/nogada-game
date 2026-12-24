/**
 * 달구고 두드리기(M9-20a): 무기의 등·날·끝을 골라 두드려 제 모양을 만든다.
 *
 * - 시간 제한이 없는 차례 놀이다. 달굼마다 식을수록 덜 늘어나고, 빛나는 자리는 두 배로 늘어난다.
 * - 같은 자리를 세 번 잇달아 치면 금이 가 도로 줄어든다. 일찍 다시 달구면 남은 타를 버리고 금 걱정이 사라진다.
 * - 빛나는 자리는 씨앗으로 정해진다. 코어는 친 차례만 받아 다시 계산하므로 화면이 점수를 꾸밀 수 없다.
 */
import type { GameData, ToolDef } from '../data';
import type { CombatConfig, ForgeConfig } from '../data/schema';
import type { RejectReason } from './events';
import { hasIngredients, smithTier, toolPrice, type Ingredient } from './gear';
import { createRng } from './rng';
import type { GameState } from './state';

/** 등(무겁게) / 날(날카롭게) / 끝(길게) */
export type Spot = 0 | 1 | 2;
export const SPOTS = [0, 1, 2] as const;
export type Shape = [number, number, number];
/** 한 번에 하는 일. 다시 달구면 이번 달굼의 남은 타를 버린다 */
export type Strike = Spot | 'heat';

export type ForgeRules = Pick<ForgeConfig, 'heats' | 'gain' | 'crackAt' | 'crackLoss' | 'tiers'>;

export interface ForgeGame {
  rules: ForgeRules;
  /** 몇째 달굼(0부터)과 그 안에서 몇 타째 */
  heat: number;
  hit: number;
  points: Shape;
  /** 잇달아 친 자리와 횟수 */
  last: Spot | null;
  streak: number;
  /** 치는 차례마다 빛나는 자리 */
  glow: readonly Spot[];
  /** 지금까지 친 횟수(빛의 차례) */
  struck: number;
  over: boolean;
  /** 방금 한 일(그림) */
  beat: { spot: Spot; gain: number; bright: boolean; crack: boolean } | null;
}

export function startForge(rules: ForgeRules, seed: string): ForgeGame {
  const rng = createRng(seed, 'forge');
  const glow: Spot[] = [];
  for (let i = 0; i < rules.heats * rules.gain.length; i++) {
    // 같은 자리가 세 번 잇달아 빛나면 빛을 따라가다 꼭 금이 간다
    const barred = glow.at(-1) === glow.at(-2) ? glow.at(-1) : undefined;
    glow.push(rng.pick(SPOTS.filter((s) => s !== barred))!);
  }
  return {
    rules,
    heat: 0,
    hit: 0,
    points: [0, 0, 0],
    last: null,
    streak: 0,
    glow,
    struck: 0,
    over: false,
    beat: null,
  };
}

/** 이 자리를 치면 금이 가는지 */
export const willCrack = (g: ForgeGame, spot: Spot): boolean =>
  g.last === spot && g.streak + 1 >= g.rules.crackAt;

/** 이 자리를 치면 늘어나는 만큼(금이 가면 줄어드는 만큼) */
export const gainAt = (g: ForgeGame, spot: Spot): number =>
  willCrack(g, spot)
    ? -Math.min(g.rules.crackLoss, g.points[spot])
    : g.rules.gain[g.hit]! * (g.glow[g.struck] === spot ? 2 : 1);

/** 다시 달굴 수 있는지: 한 번이라도 친 뒤, 달굼이 남았을 때 */
export const canHeat = (g: ForgeGame): boolean =>
  !g.over && g.hit > 0 && g.heat + 1 < g.rules.heats;

const nextHeat = (g: ForgeGame): ForgeGame =>
  g.heat + 1 < g.rules.heats
    ? { ...g, heat: g.heat + 1, hit: 0, last: null, streak: 0 }
    : { ...g, over: true };

export function strike(g: ForgeGame, act: Strike): ForgeGame {
  if (g.over) return g;
  if (act === 'heat') return canHeat(g) ? { ...nextHeat(g), beat: null } : g;
  const crack = willCrack(g, act);
  const gain = gainAt(g, act);
  const points: Shape = [...g.points];
  points[act] += gain;
  const after: ForgeGame = {
    ...g,
    points,
    hit: g.hit + 1,
    struck: g.struck + 1,
    last: act,
    streak: crack ? 0 : g.last === act ? g.streak + 1 : 1,
    beat: { spot: act, gain, bright: !crack && g.glow[g.struck] === act, crack },
  };
  return after.hit >= g.rules.gain.length ? nextHeat(after) : after;
}

export const tierOf = (rules: Pick<ForgeRules, 'tiers'>, points: number): number =>
  rules.tiers.filter((t) => points >= t).length;
export const shapeOf = (g: ForgeGame): Shape => g.points.map((p) => tierOf(g.rules, p)) as Shape;

/** 친 차례를 처음부터 다시 계산한 모양 */
export const forgedShape = (rules: ForgeRules, seed: string, strikes: readonly Strike[]): Shape =>
  shapeOf(strikes.reduce(strike, startForge(rules, seed)));

// ── 무기에 붙는 힘 ───────────────────────────────────────────

export const toolShape = (state: GameState, toolId: string): Shape | null =>
  state.gear.shape[toolId] ?? null;

/** 이름 앞에 붙는 말: 가장 많이 두드린 쪽. 셋이 고르면 '고른' */
export function shapeWord(data: GameData, shape: Shape | null): string | null {
  if (!shape) return null;
  const top = Math.max(...shape);
  if (top === 0) return null;
  const { ways, even } = data.gear.forge;
  if (Math.min(...shape) === top) return even;
  return ways[shape.indexOf(top)]!.word;
}

/** 그냥 치기·모아치기의 피해와 닿는 거리에 곱하는 배율 */
export interface ShapePower {
  light: number;
  heavy: number;
  reach: number;
}

/** 모양이 싸움에 곱하는 배율. 모양이 없으면 null */
export function shapeMods(data: GameData, shape: Shape | null): ShapePower | null {
  if (!shape?.some((t) => t > 0)) return null;
  const mods = { light: 1, heavy: 1, reach: 1 };
  shape.forEach((tier, way) => {
    const power = data.gear.forge.ways[way]!.tiers[tier - 1];
    if (!power) return;
    mods.light *= power.light ?? 1;
    mods.heavy *= power.heavy ?? 1;
    mods.reach *= power.reach ?? 1;
  });
  return mods;
}

/** 두드린 모양을 얹은 싸움 규칙. 모양이 없으면 그대로. 활은 길이만큼 화살이 빨라지고 가까이서도 덜 약하다 */
export function withShape(config: CombatConfig, mods: ShapePower | null | undefined): CombatConfig {
  if (!mods) return config;
  return {
    ...config,
    weapons: config.weapons.map((w) => ({
      ...w,
      ...(w.bow && {
        bow: { ...w.bow, speed: w.bow.speed * mods.reach, near: w.bow.near / mods.reach },
      }),
      light: {
        ...w.light,
        damage: w.light.damage * mods.light,
        reach: Math.round(w.light.reach * mods.reach),
      },
      heavy: {
        ...w.heavy,
        damage: w.heavy.damage * mods.heavy,
        reach: Math.round(w.heavy.reach * mods.reach),
      },
    })),
  };
}

// ── 대장간에서 ───────────────────────────────────────────────

/** 판의 씨앗. 값을 치를 때마다 바뀌므로 그냥 나갔다 와도 같은 판이다 */
export const forgeSeed = (state: GameState, toolId: string): string =>
  `${state.meta.seed}/${state.stats['forged.count'] ?? 0}/${toolId}`;

export const forgeCost = (state: GameState, data: GameData, tool: ToolDef) => ({
  money: Math.round(toolPrice(state, data, tool) * data.gear.forge.moneyRatio),
  items: data.gear.forge.items.map((i): Ingredient => ({ itemId: i.item, qty: i.qty })),
});

export function forgeBlock(state: GameState, data: GameData, toolId: string): RejectReason | null {
  const tool = data.toolById[toolId];
  if (!tool || tool.slot !== data.gear.forge.slot) return 'unknown-tool';
  if (!state.tools.owned.includes(toolId)) return 'tool-not-owned';
  if (state.jobs.active) return 'job-in-progress';
  if (smithTier(state, data) < 1) return 'wrong-region';
  const cost = forgeCost(state, data, tool);
  if (!hasIngredients(state, cost.items)) return 'not-enough-items';
  if (state.player.money < cost.money) return 'not-enough-money';
  return null;
}
