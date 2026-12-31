/** 어부네 막둥이(M9-113 나)의 기록. stats에만 적으니 저장 버전은 그대로다. 첫 화면에서도 부르니 가볍게 둔다 */
import type { GameData } from '../data';
import { CATCHES, rodData, type CatchId, type RodPart } from '../data/rod';
import { isUnlocked } from './progression';
import type { GameState } from './state';

/** 끝까지 간 수 */
const DONE = 'rod.done';
/** 처음 갈 때 멈춘 장면. 거기서 이어 한다 */
const AT = 'rod.at';
/** 여태 낚은 것. 한 자리에 하나씩 */
const BAG = 'rod.bag';
const DAILY = 'rod.day';
export const rodMarks = { DONE, AT, BAG, DAILY } as const;

export const packBag = (ids: readonly CatchId[]) =>
  ids.reduce((n, id) => n | (1 << CATCHES.indexOf(id)), 0);
export const rodBag = (state: GameState): CatchId[] =>
  CATCHES.filter((_, i) => (state.stats[BAG] ?? 0) & (1 << i));
export const rodDone = (state: GameState) => state.stats[DONE] ?? 0;
export const rodAt = (state: GameState) => (state.stats[AT] || 1) as RodPart;
/** 오늘 한 장면이라도 마치면 막둥이가 건져 주는 것. 이미 받았으면 null */
export const rodFind = (state: GameState): string | null => {
  const { day } = state.clock;
  return state.stats[DAILY] === day ? null : rodData.finds[day % rodData.finds.length]!;
};
/** 나루에 남는 것: 배의 줄에 걸린 것들과, 끝까지 간 뒤 비질하는 사람 */
export interface DockLook {
  bag: readonly CatchId[];
  sweeper: boolean;
}
export const dockLook = (state: GameState): DockLook | null => {
  const bag = rodBag(state);
  const sweeper = rodDone(state) > 0;
  return bag.length || sweeper ? { bag, sweeper } : null;
};
export const canRod = (state: GameState, data: GameData) =>
  state.player.regionId === rodData.region &&
  isUnlocked(state, data, data.neighborById[rodData.neighbor]!.unlock);
export const goodBag = (ids: readonly CatchId[]) => ids.every((id) => CATCHES.includes(id));
