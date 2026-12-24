/** 달력: 계절·해·장날 (PLAN §4.2). 상태 없이 날짜와 데이터만으로 계산한다 */
import type { GameData, RegionMap, SkyDef } from '../data';
import type { CalledSky, GameState } from './state';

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

/** 달(M8-07c): 보름이면 'full', 그믐이면 'new' */
export function moonOn(data: GameData, day: number): 'full' | 'new' | null {
  const { period, full, new: dark } = data.world.moon;
  const age = ((day - 1) % period) + 1;
  return age === full ? 'full' : age === dark ? 'new' : null;
}

/** 하늘을 정하는 것: 저장 시드와, 용이 부른 하늘(M8-06e). 상태의 `meta`를 그대로 준다 */
export interface Fate {
  seed: string;
  called: CalledSky | null;
}

/** 아무것도 부르지 않은 하늘 */
export const fateOf = (seed: string): Fate => ({ seed, called: null });

/** 그날 오는 하늘의 날들(보통 하나나 없음). 용이 부른 것이 더해진다 */
export function skyOn(data: GameData, fate: Pick<Fate, 'called'>, day: number): SkyDef[] {
  const { called } = fate;
  return data.world.sky.kinds.filter(
    (k) =>
      (day >= k.first && (day - k.first) % k.every === 0) ||
      (called?.day === day && called.id === k.id),
  );
}

/** today 뒤에 처음 오는 날 */
export function nextSkyDay(sky: SkyDef, today: number): number {
  if (today < sky.first) return sky.first;
  return today + sky.every - ((today - sky.first) % sky.every);
}

/** 달력에 적히는지: 한 번 겪었거나, 이웃들이 이야기할 만큼 가까운 하늘의 날 */
export const isSkyKnown = (data: GameData, sky: SkyDef, today: number): boolean =>
  today >= sky.first || nextSkyDay(sky, today) - today <= data.world.sky.hintDays;

/** 이웃들이 이야기하는 다가오는 하늘의 날(가까운 것부터) */
export function comingSkies(data: GameData, today: number): { sky: SkyDef; day: number }[] {
  return data.world.sky.kinds
    .map((sky) => ({ sky, day: nextSkyDay(sky, today) }))
    .filter((c) => c.day - today <= data.world.sky.hintDays)
    .sort((a, b) => a.day - b.day);
}

/** 다 지은 하늘 나루의 단계 수(M8-11b). 차례대로만 지을 수 있다 */
export const skySteps = (state: GameState, data: GameData): number =>
  data.works.projects.filter((p) => {
    const started = state.works.projects[p.id]?.startedDay;
    return p.sky && started != null && started + p.days <= state.clock.day;
  }).length;

const isles = new WeakMap<RegionMap, RegionMap>();
const skies = new WeakMap<RegionMap, RegionMap[]>();
/** 구름섬이 steps 단계까지 이어진 지도. 같은 단계면 늘 같은 것을 준다 */
function withSky(map: RegionMap, steps: number): RegionMap {
  const { skyIsle } = map;
  if (!skyIsle || steps <= 0) return map;
  let made = skies.get(map);
  if (!made) skies.set(map, (made = []));
  const parts = skyIsle.parts.slice(0, steps);
  return (made[steps] ??= {
    ...map,
    height: skyIsle.height,
    areas: [...map.areas, ...parts.flatMap((p) => p.areas)],
    places: [...map.places, ...parts.flatMap((p) => p.places)],
  });
}

/** 오늘의 마을 지도: 바닷길이 열린 날에는 모랫길과 그 끝의 자리가(M8-06d), 하늘 나루를 지었으면 구름섬이 더해진다 */
export function mapOn(
  data: GameData,
  fate: Pick<Fate, 'called'>,
  regionId: string,
  day: number,
  steps: number,
): RegionMap {
  const map = withSky(data.mapByRegion[regionId]!, steps);
  const { seaIsle } = map;
  if (!seaIsle || !skyOn(data, fate, day).some((s) => s.look === 'searoad')) return map;
  let open = isles.get(map);
  if (!open) {
    open = {
      ...map,
      areas: [...map.areas, ...seaIsle.areas.map((a) => ({ kind: 'sand' as const, ...a }))],
      places: [...map.places, seaIsle.place],
    };
    isles.set(map, open);
  }
  return open;
}

export const mapNow = (state: GameState, data: GameData): RegionMap =>
  mapOn(data, state.meta, state.player.regionId, state.clock.day, skySteps(state, data));
