/** 펫 재주가 함께 쓰는 손: 걷기·들이받기·많은 쪽 찾기 */
import type { Point } from '../../world/walk';
import {
  apart,
  gap,
  near,
  smite,
  toward,
  type Horde,
  type HordePet,
  type Mob,
  type Zone,
} from './horde';

export type Run = NonNullable<HordePet['run']>;
/** 재주의 한 걸음. 끝났으면 참 */
export type Trick = (h: Horde, p: HordePet, run: Run, dt: number) => boolean;

/** 날리고 때릴 수 있는 졸개 */
export const open = (m: Mob) => m.mode !== 'flat' && m.mode !== 'tied' && m.mode !== 'fly';
export const move = (p: HordePet, to: Point, speed: number, dt: number) => {
  const d = gap(p, to);
  const v = (speed * dt) / 1000;
  if (d < 1) return;
  if (Math.abs(to.x - p.x) > 2) p.face = Math.sign(to.x - p.x);
  p.x += ((to.x - p.x) / d) * Math.min(d, v);
  p.y += ((to.y - p.y) / d) * Math.min(d, v);
  p.moving = d > 3;
};
export const told = (h: Horde, p: HordePet, what: 'hit' | 'end', dir = 0) =>
  h.events.push({ type: 'trick', id: p.id, what, x: p.x, y: p.y, dir });

/** 지나는 길의 어느 쪽에 있나(왼쪽이면 음수) */
export const side = (m: Point, p: Point, dir: number) => Math.sin(toward(p, m) - dir);

/** 지나가며 닿은 것을 한 번씩 날린다 */
export function ram(
  h: Horde,
  p: HordePet,
  run: Run,
  r: number,
  dir: (m: Mob) => number,
  speed: number,
): void {
  const ids = near(h, p, r)
    .filter((m) => open(m) && !run.ids.has(m.id))
    .map((m) => m.id);
  for (const id of ids) run.ids.add(id);
  if (ids.length > 0) smite(h, ids, 2, { dir, speed }, { by: 'pet', from: p, k: p.k });
}

/** 졸개가 많은 쪽. 없으면 내가 보는 쪽 */
export function thick(h: Horde, from: Point, r: number, base: number): number {
  let [best, most] = [base, 0];
  for (let i = 0; i < 8; i++) {
    const a = base + (i * Math.PI) / 4;
    const n = h.mobs.filter(
      (m) => open(m) && gap(m, from) < r && apart(toward(from, m), a) < 1,
    ).length;
    if (n > most) [best, most] = [a, n];
  }
  return best;
}
/** 둘레 r에 가장 많이 모인 졸개의 자리 */
export function bunch(h: Horde, r: number): Point {
  let [best, most]: [Point, number] = [h.me, 0];
  for (const m of h.mobs) {
    if (!open(m) || m.kind === 'boss') continue;
    const n = h.mobs.filter((o) => open(o) && gap(o, m) < r).length;
    if (n > most) [best, most] = [m, n];
  }
  return { x: best.x, y: best.y };
}

/** 자란 만큼 넓어진다 */
export const broad = (p: HordePet, r: number) => r * (1 + 0.12 * p.form);
export const more = (p: HordePet, n: number) => n + 2 * p.form;

export const lay = (h: Horde, z: Omit<Zone, 'from'>) => h.zones.push({ ...z, from: h.t });
/** 꼼짝 못 하게 잡아 둔다. 덤비던 것은 멈춘다 */
export function hold(h: Horde, m: Mob, mode: 'held' | 'dark', ms: number): void {
  h.turns.delete(m.id);
  m.mode = mode;
  m.until = h.t + ms;
  m.kx = m.ky = 0;
}
