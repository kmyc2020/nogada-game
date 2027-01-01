/**
 * 간판 다는 날의 규칙(M9-76g): 기우는 쪽을 받쳐 사다리를 세워 두면 달래가 못을 박는다.
 * 그림과 입력을 모른다. 지시서는 docs/design/jobs/sign.md
 */
import type { Rng } from '../../core/rng';

export type Side = -1 | 0 | 1;
/** 못마다 흔드는 것: 달래가 팔을 뻗음 → 바람 → 염소 */
export type ShakeKind = 'reach' | 'wind' | 'goat';
export const SHAKES: readonly ShakeKind[] = ['reach', 'wind', 'goat'];
/** 시간은 ms, 기울기는 -1~1(1이면 넘어진다), 힘은 초마다 기울기 */
export const SIGN = {
  nails: 3,
  hits: 7,
  every: 700,
  /** 이 안이면 똑바로 선 것 */
  safe: 0.36,
  sway: 2.2,
  hold: 4.2,
  damp: 2.6,
  knock: 0.35,
  warn: 900,
  rest: 1500,
  force: { reach: 3, wind: 3.6, goat: 0 },
  lasts: { reach: 900, wind: 900, goat: 120 },
  bump: 2.1,
  falls: 3,
  down: 1700,
} as const;

export interface Sign {
  t: number;
  phase: 'hang' | 'down' | 'end' | 'lost';
  nail: number;
  hit: number;
  /** 다음 망치질까지 모은 시간 */
  beat: number;
  lean: number;
  v: number;
  falls: number;
  shake: { kind: ShakeKind; side: -1 | 1; at: number; on: boolean } | null;
  nextAt: number;
  downAt: number;
}
export type SignEvent =
  | { type: 'hit'; n: number }
  | { type: 'nail'; n: number }
  | { type: 'warn' | 'shake'; kind: ShakeKind; side: -1 | 1 }
  | { type: 'fall'; side: -1 | 1; left: number }
  | { type: 'end' | 'lost' | 'up' };

export const startSign = (nail = 0): Sign => ({
  t: 0,
  phase: 'hang',
  nail: Math.min(SIGN.nails - 1, Math.max(0, nail)),
  hit: 0,
  beat: 0,
  lean: 0.05,
  v: 0,
  falls: 0,
  shake: null,
  nextAt: 1300,
  downAt: 0,
});
export const isSteady = (s: Sign): boolean => Math.abs(s.lean) < SIGN.safe;

/** side: 내가 받치고 있는 쪽. 오른쪽을 받치면 왼쪽으로 선다 */
export function stepSign(s: Sign, side: Side, dt: number, rng: Rng): SignEvent[] {
  const out: SignEvent[] = [];
  s.t += dt;
  if (s.phase === 'down' && s.t - s.downAt >= SIGN.down) {
    Object.assign(s, { phase: 'hang', lean: 0.05, v: 0, hit: 0, beat: 0, shake: null });
    s.nextAt = s.t + 1300;
    out.push({ type: 'up' });
  }
  if (s.phase !== 'hang') return out;
  const k = dt / 1000;
  const { shake } = s;
  let push = 0;
  if (shake && !shake.on && s.t >= shake.at + SIGN.warn) {
    shake.on = true;
    if (shake.kind === 'goat') s.v += shake.side * SIGN.bump;
    out.push({ type: 'shake', kind: shake.kind, side: shake.side });
  }
  if (shake?.on) {
    push = shake.side * SIGN.force[shake.kind];
    if (s.t >= shake.at + SIGN.warn + SIGN.lasts[shake.kind]) {
      s.shake = null;
      s.nextAt = s.t + SIGN.rest;
    }
  }
  if (!s.shake && s.t >= s.nextAt) {
    const kind = SHAKES[s.nail]!;
    const way = rng.chance(0.5) ? 1 : -1;
    s.shake = { kind, side: way, at: s.t, on: false };
    out.push({ type: 'warn', kind, side: way });
  }
  s.v += (s.lean * SIGN.sway + push - side * SIGN.hold) * k;
  s.v *= Math.exp(-SIGN.damp * k);
  s.lean += s.v * k;
  if (Math.abs(s.lean) >= 1) {
    s.falls++;
    const way = s.lean > 0 ? 1 : -1;
    s.lean = way;
    s.phase = s.falls >= SIGN.falls ? 'lost' : 'down';
    s.downAt = s.t;
    s.shake = null;
    out.push({ type: 'fall', side: way, left: SIGN.falls - s.falls });
    if (s.phase === 'lost') out.push({ type: 'lost' });
    return out;
  }
  if (!isSteady(s)) return out;
  s.beat += dt;
  if (s.beat < SIGN.every) return out;
  s.beat = 0;
  s.hit++;
  s.v += (rng.chance(0.5) ? 1 : -1) * SIGN.knock;
  out.push({ type: 'hit', n: s.hit });
  if (s.hit < SIGN.hits) return out;
  s.hit = 0;
  s.nail++;
  s.shake = null;
  s.nextAt = s.t + SIGN.rest;
  out.push({ type: 'nail', n: s.nail });
  if (s.nail >= SIGN.nails) {
    s.phase = 'end';
    out.push({ type: 'end' });
  }
  return out;
}
