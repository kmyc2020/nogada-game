/**
 * 넋 무기(M9-105, docs/design/MAKE.md §1.1): 이긴 보스의 넋을 대장간에서 이겨 무기에 넣는다.
 * 얻은 넋은 저장하지 않고 이긴 보스에서 알아낸다. 그래서 전에 이긴 보스의 넋도 모두 있다.
 */
import type { GameData, SoulDef, ToolDef } from '../data';
import type { SoulKit } from './duelSoul';
import type { RejectReason } from './events';
import type { HandId } from './souls';
import type { GameState } from './state';

/** 넋을 받는 무기. 활은 아직 안 된다 */
const HAND: Record<string, HandId> = {
  'style.sword': 'sword',
  'style.spear': 'spear',
  'style.club': 'club',
};
export const soulHand = (tool: ToolDef | undefined): HandId | null =>
  (tool?.style && HAND[tool.style]) || null;

export const soulDef = (data: GameData, id: string | undefined): SoulDef | null =>
  data.gear.souls.find((x) => x.id === id) ?? null;

/** 그 보스를 이겨 넋을 얻었나 */
export const soulGot = (state: GameState, soul: SoulDef): boolean =>
  (state.fields.doors[soul.door] ?? 0) > 0;
/** 대장간에서 이겨 내 것이 되었나 */
export const soulTamed = (state: GameState, soul: SoulDef): boolean => !!state.gear.souls[soul.id];

/** 무기에 든 넋 */
export const soulIn = (state: GameState, data: GameData, toolId: string): SoulDef | null =>
  soulDef(data, state.gear.soulOf[toolId]);
/** 그 넋이 들어 있는 무기 */
export const soulHome = (state: GameState, soulId: string): string | null =>
  Object.keys(state.gear.soulOf).find((k) => state.gear.soulOf[k] === soulId) ?? null;

/** 싸움에 넘기는 모양. 넋이 없으면 null. mods = 버릇·갈래·모양이 바꾼 거리와 모으는 시간 */
export function soulKit(
  state: GameState,
  data: GameData,
  tool: ToolDef,
  mods: { far?: number; quick?: number } = {},
): SoulKit | null {
  const hand = soulHand(tool);
  const soul = soulIn(state, data, tool.id);
  return hand && soul ? { id: soul.kit, hand, ...mods } : null;
}

/** 이 무기에 이 넋을 넣거나(null이면 빼는) 것을 못 하는 사정. fight면 대장간의 한 판 */
export function soulBlock(
  state: GameState,
  data: GameData,
  toolId: string,
  soulId: string | null,
  fight = false,
): RejectReason | null {
  if (state.jobs.active || state.fields.out) return 'job-in-progress';
  if (!soulHand(data.toolById[toolId])) return 'unknown-tool';
  if (!state.tools.owned.includes(toolId)) return 'tool-not-owned';
  if (soulId === null) return state.gear.soulOf[toolId] ? null : 'already-done';
  const soul = soulDef(data, soulId);
  if (!soul) return 'unknown-tool';
  if (!soulGot(state, soul)) return 'boss-first';
  if (fight) return soulTamed(state, soul) ? 'already-done' : null;
  if (!soulTamed(state, soul)) return 'requirements-not-met';
  return state.gear.soulOf[toolId] === soulId ? 'already-done' : null;
}

/** 넋은 한 무기에만 있다. 옮기면 앞의 무기에서 빠진다 */
export function putSoul(draft: GameState, toolId: string, soulId: string | null): void {
  const { soulOf } = draft.gear;
  const from = soulId && soulHome(draft, soulId);
  if (from) delete soulOf[from];
  if (soulId) soulOf[toolId] = soulId;
  else delete soulOf[toolId];
}
