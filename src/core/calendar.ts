/** 달력: 계절·해·장날 (PLAN §4.2). 상태 없이 날짜와 데이터만으로 계산한다 */
import type { GameData } from '../data';

/** 0부터 시작하는 계절 순번(해가 바뀌면 다시 0) */
export function seasonIndex(data: GameData, day: number): number {
  const { seasonLength, seasons } = data.game.calendar;
  return Math.floor((day - 1) / seasonLength) % seasons.length;
}

export function seasonOf(data: GameData, day: number) {
  const season = data.game.calendar.seasons[seasonIndex(data, day)];
  if (!season) throw new Error('계절 데이터가 없습니다');
  return season;
}

/** 계절 안에서 몇째 날인지(1부터) */
export function dayInSeason(data: GameData, day: number): number {
  return ((day - 1) % data.game.calendar.seasonLength) + 1;
}

/** 몇 번째 해인지(1부터) */
export function yearOf(data: GameData, day: number): number {
  const { seasonLength, seasons } = data.game.calendar;
  return Math.floor((day - 1) / (seasonLength * seasons.length)) + 1;
}

export function isMarketDay(data: GameData, day: number): boolean {
  const { interval, firstDay } = data.market.marketDay;
  return day >= firstDay && (day - firstDay) % interval === 0;
}

/** 다음 장날까지 남은 일수(오늘이 장날이면 0) */
export function daysUntilMarketDay(data: GameData, day: number): number {
  const { interval, firstDay } = data.market.marketDay;
  if (day <= firstDay) return firstDay - day;
  return (interval - ((day - firstDay) % interval)) % interval;
}

/** 계절 시세 배율(M3-01): 그날 계절의 물건·시장 분류 배율을 곱한다 */
export function seasonPriceMultiplier(data: GameData, day: number, itemId: string): number {
  const category = data.itemById[itemId]?.category;
  let mul = 1;
  for (const p of seasonOf(data, day).prices) {
    if ('item' in p ? p.item === itemId : p.category === category) mul *= p.mul;
  }
  return mul;
}

/** 제철 어종 배율(M3-01): 낚시 가중치에 곱한다 */
export function seasonCatchMultiplier(data: GameData, day: number, itemId: string): number {
  let mul = 1;
  for (const c of seasonOf(data, day).catches) if (c.item === itemId) mul *= c.mul;
  return mul;
}

/** 다음 계절이 시작될 때까지 남은 일수(1 = 내일부터 다음 계절) */
export function daysUntilNextSeason(data: GameData, day: number): number {
  return data.game.calendar.seasonLength - dayInSeason(data, day) + 1;
}
