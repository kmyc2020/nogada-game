/**
 * 갈고리 곰(jobs/ice.md §2): 갈고리를 비키면 다른 것에 걸려 제가 끌려온다. 물을 지나면 풍덩.
 * 예고는 900ms보다 짧지 않고, 칠 때와 피할 때가 겹치지 않는다
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import {
  addMob,
  gap,
  hurtMe,
  myR,
  near,
  smite,
  standing,
  TAU,
  toward,
  type Horde,
  type Mob,
} from './horde';
import { dry, keep, shoveMe } from './ice';

export type BearDo =
  'walk' | 'hook' | 'throw' | 'sweep' | 'shake' | 'drag' | 'flail' | 'teeter' | 'dunk' | 'climb';
export interface Bear {
  does: BearDo;
  at: number;
  until: number;
  last: BearDo;
  dir: number;
  /** 갈고리 끝, 걸린 자리와 걸린 것 */
  tip: Point | null;
  caught: { x: number; y: number; id: number | null } | null;
  /** 이때까지는 물가에서 버틴다 */
  grace: number;
  dunks: number;
  shakeAt: number;
  /** 가라앉은 자리(모자가 떠 있다)와 물에서 건진 것 */
  sank: Point | null;
  prize: string | null;
}
export const BEAR = {
  hp: 140,
  r: 46,
  hook: 1000,
  long: 330,
  tip: 760,
  wide: 15,
  hurt: 8,
  sweep: 900,
  reach: 84,
  sweepHurt: 10,
  shove: 100,
  shake: 1200,
  drag: 430,
  flail: 1800,
  teeter: 1100,
  dunk: 1500,
  climb: 700,
  grace: 6000,
  rest: 1300,
} as const;
export const PRIZES = ['🥾', '🧈', '🎩'] as const;

export function startBear(h: Horde, rng: Rng): void {
  h.chief = {
    id: 'bear',
    name: '',
    emoji: '🐻',
    acts: ['slam'],
    hard: false,
    hp: BEAR.hp,
    leaps: 0,
    shot: '',
  };
  h.nudge = (m, dir, heavy) => nudge(h, m, dir, heavy);
  const m = addMob(h, 'boss', { x: 280, y: 215 }, rng);
  m.hp = BEAR.hp;
  h.floe!.bear = {
    does: 'walk',
    at: 0,
    until: 2200,
    last: 'walk',
    dir: Math.PI / 2,
    tip: null,
    caught: null,
    grace: 0,
    dunks: 0,
    shakeAt: 14000,
    sank: null,
    prize: null,
  };
}

const turn = (h: Horde, b: Bear, does: BearDo, ms: number) => {
  b.does = does;
  b.at = h.t;
  b.until = h.t + ms;
};
const tell = (h: Horde, m: Point, what: BearDo | 'snag' | 'miss'): void => {
  h.events.push({ type: 'bear', what, x: m.x, y: m.y });
};

/** 물에 빠진다. 체력의 3할 */
function dunk(h: Horde, m: Mob, b: Bear): void {
  b.dunks++;
  b.tip = b.caught = null;
  const v = Math.hypot(m.kx, m.ky);
  const way = v > 1 ? Math.atan2(m.ky, m.kx) : m.dir;
  b.sank = { x: m.x + Math.cos(way) * 30, y: m.y + Math.sin(way) * 30 };
  tell(h, b.sank, 'dunk');
  h.chain.n++;
  h.chain.until = h.t + 900;
  turn(h, b, 'dunk', BEAR.dunk);
  m.kx = m.ky = 0;
  m.flipped = 0;
  const cost = BEAR.hp * 0.3;
  if (m.hp - cost > 0) {
    m.hp -= cost;
    // 물속에 있는 동안은 아무도 못 건드린다
    [m.x, m.y] = [-900, -900];
    return;
  }
  smite(h, [m.id], 999, null, { by: 'pet' });
}
/** 물가까지 왔다: 버티거나 빠진다 */
function edge(h: Horde, m: Mob, b: Bear): void {
  const free = h.t >= b.grace;
  if (free && (b.does === 'drag' || b.does === 'teeter')) return dunk(h, m, b);
  const from = { x: m.x, y: m.y };
  keep(h.floe!, m, 2);
  m.kx = m.ky = 0;
  if (!free) {
    if (b.does === 'drag') flail(h, m, b);
    return;
  }
  b.dir = m.dir = toward(m, from);
  b.tip = null;
  turn(h, b, 'teeter', BEAR.teeter);
  tell(h, m, 'teeter');
}
function flail(h: Horde, m: Mob, b: Bear): void {
  b.tip = null;
  turn(h, b, 'flail', BEAR.flail);
  // 버둥거리는 동안은 두 배로 아프다
  m.flipped = h.t + BEAR.flail;
  tell(h, m, 'flail');
}

/** 내가 날리는 한 대는 곰도 민다. 버티는 중이면 그대로 빠진다 */
export function nudge(h: Horde, m: Mob, dir: number | null, heavy: boolean): void {
  const b = h.floe!.bear!;
  if (h.over || b.does === 'dunk' || b.does === 'climb') return;
  if (b.does === 'teeter') return dunk(h, m, b);
  if (dir === null) return;
  const v = (heavy ? 60 : 26) * -Math.log(0.0003);
  [m.kx, m.ky] = [Math.cos(dir) * v, Math.sin(dir) * v];
}

/** 갈고리가 날아간다 */
function cast(h: Horde, m: Mob, b: Bear, dt: number): void {
  const f = h.floe!;
  const { me } = h;
  const tip = b.tip!;
  for (let left = (BEAR.tip * dt) / 1000; left > 0; left -= 8) {
    const step = Math.min(8, left);
    tip.x += Math.cos(b.dir) * step;
    tip.y += Math.sin(b.dir) * step;
    if (gap(tip, me) < BEAR.wide + myR(h) * 0.5 && !me.dash && h.t >= me.safe && !f.sunk) {
      const front = { x: m.x + Math.cos(b.dir) * 62, y: m.y + Math.sin(b.dir) * 62 };
      f.reel = {
        from: { x: me.x, y: me.y },
        to: front,
        at: h.t,
        until: h.t + 260,
        run: () => hurtMe(h, BEAR.hurt, m, me),
      };
      tell(h, me, 'snag');
      b.tip = null;
      return turn(h, b, 'walk', BEAR.rest);
    }
    const mob = near(h, tip, BEAR.wide).find((o) => o.id !== m.id && standing(o));
    const pet = h.pets.find((p) => gap(p, tip) < BEAR.wide + 6);
    if (mob || pet) return snag(h, b, mob ?? pet!, mob?.id ?? null);
    // 물속의 무언가에 걸렸다
    if (!dry(f, tip) && gap(tip, m) > BEAR.r + 40) return snag(h, b, tip, null);
    if (gap(tip, m) < BEAR.long) continue;
    b.tip = null;
    tell(h, tip, 'miss');
    return turn(h, b, 'walk', BEAR.rest);
  }
}
function snag(h: Horde, b: Bear, at: Point, id: number | null): void {
  b.caught = { x: at.x, y: at.y, id };
  tell(h, at, 'miss');
  turn(h, b, 'drag', 1600);
}
function drag(h: Horde, m: Mob, b: Bear, dt: number): void {
  const c = b.caught!;
  const d = gap(m, c);
  const v = (BEAR.drag * dt) / 1000;
  const a = toward(m, c);
  m.x += Math.cos(a) * v;
  m.y += Math.sin(a) * v;
  m.dir = a;
  // 끌려가며 치인 놈은 날아간다
  const run = near(h, m, BEAR.r - 6).filter((o) => o.id !== m.id && standing(o));
  if (run.length > 0)
    smite(
      h,
      run.map((o) => o.id),
      1,
      { dir: (o) => toward(m, o), speed: 480 },
      { by: 'pet', from: m },
    );
  if (!dry(h.floe!, m)) return edge(h, m, b);
  // 물속에 걸렸으면 물에 닿을 때까지 끌려간다
  if ((d < 40 && dry(h.floe!, c)) || h.t >= b.until) flail(h, m, b);
}

/** 나와 가장 먼 물가나 구멍으로 기어 나온다 */
function out(h: Horde): Point {
  const f = h.floe!;
  const p = f.plates[0]!;
  const spots = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * TAU;
    return { x: p.x + Math.cos(a) * (p.r - 52), y: p.y + Math.sin(a) * (p.r - 52) };
  }).filter((s) => dry(f, s, 30));
  const far = (s: Point) => Math.min(260, gap(s, h.me));
  return spots.sort((a, b) => far(b) - far(a))[0] ?? { x: p.x, y: p.y };
}

export function stepBear(h: Horde, m: Mob, rng: Rng, dt: number): void {
  const f = h.floe!;
  const b = f.bear!;
  const { me } = h;
  m.moving = false;
  if (h.over === 'won') return;
  if (b.does === 'dunk') {
    if (h.t < b.until) return;
    const at = out(h);
    [m.x, m.y] = [at.x, at.y];
    m.dir = toward(m, me);
    b.prize = PRIZES[(b.dunks - 1) % PRIZES.length]!;
    b.grace = h.t + BEAR.grace;
    turn(h, b, 'climb', BEAR.climb);
    return tell(h, m, 'climb');
  }
  if (b.does === 'climb') {
    if (h.t >= b.until) turn(h, b, 'walk', BEAR.rest);
    return;
  }
  // 졸개 셋에 맞아 넘어졌다
  if (m.flipped > h.t && b.does !== 'flail' && b.does !== 'drag') {
    b.tip = null;
    turn(h, b, 'flail', m.flipped - h.t);
  }
  // 판이 기울면 곰도 미끄러진다
  const plate = f.plates[0]!;
  if (plate.tilt && b.does !== 'teeter' && b.does !== 'drag') {
    const v = Math.min(260, ((h.t - plate.tilt.from) * 560) / 1000);
    m.kx = Math.cos(plate.tilt.dir) * v;
    m.ky = Math.sin(plate.tilt.dir) * v;
  }
  if ((m.kx || m.ky) && b.does !== 'teeter') {
    m.x += (m.kx * dt) / 1000;
    m.y += (m.ky * dt) / 1000;
    const slow = Math.pow(0.0003, dt / 1000);
    m.kx *= slow;
    m.ky *= slow;
    if (Math.hypot(m.kx, m.ky) < 6) m.kx = m.ky = 0;
    if (!dry(f, m)) return edge(h, m, b);
  }
  switch (b.does) {
    case 'throw':
      return cast(h, m, b, dt);
    case 'drag':
      return drag(h, m, b, dt);
    case 'flail':
    case 'teeter':
      if (h.t < b.until) return;
      if (b.does === 'teeter') keep(f, m, 30);
      return turn(h, b, 'walk', BEAR.rest);
    case 'hook':
      if (h.t < b.until) return;
      b.tip = { x: m.x + Math.cos(b.dir) * 50, y: m.y + Math.sin(b.dir) * 50 };
      tell(h, m, 'throw');
      return turn(h, b, 'throw', 3000);
    case 'sweep':
      if (h.t < b.until) return;
      tell(h, m, 'sweep');
      if (gap(m, me) < BEAR.reach + myR(h) * 0.5 && !me.dash && h.t >= me.safe && !h.done) {
        hurtMe(h, BEAR.sweepHurt, m, me);
        if (!h.over) shoveMe(h, toward(m, me), BEAR.shove);
      }
      return turn(h, b, 'walk', BEAR.rest);
    case 'shake':
      for (const o of h.mobs) {
        if (o.id === m.id || !standing(o) || o.mode === 'hop') continue;
        const way = Math.floor((h.t - b.at) / 300) % 2 ? 1 : -1;
        h.turns.delete(o.id);
        o.mode = 'stun';
        o.until = h.t + 200;
        o.kx = way * 190;
      }
      if (h.t >= b.until) turn(h, b, 'walk', BEAR.rest);
      return;
    default:
      return walk(h, m, b, rng, dt);
  }
}
function walk(h: Horde, m: Mob, b: Bear, rng: Rng, dt: number): void {
  const { me } = h;
  const f = h.floe!;
  const want = toward(m, me);
  const off = Math.atan2(Math.sin(want - m.dir), Math.cos(want - m.dir));
  m.dir += Math.max(-1, Math.min(1, off * 4)) * ((2.2 * dt) / 1000);
  const d = gap(m, me);
  if (d > 110 && !m.kx) {
    m.x += (Math.cos(want) * 42 * dt) / 1000;
    m.y += (Math.sin(want) * 42 * dt) / 1000;
    m.moving = true;
    keep(f, m, 24);
  }
  if (h.t < b.until || h.tame || f.sunk) return;
  m.dir = b.dir = want;
  b.caught = null;
  if (h.t >= b.shakeAt && b.last !== 'shake') {
    b.shakeAt = h.t + 16000;
    b.last = 'shake';
    turn(h, b, 'shake', BEAR.shake);
    return tell(h, m, 'shake');
  }
  // 붙어 서 있으면 쓸고, 아니면 던진다. 갈고리가 주인공이다
  const close = d < BEAR.reach + 20 && b.last !== 'sweep' && rng.chance(0.6);
  b.last = close ? 'sweep' : 'hook';
  turn(h, b, b.last, close ? BEAR.sweep : BEAR.hook);
  h.events.push({ type: 'warn', kind: 'boss', x: m.x, y: m.y });
}
