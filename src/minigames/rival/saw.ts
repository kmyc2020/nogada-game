/**
 * 톱질 겨루기(M9-82, docs/design/jobs/saw.md): 한 번에 결 하나~셋. 마지막 결을 켜면 이긴다.
 * 옹이에 닿으면 그 차례가 거기서 끝난다. 대패의 머리도 여기 있다. 그림도 소리도 모른다.
 */
import type { Rng } from '../../core/rng';

export type Side = 'me' | 'him';
export type Round = 1 | 2 | 3;
export type Count = 1 | 2 | 3;
export interface Log {
  rings: number;
  /** 켠 수가 여기 닿으면 선다 */
  knots: readonly number[];
  cut: number;
}
export interface Saw {
  round: Round;
  logs: Log[];
  turn: Side;
  holds: { me: number; him: number };
  /** 대패가 내 톱을 잡고 있다: 셋을 못 켠다 */
  pinned: boolean;
  winner: Side | null;
}
const LOGS: Record<Round, readonly (readonly [number, readonly number[]])[]> = {
  1: [[15, [9]]],
  2: [[21, [8, 15]]],
  3: [
    [4, []],
    [6, []],
    [9, []],
  ],
};
/** 끝에서 옳게 켤 확률과, 끝이라고 여기는 남은 결 */
const RIGHT: Record<Round, number> = { 1: 0.7, 2: 0.9, 3: 0.8 };
const END: Record<Round, number> = { 1: 8, 2: 8, 3: 10 };
/** 콧노래가 나오는 남은 결 */
const HUM = 9;
const PIN = 0.6;

export const startSaw = (round: Round, first: Side): Saw => ({
  round,
  logs: LOGS[round].map(([rings, knots]) => ({ rings, knots, cut: 0 })),
  turn: first,
  holds: { me: round === 3 ? 2 : 1, him: round === 1 ? 0 : 1 },
  pinned: false,
  winner: null,
});
/**
 * 배우는 나무. 내가 셋(옹이에 걸려 둘) → 대패 셋(꽉 잡아 둘) → 셋을 켜서 넷 남기기 → 대패 둘 → 둘을 켜서 끝.
 * 끌기·옹이·꽉 잡기·넷 남기기를 한 번씩 손으로 해 본다
 */
export const startLesson = (): Saw => ({
  ...startSaw(1, 'me'),
  logs: [{ rings: 11, knots: [2], cut: 0 }],
});
export const LESSON: readonly { who: Side; n: Count; held: boolean }[] = [
  { who: 'me', n: 3, held: false },
  { who: 'him', n: 3, held: true },
  { who: 'me', n: 3, held: false },
  { who: 'him', n: 2, held: false },
  { who: 'me', n: 2, held: false },
];
export const other = (s: Side): Side => (s === 'me' ? 'him' : 'me');
export const leftIn = (log: Log): number => log.rings - log.cut;
export const leftAll = (s: Saw): number => s.logs.reduce((n, l) => n + leftIn(l), 0);

/** 옹이와 끝을 셈한 뒤의 켠 수 */
export function reach(log: Log, n: number): number {
  const to = Math.min(log.rings, log.cut + n);
  const knot = log.knots.find((k) => k > log.cut && k <= to);
  return knot ?? to;
}
/** 헛되이 길지 않은 수만: 옹이나 끝에 걸려 줄어드는 수는 뺀다 */
const counts = (log: Log): Count[] =>
  ([1, 2, 3] as const).filter((n) => reach(log, n) === log.cut + n);

/** 나무 하나: 지금 차례가 이기는 수. 끝에서부터 되짚는다 */
function winsOne(log: Log): Count[] {
  const lose: boolean[] = [];
  lose[log.rings] = true;
  for (let cut = log.rings - 1; cut >= log.cut; cut--)
    lose[cut] = counts({ ...log, cut }).every((n) => !lose[cut + n]);
  return counts(log).filter((n) => lose[log.cut + n]);
}
/** 지금 차례인 쪽이 이기는 수(꽉 잡기는 셈하지 않는다). 비면 지는 자리 */
export function wins(s: Saw): { log: number; n: Count }[] {
  if (s.logs.length === 1) return winsOne(s.logs[0]!).map((n) => ({ log: 0, n }));
  const all = s.logs.reduce((x, l) => x ^ (leftIn(l) % 4), 0);
  return s.logs.flatMap((l, log) =>
    counts(l)
      .filter((n) => (all ^ (leftIn(l) % 4) ^ ((leftIn(l) - n) % 4)) === 0)
      .map((n) => ({ log, n })),
  );
}

export interface Think {
  log: number;
  n: Count;
  hum: boolean;
}
/** 대패가 켜려는 것. 끝에서 틀릴 때는 늘 길게 켠다(이것이 버릇이다) */
export function think(s: Saw, rng: Rng): Think {
  const good = wins(s);
  const left = leftAll(s);
  const hum = good.length > 0 && left <= HUM;
  const open = s.logs.flatMap((l, i) => (leftIn(l) > 0 ? [i] : []));
  const pick = <T>(list: readonly T[]): T => list[rng.int(0, list.length - 1)]!;
  if (left <= END[s.round] && good.length > 0) {
    if (rng.next() < RIGHT[s.round]) return { ...pick(good), hum };
    const log = pick(open);
    return { log, n: Math.min(3, leftIn(s.logs[log]!)) as Count, hum };
  }
  const log = pick(open);
  return { log, n: Math.min(rng.int(1, 3), leftIn(s.logs[log]!)) as Count, hum };
}
/** 대패가 켠 바로 뒤: 내가 이길 자리면 발로 나무를 누를까 */
export function pins(s: Saw, rng: Rng): boolean {
  if (s.turn !== 'me' || s.winner || s.holds.him === 0) return false;
  if (leftAll(s) > END[s.round] || wins(s).length === 0) return false;
  if (rng.next() >= PIN) return false;
  s.holds.him--;
  s.pinned = true;
  return true;
}
export const held = (n: Count): Count => Math.max(1, n - 1) as Count;
/** 지금 켤 수 있는 가장 긴 수 */
export const most = (s: Saw): Count => (s.turn === 'me' && s.pinned ? 2 : 3);

/** 켜고, 실제로 켠 결 수를 돌려준다. held: 상대가 꽉 잡았다 */
export function cutBy(s: Saw, at: number, n: Count, isHeld: boolean): number {
  const log = s.logs[at]!;
  if (s.winner || leftIn(log) === 0) return 0;
  const to = reach(log, isHeld ? held(n) : Math.min(n, most(s)));
  const done = to - log.cut;
  log.cut = to;
  if (isHeld) s.holds[other(s.turn)]--;
  if (s.turn === 'me') s.pinned = false;
  if (leftAll(s) === 0) s.winner = s.turn;
  else s.turn = other(s.turn);
  return done;
}
/** 켜다가 옹이에 걸렸나 */
export const stuck = (log: Log): boolean => log.knots.includes(log.cut);
