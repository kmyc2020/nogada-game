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
