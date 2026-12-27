/**
 * 이웃의 하루 (M9-40g, IDEAS 27나): 이웃이 지금 어디 있는지를 정하는 단 하나의 곳.
 * 마을 장면·장부·지도·시험이 모두 이것을 쓴다. 날짜·때·날씨·철로만 정해지고 저장에 남지 않는다.
 */
import type { GameData, NeighborsConfig } from '../data';
import { seasonOf } from './calendar';
import { neighborsHere } from './neighbors';
import { isRival } from './rivals';
import { createRng } from './rng';
import type { GameState } from './state';
import { weatherOn } from './world';

export type Spot = NeighborsConfig['spots'][number];
export interface Whereabouts {
  id: string;
  spot: Spot;
  name: string;
  at: readonly [number, number];
  /** 같은 자리에 함께 있는 이웃 */
  mate: string | null;
}

/** 0 아침, 1 낮, 2 저녁 */
export const dayPart = (data: GameData, hour: number): 0 | 1 | 2 => {
  const { noon, evening } = data.neighbors.whereabouts;
  return hour >= evening ? 2 : hour >= noon ? 1 : 0;
};

/** 이 마을에 나와 있는 이웃들이 지금 있는 곳 */
export function whereabouts(state: GameState, data: GameData): Whereabouts[] {
  const { whereabouts: rule, spots } = data.neighbors;
  const { day, hour } = state.clock;
  const part = dayPart(data, hour);
  const winter = seasonOf(data, day).id === 'season.winter';
  const sky = weatherOn(data, state.meta, day).id;
  const swap = (id: string): string => {
    if (rule.rain.includes(sky) && rule.open.includes(id)) return rule.eaves;
    if (winter) return rule.cold[id] ?? id;
    return rule.heat.includes(sky) ? (rule.cool[id] ?? id) : id;
  };
  const here = neighborsHere(state, data);
  const seated: Record<string, string[]> = {};
  // 자리가 모자라면 날마다 다른 사람이 먼저 앉는다. 못 앉은 사람은 제 일터에 있다
  const turn = here.map((_, i) => here[(i + day) % here.length]!);
  for (const n of turn) {
    const rng = createRng(state.meta.seed, 'whereabouts', day, part, n.id);
    const id = swap(rng.pick(n.day[part]!)!);
    const want = spots.find((s) => s.id === id)!;
    const free = (seated[want.id]?.length ?? 0) < want.at.length;
    (seated[free ? want.id : n.work] ??= []).push(n.id);
  }
  // 아직 안 만난 맞수는 제 일터에 서 있다(M9-82)
  const rivals = data.neighbors.people.filter(
    (n) => isRival(n.id) && n.region === state.player.regionId && !here.includes(n),
  );
  for (const n of rivals) (seated[n.work] ??= []).push(n.id);
  return [...here, ...rivals].map(({ id }) => {
    const spot = spots.find((s) => seated[s.id]?.includes(id))!;
    const ids = seated[spot.id]!;
    return {
      id,
      spot,
      name: (winter && spot.winter) || spot.name,
      at: spot.at[ids.indexOf(id)] ?? spot.at[0]!,
      mate: ids.find((x) => x !== id) ?? null,
    };
  });
}
