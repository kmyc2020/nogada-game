/** 자라 어른(M9-97 §4). 앞은 단단해서, 졸개를 날려 맞히는 것이 가장 빠르다 */
import type { Rng } from '../../core/rng';
import {
  apart,
  clampX,
  clampY,
  gap,
  hurtMe,
  KINDS,
  myR,
  near,
  smite,
  standing,
  toward,
  type BossAct,
  type Horde,
  type Mob,
} from './horde';

export const BOSS_ACTS: Record<BossAct, { wind: number; hurt: number }> = {
  slam: { wind: 900, hurt: 12 },
  spin: { wind: 800, hurt: 10 },
  butt: { wind: 650, hurt: 12 },
};
export const SLAM_R = 100;
export const BUTT = { long: 90, wide: 24, ms: 900 } as const;
const SPIN = { speed: 380, turns: 3 } as const;
const REST_MS = 1100;

export function stepBoss(h: Horde, m: Mob, rng: Rng, dt: number): void {
  const { me } = h;
  const { r } = KINDS.boss;
  m.moving = false;
  if (h.over === 'won' || m.flipped > h.t) return;
  const rest = () => {
    m.mode = 'ring';
    m.act = null;
    m.until = h.t + REST_MS;
  };
  if (m.mode === 'come' || m.mode === 'ring') {
    m.mode = 'ring';
    // 고개를 천천히 돌린다: 뒤로 돌아가면 때릴 틈이 있다
    const want = toward(m, me);
    const off = Math.atan2(Math.sin(want - m.dir), Math.cos(want - m.dir));
    m.dir += Math.max(-1, Math.min(1, off * 4)) * ((1.7 * dt) / 1000);
    if (gap(m, me) > r + 34) {
      m.x += (Math.cos(want) * KINDS.boss.speed * dt) / 1000;
      m.y += (Math.sin(want) * KINDS.boss.speed * dt) / 1000;
      m.moving = true;
    }
    if (h.t < m.until || h.tame) return;
    const far = gap(m, me);
    const picks = (['slam', 'spin', 'butt'] as const).filter(
      (a) => a !== m.last && !(a === 'spin' ? far < 90 : far > 190),
    );
    m.act = rng.pick(picks) ?? 'spin';
    m.last = m.act;
    m.mode = 'wind';
    m.until = h.t + BOSS_ACTS[m.act].wind;
    if (m.act !== 'slam') m.dir = want;
    m.aim = { x: m.x, y: m.y, dir: m.dir };
    h.events.push({ type: 'warn', kind: 'boss', x: m.x, y: m.y });
    return;
  }
  const act = m.act!;
  if (m.mode === 'wind') {
    if (h.t < m.until) return;
    m.mode = 'act';
    h.events.push({ type: 'boss', what: act, x: m.x, y: m.y });
    if (act === 'slam') {
      m.until = h.t + 350;
      if (gap(m, me) < SLAM_R + myR(h) * 0.5) hurtMe(h, BOSS_ACTS.slam.hurt, m, me);
      for (const o of near(h, m, SLAM_R)) if (o.id !== m.id && standing(o)) o.hopAt = h.t;
    } else if (act === 'butt') {
      m.until = h.t + BUTT.ms;
      const [dx, dy] = [me.x - m.x, me.y - m.y];
      const along = dx * Math.cos(m.dir) + dy * Math.sin(m.dir);
      const side = Math.abs(dy * Math.cos(m.dir) - dx * Math.sin(m.dir));
      if (along > 0 && along < r + BUTT.long && side < BUTT.wide + myR(h) * 0.6)
        hurtMe(h, BOSS_ACTS.butt.hurt, m, me);
    } else {
      m.bounces = SPIN.turns;
      m.until = h.t + 6000;
      [m.kx, m.ky] = [Math.cos(m.dir) * SPIN.speed, Math.sin(m.dir) * SPIN.speed];
    }
    return;
  }
  if (act !== 'spin') {
    if (h.t >= m.until) rest();
    return;
  }
  m.x += (m.kx * dt) / 1000;
  m.y += (m.ky * dt) / 1000;
  const [x, y] = [clampX(m.x, r), clampY(m.y, r)];
  if (x !== m.x || y !== m.y) {
    if (x !== m.x) m.kx *= -1;
    if (y !== m.y) m.ky *= -1;
    [m.x, m.y] = [x, y];
    m.bounces--;
    h.events.push({ type: 'boss', what: 'bounce', x, y });
  }
  if (gap(m, me) < r + myR(h)) hurtMe(h, BOSS_ACTS.spin.hurt, m, me);
  const ids = near(h, m, r + 4)
    .filter(
      (o) => o.id !== m.id && standing(o) && apart(toward(m, o), Math.atan2(m.ky, m.kx)) < 1.7,
    )
    .map((o) => o.id);
  if (ids.length > 0)
    smite(h, ids, 1, { dir: (o) => toward(m, o), speed: 520 }, { by: 'pet', from: m });
  if (m.bounces > 0 && h.t < m.until) return;
  m.kx = m.ky = 0;
  m.dir = toward(m, me);
  rest();
}
