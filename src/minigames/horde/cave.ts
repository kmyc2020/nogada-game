/**
 * 얼음 동굴(M9-62b, jobs/cave.md): 벽이 대신 때려 준다. 닿으면 0.92배로 튕기며 한 대 더 맞는다.
 * 방은 언 강의 판 하나를 그대로 쓰되 둘레가 물이 아니라 벽이다. 숫자는 손으로 정한 목표
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import { covers } from './arms';
import { startBat, type Bat, type BatTell } from './bat';
import type { Bowl } from './bowl';
import {
  CHAIN_MS,
  emptyHorde,
  gap,
  KINDS,
  near,
  smite,
  standing,
  toward,
  type Horde,
  type HordePet,
  type Kind,
  type Mob,
} from './horde';
import { emptyFloe, heavyWay, plateOf, type Floe, type Ray } from './ice';
import { roundOf } from './me';
import { COOL } from './pets';

export type CaveRoom = 0 | 1 | 2;
export type CaveTell =
  | BatTell
  /** 벽에 튕김, 덩이를 침, 덩이가 튕김, 울림, 고드름 */
  | 'ping'
  | 'kick'
  | 'bonk'
  | 'ring'
  | 'icicle';
/** 굴러다니는 얼음덩이. left: 남은 튕김 */
export interface Block extends Point {
  vx: number;
  vy: number;
  left: number;
  /** 튕김이 다하면 1초에 이만큼만 남는다 */
  drag: number;
  turned: number;
}
/** 얼음 기둥. 박히면 와장창, 다시 자라는 때가 back */
export interface Pillar extends Point {
  r: number;
  back: number;
}
export interface Cave {
  blocks: Block[];
  pillars: Pillar[];
  dark: boolean;
  litUntil: number;
  rings: (Point & { at: number })[];
  icicles: (Point & { from: number; at: number })[];
  /** 고드름이 다시 자란 때 */
  iceReady: number;
  /** 이어 튕긴 수: 소리가 반음씩 오른다 */
  pings: { n: number; at: number };
  bat: Bat | null;
}

export const CAVE = {
  keep: 0.92,
  /** 하얀 길을 꺾어 보일 졸개 수와 꺾이는 횟수 */
  shown: 5,
  bends: 2,
  spin: 240,
} as const;
export const BLOCK = { r: 26, kick: 600, bounces: 6, nudge: 24, hurt: 2, fly: 460 } as const;
export const DARK = {
  r: 110,
  lit: 3000,
  wave: 900,
  stun: 1100,
  warn: 1000,
  grow: 4000,
  most: 6,
  icicle: 38,
  hurt: 3,
} as const;
export const PILLAR = { r: 24, back: 9000 } as const;
/** 버티는 대수: 꼬물이는 꾹 한 대로는 남고 벽에 한 번 튕기면 끝난다 */
const HP: Partial<Record<Kind, number>> = { wrig: 3, spit: 3, dart: 2, shell: 3 };
const R = [196, 206, 222] as const;
export const MID: Point = { x: 280, y: 262 };

const many = (kind: Kind, n: number): Kind[] => Array.from({ length: n }, () => kind);
function mix(rng: Rng, ...lots: Kind[][]): Kind[] {
  const all = lots.flat();
  for (let i = all.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

export function startCave(room: CaveRoom, rng: Rng, cap: number, falls = 0): Horde {
  const h = emptyHorde();
  h.room = room;
  h.cap = cap;
  const f = emptyFloe();
  h.floe = f;
  f.plates = [plateOf(MID.x, MID.y, R[room])];
  f.look = (dir) => foresee(h, dir);
  const cave: Cave = {
    blocks: [],
    pillars: [],
    dark: room === 1,
    litUntil: room === 1 ? 1800 : 0,
    rings: [],
    icicles: [],
    iceReady: 0,
    pings: { n: 0, at: -1e9 },
    bat: null,
  };
  f.cave = cave;
  h.seats = falls >= 2 ? { near: 1, far: 1 } : { near: 2, far: 1 };
  h.hurt = falls >= 2 ? 0.7 : 1;
  h.auto = true;
  h.autoAt = 4000;
  const block = (x: number, y: number): Block => ({
    x,
    y,
    vx: 0,
    vy: 0,
    left: 0,
    drag: 0.03,
    turned: 0,
  });
  if (room === 0) {
    cave.blocks = [block(200, 200), block(372, 316)];
    h.queue = many('wrig', 12);
    h.waves = [
      { when: 5, kinds: mix(rng, many('wrig', 6), many('shell', 1)) },
      { when: 4, kinds: mix(rng, many('wrig', 6), many('shell', 2)) },
    ];
  } else if (room === 1) {
    h.queue = mix(rng, many('wrig', 12), many('spit', 1), many('dart', 2));
    h.waves = [
      { when: 5, kinds: mix(rng, many('wrig', 9), many('spit', 1), many('dart', 2)) },
      { when: 5, kinds: mix(rng, many('wrig', 9), many('spit', 2), many('dart', 2)) },
    ];
  } else {
    cave.pillars = [-Math.PI / 2, Math.PI / 6, (Math.PI * 5) / 6].map((a) => ({
      x: MID.x + Math.cos(a) * 138,
      y: MID.y + Math.sin(a) * 138,
      r: PILLAR.r,
      back: 0,
    }));
    Object.assign(h.me, { x: 280, y: 390 });
    startBat(h, rng);
    h.queue = many('dart', 4);
    h.waves = Array.from({ length: 60 }, () => ({ when: 1, kinds: many('dart', 4) }));
  }
  const pet = (id: HordePet['id'], i: number, ready: number): HordePet => ({
    id,
    x: h.me.x - 26 + i * 52,
    y: h.me.y + 34,
    face: 1,
    moving: false,
    ready,
    k: 1,
    cool: COOL[id],
    form: 0,
    run: null,
  });
  h.pets = room === 0 ? [pet('pup', 0, 9000)] : [pet('pup', 0, 4000), pet('goat', 1, 6500)];
  solidify(f);
  return h;
}
/** 동굴의 졸개는 조금 더 버틴다 */
export const toughen = (m: Mob): void => void (m.hp = HP[m.kind] ?? m.hp);

export const tell = (h: Horde, what: CaveTell, p: Point, n = 0): void =>
  void h.events.push({ type: 'cave', what, x: p.x, y: p.y, n });

/** 멎은 덩이와 선 기둥은 돌아서 걷는다 */
function solidify(f: Floe): void {
  const c = f.cave!;
  const at = (p: Point, r: number) => ({ x: p.x, y: p.y, r, from: 0, until: Infinity });
  f.holes = [
    ...c.pillars.filter((p) => p.back === 0).map((p) => at(p, p.r)),
    ...c.blocks.filter((b) => b.vx === 0 && b.vy === 0).map((b) => at(b, BLOCK.r)),
  ];
}

// ── 튕기기 ───────────────────────────────────────────

export interface Bump extends Point {
  /** 벽이면 -1, 아니면 몇째 단단한 것 */
  on: number;
}
/** 벽이나 단단한 것에 닿았으면 안으로 밀어 넣고 빠르기를 되튕긴다 */
export function carom(
  f: Floe,
  at: Point,
  v: { vx: number; vy: number },
  r: number,
  solids: readonly (Point & { r: number })[] = f.holes,
): Bump | null {
  const wall = f.plates[0]!;
  let hit: Bump | null = null;
  const turn = (nx: number, ny: number, bump: Bump) => {
    // (nx, ny)는 튕겨 나갈 쪽
    const into = v.vx * nx + v.vy * ny;
    if (into >= 0) return;
    v.vx = (v.vx - 2 * into * nx) * CAVE.keep;
    v.vy = (v.vy - 2 * into * ny) * CAVE.keep;
    hit = bump;
  };
  solids.forEach((o, on) => {
    const d = gap(o, at);
    if (d >= o.r + r) return;
    const a = d < 0.01 ? 0 : toward(o, at);
    const [nx, ny] = [Math.cos(a), Math.sin(a)];
    [at.x, at.y] = [o.x + nx * (o.r + r), o.y + ny * (o.r + r)];
    turn(nx, ny, { x: o.x + nx * o.r, y: o.y + ny * o.r, on });
  });
  const d = gap(wall, at);
  if (d > wall.r - r) {
    const a = toward(wall, at);
    const [nx, ny] = [Math.cos(a), Math.sin(a)];
    [at.x, at.y] = [wall.x + nx * (wall.r - r), wall.y + ny * (wall.r - r)];
    turn(-nx, -ny, { x: wall.x + nx * wall.r, y: wall.y + ny * wall.r, on: -1 });
  }
  return hit;
}
function ping(h: Horde, p: Point): void {
  const { pings } = h.floe!.cave!;
  pings.n = h.t - pings.at < 500 ? pings.n + 1 : 0;
  pings.at = h.t;
  tell(h, 'ping', p, pings.n);
}
/** 날아가던 놈: 튕기고 한 대 더. 튕긴 뒤에는 또 셋까지 넘어뜨린다 */
export function bank(h: Horde, m: Mob, b: Bowl): void {
  const hit = carom(h.floe!, m, b, KINDS[m.kind].r);
  if (!hit) return;
  m.hp -= h.might;
  b.links = 0;
  b.hit = new Set([m.id]);
  b.spin = -b.spin;
  h.chain.until = Math.max(h.chain.until, h.t + CHAIN_MS);
  ping(h, hit);
}
/** 팽이가 된 등딱지 */
export function bankSpin(h: Horde, m: Mob): void {
  const v = { vx: m.kx, vy: m.ky };
  const hit = carom(h.floe!, m, v, KINDS.shell.r);
  if (!hit) return;
  [m.kx, m.ky] = [v.vx, v.vy];
  ping(h, hit);
}

// ── 얼음덩이 ──────────────────────────────────────────

/** 내가 휘두른 것에 닿은 덩이. 꾹이면 여섯 번 튕기고, 가볍게는 툭 밀린다 */
export function strikeBlocks(
  h: Horde,
  at: Point,
  dir: number,
  heavy: boolean,
  hits: (b: Block) => boolean,
): void {
  for (const b of h.floe!.cave!.blocks) {
    if (!hits(b)) continue;
    const a = heavy ? dir : toward(at, b);
    const v = heavy ? BLOCK.kick : BLOCK.nudge * -Math.log(0.0003);
    [b.vx, b.vy] = [Math.cos(a) * v, Math.sin(a) * v];
    b.left = heavy ? BLOCK.bounces : 0;
    b.drag = heavy ? 0.03 : 0.0003;
    tell(h, 'kick', b, heavy ? 1 : 0);
  }
}
function slideBlocks(h: Horde, dt: number): void {
  const f = h.floe!;
  const c = f.cave!;
  const stood = c.pillars.filter((p) => p.back === 0);
  for (const b of c.blocks) {
    if (b.vx === 0 && b.vy === 0) continue;
    b.x += (b.vx * dt) / 1000;
    b.y += (b.vy * dt) / 1000;
    const v = Math.hypot(b.vx, b.vy);
    b.turned += ((b.vx < 0 ? -1 : 1) * v * dt) / 1000 / 40;
    // 덩이끼리는 당구알처럼 넘겨준다
    for (const o of c.blocks) {
      if (o === b || gap(o, b) >= BLOCK.r * 2) continue;
      const a = toward(b, o);
      const [nx, ny] = [Math.cos(a), Math.sin(a)];
      const give = (b.vx - o.vx) * nx + (b.vy - o.vy) * ny;
      [b.x, b.y] = [o.x - nx * BLOCK.r * 2, o.y - ny * BLOCK.r * 2];
      if (give <= 0) continue;
      [b.vx, b.vy] = [b.vx - give * nx, b.vy - give * ny];
      [o.vx, o.vy] = [o.vx + give * nx, o.vy + give * ny];
      o.left = Math.max(o.left, b.left);
      tell(h, 'bonk', { x: b.x + nx * BLOCK.r, y: b.y + ny * BLOCK.r }, 1);
    }
    const hit = carom(f, b, b, BLOCK.r, stood);
    if (hit) {
      b.left--;
      tell(h, 'bonk', hit);
    }
    if (b.left <= 0) {
      const slow = Math.pow(b.drag, dt / 1000);
      [b.vx, b.vy] = [b.vx * slow, b.vy * slow];
      if (Math.hypot(b.vx, b.vy) < 14) [b.vx, b.vy, b.left] = [0, 0, 0];
    }
    if (v > 90) sweep(h, b, BLOCK.r + 6, BLOCK.hurt, BLOCK.fly);
  }
}
/** 굴러가는 큰 것에 치인 놈은 날아간다. 같은 놈을 거푸 치지는 않는다 */
export function sweep(h: Horde, at: Point, r: number, blows: number, speed: number): void {
  const run = near(h, at, r).filter((o) => o.kind !== 'boss' && standing(o) && h.t >= o.trod);
  if (run.length === 0) return;
  for (const o of run) o.trod = h.t + 220;
  const from = { x: at.x, y: at.y };
  const ids = run.map((o) => o.id);
  smite(h, ids, blows, { dir: (o) => toward(from, o), speed }, { by: 'pet', from });
}

// ── 울림과 고드름 ───────────────────────────────────────

/** 캄캄한 방에서 꾹: 울려서 밝아지고 고드름이 떨어진다 */
export function resound(h: Horde): void {
  const c = h.floe!.cave!;
  if (!c.dark) return;
  const { me } = h;
  c.litUntil = h.t + DARK.lit;
  c.rings.push({ x: me.x, y: me.y, at: h.t });
  tell(h, 'ring', me);
  for (const m of h.mobs) {
    if (!standing(m) || m.mode === 'spin' || m.mode === 'hop' || m.mode === 'tied') continue;
    h.turns.delete(m.id);
    m.mode = 'stun';
    m.until = h.t + DARK.stun;
  }
  if (h.t < c.iceReady) return;
  c.iceReady = h.t + DARK.warn + DARK.grow;
  const marks = h.mobs.filter((m) => m.mode !== 'flat' && m.mode !== 'down' && gap(m, me) > 52);
  const crowd = (m: Mob) => marks.filter((o) => gap(o, m) < DARK.icicle + 10).length;
  for (const m of marks.map((m) => ({ m, n: crowd(m) })).sort((a, b) => b.n - a.n)) {
    if (c.icicles.length >= DARK.most) break;
    if (c.icicles.some((o) => gap(o, m.m) < 60)) continue;
    c.icicles.push({ x: m.m.x, y: m.m.y, from: h.t, at: h.t + DARK.warn });
  }
}
function drip(h: Horde): void {
  const c = h.floe!.cave!;
  const due = c.icicles.filter((o) => h.t >= o.at);
  if (due.length === 0) return;
  c.icicles = c.icicles.filter((o) => h.t < o.at);
  for (const o of due) {
    tell(h, 'icicle', o);
    const ids = near(h, o, DARK.icicle)
      .filter((m) => m.kind !== 'boss' && m.mode !== 'flat')
      .map((m) => m.id);
    smite(
      h,
      ids,
      DARK.hurt,
      { dir: (m) => toward(o, m), speed: 440 },
      { by: 'pet', from: { x: o.x, y: o.y } },
    );
  }
}
export const isLit = (h: Horde): boolean => {
  const c = h.floe!.cave!;
  return !c.dark || h.t < c.litUntil;
};

export function stepCave(h: Horde, dt: number): void {
  const f = h.floe!;
  const c = f.cave!;
  for (const m of h.mobs) if (m.mode !== 'hop') f.hops.delete(m.id);
  slideBlocks(h, dt);
  drip(h);
  c.rings = c.rings.filter((r) => h.t - r.at < 900);
  for (const p of c.pillars)
    if (p.back > 0 && h.t >= p.back) {
      p.back = 0;
      tell(h, 'regrow', p);
    }
  solidify(f);
}

// ── 하얀 길: 꺾이는 데까지 ────────────────────────────────

const STEP = 25;
/** 진짜로 튕기며 갈 길을 그대로 미리 굴려 본다. 지나며 닿을 놈은 touch에 모은다 */
export function trace(
  h: Horde,
  from: Point,
  dir: number,
  o: {
    r: number;
    speed: (t: number) => number;
    ms: number;
    bends: number;
    solids?: readonly (Point & { r: number })[];
    touch?: Set<number>;
    reach?: number;
  },
): { legs: Ray[]; hits: number[] } {
  const f = h.floe!;
  const at = { x: from.x, y: from.y };
  const way = { vx: Math.cos(dir), vy: Math.sin(dir) };
  const legs: Ray[] = [];
  const hits: number[] = [];
  let start = { ...at };
  for (let t = 0; t < o.ms; t += STEP) {
    const go = (o.speed(t) * STEP) / 1000;
    at.x += way.vx * go;
    at.y += way.vy * go;
    const bump = carom(f, at, way, o.r, o.solids);
    if (o.touch)
      for (const m of h.mobs) {
        const [dx, dy] = [m.x - at.x, m.y - at.y];
        const far = (o.reach ?? 10) + KINDS[m.kind].r;
        if (m.mode !== 'flat' && dx * dx + dy * dy < far * far) o.touch.add(m.id);
      }
    if (!bump) continue;
    hits.push(bump.on);
    legs.push({ from: start, to: { ...at }, wet: false, nth: legs.length });
    start = { ...at };
    if (legs.length > o.bends) return { legs, hits };
  }
  legs.push({ from: start, to: at, wet: false, nth: legs.length });
  return { legs, hits };
}
/** 날아가는 놈의 빠르기(lands.ts의 slide와 같은 셈) */
const FLY_MS = 500 / 0.3;
export function foresee(h: Horde, dir: number): { rays: Ray[]; n: number; worth: number } {
  const c = h.floe!.cave!;
  const { me } = h;
  const reach = roundOf(h);
  const rays: Ray[] = [];
  const touch = new Set<number>();
  const struck = near(h, me, reach)
    .filter((m) => m.mode !== 'flat' && m.mode !== 'fly' && covers(h.arm, me, dir, m, true, 6))
    .sort((a, b) => gap(a, me) - gap(b, me));
  let worth = 0;
  struck
    .filter((m) => m.kind !== 'boss')
    .forEach((m, i) => {
      touch.add(m.id);
      if (i >= CAVE.shown) return;
      const { legs } = trace(h, m, heavyWay(me, m, dir), {
        r: KINDS[m.kind].r,
        speed: (t) => h.arm.flyHeavy * Math.max(0, 1 - t / FLY_MS),
        ms: FLY_MS,
        bends: CAVE.bends,
        touch,
      });
      rays.push(...legs);
    });
  for (const b of c.blocks) {
    if (!hitsBlock(h, me, dir, reach, b, true)) continue;
    worth += 3;
    const { legs } = trace(h, b, dir, {
      r: BLOCK.r,
      speed: () => BLOCK.kick,
      ms: 2400,
      bends: CAVE.bends,
      solids: c.pillars.filter((p) => p.back === 0),
      touch,
      reach: BLOCK.r + 6,
    });
    rays.push(...legs.map((l) => ({ ...l, big: 'block' as const })));
  }
  const chief = struck.find((m) => m.kind === 'boss');
  if (chief && c.bat && c.bat.ready(h.t)) {
    const stood = c.pillars.filter((p) => p.back === 0);
    const { legs, hits } = trace(h, chief, heavyWay(me, chief, dir), {
      r: c.bat.r,
      speed: () => c.bat!.speed,
      ms: 4000,
      bends: 3,
      solids: stood,
    });
    worth += 4 + hits.filter((on) => on >= 0).length * 8;
    rays.push(...legs.map((l) => ({ ...l, big: 'bat' as const })));
  }
  touch.delete(chief?.id ?? -1);
  return { rays, n: touch.size, worth: worth + touch.size };
}
export const hitsBlock = (
  h: Horde,
  at: Point,
  dir: number,
  reach: number,
  b: Point,
  heavy: boolean,
): boolean => gap(b, at) < reach + BLOCK.r && covers(h.arm, at, dir, b, heavy, BLOCK.r * 0.6);
