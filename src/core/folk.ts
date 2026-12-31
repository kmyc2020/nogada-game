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
  /** 겪은 일의 기록(END §4). 우기는 잔치의 참말은 여기 적힌 것으로만 만든다 */
  tales: Record<string, { day: number; won: boolean; n?: number | undefined }>;
  /** 할머니 장부에 적은 장. mine이면 내 말대로, seen은 여태 들은 말 */
  pages: Record<string, { day: number; mine: boolean; seen: string[] }>;
}
export const NEW_FOLK: FolkState = { who: {}, tree: null, tales: {}, pages: {} };
/** 좌판 들고 튀기의 기록과 장부의 첫 장 */
export const STALL_TALE = 'stall';
export const WALL_TALE = 'wall';
export const FIRST_PAGE = '1';

/** 지금 나를 부르는 사람. put이 클수록 요란하다. 하루에 사건은 하나만 */
export function folkCall(state: GameState): { id: string; put: number } | null {
  const { wall, stall } = folkData;
  const { day, hour } = state.clock;
  if (state.fields.out || state.jobs.active || state.player.regionId !== wall.region) return null;
  const [dol, neok] = [state.folk.who[wall.id], state.folk.who[stall.id]];
  // 오늘 벌써 하나를 겪었다(미룬 것은 겪은 것이 아니다)
  if ([dol, neok].some((p) => p?.day === day && p.step > 0 && p.put === 0)) return null;
  if (!dol?.step && dol?.day !== day && day >= wall.fromDay && hour >= wall.hour)
    return { id: wall.id, put: dol?.put ?? 0 };
  const { step, day: last, put } = neok ?? { step: 0, day: 0, put: 0 };
  const due =
    step === 0
      ? day >= stall.fromDay && last !== day
      : step === 1 && hour >= stall.hour && day >= last + (put > 0 ? 1 : stall.rest);
  return due ? { id: stall.id, put } : null;
}

/** 넉살이 부르는가 */
export const stallCalls = (state: GameState): boolean => folkCall(state)?.id === folkData.stall.id;

/** 내 좌판 위에 세운 넉살의 좌판이 우스워진 만큼(0 = 아직 없음). 그날의 이튿날부터 */
export const sillyStall = (state: GameState): number => {
  const day = state.folk.tales[STALL_TALE]?.day;
  return day === undefined ? 0 : Math.min(folkData.stall.silly, state.clock.day - day);
};

/** 집 곁의 감나무가 자란 만큼(0 = 싹). 안 심었으면 null */
export function treeGrowth(state: GameState, data: GameData): number | null {
  const { tree } = state.folk;
  if (tree === null) return null;
  const season = (day: number) => Math.floor((day - 1) / data.game.calendar.seasonLength);
  return Math.min(folkData.tree.steps, season(state.clock.day) - season(tree));
}
