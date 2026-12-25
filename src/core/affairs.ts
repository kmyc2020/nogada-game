/**
 * 며칠 이어지는 사건 (M9-30h, IDEAS 11나): 마을에서 하나씩 벌어지고, 고르는 대로 갈린다.
 *
 * - 사건 하나는 단계의 그래프다. 하나를 고르면 바로, 또는 다음 날 다음 단계가 된다.
 * - 가지 않아도 사라지거나 나빠지지 않고 기다린다. 시간은 쓰지 않는다.
 * - 끝나면 끝에 따라 보상을 받고, 어떤 끝은 마을에 오래 남는다. 저마다 한 번씩만 벌어진다.
 */
import type { GameData } from '../data';
import type { AffairDef, AffairPick, AffairStep } from '../data/schema';
import { isSpoiled } from './market';
import { currentGrade } from './progression';
import { createRng } from './rng';
import type { GameState } from './state';
import { storageFree } from './storage';

export interface AffairState {
  /** 벌어지는 중인 사건(없으면 null)과 그 단계 */
  id: string | null;
  step: string;
  /** 이 날부터 만날 수 있다(사건이 없으면 다음 사건이 생기는 날) */
  day: number;
  /** 끝난 사건 → 끝 */
  ended: Record<string, string>;
}
export const NO_AFFAIR: AffairState = { id: null, step: '', day: 0, ended: {} };

export const affairDef = (data: GameData, id: string | null): AffairDef | null =>
  data.affairs.list.find((a) => a.id === id) ?? null;

/** 지금 이 마을에서 만날 수 있는 사건의 단계 */
export function affairHere(
  state: GameState,
  data: GameData,
): { def: AffairDef; step: AffairStep } | null {
  const def = affairDef(data, state.affair.id);
  if (!def || state.player.regionId !== data.affairs.region) return null;
  if (state.clock.day < state.affair.day) return null;
  const step = def.steps[state.affair.step];
  return step ? { def, step } : null;
}

/** 새날: 벌어지는 사건이 없고 쉴 만큼 쉬었으면 아직 안 본 것 하나가 시작된다 */
export function rollAffair(state: GameState, data: GameData): AffairState {
  const { affair } = state;
  const { day } = state.clock;
  if (affair.id || day < Math.max(data.affairs.fromDay, affair.day)) return affair;
  const left = data.affairs.list.filter((a) => !affair.ended[a.id]);
  const def = createRng(state.meta.seed, 'affair', day).pick(left);
  return def ? { ...affair, id: def.id, step: def.start, day } : affair;
}

/** 이 사건의 돈 한 몫(지금 등급에 맞춘다) */
export const affairShare = (state: GameState, data: GameData): number => {
  const { pay } = data.affairs;
  return pay[Math.min(pay.length, currentGrade(state, data).order) - 1]!;
};

/** 쓸 수 있는 것만 센 수 */
export const affairHave = (state: GameState, data: GameData, itemId: string): number =>
  state.inventory
    .filter((l) => l.itemId === itemId && !isSpoiled(data, l.itemId, l.age))
    .reduce((n, l) => n + l.qty, 0);

/** 이 고르기를 할 수 없는 까닭(할 수 있으면 null) */
export function affairBlock(
  state: GameState,
  data: GameData,
  def: AffairDef,
  pick: AffairPick,
): 'not-enough-items' | 'not-enough-money' | 'storage-full' | null {
  const { give } = pick;
  if (give && affairHave(state, data, give.item) < give.qty) return 'not-enough-items';
  if (pick.pay && state.player.money < pick.pay * affairShare(state, data))
    return 'not-enough-money';
  const got = pick.end ? def.ends[pick.end]!.item : undefined;
  if (got) {
    const size = (x: typeof got) => x.qty * data.itemById[x.item]!.volume;
    const more = size(got) - (give ? size(give) : 0);
    if (more > 0 && more > storageFree(state, data)) return 'storage-full';
  }
  return null;
}

/** 끝난 사건들이 마을에 남긴 것 */
export const affairKeeps = (
  state: GameState,
  data: GameData,
): { emoji: string; at: readonly [number, number] }[] =>
  data.affairs.list.flatMap((a) => {
    const end = state.affair.ended[a.id];
    const keep = end ? a.ends[end]?.keep : undefined;
    return keep ? [keep] : [];
  });
