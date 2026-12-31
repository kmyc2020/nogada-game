/** 눈 고개 썰매(M9-63 나)의 기록. stats에만 적으니 저장 버전은 그대로다. 첫 화면에서도 부르니 가볍게 둔다 */
import type { GameData } from '../data';
import { HATS, HATS_MAX, sledData, type HatKind } from '../data/sled';
import { isUnlocked } from './progression';
import type { GameState } from './state';

const TOLD = 'sled.how';
const RIDES = 'sled.rides';
/** 가장 덜 부딪힌 판. 0은 아직 없음이라 하나를 더해 적는다 */
const BEST = 'sled.best';
const HATS_ON = 'sled.hats';
const DAILY = 'sled.day';
export const sledMarks = { TOLD, RIDES, BEST, HATS_ON, DAILY } as const;

/** 머리에 얹힌 것을 아래부터 수 하나로. 한 자리에 하나씩 */
const BASE = HATS.length + 1;
export const packHats = (hats: readonly HatKind[]) =>
  hats.reduce((n, h, i) => n + (HATS.indexOf(h) + 1) * BASE ** i, 0);
export function unpackHats(n: number): HatKind[] {
  const out: HatKind[] = [];
  for (let rest = n; rest > 0; rest = Math.floor(rest / BASE)) {
    const hat = HATS[(rest % BASE) - 1];
    if (hat) out.push(hat);
  }
  return out;
}

export const sledTold = (state: GameState) => !!state.stats[TOLD];
export const sledRides = (state: GameState) => state.stats[RIDES] ?? 0;
export const sledBest = (state: GameState): number | null =>
  state.stats[BEST] ? state.stats[BEST] - 1 : null;
/** 오늘 끝까지 내려가면 강아지가 파내는 것. 이미 받았으면 null */
export const sledFind = (state: GameState): string | null => {
  const { day } = state.clock;
  return state.stats[DAILY] === day ? null : sledData.finds[day % sledData.finds.length]!;
};
/** 썰매 터 앞의 눈사람: 내가 마지막에 얹고 온 것을 쓰고, 한 번도 안 부딪힌 적이 있으면 깃발을 든다 */
export interface SnowmanLook {
  hats: readonly HatKind[];
  flag: boolean;
}
export const snowman = (state: GameState): SnowmanLook | null =>
  sledRides(state) > 0
    ? { hats: unpackHats(state.stats[HATS_ON] ?? 0), flag: sledBest(state) === 0 }
    : null;

/** 온천·언 강과 같은 문으로 열린다 */
export function canSled(state: GameState, data: GameData) {
  const { site } = data.placeById[sledData.place]!.window;
  return (
    state.player.regionId === sledData.region &&
    isUnlocked(state, data, data.fieldById[site!]!.unlock)
  );
}
export const goodHats = (hats: readonly HatKind[]) =>
  hats.length <= HATS_MAX && hats.every((h) => HATS.includes(h));
