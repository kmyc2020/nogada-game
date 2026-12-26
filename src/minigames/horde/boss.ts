/** 큰 놈의 한 걸음(M9-97 §4, 굴의 아홉은 chiefs.ts). 졸개를 날려 맞히는 것이 가장 빠르다 */
import type { Rng } from '../../core/rng';
import {
  addMob,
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
  sweep: { wind: 750, hurt: 12 },
  leap: { wind: 850, hurt: 12 },
  fan: { wind: 800, hurt: 8 },
  rain: { wind: 900, hurt: 9 },
  call: { wind: 600, hurt: 0 },
};
/** 후려치기의 닿기와 반 폭(라디안) */
export const SWEEP = { r: 130, half: 1.13 } as const;
/** 덮치기: 떨어지는 원, 날아가는 시간, 잇달아 할 때의 예고 */
export const LEAP = { r: 74, fly: 320, again: 480 } as const;
export const FAN = { n: 5, half: 0.45, speed: 170, ms: 2600 } as const;
const RAIN = { n: 5, r: 44, wide: 130 } as const;
const CALL = 4;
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
    const { acts } = h.chief!;
    const picks = acts.filter((a) => {
      if (a === m.last) return false;
      if (a === 'spin') return far >= 90;
      if (a === 'slam' || a === 'butt' || a === 'sweep') return far <= 190;
      return a !== 'call' || h.mobs.filter((o) => standing(o)).length < 12;
    });
    m.act = rng.pick(picks.length > 0 ? picks : acts.filter((a) => a !== m.last)) ?? acts[0]!;
    m.last = m.act;
    m.mode = 'wind';
    m.until = h.t + BOSS_ACTS[m.act].wind;
    if (m.act !== 'slam') m.dir = want;
    m.aim = { x: m.x, y: m.y, dir: m.dir };
    if (m.act === 'leap') {
      m.bounces = h.chief!.leaps;
      m.aim = landing(h);
    }
    if (m.act === 'rain') pour(h, rng, m.until);
    h.events.push({ type: 'warn', kind: 'boss', x: m.x, y: m.y });
    return;
  }
  const act = m.act!;
  if (m.mode === 'wind') {
    if (h.t < m.until) return;
    m.mode = 'act';
    h.events.push({ type: 'boss', what: act, x: m.x, y: m.y });
    if (act === 'leap') {
      m.until = m.aloft = h.t + LEAP.fly;
      [m.kx, m.ky] = [(m.aim.x - m.x) / LEAP.fly, (m.aim.y - m.y) / LEAP.fly];
    } else if (act === 'sweep') {
      m.until = h.t + 350;
      if (gap(m, me) < SWEEP.r + myR(h) * 0.5 && apart(toward(m, me), m.dir) < SWEEP.half)
        hurtMe(h, BOSS_ACTS.sweep.hurt, m, me);
    } else if (act === 'fan') {
      m.until = h.t + 400;
      for (let i = 0; i < FAN.n; i++) {
        const a = m.dir + (i / (FAN.n - 1) - 0.5) * 2 * FAN.half;
        h.shots.push({
          kind: 'spit',
          x: m.x + Math.cos(a) * 30,
          y: m.y + Math.sin(a) * 30,
          vx: Math.cos(a) * FAN.speed,
          vy: Math.sin(a) * FAN.speed,
          until: h.t + FAN.ms,
          skips: 0,
          hit: new Set(),
          by: m.id,
          hurt: BOSS_ACTS.fan.hurt,
          look: h.chief!.shot,
        });
      }
    } else if (act === 'rain') m.until = h.t + 300;
    else if (act === 'call') {
      m.until = h.t + 400;
      for (let i = 0; i < CALL; i++) {
        const a = m.dir + (i + 0.5) * (Math.PI / 2);
        const at = {
          x: clampX(m.x + Math.cos(a) * (r + 22), 14),
          y: clampY(m.y + Math.sin(a) * (r + 22), 14),
        };
        h.events.push({ type: 'raise', ...at });
        addMob(h, 'wrig', at, rng);
      }
    } else if (act === 'slam') {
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
  if (act === 'leap') {
    m.x += m.kx * dt;
    m.y += m.ky * dt;
    if (h.t < m.until) return;
    m.kx = m.ky = 0;
    [m.x, m.y] = [m.aim.x, m.aim.y];
    h.events.push({ type: 'boss', what: 'land', x: m.x, y: m.y });
    if (gap(m, me) < LEAP.r + myR(h) * 0.5) hurtMe(h, BOSS_ACTS.leap.hurt, m, me);
    const under = near(h, m, LEAP.r).filter((o) => o.id !== m.id && standing(o));
    smite(
      h,
      under.map((o) => o.id),
      1,
      { dir: (o) => toward(m, o), speed: 480 },
      { by: 'pet', from: m },
    );
    if (--m.bounces <= 0) return rest();
    // 잇달아 덮친다: 예고는 짧아도 480ms
    m.mode = 'wind';
    m.until = h.t + LEAP.again;
    m.aim = landing(h);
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

/** 덮칠 자리: 지금 내가 선 곳 */
const landing = ({ me }: Horde) => ({
  x: clampX(me.x, KINDS.boss.r),
  y: clampY(me.y, KINDS.boss.r),
  dir: 0,
});
/** 하늘에서 쏟아진다. 하나는 내 발밑이고 나머지는 둘레라 빈 데가 늘 있다 */
function pour(h: Horde, rng: Rng, at: number): void {
  const turn = rng.range(0, Math.PI * 2);
  for (let i = 0; i < RAIN.n; i++) {
    const a = turn + (i / (RAIN.n - 1)) * Math.PI * 2;
    const far = i === 0 ? 0 : RAIN.wide;
    h.drops.push({
      x: clampX(h.me.x + Math.cos(a) * far, 20),
      y: clampY(h.me.y + Math.sin(a) * far, 20),
      r: RAIN.r,
      from: h.t,
      at: at + i * 90,
      hurt: BOSS_ACTS.rain.hurt,
    });
  }
}
export function stepDrops(h: Horde): void {
  const due = h.drops.filter((d) => h.t >= d.at);
  if (due.length === 0) return;
  h.drops = h.drops.filter((d) => h.t < d.at);
  const boss = h.mobs.find((m) => m.kind === 'boss') ?? null;
  for (const d of due) {
    h.events.push({ type: 'drop', x: d.x, y: d.y, r: d.r });
    if (gap(d, h.me) < d.r + myR(h) * 0.4) hurtMe(h, d.hurt, boss, h.me);
  }
}
