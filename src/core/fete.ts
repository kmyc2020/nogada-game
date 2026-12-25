/**
 * 명절 넷과 이웃 생일 (M9-40c, IDEAS 29가·29나).
 * 온 마을이 그냥 노는 날이다. 시간을 쓰지 않고, 이기고 지는 것도 없고, 놓쳐도 다음 해에 또 온다.
 */
import type { Effect, FeteDef, GameData, NeighborDef } from '../data';
import { dayInSeason, seasonOf } from './calendar';
import type { RejectReason } from './events';
import { isSpoiled } from './market';
import { neighborsHere } from './neighbors';
import type { GameState } from './state';

export interface FeteState {
  /** 명절 ID → 마지막으로 함께 논 날. 한 번이라도 놀았으면 기념품이 있다 */
  went: Record<string, number>;
  /** 마지막으로 명절 음식을 먹은 날 */
  ate: number;
  /** 이웃 ID → 마지막으로 생일을 축하한 날 */
  greeted: Record<string, number>;
}
export const NEW_FETE: FeteState = { went: {}, ate: 0, greeted: {} };

/** 오늘의 명절. 아니면 undefined */
export const feteOn = (data: GameData, day: number): FeteDef | undefined =>
  data.fete.list.find(
    (f) => f.day === dayInSeason(data, day) && f.season === seasonOf(data, day).id,
  );

/** 다음에 오는 명절(오늘이면 left 0) */
export function nextFete(data: GameData, day: number): { fete: FeteDef; left: number } {
  for (let left = 0; ; left++) {
    const fete = feteOn(data, day + left);
    if (fete) return { fete, left };
  }
}

/** 오늘 생일인 이웃의 ID */
export const birthdayOn = (data: GameData, day: number): string | undefined =>
  data.fete.birthdays.find(
    (b) => b.day === dayInSeason(data, day) && b.season === seasonOf(data, day).id,
  )?.id;

/** 아직 축하하지 않은 오늘의 생일인지 */
export const isBirthday = (state: GameState, data: GameData, id: string): boolean =>
  birthdayOn(data, state.clock.day) === id && state.fete.greeted[id] !== state.clock.day;

/** 명절 음식은 그날 하루만 든든하다 */
export const feteEffects = (state: GameState, data: GameData): readonly Effect[] =>
  (state.fete.ate === state.clock.day && feteOn(data, state.clock.day)?.food.effects) || [];

/** 생일 선물: 손에 든 것이 없어도 늘 줄 수 있는 셋과, 좋아하는 갈래의 물건 */
export const FREE_GIFTS = ['flower', 'letter', 'song'] as const;
export type FreeGift = (typeof FREE_GIFTS)[number];
export const isFreeGift = (gift: string): gift is FreeGift =>
  (FREE_GIFTS as readonly string[]).includes(gift);

/** 가방에서 선물할 만한 것: 이웃이 좋아하는 갈래의 물건, 값싼 것부터 */
export function birthdayGoods(state: GameState, data: GameData, def: NeighborDef): string[] {
  const ids = state.inventory
    .filter((l) => l.qty > 0 && !isSpoiled(data, l.itemId, l.age))
    .map((l) => l.itemId)
    .filter((id) => def.loves.includes(data.itemById[id]?.category ?? ''));
  return [...new Set(ids)].sort(
    (a, b) => data.itemById[a]!.basePrice - data.itemById[b]!.basePrice,
  );
}

export function greetBlock(
  state: GameState,
  data: GameData,
  id: string,
  gift: string,
): RejectReason | null {
  const def = neighborsHere(state, data).find((n) => n.id === id);
  if (!def || birthdayOn(data, state.clock.day) !== id) return 'nothing-here';
  if (!isBirthday(state, data, id)) return 'already-done';
  if (!isFreeGift(gift) && !birthdayGoods(state, data, def).includes(gift))
    return 'not-enough-items';
  return null;
}
