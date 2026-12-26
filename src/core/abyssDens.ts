/** 굴의 저마다 다른 방 여덟(M9-101 나): 몇 층에 무엇이 나오나. 규칙은 `minigames/horde/dens.ts`, 표는 design/jobs/abyss.md §12 */
import type { GameData } from '../data';
import { isHordeFloor, type AbyssRun } from './abyss';
import { deriveRng } from './rng';
import type { GameState } from './state';

export type DenId = 'shrooms' | 'tops' | 'pour' | 'gold' | 'bridge' | 'drums' | 'crumble' | 'dark';
/** 처음 넷은 쉬운 것, 그다음 넷 */
const EASY: readonly DenId[] = ['shrooms', 'tops', 'pour', 'gold'];
const HARD: readonly DenId[] = ['bridge', 'drums', 'crumble', 'dark'];
export const DENS: readonly DenId[] = [...EASY, ...HARD];

/** 방이 나오는 끝자리. 나머지는 그냥 무리와 보스다 */
const SPOTS = [2, 3, 4, 7, 8] as const;
/** 앞 묶음의 끝과 새 묶음의 처음에 같은 방이 이만큼 붙지 않는다 */
const APART = 3;

/** 이 층이 몇 번째 방인가. 방이 아니면 -1 */
function nthDen(floor: number): number {
  const spot = SPOTS.indexOf((floor % 10) as (typeof SPOTS)[number]);
  // 1·2층은 그냥 무리로 손을 푼다
  return spot < 0 || floor <= 2 ? -1 : Math.floor(floor / 10) * SPOTS.length + spot - 1;
}

/** n번째까지의 차례. 여덟이 다 나온 뒤에 다시 섞는다 */
export function denOrder(seed: string, day: number, n: number): DenId[] {
  const rng = deriveRng(seed, 'field', day, 0, 'abyss/dens');
  const shuffle = (list: readonly DenId[]) => {
    const all = [...list];
    for (let i = all.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [all[i], all[j]] = [all[j]!, all[i]!];
    }
    return all;
  };
  const order = [...shuffle(EASY), ...shuffle(HARD)];
  while (order.length <= n) {
    const from = order.length;
    const late = order.slice(-APART);
    order.push(...shuffle(DENS));
    // 방금 나온 것이 앞에 오면 뒤쪽의 다른 것과 바꾼다
    for (let i = from; i < from + APART; i++) {
      if (!late.includes(order[i]!)) continue;
      const j = order.findIndex((d, k) => k >= from + APART && !late.includes(d));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
  }
  return order;
}

/** 그 방이 처음 나오는 층. 그런 방이 없으면 NaN(맛보기) */
export function denFloor(seed: string, day: number, id: string): number {
  const at = denOrder(seed, day, DENS.length - 1).indexOf(id as DenId);
  if (at < 0) return NaN;
  let floor = 1;
  while (nthDen(floor) !== at) floor++;
  return floor;
}

export function denOf(state: GameState, data: GameData, run: AbyssRun): DenId | null {
  const n = nthDen(run.floor);
  if (n < 0 || !isHordeFloor(data, run)) return null;
  return denOrder(state.meta.seed, run.day, n)[n]!;
}
