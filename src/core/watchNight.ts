/**
 * 달 없는 밤(M9-20c, IDEAS 18가): 그믐마다 망루에서 마을을 지킨다. 며칠 전부터 알리고 목재를 보태 준비한다.
 * 판의 규칙은 watch.ts(판과 함께 받는다). 여기서는 언제 누구와 설 수 있는지와 얻는 것만 정한다.
 */
import type { GameData } from '../data';
import { moonOn } from './calendar';
import type { RejectReason } from './events';
import { isNeighborMet } from './neighbors';
import { petGrade, type Pet } from './pets';
import type { GameState } from './state';
import { canSpendHours } from './time';

/** 마을 어귀의 등불. 다 꺼지면 그 밤은 진다 */
export const WATCH_LIGHTS = 5;

export interface WatchTeam {
  neighbors: string[];
  pets: number[];
}
export interface WatchState {
  /** 망루에 오른 횟수. 판의 씨앗이 된다 */
  tries: number;
  /** 지켜 낸 밤의 수. 지킬 때마다 다음 밤이 거세진다 */
  wins: number;
  /** 마지막으로 지켜 낸 날. 그날은 다시 서지 않는다 */
  won: number | null;
  /** 이번 그믐을 위해 보탠 준비 */
  given: { night: number; times: number };
  /** 하고 있는 판의 편. 하다 나가도 같은 판을 처음부터 다시 한다 */
  at: WatchTeam | null;
  /** 지난번에 세운 편. 다음에도 먼저 골라 둔다 */
  team: WatchTeam;
}
export const NEW_WATCH: WatchState = {
  tries: 0,
  wins: 0,
  won: null,
  given: { night: 0, times: 0 },
  at: null,
  team: { neighbors: [], pets: [] },
};

export const stockOf = (state: GameState, item: string): number =>
  state.inventory.reduce((n, l) => n + (l.itemId === item ? l.qty : 0), 0);

/** 다음 그믐날(오늘이 그믐이면 오늘) */
export function nextNight(data: GameData, day: number): number {
  let d = day;
  while (moonOn(data, d) !== 'new') d++;
  return d;
}
/** 그믐까지 며칠 남았는지. 알릴 때가 아니면 null */
export function nightNear(data: GameData, day: number): number | null {
  const left = nextNight(data, day) - day;
  return left <= data.watch.warnDays ? left : null;
}

export const watchLevel = (state: GameState, data: GameData): number =>
  Math.min(state.watch.wins, data.watch.levels.length - 1);

/** 이번 그믐을 위해 보탠 횟수 */
export const givenNow = (state: GameState, data: GameData): number => {
  const { given } = state.watch;
  return given.night === nextNight(data, state.clock.day) ? given.times : 0;
};

export function giveBlock(state: GameState, data: GameData): RejectReason | null {
  const { watch } = data;
  if (state.player.regionId !== watch.region) return 'nothing-here';
  if (nightNear(data, state.clock.day) === null) return 'nothing-here';
  if (state.watch.won === state.clock.day || givenNow(state, data) >= watch.giveMax)
    return 'already-done';
  return watch.give.some((g) => stockOf(state, g.item) < g.qty) ? 'not-enough-items' : null;
}

/** 함께 설 수 있는 이웃 */
export const watchNeighbors = (state: GameState, data: GameData) =>
  data.watch.helpers.filter((h) => {
    const def = data.neighbors.people.find((n) => n.id === h.who)!;
    return isNeighborMet(state, data, def);
  });

const POWER = { common: 1, rare: 1, epic: 2, legend: 3, mythic: 3 } as const;
export const watchPower = (pet: Pet): number => POWER[petGrade(pet.def)];

export function watchBlock(state: GameState, data: GameData, team: WatchTeam): RejectReason | null {
  const { watch } = data;
  if (state.player.regionId !== watch.region) return 'nothing-here';
  if (moonOn(data, state.clock.day) !== 'new') return 'nothing-here';
  if (state.jobs.active) return 'job-in-progress';
  if (state.watch.at || state.watch.won === state.clock.day) return 'already-done';
  const met = watchNeighbors(state, data);
  const { neighbors, pets } = team;
  if (
    neighbors.length > watch.neighbors ||
    new Set(neighbors).size !== neighbors.length ||
    neighbors.some((id) => !met.some((h) => h.who === id))
  )
    return 'locked';
  if (
    pets.length > watch.pets ||
    new Set(pets).size !== pets.length ||
    pets.some((no) => !state.pets.owned.some((p) => p.no === no))
  )
    return 'unknown-pet';
  if (state.clock.hour < watch.fromHour) return 'too-early';
  return canSpendHours(state, data, watch.hours) ? null : 'not-enough-time';
}
