/**
 * 하늘 날기 (M9-05 ③): 하늘을 나는 초전설 펫의 등에 타고 구름 위 섬 셋을 찾아다닌다.
 * 하루 한 번이고, 어느 섬이 뜨는지와 안에 든 것은 그날 늘 같다(다시 해도 바뀌지 않는다).
 */
import type { GameData } from '../data';
import type { SkyIsle } from '../data/schema';
import type { RejectReason } from './events';
import { petOf } from './pets';
import { deriveRng } from './rng';
import type { GameState } from './state';
import { storageFree } from './storage';
import { canSpendHours } from './time';

export interface SkyState {
  /** 마지막으로 난 날과 그날 보물을 꺼낸 섬 */
  day: number;
  got: string[];
  /** 지금까지 내려 본 섬 */
  seen: string[];
}
export const NO_SKY: SkyState = { day: 0, got: [], seen: [] };

export interface TodayIsle {
  def: SkyIsle;
  loot: { itemId: string; qty: number }[];
}

/** 오늘 떠 있는 섬 셋 */
export function skyIsles(state: GameState, data: GameData): TodayIsle[] {
  const { isles, count } = data.pets.sky;
  const rng = deriveRng(state.meta.seed, 'sky', state.clock.day, 0, 'isles');
  const left = [...isles];
  return Array.from({ length: count }, () => {
    const def = left.splice(rng.int(0, left.length - 1), 1)[0]!;
    const { item, qty } = def.loot[rng.weightedIndex(def.loot.map((l) => l.weight))]!;
    return { def, loot: [{ itemId: item, qty: rng.int(...qty) }] };
  });
}

/** 오늘 이미 떠났는지. 섬이 남았으면 시간을 더 쓰지 않고 이어 난다 */
export const flewToday = (state: GameState): boolean => state.pets.sky.day === state.clock.day;

export function skyBlock(state: GameState, data: GameData, no: number): RejectReason | null {
  if (!petOf(state, data, no)?.def.ride?.sky) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  const again = flewToday(state);
  if (again && state.pets.sky.got.length >= data.pets.sky.count) return 'sky-done';
  if (!again && !canSpendHours(state, data, data.pets.sky.hours)) return 'not-enough-time';
  return storageFree(state, data) < data.pets.sky.count * 6 ? 'storage-full' : null;
}
