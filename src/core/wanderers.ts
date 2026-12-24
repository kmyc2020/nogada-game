/**
 * 떠돌이 고수 여섯(M9-20c, IDEAS 16가): 숲의 모닥불 곁에 한 번에 한 사람이 사흘씩 머문다.
 * 꺾으면 그 사람의 한 수를 배운다. 칼 맞대기의 규칙은 blade.ts. 여기서는 누가 어디 있는지와 준비만 정한다.
 */
import type { GameData } from '../data';
import type { Effect, WandererDef } from '../data/schema';
import { todaysMeal } from './cooking';
import type { RejectReason } from './events';
import { isUnlocked } from './progression';
import { deriveRng } from './rng';
import type { GameState } from './state';
import { minutesLeftOf } from './time';

export interface WanderersState {
  /** 지금까지 칼을 맞댄 횟수. 판의 씨앗이 된다 */
  bouts: number;
  /** 하고 있는 상대. 하다 나가도 같은 판을 이어 한다 */
  at: string | null;
  /** 마지막으로 이긴 날. 그 사람이 머물던 사흘이 지나야 다음 사람이 온다 */
  beaten: number | null;
  wins: Record<string, number>;
  losses: Record<string, number>;
  /** 사람마다 수첩에 적힌 초식(비트). 지고 나서도 남는다 */
  seen: Record<string, number>;
}
export const NEW_WANDERERS: WanderersState = {
  bouts: 0,
  at: null,
  beaten: null,
  wins: {},
  losses: {},
  seen: {},
};

export const wandererOf = (data: GameData, id: string): WandererDef | undefined =>
  data.wanderers.people.find((w) => w.id === id);

const learned = (state: GameState, data: GameData): WandererDef[] =>
  data.wanderers.people.filter((w) => state.wanderers.wins[w.id]);

export interface WandererHere {
  who: WandererDef;
  field: string;
  at: readonly [number, number];
}

/** 지금 숲에 머무는 고수와 자리. 아직 갈 수 있는 숲이 없거나 막 꺾었으면 null */
export function wandererNow(state: GameState, data: GameData): WandererHere | null {
  const { people, spots, stayDays } = data.wanderers;
  const { wins, at, beaten } = state.wanderers;
  const turn = (day: number) => Math.floor(day / stayDays);
  const now = turn(state.clock.day);
  if (beaten !== null && turn(beaten) === now) return null;
  const open = spots.filter((s) => isUnlocked(state, data, data.fieldById[s.field]!.unlock));
  if (open.length === 0) return null;
  const spot = deriveRng(state.meta.seed, 'wanderer', now, 0, 'spot').pick(open)!;
  const who =
    (at && wandererOf(data, at)) || people.find((w) => !wins[w.id]) || people[now % people.length]!;
  return { who, ...spot };
}

/** 버티는 횟수에 더해지는 준비: 그날 먹은 음식 하나, 세 명을 꺾을 때마다 하나 */
export const bladeEdge = (state: GameState, data: GameData): number =>
  (todaysMeal(state) ? 1 : 0) + Math.floor(learned(state, data).length / 3);

/** 진 만큼 알게 된 버릇. 한 번 이긴 상대는 다 안다 */
export const wandererTips = (state: GameState, who: WandererDef): string[] =>
  state.wanderers.wins[who.id]
    ? [...who.tips]
    : who.tips.slice(0, state.wanderers.losses[who.id] ?? 0);

export function wandererBlock(state: GameState, data: GameData): RejectReason | null {
  const here = wandererNow(state, data);
  const { out } = state.fields;
  if (!here || !out || out.abyss || out.at !== here.field) return 'nothing-here';
  if (state.wanderers.at) return 'already-done';
  return minutesLeftOf(state, data) < data.wanderers.hours * 60 ? 'not-enough-time' : null;
}

/** 배운 한 수. 한 번만 이겨도 늘 듣는다 */
export const artEffects = (state: GameState, data: GameData): Effect[] =>
  learned(state, data).flatMap((w) => w.art.effects);
