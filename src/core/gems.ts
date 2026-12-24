/**
 * 보석 박기 (M8-09b, LOOP §8): 3단부터의 무기·갑옷과 좋은 작업 도구에 보석 두 자리.
 * 보석은 하나만 박아도 성질의 효과가 붙고, 앞의 두 자리가 짝을 이루면 짝의 효과가 더 붙는다.
 * 빼면 보석은 그대로 돌아온다. 작업 도구의 보석은 그 도구를 쓰는 일의 판에서만 힘을 쓴다.
 */
import type { Effect, GameData, GemEffect, GemNature, GemPair, ToolDef } from '../data';
import type { RejectReason } from './events';
import { hasTrick } from './fame';
import type { GameState } from './state';

export type GemUse = 'gear' | 'work';

/** 무기·갑옷인지 작업 도구인지. 같은 짝이라도 효과가 다르다 */
export const gemUse = (data: GameData, tool: ToolDef): GemUse =>
  data.slotById[tool.slot]?.gear ? 'gear' : 'work';

/** 박을 수 있는 보석이면 그 성질과 힘 */
export function gemOf(data: GameData, itemId: string): { nature: GemNature; power: number } | null {
  const nature = data.gear.gems.natures.find((n) => n.items.includes(itemId));
  if (!nature) return null;
  return { nature, power: data.gear.gems.power[data.itemById[itemId]?.rarity ?? 'common'] ?? 1 };
}

/** 이 도구의 보석 자리 수(없으면 0) */
export function socketsOf(state: GameState, data: GameData, tool: ToolDef): number {
  const { minTier, workSlots, sockets, extra } = data.gear.gems;
  const use = gemUse(data, tool);
  const worthy =
    use === 'gear'
      ? tool.tier >= minTier
      : workSlots.includes(tool.slot) && (tool.tier >= minTier || !!tool.made);
  if (!worthy) return 0;
  return sockets + (hasTrick(state, data, extra.job, extra.tier) ? 1 : 0);
}

export const gemsIn = (state: GameState, toolId: string): readonly string[] =>
  state.gear.gems[toolId] ?? [];

/** 앞의 두 자리가 이룬 짝과 그 힘(약한 쪽) */
export function pairOf(
  data: GameData,
  gems: readonly string[],
): { pair: GemPair; power: number } | null {
  const [a, b] = gems.slice(0, 2).map((id) => gemOf(data, id));
  if (!a || !b) return null;
  const ids = [a.nature.id, b.nature.id].sort().join();
  const pair = data.gear.gems.pairs.find((p) => [...p.natures].sort().join() === ids);
  return pair ? { pair, power: Math.min(a.power, b.power) } : null;
}

export const scaleGem = (e: GemEffect, power: number): Effect => {
  const n = (x: number) => Math.round(x * 1000) / 1000;
  if ('mul' in e) return { stat: e.stat, mul: n(1 + e.mul * power) };
  return { stat: e.stat, add: e.once ? e.add : n(e.add * power) };
};

/**
 * 그 일을 하고 있는 것으로 친 상태. 작업 도구의 보석은 일하는 동안만 들으므로,
 * 시작하기 전에 확률이나 덤을 셈할 때 쓴다. 박은 보석이 없으면 그대로 돌려준다
 */
export function onJob(state: GameState, jobId: string): GameState {
  if (state.jobs.active?.jobId === jobId || Object.keys(state.gear.gems).length === 0) return state;
  const active = { ...state.jobs.active, jobId } as NonNullable<GameState['jobs']['active']>;
  return { ...state, jobs: { ...state.jobs, active } };
}

/** 박은 보석들이 주는 효과(언제 듣는지는 따지지 않는다) */
export function gemEffects(data: GameData, tool: ToolDef, gems: readonly string[]): Effect[] {
  const use = gemUse(data, tool);
  const out = gems.flatMap((id) => {
    const gem = gemOf(data, id);
    return gem ? gem.nature[use].map((e) => scaleGem(e, gem.power)) : [];
  });
  const pair = pairOf(data, gems);
  if (pair) out.push(...pair.pair[use].map((e) => scaleGem(e, pair.power)));
  return out;
}

/** 지금 듣는 보석 효과. 작업 도구의 것은 그 일을 하는 동안만 */
export function activeGems(state: GameState, data: GameData, tool: ToolDef): Effect[] {
  const gems = gemsIn(state, tool.id);
  if (gems.length === 0) return [];
  if (gemUse(data, tool) === 'work' && state.jobs.active?.jobId !== data.slotById[tool.slot]?.job)
    return [];
  return gemEffects(data, tool, gems);
}

/** 무기에 도는 빛깔: 첫 자리 보석의 성질 */
export const gemGlow = (state: GameState, data: GameData, toolId: string): string | null =>
  gemOf(data, gemsIn(state, toolId)[0] ?? '')?.nature.color ?? null;

/** 찾아낸 짝의 기록 이름(state.stats) */
export const pairRecord = (use: GemUse, pair: GemPair) =>
  `gems.${use}.${[...pair.natures].sort().join('+')}`;

/** 보석을 그 자리에 박거나(itemId) 뺄(null) 수 없는 사정. at이 박은 수와 같으면 빈자리 */
export function gemBlock(
  state: GameState,
  data: GameData,
  toolId: string,
  at: number,
  itemId: string | null,
): RejectReason | null {
  const tool = data.toolById[toolId];
  if (!tool) return 'unknown-tool';
  if (!state.tools.owned.includes(toolId)) return 'tool-not-owned';
  if (state.jobs.active) return 'job-in-progress';
  if (!data.gear.smiths.some((s) => s.region === state.player.regionId)) return 'wrong-region';
  const gems = gemsIn(state, toolId);
  if (!Number.isInteger(at) || at < 0 || at > gems.length) return 'invalid-amount';
  if (itemId === null) return gems[at] === undefined ? 'invalid-amount' : null;
  if (!gemOf(data, itemId)) return 'unknown-item';
  if (gems[at] === itemId) return 'already-done';
  // 비법으로 생긴 셋째 자리에 박아 둔 것은 그대로 바꿀 수 있다
  if (at >= Math.max(socketsOf(state, data, tool), gems.length)) return 'locked';
  if (!state.inventory.some((l) => l.itemId === itemId && l.qty > 0)) return 'not-enough-items';
  return null;
}
