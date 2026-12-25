/**
 * 바닷속 용궁(M9-60b, IDEAS 37가): 물질하다 용궁 문에 들어가 본 뒤로 산호 마을에 드나든다.
 * 하루에 부탁 하나를 들어주면 마을이 조금 밝아진다. 시간도 돈도 들지 않고, 빠뜨린 날이 있어도 어두워지지 않는다.
 */
import { PALACE, type PalaceFolk } from '../data/palace';
import { isFound } from './collection';
import type { RejectReason } from './events';
import type { GameState } from './state';

/** 용궁 문에 들어가 본 적이 있는지. 옛 저장은 도감의 진주로 안다 */
export const isPalaceOpen = (state: GameState): boolean =>
  (state.stats[`legends.${PALACE.legend}`] ?? 0) > 0 || isFound(state, PALACE.pearl);

/** 마을이 밝아진 단계 1~5 */
export const palaceStage = (lit: number): number =>
  PALACE.stages.filter((need) => lit >= need).length;

export const helpedToday = (state: GameState): boolean => state.palace.day === state.clock.day;

/** 오늘 부탁이 있는 주민: 놀이마다 하나씩, 날마다 돌아가며 */
export const askingOn = (day: number): PalaceFolk[] =>
  PALACE.plays.map((play, i) => {
    const list = PALACE.folk.filter((f) => f.play === play);
    return list[(day + i) % list.length]!;
  });

export function palaceBlock(state: GameState, folk: string | null): RejectReason | null {
  if (state.player.regionId !== PALACE.region) return 'wrong-region';
  if (!isPalaceOpen(state)) return 'locked';
  if (state.jobs.active) return 'job-in-progress';
  if (folk === null) return null;
  if (!askingOn(state.clock.day).some((f) => f.id === folk)) return 'nothing-here';
  return helpedToday(state) ? 'already-done' : null;
}
