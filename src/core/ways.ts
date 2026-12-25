/**
 * 철에만 열리는 길 (M9-50b, IDEAS 34가): 여름 장마의 뗏목, 가을의 낙엽 굴, 겨울의 언 강.
 * 그 철이면 필드에 들머리가 보이고, 끝까지 가면 삼십 분이 흐른다. 중간에 돌아서면 아무것도 들지 않는다.
 */
import type { GameData } from '../data';
import type { WayDef } from '../data/schema';
import { dayInSeason, seasonOf, yearOf } from './calendar';
import { fieldNow } from './field';
import { isUnlocked } from './progression';
import type { GameState } from './state';

export interface WaysState {
  /** 끝까지 가 본 길 → 마지막으로 간 날 */
  went: Record<string, number>;
}

export const isWayOpen = (data: GameData, way: WayDef, day: number): boolean =>
  seasonOf(data, day).id === way.season;

/** 지금 걷는 필드에 보이는 길 */
export function wayHere(state: GameState, data: GameData): WayDef | null {
  if (state.fields.out?.abyss) return null;
  const field = fieldNow(state, data)?.id;
  return (
    data.ways.list.find((w) => w.field === field && isWayOpen(data, w, state.clock.day)) ?? null
  );
}

/** 처음인지, 다른 해에 다시 왔는지, 올해 또 왔는지 */
export function wayVisit(state: GameState, data: GameData, id: string): 'first' | 'back' | 'again' {
  const last = state.ways.went[id];
  if (last === undefined) return 'first';
  return yearOf(data, last) < yearOf(data, state.clock.day) ? 'back' : 'again';
}

/** 철이 막 바뀌었을 때 들리는 소식. 갈 수 있는 숲이고 올해 아직 안 갔을 때만 */
export function wayNews(state: GameState, data: GameData): WayDef | null {
  const { day } = state.clock;
  if (dayInSeason(data, day) > data.ways.newsDays) return null;
  const way = data.ways.list.find((w) => isWayOpen(data, w, day));
  if (!way || wayVisit(state, data, way.id) === 'again') return null;
  return isUnlocked(state, data, data.fieldById[way.field]!.unlock) ? way : null;
}
