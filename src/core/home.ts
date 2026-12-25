/**
 * 우리 집의 상태와 넓힌 만큼의 쓸모(M9-40b). 방의 칸과 놓는 규칙은 homeRoom.ts(뒤에 받는다).
 * 무엇을 가졌는지는 fair.ts `roomPieces`가 정한다.
 */
import type { Effect, GameData } from '../data';
import type { GameState } from './state';

export interface HomeState {
  /** 넓힌 횟수(fair.json `home`의 앞에서부터) */
  wide: number;
  /** 놓은 것: 꾸미개 ID → [칸, 줄] */
  put: Record<string, [number, number]>;
}
export const NEW_HOME: HomeState = { wide: 0, put: {} };

export const homeEffects = (state: GameState, data: GameData): Effect[] =>
  data.fair.home.slice(0, state.home.wide).flatMap((h) => h.effects);
