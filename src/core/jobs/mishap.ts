/**
 * 낚시하다 터지는 사고 '끌려가는 배'(M9-83, design/WORK §2): 언제 누가 무는지와 이기고 졌을 때의 셈.
 * 끌려가는 판은 `minigames/mishap`이 맡는다. 만난 횟수는 통계(stats)에 적어 저장 구조를 바꾸지 않는다
 */
import type { GameData } from '../../data';
import { companions, petLook, type PetLook } from '../pets';
import { deriveRng } from '../rng';
import type { GameState } from '../state';

/** small 작은 놈 → big 큰 놈 → master 터줏대감. 터줏대감까지 이기면 friend(놀러 옴)와 brother(그 아우)가 번갈아 온다 */
export type MishapWho = 'small' | 'big' | 'master' | 'brother' | 'friend';
/** let 줄을 놓음, won 이김, lost 세 번 뒤집힘, visit 아는 사이가 다녀감 */
export type MishapEnd = 'let' | 'won' | 'lost' | 'visit';
export interface FishingMishap {
  /** 이 차례부터, 고기를 감고 있으면 물이 검어진다 */
  cast: number;
  who: MishapWho;
  seed: string;
  /** 처음 만난다: 판을 멈추고 알려 준다 */
  first: boolean;
  /** 지난번에 졌다: 바위 사이가 넓어지고, 놈은 그때의 노를 꽂고 온다 */
  soft: number;
  pet: { look: PetLook; sound: string } | null;
}
export interface MishapDone {
  end: MishapEnd;
  /** 몇 번째 던지기에서 */
  at: number;
}

const KEY = 'mishap.fish';
const stat = (s: GameState, key: string) => s.stats[`${KEY}.${key}`] ?? 0;

const whoComes = (s: GameState): MishapWho => {
  const won = stat(s, 'won');
  if (won < 3) return (['small', 'big', 'master'] as const)[won]!;
  return stat(s, 'visit') <= won - 3 ? 'friend' : 'brother';
};

/** 이 판에 사고가 있는지. 세 판에 한 번쯤, 세 판을 그냥 지났으면 반드시. 태어나 처음 하는 낚시에는 꼭 */
export function mishapFor(
  state: GameState,
  data: GameData,
  casts: number,
): FishingMishap | undefined {
  const { active } = state.jobs;
  const { id, mishap } = data.jobs.fishing;
  if (!active || active.field || active.night || active.dark || casts < 3) return undefined;
  const rng = deriveRng(state.meta.seed, KEY, active.day, active.hour, active.zoneId);
  const roll = rng.next();
  const cast = rng.int(1, casts - 2);
  const maiden = !state.stats[`rounds.${id}`];
  if (!maiden && stat(state, 'quiet') < mishap.sure && roll >= mishap.chance) return undefined;
  const pet = companions(state, data)[0];
  return {
    // 처음 하는 사람은 감는 법부터 익히고
    cast: maiden ? Math.min(2, casts - 2) : cast,
    who: whoComes(state),
    seed: `${state.meta.seed}/${active.day}/${active.hour}`,
    first: stat(state, 'met') === 0,
    soft: Math.min(2, stat(state, 'sore')),
    pet: pet ? { look: petLook(data, pet), sound: pet.def.sound } : null,
  };
}

/** 구경꾼들이 던져 주는 돈: 어제나 오늘 번 돈의 몫 */
export function mishapPurse(state: GameState, data: GameData, who: MishapWho): number {
  const { share, least } = data.jobs.fishing.mishap.who[who];
  const day = Math.max(state.today.earned, state.lastReport?.earned ?? 0);
  return share > 0 ? Math.max(least, Math.round(day * share)) : 0;
}

/** 성과에 적힌 사고의 끝이 말이 되는지 */
export function mishapValid(
  plan: { mishap?: FishingMishap },
  casts: number,
  caughtAt: readonly number[],
  done: unknown,
): boolean {
  if (done === undefined) return true;
  const { mishap } = plan;
  if (!mishap || typeof done !== 'object' || done === null) return false;
  const { end, at } = done as Partial<Record<keyof MishapDone, unknown>>;
  if (typeof at !== 'number' || !Number.isInteger(at) || at < mishap.cast || at >= casts)
    return false;
  if (end === 'visit') return mishap.who === 'friend';
  if (mishap.who === 'friend') return false;
  if (end === 'let') return true;
  // 큰 놈이 삼켰으니 그 던지기에서는 아무것도 못 낚는다. 뒤집히면 판이 거기서 끝난다
  return (
    (end === 'won' && !caughtAt.includes(at)) || (end === 'lost' && caughtAt.every((i) => i < at))
  );
}

/** 이 판이 끝나고 더할 통계 */
export function mishapStats(state: GameState, done?: MishapDone): Record<string, number> {
  if (!done) return { [`${KEY}.quiet`]: 1 };
  const { end } = done;
  const sore = stat(state, 'sore');
  return {
    [`${KEY}.quiet`]: -stat(state, 'quiet'),
    [`${KEY}.met`]: 1,
    [`${KEY}.${end}`]: 1,
    ...(end === 'lost' && { [`${KEY}.sore`]: 1 }),
    ...(end === 'won' && sore > 0 && { [`${KEY}.sore`]: -sore }),
  };
}
