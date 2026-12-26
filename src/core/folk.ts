/**
 * 마을 사람의 사건 (M9-91, design/FOLK.md): 사람이 먼저 나를 부른다.
 * "나중에"라고 하면 그날은 돌아가고 이튿날 더 요란하게 온다. 벌은 없고, 졌다고 잃는 것도 없다.
 */
import type { GameData } from '../data';
import { folkData } from '../data/folk';
import type { GameState } from './state';

export interface FolkPast {
  /** 겪은 사건의 수 */
  step: number;
  /** 마지막으로 만난 날(겪었거나 미뤘거나) */
  day: number;
  /** 이번 사건을 미룬 횟수 */
  put: number;
}
export interface FolkState {
  who: Record<string, FolkPast>;
  /** 집 곁에 감 씨를 묻은 날. 아직이면 null */
  tree: number | null;
}
export const NEW_FOLK: FolkState = { who: {}, tree: null };

/** 지금 나를 부르는 사람. put이 클수록 요란하다 */
export function folkCall(state: GameState): { id: string; put: number } | null {
  const { wall } = folkData;
  const { day, hour } = state.clock;
  if (state.fields.out || state.jobs.active || state.player.regionId !== wall.region) return null;
  if (day < wall.fromDay || hour < wall.hour) return null;
  const past = state.folk.who[wall.id];
  if (past && (past.step > 0 || past.day === day)) return null;
  return { id: wall.id, put: past?.put ?? 0 };
}

/** 집 곁의 감나무가 자란 만큼(0 = 싹). 안 심었으면 null */
export function treeGrowth(state: GameState, data: GameData): number | null {
  const { tree } = state.folk;
  if (tree === null) return null;
  const season = (day: number) => Math.floor((day - 1) / data.game.calendar.seasonLength);
  return Math.min(folkData.tree.steps, season(state.clock.day) - season(tree));
}
