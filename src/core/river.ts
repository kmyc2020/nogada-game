/** 언 강(M9-61 나)과 얼음 동굴·큰 빙어(M9-62)·눈보라 능선(M9-64 나)의 이긴 기록. stats에만 적으니 저장 버전은 그대로다. 첫 화면에서도 부르니 가볍게 둔다 */
import type { GameData } from '../data';
import { riverData, type IceSite, type RiverJunk, type RiverRoom } from '../data/river';
import { isUnlocked } from './progression';
import type { GameState } from './state';

const wonKey = (room: RiverRoom, site: IceSite = 'river') => `${site}.${room}`;
const toldKey = (room: RiverRoom, site: IceSite = 'river') => `${site}.how.${room}`;
const dayKey = (site: IceSite) => `${site}.day`;
export const riverWins = (state: GameState, room: RiverRoom, site: IceSite = 'river') =>
  state.stats[wonKey(room, site)] ?? 0;
/** 그 방의 설명을 이미 보았나 */
export const riverTold = (state: GameState, room: RiverRoom, site: IceSite = 'river') =>
  !!state.stats[toldKey(room, site)];
/** 앞의 방을 이기면 다음이 열린다. 큰 빙어는 곰과 박쥐를 다 이겨야 */
export const riverOpen = (state: GameState, room: RiverRoom, site: IceSite = 'river') =>
  site === 'smelt'
    ? bearFriend(state) && batFriend(state)
    : room === 0 || riverWins(state, (room - 1) as RiverRoom, site) > 0;
/** 곰과 사이가 풀렸다: 알까기에 오고 강가에 앉아 낚시한다 */
export const bearFriend = (state: GameState) => riverWins(state, 2) > 0;
/** 박쥐가 동굴 앞에 매달려 잔다 */
export const batFriend = (state: GameState) => riverWins(state, 2, 'cave') > 0;
/** 눈거인이 제멋대로 쌓인 채 마을에 내려와 서 있다 */
export const giantFriend = (state: GameState) => riverWins(state, 2, 'ridge') > 0;
/** 큰 빙어의 빛이 강 밑을 돈다 */
export const smeltFriend = (state: GameState) => riverWins(state, 0, 'smelt') > 0;
/** 하루 한 번 겨루는 방 */
export const lastRoom = (site: IceSite): RiverRoom => (site === 'smelt' ? 0 : 2);

const turn = <T>(list: readonly T[], day: number) => list[day % list.length]!;
export const riverJunk = (day: number): RiverJunk => turn(riverData.junk, day);
/** 오늘 이기면 받는 것. 이미 받은 날은 null. 곰과 박쥐는 처음 이긴 날 저희가 상이라 다음 날부터 */
export function riverFish(state: GameState, site: IceSite = 'river'): string | null {
  const { day } = state.clock;
  const gifts = site === 'river' ? riverData.fish : riverData[site].gifts;
  const known = site === 'smelt' || riverWins(state, 2, site) > 0;
  return known && state.stats[dayKey(site)] !== day ? turn(gifts, day) : null;
}

/** 온천과 같은 문으로 열린다 */
export function atRiver(state: GameState, data: GameData) {
  const { site } = data.placeById[riverData.place]!.window;
  return (
    state.player.regionId === riverData.region &&
    isUnlocked(state, data, data.fieldById[site!]!.unlock)
  );
}

export const canRiver = (
  state: GameState,
  data: GameData,
  room: RiverRoom,
  site: IceSite = 'river',
) => atRiver(state, data) && riverOpen(state, room, site);

/** 삼켜진 채 그만두면 다음에는 뱃속의 그 방부터다(M9-62e). 삼켜지지 않았으면 null */
const GULPED = 'smelt.in';
export const bellyAt = (state: GameState): RiverRoom | null =>
  state.stats[GULPED] ? ((state.stats[GULPED] - 1) as RiverRoom) : null;
/** 뱃속에서 구해 오는 펫 */
export const KIT_PET = 'pet.white_weasel';

export const riverMarks = { wonKey, toldKey, dayKey, GULPED } as const;
