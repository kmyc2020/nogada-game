/**
 * 고을 원님과 철마다 하나 고르기 (M9-40h, IDEAS 40). 다툼의 글과 정답은 뒤에 받는 core/courtCases에 있다.
 * 자리는 앉을 때까지 기다리고, 가지 않아도 잃는 것이 없다. 시간도 돈도 쓰지 않는다.
 */
import type { GameData } from '../data';
import type { CourtConfig } from '../data/schema';
import { isUnlocked } from './progression';
import type { GameState } from './state';

export interface CourtState {
  /** 마지막으로 판결한 날 */
  day: number;
  /** 판결한 다툼 → 어떻게 시켰는지, 바로 짚었는지 */
  cases: Record<string, { way: number; right: boolean }>;
  /** 정한 마을 일 */
  rules: Record<string, string>;
  /** 철마다 고른 것. day의 이튿날 선다 */
  picks: Record<string, { to: number; day: number }>;
}
export const NEW_COURT: CourtState = { day: 0, cases: {}, rules: {}, picks: {} };
export type CourtPick = CourtConfig['picks'][number];

export const judged = (state: GameState): number => Object.keys(state.court.cases).length;

/** 한 번이라도 앉았으면 평판이 떨어져도 자리를 잃지 않는다 */
export const isCourtOpen = (state: GameState, data: GameData): boolean =>
  judged(state) > 0 || isUnlocked(state, data, data.court.unlock);

/** 원님 자리가 비기까지 남은 날(다툼이 다 떨어졌거나 아직 맡기지 않으면 null) */
export function courtLeft(state: GameState, data: GameData): number | null {
  const n = judged(state);
  if (n >= data.court.cases || !isCourtOpen(state, data)) return null;
  return n === 0 ? 0 : Math.max(0, state.court.day + data.court.every - state.clock.day);
}

/** 지금 마을이 묻는 것. 철이 바뀐 만큼 차례로, 하루에 하나씩 */
export function pickNow(state: GameState, data: GameData): CourtPick | null {
  const { picks } = state.court;
  const seasons = Math.floor((state.clock.day - 1) / data.game.calendar.seasonLength);
  if (Object.values(picks).some((p) => p.day === state.clock.day)) return null;
  return data.court.picks.slice(0, seasons).find((p) => !picks[p.id]) ?? null;
}

/** 조합 앞에 원님을 찾는 사람이 있는지 */
export const courtCalls = (state: GameState, data: GameData): boolean =>
  state.player.regionId === data.court.region &&
  (courtLeft(state, data) === 0 || pickNow(state, data) !== null);

/** 마을 캔버스에 선 것: 고른 것(오늘 고른 것은 짓는 중)과 정한 일 */
export interface CourtView {
  built: { id: string; ready: boolean }[];
  rules: Record<string, string>;
}
export function courtView(state: GameState, data: GameData): CourtView | null {
  const { rules, picks } = state.court;
  const built = data.court.picks.flatMap((p) => {
    const got = picks[p.id];
    return got ? [{ id: p.options[got.to]!, ready: got.day < state.clock.day }] : [];
  });
  return built.length || Object.keys(rules).length ? { built, rules } : null;
}
