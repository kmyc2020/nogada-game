/**
 * 얼음 위의 싸움(M9-61, jobs/ice.md): 물에 뜬 판, 구멍, 살얼음, 기울이기, 겨누기, 건지기.
 * 미끄러짐은 적에게만 벌이고 나에게는 이득이다. 숫자는 손으로 정한 목표
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import { covers } from './arms';
import type { Bear } from './bear';
import type { Cave } from './cave';
import type { Smelt } from './smelt';
import {
  addMob,
  fell,
  fling,
  gap,
  KINDS,
  link,
  near,
  TAU,
  toward,
  type Horde,
  type Kind,
  type Mob,
} from './horde';
import { chargeOf, DASH, roundOf, type HordeInput } from './me';

export interface Plate extends Point {
  r: number;
  /** 제자리. 떠다니다 돌아온다 */
  home: Point;
  tilt: { dir: number; from: number; until: number } | null;
  /** 이때부터 다시 기운다 */
  ready: number;
}
export interface Hole extends Point {
  r: number;
  from: number;
  until: number;
}
/** 물에 빠진 놈의 그림 */
export interface Sink extends Point {
  kind: Kind;
  vx: number;
  vy: number;
  at: number;
}
/** 하얀 길: 맞을 놈이 날아갈 줄과 이어 맞을 놈의 줄 */
export interface Ray {
  from: Point;
  to: Point;
  wet: boolean;
  nth: number;
  /** 동굴에서 얼음덩이와 박쥐가 갈 길 */
  big?: 'block' | 'bat';
}
export interface Floe {
  plates: Plate[];
  holes: Hole[];
  thin: Point[];
  sinks: Sink[];
  /** 졸개가 물에서 기어오르거나 판을 건너뛰는 길 */
  hops: Map<number, { from: Point; to: Point; at: number; plate: number }>;
  /** 판 둘이 부딪히는 중 */
  clash: { a: number; b: number; at: number; from: [Point, Point]; to: [Point, Point] } | null;
  clashAt: number;
  clashes: number;
  /** 겨누는 중: 쪽, 하얀 길, 빠질 수 */
  aim: { dir: number; rays: Ray[]; n: number; at: number } | null;
  /** 느리게 지낸 시간(ms) */
  slow: number;
  /** 내가 물에 빠졌다: 어디서 어디로 건져지나 */
  sunk: { at: number; until: number; from: Point; to: Point; pet: number } | null;
  shove: { vx: number; vy: number; until: number } | null;
  /** 갈고리에 걸려 끌려가는 중 */
  reel: { from: Point; to: Point; at: number; until: number; run: () => void } | null;
  /** 코끝의 고드름이 녹는 때 */
  coldUntil: number;
  bear: Bear | null;
  /** 큰 빙어의 못(M9-62) */
  smelt: Smelt | null;
  /** 얼음 동굴(M9-62b): 둘레가 물이 아니라 벽이다 */
  cave: Cave | null;
  /** 동굴의 하얀 길. 없으면 물에 빠뜨리는 길(여기서 cave.ts를 부르면 불러오는 차례가 꼬인다) */
  look: ((dir: number) => { rays: Ray[]; n: number; worth: number }) | null;
}

export const TILT = { ms: 1100, rest: 2400, gain: 900, top: 420 } as const;
export const AIM = { late: 100, slow: 0.3, most: 2500, snap: 0.21, look: 24 } as const;
export const THIN = { r: 34, hole: 44 } as const;
export const SAVE = { ms: 900, alone: 1400, hp: 10, safe: 1500, cold: 8000 } as const;
export const HOP = { ms: 420, far: 120 } as const;
export const RIM = 6;
export const WIDE = 24;

export const emptyFloe = (): Floe => ({
  plates: [],
  holes: [],
  thin: [],
  sinks: [],
  hops: new Map(),
  clash: null,
  clashAt: Infinity,
  clashes: 0,
  aim: null,
  slow: 0,
  sunk: null,
  shove: null,
  reel: null,
  coldUntil: 0,
  bear: null,
  smelt: null,
  cave: null,
  look: null,
});
export const plateOf = (x: number, y: number, r: number): Plate => ({
  x,
  y,
  r,
  home: { x, y },
  tilt: null,
  ready: 0,
});

// ── 어디가 얼음인가 ───────────────────────────────────

const plateAt = (f: Floe, p: Point, inset = 0) =>
  f.plates.findIndex((q) => gap(q, p) <= q.r - inset);
const holeAt = (f: Floe, p: Point, inset = 0) => f.holes.find((o) => gap(o, p) < o.r + inset);
export const dry = (f: Floe, p: Point, inset = 0): boolean =>
  plateAt(f, p, inset) >= 0 && !holeAt(f, p, inset);

/** 가장 가까운 얼음 위로 옮긴다. 옮겼으면 참 */
export function keep(f: Floe, p: Point, inset: number): boolean {
  if (dry(f, p, inset)) return false;
  const hole = holeAt(f, p, inset);
  if (hole) {
    // 조금씩 옆으로 돌린다: 똑바로 걸어와도 가에 걸리지 않고 돌아 지나간다
    const a = (gap(hole, p) < 0.5 ? 0 : toward(hole, p)) + 0.03;
    p.x = hole.x + Math.cos(a) * (hole.r + inset + 0.5);
    p.y = hole.y + Math.sin(a) * (hole.r + inset + 0.5);
  }
  if (plateAt(f, p, inset) >= 0) return true;
  let [best, least] = [f.plates[0]!, Infinity];
  for (const q of f.plates) {
    const d = gap(q, p) - q.r;
    if (d < least) [best, least] = [q, d];
  }
  const a = toward(best, p);
  p.x = best.x + Math.cos(a) * (best.r - inset - 0.5);
  p.y = best.y + Math.sin(a) * (best.r - inset - 0.5);
  // 가장자리의 구멍이면 둘레를 넓혀 가며 가장 가까운 마른 자리로
  const from = { x: p.x, y: p.y };
  for (let d = 6; d < 200 && !dry(f, p, inset); d += 6)
    for (let i = 0; i < 16 && !dry(f, p, inset); i++) {
      p.x = from.x + Math.cos((i / 16) * TAU) * d;
      p.y = from.y + Math.sin((i / 16) * TAU) * d;
    }
  return true;
}

// ── 풍덩 ────────────────────────────────────────────

export function plunge(h: Horde, m: Mob): void {
  const f = h.floe!;
  link(h, m, true);
  const [vx, vy] = m.ball ? [m.ball.vx * 0.5, m.ball.vy * 0.5] : [m.kx, m.ky];
  const v = Math.max(1, Math.hypot(vx, vy));
  const ahead = Math.min(26, v * 0.16) / v;
  f.sinks.push({ kind: m.kind, x: m.x, y: m.y, vx, vy, at: h.t });
  if (f.sinks.length > 40) f.sinks.shift();
  f.hops.delete(m.id);
  h.events.push({ type: 'plop', x: m.x + vx * ahead, y: m.y + vy * ahead, n: h.chain.n });
  fell(h, m, 'flat', 0);
}

/** 물 위에 있으면 빠진다 */
export function drown(h: Horde, m: Mob): boolean {
  if (dry(h.floe!, m)) return false;
  if (h.floe!.cave) {
    keep(h.floe!, m, RIM);
    return false;
  }
  plunge(h, m);
  return true;
}

// ── 세게: 판을 엎고 살얼음을 깬다 ───────────────────────

/** 기울 수 있는 판에 섰나 */
const tipping = (h: Horde): Plate | null => {
  const f = h.floe!;
  const p = f.plates[plateAt(f, h.me)];
  return p && h.t >= p.ready ? p : null;
};
/** 세게 친 놈이 날아갈 쪽: 모두 내가 보는 쪽으로, 조금만 퍼진다 */
export const heavyWay = (at: Point, m: Point, dir: number) => {
  const out = toward(at, m) - dir;
  return dir + Math.atan2(Math.sin(out), Math.cos(out)) * 0.12;
};
export function slam(h: Horde, dir: number): void {
  const f = h.floe!;
  const { me } = h;
  for (const p of f.thin.filter((p) => gap(p, me) < roundOf(h) + THIN.r)) crack(h, p);
  const plate = tipping(h);
  if (!plate) return;
  plate.tilt = { dir, from: h.t, until: h.t + TILT.ms };
  plate.ready = h.t + TILT.ms + TILT.rest;
  h.events.push({ type: 'tilt', x: plate.x, y: plate.y, dir });
}
export function crack(h: Horde, p: Point): void {
  const f = h.floe!;
  f.thin = f.thin.filter((q) => q !== p);
  open(h, p, THIN.hole, Infinity);
  h.events.push({ type: 'crackle', x: p.x, y: p.y });
}
/** 구멍이 열린다. 위에 섰던 놈은 그대로 빠진다 */
export function open(h: Horde, p: Point, r: number, until: number): void {
  const f = h.floe!;
  const hole = { x: p.x, y: p.y, r, from: h.t, until };
  f.holes.push(hole);
  for (const m of [...h.mobs]) if (sits(h, m) && gap(m, hole) < r) plunge(h, m);
}
/** 얼음에 발을 붙이고 있나(날거나 건너뛰는 중이 아니다) */
const sits = (h: Horde, m: Mob) =>
  m.kind !== 'boss' && m.mode !== 'fly' && m.mode !== 'flat' && !h.floe!.hops.has(m.id);

const speedAt = (t: number) => Math.min(TILT.top, (TILT.gain * t) / 1000);
/** 기우는 동안 미끄러지는 거리 */
export const slideFar = (() => {
  let far = 0;
  for (let t = 0; t < TILT.ms; t += 10) far += speedAt(t) / 100;
  return far;
})();
function tilting(h: Horde): void {
  const f = h.floe!;
  f.plates.forEach((p, i) => {
    if (!p.tilt) return;
    if (h.t >= p.tilt.until) {
      p.tilt = null;
      return;
    }
    const v = speedAt(h.t - p.tilt.from);
    for (const m of h.mobs) {
      if (!sits(h, m) || plateAt(f, m) !== i || (m.kind === 'thud' && m.mode === 'act')) continue;
      m.kx = Math.cos(p.tilt.dir) * v;
      m.ky = Math.sin(p.tilt.dir) * v;
      if (m.mode === 'down') continue;
      h.turns.delete(m.id);
      m.mode = 'stun';
      m.until = p.tilt.until + 260;
    }
  });
}

// ── 겨누기 ──────────────────────────────────────────

/** 날아가는 놈이 멎을 때까지 가는 거리: 빠르기 × 1.1초의 절반 */
const glide = (speed: number) => (speed * 1.11) / 2;
function ray(h: Horde, from: Point, dir: number, far: number, seen: Set<number>) {
  const f = h.floe!;
  const to = { x: from.x, y: from.y };
  for (let d = 0; d < far; d += 12) {
    to.x += Math.cos(dir) * 12;
    to.y += Math.sin(dir) * 12;
    if (!dry(f, to)) return { to, wet: true, hit: null };
    const hit = near(h, to, 14).find((o) => !seen.has(o.id) && o.mode !== 'flat');
    if (hit) return { to, wet: false, hit };
  }
  return { to, wet: false, hit: null };
}
/** 그쪽으로 치면 누가 어디로 가고 몇이 빠지나 */
export function foresee(h: Horde, dir: number): { rays: Ray[]; n: number; worth: number } {
  const f = h.floe!;
  if (f.look) return f.look(dir);
  const { me } = h;
  const rays: Ray[] = [];
  const wet = new Set<number>();
  const struck = near(h, me, roundOf(h)).filter(
    (m) => sits(h, m) && covers(h.arm, me, dir, m, true, 6),
  );
  const seen = new Set(struck.map((m) => m.id));
  for (const m of struck) {
    let [from, way, far, id] = [m as Point, heavyWay(me, m, dir), glide(h.arm.flyHeavy), m.id];
    for (let nth = 0; nth < 3; nth++) {
      const r = ray(h, from, way, far, seen);
      rays.push({ from: { x: from.x, y: from.y }, to: r.to, wet: r.wet, nth });
      if (r.wet) wet.add(id);
      if (!r.hit || r.hit.kind === 'boss') break;
      seen.add(r.hit.id);
      [from, way, far, id] = [r.hit, toward(from, r.hit), far * 0.6, r.hit.id];
    }
  }
  const plate = tipping(h);
  if (plate) {
    const i = f.plates.indexOf(plate);
    for (const m of h.mobs) {
      if (wet.has(m.id) || !sits(h, m) || plateAt(f, m) !== i) continue;
      if (ray(h, m, dir, slideFar, ALL).wet) wet.add(m.id);
    }
  }
  return { rays, n: wet.size, worth: wet.size };
}
/** 누구에게도 안 막힌다 */
const ALL = { has: () => true } as unknown as Set<number>;

/** 겨누지 않은 사람에게는 가장 많이 빠지는 쪽. 보던 쪽을 조금 더 친다 */
export function bestIce(h: Horde): number {
  let [best, most] = [h.me.dir, foresee(h, h.me.dir).worth + 0.5];
  for (let i = 0; i < AIM.look; i++) {
    const a = (i / AIM.look) * TAU;
    const { worth } = foresee(h, a);
    if (worth > most) [best, most] = [a, worth];
  }
  return best;
}
/** 놓는 순간 가까이에 더 많이 빠지는 쪽이 있으면 붙는다 */
export function snap(h: Horde, dir: number): number {
  let [best, most] = [dir, foresee(h, dir).worth];
  for (const d of [-0.5, 0.5, -1, 1]) {
    const { worth } = foresee(h, dir + d * AIM.snap);
    if (worth > most) [best, most] = [dir + d * AIM.snap, worth];
  }
  return best;
}
/** 스틱으로 겨누는 동안만 발이 멈춘다. 느려지는 때가 다 가면 다시 걷는다 */
export const isRooted = (h: Horde, input: HordeInput) =>
  isAiming(h) && input.aim === null && h.floe!.slow < AIM.most;
/** 다 모았나 */
export const isAiming = (h: Horde) =>
  h.floe !== null && h.me.charge !== null && !h.me.dash && h.t - h.me.charge >= chargeOf(h);
/** 겨누는 동안 발은 멈추고 쪽만 돈다. 하얀 길을 새로 그린다 */
export function takeAim(h: Horde, input: HordeInput): void {
  const f = h.floe!;
  if (!isAiming(h)) {
    f.aim = null;
    return;
  }
  const stick = Math.hypot(input.x, input.y) > 0.3 ? Math.atan2(input.y, input.x) : null;
  const told = input.aim ?? stick;
  const dir = told ?? f.aim?.dir ?? bestIce(h);
  // 손을 놓고 있으면 가끔 더 나은 쪽을 다시 본다
  const again = told === null && f.aim !== null && h.t - f.aim.at > 160;
  const to = again ? bestIce(h) : dir;
  h.me.dir = to;
  if (f.aim && f.aim.dir === to && h.t - f.aim.at < 50) return;
  f.aim = { dir: to, at: h.t, ...foresee(h, to) };
}
/** 다 모으고 겨누는 동안 세상이 느려진다. 바로 놓은 사람에게는 안 느려진다 */
export function ease(h: Horde, dt: number): number {
  const f = h.floe!;
  if (h.me.charge === null) f.slow = 0;
  if (!isAiming(h) || h.t - h.me.charge! < chargeOf(h) + AIM.late || f.slow >= AIM.most) return dt;
  f.slow += dt;
  return dt * AIM.slow;
}

// ── 나: 구르기·밀리기·건지기 ─────────────────────────

/** 구르기의 쪽과 거리(배). 닿을 판이 있으면 그 판에 내리고, 없으면 물가에서 선다 */
export function leap(h: Horde, dir: number): { dir: number; far: number } {
  const f = h.floe!;
  const { me } = h;
  const mine = plateAt(f, me);
  const long = DASH.far * 1.6;
  const at = (a: number, d: number) => ({ x: me.x + Math.cos(a) * d, y: me.y + Math.sin(a) * d });
  if (!dry(f, at(dir, long), RIM + 4)) {
    // 물을 건널 참이면 가까운 쪽부터 다른 판을 찾는다
    for (const off of [0, 0.17, -0.17, 0.35, -0.35, 0.52, -0.52, 0.7, -0.7])
      for (let d = 40; d <= long + 40; d += 8) {
        const to = at(dir + off, d);
        const on = plateAt(f, to, WIDE);
        if (on >= 0 && on !== mine && dry(f, to, WIDE))
          return { dir: dir + off, far: d / DASH.far };
      }
  }
  let far = 24;
  for (let d = 24; d <= long; d += 8) if (dry(f, at(dir, d), RIM + 4)) far = d;
  return { dir, far: far / DASH.far };
}
/** 큰 짓에 맞아 밀린다. 물에 닿으면 빠진다 */
export function shoveMe(h: Horde, dir: number, far: number): void {
  const v = far / 0.28;
  h.floe!.shove = { vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, until: h.t + 280 };
}
function sinkMe(h: Horde): void {
  const f = h.floe!;
  const { me } = h;
  const to = { x: me.x, y: me.y };
  keep(f, to, 34);
  const pet = h.pets.length > 0 ? 0 : -1;
  const ms = pet < 0 ? SAVE.alone : SAVE.ms;
  f.sunk = { at: h.t, until: h.t + ms, from: { x: me.x, y: me.y }, to, pet };
  f.shove = null;
  f.reel = null;
  me.hp = Math.max(1, me.hp - SAVE.hp);
  me.safe = h.t + ms + SAVE.safe;
  me.charge = null;
  me.dash = null;
  me.moving = false;
  h.events.push({ type: 'sunk', x: me.x, y: me.y });
}
/** 내 몸이 내 것이 아닌 동안(빠짐·밀림·끌림). 그러면 참 */
export function helpless(h: Horde, dt: number): boolean {
  const f = h.floe!;
  const { me } = h;
  if (f.sunk) {
    const { from, to, at, until } = f.sunk;
    // 뒤의 4할 동안 끌려 올라온다
    const q = Math.max(0, ((h.t - at) / (until - at) - 0.6) / 0.4);
    me.x = from.x + (to.x - from.x) * Math.min(1, q);
    me.y = from.y + (to.y - from.y) * Math.min(1, q);
    if (h.t < until) return true;
    keep(f, me, RIM);
    f.sunk = null;
    f.coldUntil = h.t + SAVE.cold;
    h.events.push({ type: 'saved', x: me.x, y: me.y });
    return true;
  }
  if (f.reel) {
    const q = Math.min(1, (h.t - f.reel.at) / (f.reel.until - f.reel.at));
    me.x = f.reel.from.x + (f.reel.to.x - f.reel.from.x) * q;
    me.y = f.reel.from.y + (f.reel.to.y - f.reel.from.y) * q;
    if (q < 1) return true;
    const { run } = f.reel;
    f.reel = null;
    keep(f, me, RIM);
    run();
    return true;
  }
  if (!f.shove) return false;
  me.x += (f.shove.vx * dt) / 1000;
  me.y += (f.shove.vy * dt) / 1000;
  me.dash = null;
  if (f.cave && !dry(f, me, RIM + 2)) {
    keep(f, me, RIM + 2);
    f.shove = null;
  } else if (!dry(f, me)) sinkMe(h);
  else if (h.t >= f.shove.until) f.shove = null;
  return true;
}

// ── 졸개: 건너뛰기와 얼음에서만 나오는 둘 ─────────────────

export function hop(h: Horde, m: Mob, to: Point, plate: number): void {
  h.floe!.hops.set(m.id, { from: { x: m.x, y: m.y }, to, at: h.t, plate });
  h.turns.delete(m.id);
  m.mode = 'hop';
  m.hopAt = h.t;
  m.kx = m.ky = 0;
}
/** 물에서 튀어 올라 판에 내려선다 */
export function climb(h: Horde, kind: Kind, plate: number, a: number, rng: Rng): Mob {
  const p = h.floe!.plates[plate]!;
  const from = { x: p.x + Math.cos(a) * (p.r + 26), y: p.y + Math.sin(a) * (p.r + 26) };
  const m = addMob(h, kind, from, rng);
  const deep = p.r - KINDS[kind].r - 8 - rng.next() * 22;
  hop(h, m, { x: p.x + Math.cos(a) * deep, y: p.y + Math.sin(a) * deep }, plate);
  if (!h.floe!.cave) h.events.push({ type: 'rise', ...from });
  return m;
}
export function stepHop(h: Horde, m: Mob): void {
  const f = h.floe!;
  const o = f.hops.get(m.id);
  if (!o) {
    m.mode = 'ring';
    return;
  }
  const q = Math.min(1, (h.t - o.at) / HOP.ms);
  m.x = o.from.x + (o.to.x - o.from.x) * q;
  m.y = o.from.y + (o.to.y - o.from.y) * q;
  if (q < 1) return;
  f.hops.delete(m.id);
  keep(f, m, RIM);
  m.mode = 'come';
}
/** 나와 다른 판에 있으면 물가까지 와서 건너뛴다 */
function follow(h: Horde, m: Mob): void {
  const f = h.floe!;
  if (f.plates.length < 2 || (m.mode !== 'come' && m.mode !== 'ring') || h.t < m.rest) return;
  const mine = plateAt(f, h.me);
  const on = plateAt(f, m);
  if (mine < 0 || on < 0 || on === mine) return;
  const to = f.plates[mine]!;
  if (gap(m, to) - to.r > HOP.far) return;
  const a = toward(to, m) + ((m.id * 0.37) % 0.5) - 0.25;
  const deep = to.r - KINDS[m.kind].r - 12;
  hop(h, m, { x: to.x + Math.cos(a) * deep, y: to.y + Math.sin(a) * deep }, mine);
  m.rest = h.t + 1600;
}
/** 나와 한 판에 섰나: 배밀이는 그때만 덤빈다 */
export const onMine = (h: Horde, m: Point) => {
  const f = h.floe!;
  return plateAt(f, m) >= 0 && plateAt(f, m) === plateAt(f, h.me);
};
/** 쿵이가 찍은 자리는 살얼음이 된다 */
export function thinOut(h: Horde, p: Point): void {
  const f = h.floe!;
  const on = plateAt(f, p, 10);
  if (on < 0 || f.holes.some((o) => gap(o, p) < o.r + THIN.r)) return;
  if (f.thin.some((o) => gap(o, p) < THIN.r)) return;
  // 설 자리는 남긴다: 작은 판에는 둘, 큰 판에는 여섯까지
  const { r } = f.plates[on]!;
  const most = r < 120 ? 2 : r < 180 ? 3 : 6;
  if ([...f.thin, ...f.holes].filter((o) => plateAt(f, o) === on).length >= most) return;
  f.thin.push({ x: p.x, y: p.y });
}

// ── 한 걸음 ──────────────────────────────────────────

/** 판이 움직인 만큼 위에 있는 것이 모두 따라간다 */
export function movePlate(h: Horde, i: number, to: Point): void {
  const f = h.floe!;
  const p = f.plates[i]!;
  const [dx, dy] = [to.x - p.x, to.y - p.y];
  if (dx === 0 && dy === 0) return;
  const carry = (o: Point) => {
    if (plateAt(f, o) !== i) return;
    o.x += dx;
    o.y += dy;
  };
  for (const m of h.mobs)
    if (sits(h, m)) {
      if (plateAt(f, m) === i) [m.aim.x, m.aim.y] = [m.aim.x + dx, m.aim.y + dy];
      carry(m);
    }
  if (!f.sunk && !f.reel && !h.me.dash) carry(h.me);
  for (const o of [...f.holes, ...f.thin, ...h.pets]) carry(o);
  for (const o of f.hops.values()) if (o.plate === i) [o.to.x, o.to.y] = [o.to.x + dx, o.to.y + dy];
  [p.x, p.y] = [to.x, to.y];
}

export function stepIce(h: Horde): void {
  const f = h.floe!;
  // 튀어 오르다 맞은 놈은 더는 건너뛰는 중이 아니다
  for (const m of h.mobs) if (m.mode !== 'hop') f.hops.delete(m.id);
  tilting(h);
  // 오소리의 구덩이는 그대로 물구멍이 된다
  for (const z of h.zones)
    if (z.kind === 'pit' && plateAt(f, z) >= 0) open(h, z, z.r * 0.8, h.t + 8000);
  h.zones = h.zones.filter((z) => z.kind !== 'pit');
  f.holes = f.holes.filter((o) => h.t < o.until);
  f.sinks = f.sinks.filter((s) => h.t - s.at < 1300);
  for (const m of h.mobs) follow(h, m);
}
/** 걸음이 끝난 뒤: 제 발로 선 놈과 펫과 나를 얼음 위에 둔다 */
export function settle(h: Horde): void {
  const f = h.floe!;
  for (const m of h.mobs) if (sits(h, m) && !m.kx && !m.ky && m.mode !== 'act') keep(f, m, RIM);
  for (const p of h.pets) keep(f, p, RIM);
  if (!h.me.dash && !f.sunk && !f.shove && !f.reel) keep(f, h.me, RIM + 2);
}
/** 방을 비운 뒤 김 나는 돌이 솟을 자리: 내가 선 판에서 나와 떨어진 데 */
export function warmSpot(h: Horde): Point {
  const { me } = h;
  const p = [...h.floe!.plates].sort((a, b) => gap(a, me) - a.r - gap(b, me) + b.r)[0]!;
  const a = gap(p, me) < 8 ? -Math.PI / 2 : toward(me, p);
  const at = { x: p.x + Math.cos(a) * p.r * 0.45, y: p.y + Math.sin(a) * p.r * 0.45 };
  keep(h.floe!, at, 24);
  return at;
}
/** 가장자리에서 바깥으로 튕겨 낸다(판끼리 부딪혔을 때) */
export function shakeOff(h: Horde, i: number, rim: number): void {
  const f = h.floe!;
  const p = f.plates[i]!;
  for (const m of h.mobs) {
    if (!sits(h, m) || plateAt(f, m) !== i) continue;
    if (gap(m, p) > p.r - rim) fling(h, m, toward(p, m), 300);
    else if (m.mode !== 'down') {
      h.turns.delete(m.id);
      m.mode = 'stun';
      m.until = h.t + 500;
    }
  }
}
