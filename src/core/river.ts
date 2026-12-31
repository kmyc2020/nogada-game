/** 언 강(M9-61 나)의 이긴 기록. stats에만 적으니 저장 버전은 그대로다. 첫 화면에서도 부르니 가볍게 둔다 */
import type { GameData } from '../data';
import { riverData, type RiverJunk, type RiverRoom } from '../data/river';
import { isUnlocked } from './progression';
import type { GameState } from './state';

const wonKey = (room: RiverRoom) => `river.${room}`;
const toldKey = (room: RiverRoom) => `river.how.${room}`;
const DAILY = 'river.day';
export const riverWins = (state: GameState, room: RiverRoom) => state.stats[wonKey(room)] ?? 0;
/** 그 방의 설명을 이미 보았나 */
export const riverTold = (state: GameState, room: RiverRoom) => !!state.stats[toldKey(room)];
/** 앞의 방을 이기면 다음이 열린다 */
export const riverOpen = (state: GameState, room: RiverRoom) =>
  room === 0 || riverWins(state, (room - 1) as RiverRoom) > 0;
/** 곰과 사이가 풀렸다: 알까기에 오고 강가에 앉아 낚시한다 */
export const bearFriend = (state: GameState) => riverWins(state, 2) > 0;

const turn = <T>(list: readonly T[], day: number) => list[day % list.length]!;
export const riverJunk = (day: number): RiverJunk => turn(riverData.junk, day);
/** 오늘 곰을 이기면 받는 물고기. 처음 이기는 날과 이미 받은 날은 null */
export function riverFish(state: GameState): string | null {
  const { day } = state.clock;
  return bearFriend(state) && state.stats[DAILY] !== day ? turn(riverData.fish, day) : null;
}

/** 온천과 같은 문으로 열린다 */
export function atRiver(state: GameState, data: GameData) {
  const { site } = data.placeById[riverData.place]!.window;
  return (
    state.player.regionId === riverData.region &&
    isUnlocked(state, data, data.fieldById[site!]!.unlock)
  );
}

export const canRiver = (state: GameState, data: GameData, room: RiverRoom) =>
  atRiver(state, data) && riverOpen(state, room);

export const riverMarks = { wonKey, toldKey, DAILY } as const;
