/**
 * 주막 씨름판(M9-03, IDEAS 5가): 저녁마다 버릇이 다른 장사 열둘을 한 명씩 꺾어 올라간다.
 * 씨름의 규칙은 innWrestle.ts. 여기서는 누구와 겨룰 수 있는지와 준비만 정한다.
 */
import type { GameData } from '../data';
import type { InnRival } from '../data/schema';
import { todaysMeal } from './cooking';
import type { RejectReason } from './events';
import type { GameState } from './state';
import { canSpendHours } from './time';

export interface InnState {
  /** 지금까지 샅바를 잡은 횟수. 판의 씨앗이 된다 */
  bouts: number;
  /** 하고 있는 상대. 하다 나가도 같은 판을 이어 한다 */
  at: string | null;
  wins: Record<string, number>;
  losses: Record<string, number>;
}
export const NEW_INN: InnState = { bouts: 0, at: null, wins: {}, losses: {} };

export const innRival = (data: GameData, id: string): InnRival | undefined =>
  data.inn.rivals.find((r) => r.id === id);

/** 꺾은 장사의 수 */
export const innRung = (state: GameState, data: GameData): number =>
  data.inn.rivals.filter((r) => state.inn.wins[r.id]).length;

/** 다음에 꺾을 장사. 다 꺾었으면 null */
export const nextRival = (state: GameState, data: GameData): InnRival | null =>
  data.inn.rivals.find((r) => !state.inn.wins[r.id]) ?? null;

/** 힘에 더해지는 준비: 그날 먹은 음식 하나, 네 명을 꺾을 때마다 하나 */
export const innEdge = (state: GameState, data: GameData): number =>
  (todaysMeal(state) ? 1 : 0) + Math.min(2, Math.floor(innRung(state, data) / 4));

/** 진 만큼 달래가 알려 준 버릇. 한 번 이긴 상대는 다 안다 */
export function innTips(state: GameState, data: GameData, rival: InnRival): string[] {
  const { wins, losses } = state.inn;
  if (wins[rival.id]) return [...rival.tips];
  return rival.tips.filter((_, i) => (losses[rival.id] ?? 0) >= data.inn.tipAfter[i]!);
}

export function innBlock(state: GameState, data: GameData, who: string): RejectReason | null {
  const { inn } = data;
  if (state.player.regionId !== inn.region) return 'nothing-here';
  const rival = innRival(data, who);
  if (!rival) return 'unknown-item';
  if (!state.inn.wins[who] && nextRival(state, data) !== rival) return 'locked';
  if (state.jobs.active) return 'job-in-progress';
  if (state.inn.at) return 'already-done';
  if (state.clock.hour < inn.fromHour) return 'too-early';
  return canSpendHours(state, data, inn.hours) ? null : 'not-enough-time';
}
