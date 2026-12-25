/**
 * 큰 날씨(M9-50a, IDEAS 34나): 태풍·가뭄·풍년. 한 해에 한두 번 온다.
 * 이미 정해진 날씨 카드를 읽어 어울리는 날에 이름만 얹는다. 날씨·시세·밭은 바꾸지 않는다.
 * 함께 준비하지 않아도 잃는 것은 없고, 준비했으면 지나간 뒤 며칠 숲에 무언가가 생긴다.
 */
import type { BigWeatherDef, GameData } from '../data';
import type { GameState } from './state';
import { createRng } from './rng';
import { weatherDeck } from './world';

export interface BigNow {
  def: BigWeatherDef;
  /** 시작하는 날 */
  start: number;
  /** 소문이 도는 며칠 / 그날 / 지나간 뒤 */
  phase: 'soon' | 'now' | 'after';
  /** 시작까지 남은 날(soon) */
  left: number;
}

/** 그 철(0부터 센 차례)에 오는 큰 날씨. 어울리는 날이 없으면 오지 않는다 */
export function bigOfSeason(
  data: GameData,
  seed: string,
  nth: number,
): { def: BigWeatherDef; start: number } | null {
  const { big } = data.world;
  const { seasons, seasonLength } = data.game.calendar;
  const list = big.kinds.filter((k) => k.season === seasons[nth % seasons.length]!.id);
  if (list.length === 0) return null;
  const rng = createRng(seed, 'big', nth);
  const deck = weatherDeck(data, seed, nth);
  const first = rng.int(0, list.length - 1);
  if (!rng.chance(list[first]!.chance)) return null;
  for (let i = 0; i < list.length; i++) {
    const def = list[(first + i) % list.length]!;
    // 소식도 뒷이야기도 그 철 안에 들어가게
    const fits: number[] = [];
    for (let at = big.lead; at + def.days + big.after <= seasonLength; at++)
      if (deck.slice(at, at + def.days).every((w) => def.skies.includes(w.id))) fits.push(at);
    if (fits.length > 0)
      return { def, start: nth * seasonLength + 1 + fits[rng.int(0, fits.length - 1)]! };
  }
  return null;
}

/** 오늘 이야기할 큰 날씨. 없으면 null */
export function bigNow(data: GameData, seed: string, day: number): BigNow | null {
  const { big } = data.world;
  const found = bigOfSeason(data, seed, Math.floor((day - 1) / data.game.calendar.seasonLength));
  if (!found) return null;
  const { def, start } = found;
  const end = start + def.days;
  if (day < start - big.lead || day >= end + big.after) return null;
  return {
    def,
    start,
    phase: day < start ? 'soon' : day < end ? 'now' : 'after',
    left: Math.max(0, start - day),
  };
}

/** 이번 것을 마을과 함께 준비했는지 */
export const isBigReady = (state: GameState, big: BigNow): boolean =>
  state.diary.ready[big.def.id] === big.start;

/** 지금 있는 마을에서 거들 수 있는 큰 날씨. 없거나 이미 거들었으면 null */
export function bigToHelp(state: GameState, data: GameData): BigNow | null {
  if (state.player.regionId !== data.world.big.region) return null;
  const big = bigNow(data, state.meta.seed, state.clock.day);
  return big && big.phase !== 'after' && !isBigReady(state, big) ? big : null;
}

/** 준비한 큰 날씨가 지나간 뒤 그 숲에 생긴 것. 없으면 null */
export function bigGift(state: GameState, data: GameData, fieldId: string) {
  const big = bigNow(data, state.meta.seed, state.clock.day);
  return big?.phase === 'after' && big.def.gift.field === fieldId && isBigReady(state, big)
    ? big.def.gift
    : null;
}

/** 사람들이 하는 이야기 */
export function bigNews(state: GameState, data: GameData): string | null {
  const big = bigNow(data, state.meta.seed, state.clock.day);
  if (!big) return null;
  if (big.phase !== 'after') return big.def.news[big.phase];
  return isBigReady(state, big) ? big.def.news.after : null;
}
