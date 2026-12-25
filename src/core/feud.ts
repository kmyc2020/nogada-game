/**
 * 장날 무대의 두 가지(M9-30c·d, IDEAS 10): 철마다 사흘 넉살과 나란히 장사, 철마다 두 번 궤짝 경매.
 * 놀이의 규칙은 feudPlay.ts·auctionPlay.ts(판과 함께 받는다). 여기서는 언제 열리고 무엇이 나오는지만 정한다.
 */
import type { GameData } from '../data';
import { dayInSeason, seasonOf } from './calendar';
import type { RejectReason } from './events';
import { isItemKnown } from './region';
import { createRng, deriveRng } from './rng';
import type { GameState } from './state';
import { canSpendHours } from './time';

export interface FeudState {
  /** 마지막으로 겨룬 철(처음부터 센 번호, 1부터) */
  season: number;
  /** 벌여 놓은 날. 하다 나가도 같은 판을 처음부터 다시 한다 */
  at: number;
  done: number;
  /** 그 철에 이긴 날과 진 날 */
  wins: number;
  losses: number;
  /** 철마다 이긴 횟수 */
  won: Record<string, number>;
  /** lots = 그날 나온 물건, best = 가장 크게 남긴 값 */
  auction: { at: number; done: number; lots: string[]; best: number };
}
export const NEW_FEUD: FeudState = {
  season: 0,
  at: 0,
  done: 0,
  wins: 0,
  losses: 0,
  won: {},
  auction: { at: 0, done: 0, lots: [], best: 0 },
};

/** 물건 가짓수, 차례, 물건마다의 재고 */
export const GOODS = 3;
export const TURNS = 5;
export const STOCK = 5;
/** 하루에 남길 수 있는 끝값: 모두 5냥에 팔아 3냥씩 */
export const MAX_SCORE = GOODS * STOCK * 3;

export const LOT_COUNT = 3;
/** 궤짝에 든 개수 */
export const MIN_IN = 2;
export const MAX_IN = 10;

export const warSeason = (data: GameData, day: number) => ({
  no: Math.ceil(day / data.game.calendar.seasonLength),
  id: seasonOf(data, day).id,
});
/** 겨루기의 몇째 날인지(0부터). 겨루는 날이 아니면 -1 */
export function warDay(data: GameData, day: number): number {
  const { firstDay, days } = data.feud.war;
  const n = dayInSeason(data, day) - firstDay;
  return n >= 0 && n < days ? n : -1;
}
export const isAuctionDay = (data: GameData, day: number): boolean =>
  data.feud.auction.days.includes(dayInSeason(data, day));

/** 오늘부터 세어 처음 맞는 날까지(오늘이면 0) */
export function daysUntil(day: number, is: (day: number) => boolean): number {
  let n = 0;
  while (!is(day + n)) n++;
  return n;
}

/** 이 철의 점수. 지난 철의 것이면 0 대 0 */
export const warScore = (state: GameState, data: GameData) =>
  state.feud.season === warSeason(data, state.clock.day).no
    ? { wins: state.feud.wins, losses: state.feud.losses }
    : { wins: 0, losses: 0 };

const common = (state: GameState, data: GameData, hours: number): RejectReason | null =>
  state.player.regionId !== data.feud.region
    ? 'nothing-here'
    : state.jobs.active
      ? 'job-in-progress'
      : canSpendHours(state, data, hours)
        ? null
        : 'not-enough-time';

export function feudBlock(state: GameState, data: GameData): RejectReason | null {
  const { day } = state.clock;
  if (warDay(data, day) < 0) return 'nothing-here';
  if (state.feud.at || state.feud.done === day) return 'already-done';
  return common(state, data, data.feud.war.hours);
}

/** 그날 나올 물건 셋: 가진 돈으로 살 만하고 아는 것 가운데 비싼 쪽에서 */
export function pickLots(state: GameState, data: GameData): string[] {
  const { pool, afford, spread } = data.feud.auction;
  const known = pool.filter((id) => isItemKnown(state, data, id));
  const from = known.length < LOT_COUNT ? pool : known;
  const can = from.filter((id) => data.itemById[id]!.basePrice * afford <= state.player.money);
  const list = (can.length < LOT_COUNT ? from.slice(0, LOT_COUNT) : can).slice(-spread);
  const rng = deriveRng(state.meta.seed, 'lots', state.clock.day, 0);
  while (list.length > LOT_COUNT) list.splice(rng.int(0, list.length - 1), 1);
  return list;
}
export const auctionSeed = (state: GameState, day: number): string => `${state.meta.seed}/${day}`;

/** 궤짝마다 든 개수 */
export function lotsInside(seed: string): number[] {
  const rng = createRng(seed, 'auction', 'inside');
  return Array.from({ length: LOT_COUNT }, () => rng.int(MIN_IN, MAX_IN));
}

export function auctionBlock(state: GameState, data: GameData): RejectReason | null {
  const { day } = state.clock;
  const { at, done } = state.feud.auction;
  if (!isAuctionDay(data, day)) return 'nothing-here';
  if (at || done === day) return 'already-done';
  // 가장 싼 물건 하나 값도 없으면 앉을 까닭이 없다
  if (state.player.money < data.itemById[pickLots(state, data)[0]!]!.basePrice)
    return 'not-enough-money';
  return common(state, data, data.feud.auction.hours);
}
