/**
 * 큰 빙어(jobs/smelt.md): 얼음 밑의 빛을 꾀어 솟게 하고, 벌린 입에 아무거나 쳐 넣는다.
 * 피할 때와 칠 때가 겹치지 않는다. 숫자는 손으로 정한 목표
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import {
  addMob,
  emptyHorde,
  fell,
  gap,
  hurtMe,
  link,
  myR,
  near,
  smite,
  standing,
  TAU,
  toward,
  type Horde,
  type HordePet,
  type Kind,
  type Mob,
} from './horde';
import { dry, emptyFloe, open, plateOf, shoveMe } from './ice';
import { COOL } from './pets';

export type SmeltDo =
  'seek' | 'glow' | 'leap' | 'flop' | 'slip' | 'swim' | 'rise' | 'suck' | 'shut' | 'full' | 'last';
export type SmeltTell =
  | 'glow'
  | 'burst'
  | 'land'
  | 'bonk'
  | 'slip'
  | 'part'
  | 'rise'
  | 'suck'
  | 'gulp'
  | 'spit'
  | 'full'
  | 'last'
  | 'end';
/** 입으로 빨려 가는 것 */
export interface Morsel {
  kind: Kind | 'stone';
  from: Point;
  at: number;
}
export interface Smelt {
  part: 1 | 2;
  does: SmeltDo;
  at: number;
  until: number;
  /** 얼음 밑의 빛(물속에 있을 때의 자리) */
  light: Point;
  /** 솟거나 입을 벌리는 자리 */
  spot: Point;
  /** 입이 보는 쪽, 누운 몸의 쪽 */
  dir: number;
  from: Point;
  to: Point;
  /** 배를 보이고 뒤집혔나 */
  belly: boolean;
  /** 먹은 것 */
  eaten: Morsel['kind'][];
  morsels: Morsel[];
  /** 빛이 쫓는 펫과 언제까지 */
  lure: { pet: number; until: number } | null;
  bonkAt: number;
  /** 사람들이 놀라 물러선 때 */
  fright: number;
}

export const SMELT = {
  hp: 460,
  two: 300,
  last: 138,
  pond: 196,
  moat: 28,
  light: 110,
  under: 24,
  tired: 5000,
  lure: 2500,
  glow: 1100,
  r: 64,
  toss: 96,
  hurt: 12,
  shove: 90,
  hole: 46,
  holes: 4,
  leap: 620,
  flop: 2800,
  over: 5000,
  slip: 520,
  heavy: 620,
  light3: 260,
  drag: 0.13,
  bonk: 10,
  swim: 300,
  rise: 800,
  suck: 3000,
  shut: 1400,
  near: 90,
  fly: 420,
  gulp: 3,
  full: 5,
  hiccup: 900,
  spit: 10,
  gape: 2300,
} as const;
const AWAY = -900;
/** 옆으로 누운 몸이 둑에 닿는 거리 */
const LYING = 40;

export function startSmelt(part: 1 | 2, rng: Rng, cap: number, falls = 0): Horde {
  const h = emptyHorde();
  h.room = part === 1 ? 0 : 1;
  h.cap = cap;
  const f = emptyFloe();
  h.floe = f;
  h.seats = falls >= 2 ? { near: 1, far: 1 } : { near: 2, far: 1 };
  h.hurt = falls >= 2 ? 0.7 : 1;
  h.auto = true;
  h.autoAt = 4000;
  f.plates = [plateOf(280, 262, SMELT.pond)];
  Object.assign(h.me, { x: 280, y: 330 });
  h.pets = (['pup', 'badger'] as const).map((id, i): HordePet => ({
    id,
    x: h.me.x - 26 + i * 52,
    y: h.me.y + 34,
    face: 1,
    moving: false,
    ready: 6000 + i * 3500,
    k: 1,
    cool: COOL[id],
    form: 0,
    run: null,
  }));
  h.chief = {
    id: 'smelt',
    name: '',
    emoji: '🐟',
    acts: ['slam'],
    hard: false,
    hp: SMELT.hp,
    leaps: 0,
    shot: '',
  };
  h.nudge = (m, dir, heavy) => push(h, m, dir, heavy);
  const m = addMob(h, 'boss', { x: AWAY, y: AWAY }, rng);
  m.hp = part === 1 ? SMELT.hp : SMELT.two;
  f.smelt = {
    part,
    does: part === 1 ? 'seek' : 'swim',
    at: 0,
    until: Infinity,
    light: { x: 280, y: 110 },
    spot: { x: 280, y: 66 },
    dir: Math.PI / 2,
    from: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
    belly: false,
    eaten: [],
    morsels: [],
    lure: null,
    bonkAt: -1e9,
    fright: -1e9,
  };
  if (part === 2) f.smelt.spot = shore(h, rng);
  crowd(h, part);
  return h;
}
/** 고비마다 나오는 졸개. 둘째는 입에 넣을 것이 떨어지지 않게 많이 */
function crowd(h: Horde, part: 1 | 2): void {
  const n = part === 1 ? 6 : 8;
  const kinds = Array.from({ length: n }, (): Kind => 'wrig');
  h.queue = [...h.queue, ...kinds];
  h.waves = Array.from({ length: 60 }, () => ({ when: part === 1 ? 2 : 4, kinds: [...kinds] }));
}

const turn = (h: Horde, s: Smelt, does: SmeltDo, ms: number): void => {
  s.does = does;
  s.at = h.t;
  s.until = h.t + ms;
};
const tell = (h: Horde, p: Point, what: SmeltTell, n = 0): void => {
  h.events.push({ type: 'smelt', what, x: p.x, y: p.y, n });
};
const hide = (m: Mob): void => {
  [m.x, m.y] = [AWAY, AWAY];
  m.kx = m.ky = 0;
  m.flipped = 0;
};
const put = (m: Mob, p: Point): void => {
  [m.x, m.y] = [p.x, p.y];
};
/** 지나온 만큼(0~1) */
export const past = (h: Horde, s: Smelt): number =>
  Math.min(1, Math.max(0, (h.t - s.at) / Math.max(1, s.until - s.at)));

/** 내가 친 한 대에 미끄러진다. 얼음 위에 누워 있을 때만 */
function push(h: Horde, m: Mob, dir: number | null, heavy: boolean): void {
  const s = h.floe!.smelt!;
  if (h.over || s.does !== 'flop' || dir === null) return;
  const v = heavy ? SMELT.heavy : SMELT.light3;
  if (Math.hypot(m.kx, m.ky) > v) return;
  [m.kx, m.ky] = [Math.cos(dir) * v, Math.sin(dir) * v];
}

// ── 고비 1: 발밑의 빛 ──────────────────────────────────

/** 빛이 쫓을 것: 나, 재주를 쓴 지 얼마 안 된 펫 */
function prey(h: Horde, s: Smelt): Point {
  const busy = h.pets.findIndex((p) => p.run !== null);
  if (busy >= 0) s.lure = { pet: busy, until: h.t + SMELT.lure };
  if (s.lure && h.t < s.lure.until) return h.pets[s.lure.pet] ?? h.me;
  s.lure = null;
  return h.me;
}
function seek(h: Horde, s: Smelt, dt: number): void {
  if (h.tame || h.floe!.sunk) return;
  const to = prey(h, s);
  const d = gap(s.light, to);
  const step = Math.min(d, (SMELT.light * dt) / 1000);
  s.dir = toward(s.light, to);
  s.light.x += Math.cos(s.dir) * step;
  s.light.y += Math.sin(s.dir) * step;
  if (d > SMELT.under && h.t - s.at < SMELT.tired) return;
  s.spot = { ...s.light };
  turn(h, s, 'glow', SMELT.glow);
  tell(h, s.spot, 'glow');
  h.events.push({ type: 'warn', kind: 'boss', x: s.spot.x, y: s.spot.y });
}
/** 솟구친다. 위에 있던 것은 다 날아가고 자리는 구멍이 된다 */
function burst(h: Horde, m: Mob, s: Smelt): void {
  const f = h.floe!;
  const { me } = h;
  const at = s.spot;
  s.fright = h.t;
  tell(h, at, 'burst');
  const up = near(h, at, SMELT.toss).filter((o) => o.kind !== 'boss' && standing(o));
  smite(
    h,
    up.map((o) => o.id),
    2,
    { dir: (o) => toward(at, o), speed: 560 },
    { by: 'pet', from: at },
  );
  if (gap(at, me) < SMELT.r + myR(h) * 0.4 && !me.dash && h.t >= me.safe && !h.done) {
    hurtMe(h, SMELT.hurt, m, me);
    if (!h.over) shoveMe(h, gap(at, me) < 4 ? s.dir : toward(at, me), SMELT.shove);
  }
  if (!f.holes.some((o) => gap(o, at) < o.r)) open(h, at, SMELT.hole, Infinity);
  // 설 자리는 남긴다: 오래된 것부터 다시 언다
  const old = f.holes.filter((o) => o.until === Infinity);
  for (const o of old.slice(0, Math.max(0, old.length - SMELT.holes))) o.until = h.t + 600;
  s.belly = false;
  jump(h, s, at);
}
/** 어디에 떨어질까: 물과 나를 비켜, 못 가운데 쪽으로 */
function jump(h: Horde, s: Smelt, at: Point): void {
  const f = h.floe!;
  const p = f.plates[0]!;
  const spots = [100, 130, 165]
    .flatMap((d) =>
      Array.from({ length: 16 }, (_, i) => ({
        x: at.x + Math.cos((i / 16) * TAU) * d,
        y: at.y + Math.sin((i / 16) * TAU) * d,
      })),
    )
    .filter((q) => gap(q, p) < p.r - 56);
  const bad = (q: Point) =>
    Math.abs(gap(q, h.me) - 115) +
    (gap(q, h.me) < 80 ? 400 : 0) +
    gap(q, p) * 0.3 +
    (dry(f, q, 20) ? 0 : 90);
  s.from = { ...at };
  s.to = spots.sort((a, b) => bad(a) - bad(b))[0] ?? { x: p.x, y: p.y };
  s.dir = toward(s.from, s.to);
  turn(h, s, 'leap', SMELT.leap);
}
function land(h: Horde, m: Mob, s: Smelt): void {
  put(m, s.to);
  tell(h, m, 'land');
  sweep(h, m, 60, 420);
  const ms = s.belly ? SMELT.over : SMELT.flop;
  turn(h, s, 'flop', ms);
  // 퍼덕이는 동안은 두 배로 아프다
  m.flipped = s.until;
}
/** 큰 몸에 치인 졸개는 날아간다 */
function sweep(h: Horde, m: Mob, r: number, speed: number): void {
  const run = near(h, m, r).filter((o) => o.kind !== 'boss' && standing(o));
  if (run.length === 0) return;
  const at = { x: m.x, y: m.y };
  smite(
    h,
    run.map((o) => o.id),
    2,
    { dir: (o) => toward(at, o), speed },
    { by: 'pet', from: at },
  );
}
/** 얼음 위에 누웠다: 미끄러지고, 쓸고, 둑에 박는다 */
function flop(h: Horde, m: Mob, s: Smelt, dt: number): void {
  const p = h.floe!.plates[0]!;
  if (p.tilt && h.t < p.tilt.until) {
    const v = Math.min(360, ((h.t - p.tilt.from) * 700) / 1000);
    if (Math.hypot(m.kx, m.ky) < v)
      [m.kx, m.ky] = [Math.cos(p.tilt.dir) * v, Math.sin(p.tilt.dir) * v];
  }
  const v = Math.hypot(m.kx, m.ky);
  if (v > 0) {
    m.x += (m.kx * dt) / 1000;
    m.y += (m.ky * dt) / 1000;
    const slow = Math.pow(SMELT.drag, dt / 1000);
    m.kx *= slow;
    m.ky *= slow;
    if (v < 24) m.kx = m.ky = 0;
    if (v > 120) sweep(h, m, 40, 480);
    const out = gap(m, p) - (p.r - LYING);
    if (out > 0) {
      const a = toward(p, m);
      m.x -= Math.cos(a) * out;
      m.y -= Math.sin(a) * out;
      const into = m.kx * Math.cos(a) + m.ky * Math.sin(a);
      if (into > 0) {
        m.kx = (m.kx - 2 * into * Math.cos(a)) * 0.6;
        m.ky = (m.ky - 2 * into * Math.sin(a)) * 0.6;
      }
      if (into > 110 && h.t - s.bonkAt > 300) bonk(h, m, s, a);
    }
  }
  // 미끄러지는 동안은 달아나지 못한다
  if (h.t < s.until || v > 60) return;
  slip(h, m, s);
}
function bonk(h: Horde, m: Mob, s: Smelt, a: number): void {
  s.bonkAt = h.t;
  s.fright = h.t;
  tell(h, { x: m.x + Math.cos(a) * LYING, y: m.y + Math.sin(a) * LYING }, 'bonk');
  smite(h, [m.id], SMELT.bonk / 2, null, { by: 'pet' });
}
/** 얼음을 뚫고 도로 들어간다 */
function slip(h: Horde, m: Mob, s: Smelt): void {
  if (s.belly) s.eaten = [];
  s.from = { x: m.x, y: m.y };
  s.light = { x: m.x, y: m.y };
  hide(m);
  tell(h, s.from, 'slip');
  turn(h, s, 'slip', SMELT.slip);
}

// ── 고비 2: 벌린 입 ────────────────────────────────────

/** 입을 벌릴 물가: 나와 너무 가깝지 않은 데. 위는 글과 체력에 가려서 뺀다 */
function shore(h: Horde, rng: Rng): Point {
  const p = h.floe!.plates[0]!;
  const spots = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * TAU;
    return { x: p.x + Math.cos(a) * (p.r - 4), y: p.y + Math.sin(a) * (p.r - 4) };
  }).filter(
    (q) => q.y > p.y - p.r * 0.6 && gap(q, h.me) > 170 && gap(q, h.floe!.smelt?.spot ?? p) > 60,
  );
  return rng.pick(
    spots.length > 0 ? spots : [{ x: p.x + (h.me.x < p.x ? 1 : -1) * (p.r - 4), y: p.y }],
  )!;
}
function swim(h: Horde, m: Mob, s: Smelt, dt: number): void {
  if (h.tame) return;
  const d = gap(s.light, s.spot);
  const step = Math.min(d, (SMELT.swim * dt) / 1000);
  s.dir = toward(s.light, s.spot);
  s.light.x += Math.cos(s.dir) * step;
  s.light.y += Math.sin(s.dir) * step;
  if (d > 6 || h.floe!.sunk) return;
  s.dir = toward(s.spot, h.floe!.plates[0]!);
  put(m, s.spot);
  turn(h, s, 'rise', SMELT.rise);
  tell(h, s.spot, 'rise');
}
/** 들이마신다: 맞은 졸개, 날던 졸개, 던진 돌은 모두 입으로 */
function suck(h: Horde, m: Mob, s: Smelt): void {
  for (const o of [...h.mobs]) {
    if (o.kind === 'boss' || o.mode === 'flat') continue;
    if (o.mode !== 'fly' && (o.hitAt < s.at || h.t - o.hitAt > 120)) continue;
    link(h, o, true);
    s.morsels.push({ kind: o.kind, from: { x: o.x, y: o.y }, at: h.t });
    fell(h, o, 'flat', 0);
  }
  for (const o of h.shots.filter((q) => q.kind === 'stone'))
    s.morsels.push({ kind: 'stone', from: { x: o.x, y: o.y }, at: h.t });
  h.shots = h.shots.filter((q) => q.kind !== 'stone');
  const { me } = h;
  const f = h.floe!;
  if (gap(me, s.spot) > SMELT.near || me.dash || h.t < me.safe || f.sunk || f.reel) return;
  // 삼켰다가 도로 뱉는다
  const back = { x: s.spot.x + Math.cos(s.dir) * 190, y: s.spot.y + Math.sin(s.dir) * 190 };
  f.reel = {
    from: { x: me.x, y: me.y },
    to: { ...s.spot },
    at: h.t,
    until: h.t + 340,
    run: () => {
      hurtMe(h, SMELT.spit, m, me);
      tell(h, s.spot, 'spit');
      if (h.over) return;
      f.reel = { from: { ...s.spot }, to: back, at: h.t, until: h.t + 360, run: () => {} };
    },
  };
}
/** 입에 닿은 것을 삼킨다 */
function gulp(h: Horde, m: Mob, s: Smelt): void {
  const due = s.morsels.filter((o) => h.t - o.at >= SMELT.fly);
  if (due.length === 0) return;
  s.morsels = s.morsels.filter((o) => h.t - o.at < SMELT.fly);
  for (const o of due) {
    s.eaten.push(o.kind);
    tell(h, s.spot, 'gulp', s.eaten.length);
    if (m.hp > SMELT.last) m.hp = Math.max(SMELT.last, m.hp - SMELT.gulp);
  }
}

// ── 한 걸음 ──────────────────────────────────────────

/** 고비가 넘어간다. 체력은 고비의 끝에서 멈춘다 */
function passed(h: Horde, m: Mob, s: Smelt, rng: Rng): boolean {
  const floor = s.part === 1 ? SMELT.two : SMELT.last;
  if (m.hp > floor || s.does === 'last') return false;
  m.hp = floor;
  const at = m.x === AWAY ? { ...s.light } : { x: m.x, y: m.y };
  s.fright = h.t;
  s.eaten = [];
  s.morsels = [];
  s.belly = false;
  if (s.part === 1) {
    s.part = 2;
    h.room = 1;
    slip(h, m, s);
    tell(h, at, 'part');
    crowd(h, 2);
    return true;
  }
  s.light = at;
  s.spot = shore(h, rng);
  s.dir = toward(s.spot, h.floe!.plates[0]!);
  put(m, s.spot);
  m.flipped = 0;
  m.kx = m.ky = 0;
  h.done = true;
  h.queue = [];
  h.waves = [];
  h.turns.clear();
  turn(h, s, 'last', SMELT.gape);
  tell(h, s.spot, 'last');
  return true;
}
/** 마지막 들숨: 모두, 나까지 */
function ending(h: Horde, s: Smelt): void {
  const f = h.floe!;
  const q = past(h, s);
  for (const o of [...h.mobs]) {
    if (o.kind === 'boss' || o.mode === 'flat') continue;
    if (gap(o, s.spot) > 60 + q * 460) continue;
    s.morsels.push({ kind: o.kind, from: { x: o.x, y: o.y }, at: h.t });
    fell(h, o, 'flat', 0);
  }
  if (q > 0.62 && !f.reel && !f.sunk && !h.over)
    f.reel = {
      from: { x: h.me.x, y: h.me.y },
      to: { ...s.spot },
      at: h.t,
      until: Math.max(s.until, h.t + 400),
      run: () => {
        h.over = 'won';
        tell(h, s.spot, 'end');
      },
    };
}

export function stepSmelt(h: Horde, m: Mob, rng: Rng, dt: number): void {
  const s = h.floe!.smelt!;
  m.moving = false;
  // 졸개 셋에 맞아 뒤집히는 규칙은 여기서 안 쓴다
  m.balls = 0;
  if (h.over) return;
  if (passed(h, m, s, rng)) return;
  gulp(h, m, s);
  switch (s.does) {
    case 'seek':
      return seek(h, s, dt);
    case 'glow':
      if (h.t >= s.until) burst(h, m, s);
      return;
    case 'leap':
      if (h.t >= s.until) land(h, m, s);
      return;
    case 'flop':
      return flop(h, m, s, dt);
    case 'slip':
      if (h.t < s.until) return;
      s.belly = false;
      if (s.part === 1) return turn(h, s, 'seek', Infinity);
      s.spot = shore(h, rng);
      return turn(h, s, 'swim', Infinity);
    case 'swim':
      return swim(h, m, s, dt);
    case 'rise':
      if (h.t < s.until) return;
      turn(h, s, 'suck', SMELT.suck);
      return tell(h, s.spot, 'suck');
    case 'suck':
      suck(h, m, s);
      if (s.eaten.length >= SMELT.full && s.morsels.length === 0 && !h.floe!.reel) {
        turn(h, s, 'full', SMELT.hiccup);
        return tell(h, s.spot, 'full');
      }
      if (h.t >= s.until) turn(h, s, 'shut', SMELT.shut);
      return;
    case 'shut':
      if (h.t < s.until) return;
      return slip(h, m, s);
    case 'full':
      if (h.t < s.until) return;
      s.belly = true;
      s.fright = h.t;
      hide(m);
      tell(h, s.spot, 'burst');
      return jump(h, s, s.spot);
    case 'last':
      return ending(h, s);
  }
}
