/**
 * 북쪽 얼음 고장 (M9-60d, IDEAS 37다): 눈 고개 너머 얼음집 마을. 다녀간 날마다 큰 화롯불에 장작이 하나 쌓이고
 * 다섯 단계로 따뜻해진다. 돈도 시간도 들지 않고 돈이 생기지도 않는다. 안 가도 식지 않는다.
 */
import type { GameData } from '../data';
import { FROST } from '../data/frost';
import type { RejectReason } from './events';
import type { FrostNews, FrostState } from './frostState';
import type { GameState } from './state';

/** 눈 고개에 한 번 가 본 뒤에 열린다 */
export const frostOpen = (state: GameState): boolean => FROST.field in state.fields.days;

/** 장작 수 → 따뜻해진 단계(0~5) */
export const frostStage = (logs: number): number => FROST.stages.filter((n) => logs >= n).length;

/** 다음 단계까지 남은 장작. 다 따뜻하면 null */
export function frostNext(logs: number): number | null {
  const next = FROST.stages.find((n) => logs < n);
  return next === undefined ? null : next - logs;
}

export const canStoke = (frost: FrostState, day: number): boolean => frost.day !== day;

export function frostBlock(state: GameState, data: GameData): RejectReason | null {
  if (!data.fieldById[FROST.field]!.exits.some((e) => e.to === state.player.regionId))
    return 'wrong-region';
  if (state.jobs.active) return 'job-in-progress';
  return frostOpen(state) ? null : 'locked';
}

/** 막 한 일을 더한 뒤. 장작은 하루에 하나만 는다 */
export function frostAfter(old: FrostState, day: number, news: FrostNews): FrostState {
  const fish = { ...old.fish };
  for (const f of FROST.fish) {
    const cm = Math.min(f.size[1], Math.floor(news.fish?.[f.id] ?? 0));
    if (cm > (fish[f.id] ?? 0)) fish[f.id] = cm;
  }
  const log = !!news.log && old.day !== day;
  return {
    day: log ? day : old.day,
    logs: old.logs + (log ? 1 : 0),
    fish,
    sled: Math.max(old.sled, Math.min(FROST.sled.flakes, Math.floor(news.sled ?? 0))),
    song: Math.max(old.song, Math.min(FROST.song.at(-1)!, Math.floor(news.song ?? 0))),
  };
}
