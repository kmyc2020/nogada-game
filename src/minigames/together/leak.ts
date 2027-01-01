/**
 * 비 새는 밤의 규칙(M9-76h): 천장에서 떨어지는 물을 솥뚜껑으로 받는 30초. 놓쳐도 진다는 것은 없다.
 * 지시서는 docs/design/jobs/leak.md
 */
import type { Rng } from '../../core/rng';

export type LeakKind = 'drop' | 'pour' | 'big';
export const LEAK = {
  ms: 30_000,
  /** 물이 새는 곳(가운데가 0) */
  cracks: [-132, -88, -44, 0, 44, 88, 132],
  half: 150,
  /** 이만큼 안이면 받는다 */
  reach: 36,
  speed: 360,
  warn: 850,
  fall: 620,
  pour: 1300,
  big: 3600,
  tick: 130,
  bigAt: 24_600,
} as const;
export interface Leaking {
  kind: LeakKind;
  /** 맺히기 시작하는 때 */
  at: number;
  x: number;
  done: boolean;
  ticks: number;
}
export interface Leak {
  t: number;
  x: number;
  list: Leaking[];
  caught: number;
  missed: number;
  combo: number;
  best: number;
  over: boolean;
}
export type LeakEvent =
  | { type: 'bead'; kind: LeakKind; x: number }
  | { type: 'catch' | 'miss'; kind: LeakKind; x: number; combo: number }
  | { type: 'over' };

const lasts = (k: LeakKind) => (k === 'drop' ? 0 : LEAK[k]);
/** 큰 물줄기는 지붕이 갈라지는 대로 옮겨 다닌다 */
export const leakX = (l: Leaking, t: number): number =>
  l.kind === 'big' ? l.x + Math.sin(Math.max(0, t - l.at - LEAK.warn - LEAK.fall) / 620) * 96 : l.x;

/** 점점 잦아진다. 손가락으로도 닿을 만큼만 떨어뜨린다 */
export function startLeak(rng: Rng): Leak {
  const list: Leaking[] = [];
  const add = (kind: LeakKind, at: number, x: number) =>
    list.push({ kind, at, x, done: false, ticks: 0 });
  let at = 500;
  let x = 0;
  let n = 0;
  while (at < LEAK.bigAt - 1500) {
    const gap = 1050 - 480 * (at / LEAK.bigAt);
    const near = LEAK.cracks.filter(
      (c) => c !== x && Math.abs(c - x) <= (gap / 1000) * LEAK.speed * 0.62,
    );
    x = rng.pick(near) ?? 0;
    const pour = ++n % 7 === 0;
    add(pour ? 'pour' : 'drop', at, x);
    at += gap + (pour ? LEAK.pour : 0);
  }
  add('big', LEAK.bigAt, 0);
  return { t: 0, x: 0, list, caught: 0, missed: 0, combo: 0, best: 0, over: false };
}

/** to: 마우스가 있는 곳. move: 끌거나 누른 만큼 */
export function stepLeak(s: Leak, to: number | null, move: number, dt: number): LeakEvent[] {
  if (s.over) return [];
  const out: LeakEvent[] = [];
  const before = s.t;
  s.t += dt;
  const { half, reach, warn, fall, tick } = LEAK;
  s.x = Math.max(-half, Math.min(half, to ?? s.x + move));
  for (const l of s.list) {
    if (l.done || s.t < l.at) continue;
    if (before < l.at) out.push({ type: 'bead', kind: l.kind, x: l.x });
    const land = l.at + warn + fall;
    while (!l.done && s.t >= land + l.ticks * tick) {
      const x = leakX(l, s.t);
      const got = Math.abs(s.x - x) <= reach;
      if (got) {
        s.caught++;
        s.combo++;
        s.best = Math.max(s.best, s.combo);
      } else {
        s.missed++;
        s.combo = 0;
      }
      out.push({ type: got ? 'catch' : 'miss', kind: l.kind, x, combo: s.combo });
      l.ticks++;
      if (l.ticks * tick > lasts(l.kind)) l.done = true;
    }
  }
  if (s.t >= LEAK.ms) {
    s.over = true;
    out.push({ type: 'over' });
  }
  return out;
}
