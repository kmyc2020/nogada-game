/**
 * 우기는 잔치(M9-110 §2.2): 말의 차례와 네 결과. 말이 뜨면 세상이 느려지고, 손을 떼면 멈춰서 기다린다.
 * 거짓말은 '아니거든!', 참말은 '그랬지'(그냥 걸어가도 넘어간다)
 */
import type { Rng } from '../../core/rng';
import type { Bend } from './bend';

export interface Say<Day> {
  id: string;
  lie: boolean | ((d: Day) => boolean);
  /** 넘어가면 / 되받으면 */
  pass: readonly Bend[];
  back: readonly Bend[];
  /** 한 판에 하나만 나오는 것끼리 */
  pair?: string;
  /** 눈앞이 뒤집히는 말. 거짓말은 되도록 여기서 */
  loud?: boolean;
}
export const lies = <Day>(s: Say<Day>, day: Day): boolean =>
  typeof s.lie === 'function' ? s.lie(day) : s.lie;

/** 그날의 장터에서 정말 있었던 일 */
export interface Day {
  won: boolean;
}

const them = (kind: Bend['kind'], ms?: number): Bend => ({ kind, on: 'them', ...(ms && { ms }) });
const me = (kind: Bend['kind'], ms?: number): Bend => ({ kind, on: 'me', ...(ms && { ms }) });
const small = { pass: [them('light')], back: [them('heavy')] };
const plain = { pass: [], back: [] };

export const STALL_SAYS: readonly Say<Day>[] = [
  {
    id: 'mountain',
    lie: true,
    loud: true,
    pass: [{ kind: 'big', on: 'theirStall' }],
    back: [{ kind: 'small', on: 'theirStall' }],
  },
  { id: 'tiny', lie: true, loud: true, pass: [me('small')], back: [them('small')] },
  { id: 'cousin', lie: true, loud: true, pass: [them('face')], back: [me('face')] },
  { id: 'flew', lie: true, loud: true, pass: [them('fly')], back: [them('freeze', 2000)] },
  { id: 'rain', lie: true, loud: true, pass: [me('cloud')], back: [them('cloud')] },
  { id: 'fish', lie: true, loud: true, pass: [me('walk')], back: [them('walk')] },
  {
    id: 'name',
    lie: true,
    loud: true,
    pass: [them('call')],
    back: [them('freeze', 2000), me('call')],
  },
  { id: 'hat', lie: false, ...plain },
  { id: 'dust', lie: false, ...plain },
  { id: 'first', lie: false, pair: 'first', ...plain },
  { id: 'firstNo', lie: true, pair: 'first', ...small },
  { id: 'youWon', lie: (d) => !d.won, ...small },
  { id: 'coin', lie: (d) => !d.won, ...small },
];

export const SHOE_SAYS: readonly Say<null>[] = [
  {
    id: 'cart',
    lie: true,
    loud: true,
    pass: [me('heavy', 4000)],
    back: [{ kind: 'heavy', on: 'cart', ms: 3000 }],
  },
  {
    id: 'baby',
    lie: true,
    loud: true,
    pass: [me('cloud')],
    back: [them('freeze', 1500)],
  },
  {
    id: 'gift',
    lie: true,
    loud: true,
    pass: [{ kind: 'many', on: 'cart', ms: 9000 }],
    back: [them('freeze', 1500)],
  },
  { id: 'push', lie: false, ...plain },
  { id: 'shoe', lie: false, ...plain },
];

const shuffle = <T>(list: readonly T[], rng: Rng): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

/** 거짓 셋에 참 둘. 안 나온 말이 먼저고, 처음 듣는 사람에게는 눈앞이 뒤집히는 거짓말부터 */
export function pickFive<D>(
  all: readonly Say<D>[],
  day: D,
  seen: ReadonlySet<string>,
  rng: Rng,
): Say<D>[] {
  const fresh = (list: Say<D>[]) =>
    [...list].sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)));
  const mixed = shuffle(all, rng);
  const lie = fresh(mixed.filter((s) => lies(s, day)));
  const loud = lie.filter((s) => s.loud);
  const quiet = lie.filter((s) => !s.loud);
  const three = quiet.length > 0 && seen.size > 0 ? [...loud.slice(0, 2), quiet[0]!] : loud;
  const picked = three.slice(0, 3);
  const taken = new Set(picked.map((s) => s.pair).filter(Boolean));
  const truth = fresh(mixed.filter((s) => !lies(s, day) && !(s.pair && taken.has(s.pair))));
  picked.push(...truth.slice(0, 2));
  // 같은 쪽이 셋 잇지 않게
  for (let i = 0; ; i++) {
    const out = shuffle(picked, rng);
    const side = out.map((s) => lies(s, day));
    const calm = side.every((v, k) => k < 2 || v !== side[k - 1] || v !== side[k - 2]);
    if (i > 60 || (calm && (seen.size > 0 || out[0]!.loud))) return out;
  }
}

export type Outcome = 'denied' | 'caught' | 'landed' | 'vanished';
export interface Talk<D> {
  list: Say<D>[];
  day: D;
  /** 다음(지금) 말 */
  i: number;
  phase: 'quiet' | 'up' | 'done';
  /** 지금 단계의 남은 시간 */
  left: number;
  gap: number;
  /** 되받은 거짓말, 우긴 참말 */
  denied: number;
  caught: number;
  right: number;
}
export const UP_MS = 2400;
export const startTalk = <D>(list: Say<D>[], day: D, gap: number, first = 3000): Talk<D> => ({
  list,
  day,
  i: 0,
  phase: 'quiet',
  left: first,
  gap,
  denied: 0,
  caught: 0,
  right: 0,
});

/** slow: 이번 걸음에 세상이 흐르는 빠르기 */
export function stepTalk<D>(
  k: Talk<D>,
  input: { no: boolean; yes: boolean; moving: boolean },
  dt: number,
): { slow: 0 | 0.35 | 1; up?: Say<D>; said?: { say: Say<D>; how: Outcome } } {
  if (k.phase === 'done') return { slow: 1 };
  if (k.phase === 'quiet') {
    k.left -= dt;
    if (k.left > 0) return { slow: 1 };
    k.phase = 'up';
    k.left = UP_MS;
    return { slow: 0, up: k.list[k.i]! };
  }
  const say = k.list[k.i]!;
  // 맨 처음 말은 답할 때까지 다 멈춘다
  const held = k.i === 0 || !input.moving;
  if (!held) k.left -= dt;
  if (!input.no && !input.yes && k.left > 0) return { slow: held ? 0 : 0.35 };
  const lie = lies(say, k.day);
  const how: Outcome = input.no ? (lie ? 'denied' : 'caught') : lie ? 'landed' : 'vanished';
  if (how === 'denied') k.denied++;
  if (how === 'caught') k.caught++;
  if (how === 'denied' || how === 'vanished') k.right++;
  k.i++;
  k.phase = k.i < k.list.length ? 'quiet' : 'done';
  k.left = k.gap;
  return { slow: 1, said: { say, how } };
}
