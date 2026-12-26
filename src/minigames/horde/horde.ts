/**
 * 무리 싸움(M9-97)의 상태와 한 대: 나·펫·날아간 졸개·터짐이 모두 `smite` 하나로 때린다.
 * 그래야 이어진 수와 멈칫과 소리가 한 군데서 셈해진다. 시각은 ms, 길이는 px. 숫자는 손으로 정한 목표(jobs/horde.md §2)
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import { launch as ballOf, type Bowl } from './bowl';

export type Kind = 'wrig' | 'dart' | 'shell' | 'spit' | 'drum' | 'pop' | 'boss';
export type Mode =
  | 'come'
  | 'ring'
  /** 차례를 받아 다가가는 중 */
  | 'go'
  | 'wind'
  | 'act'
  | 'fly'
  | 'spin'
  | 'stun'
  /** 가볍게 맞아 벌렁 누웠다. 곧 납작해지지만 그 전에는 날릴 수 있다 */
  | 'down'
  | 'fuse'
  | 'flat'
  | 'tied'
  /** 강아지에게 몰리는 중 */
  | 'herd';

export const KINDS: Record<
  Kind,
  { hp: number; speed: number; wind: number; r: number; ring: readonly [number, number] }
> = {
  wrig: { hp: 1, speed: 80, wind: 500, r: 12, ring: [56, 112] },
  dart: { hp: 1, speed: 170, wind: 600, r: 11, ring: [120, 170] },
  shell: { hp: 3, speed: 60, wind: 650, r: 14, ring: [62, 112] },
  spit: { hp: 2, speed: 40, wind: 800, r: 12, ring: [130, 180] },
  drum: { hp: 3, speed: 70, wind: 0, r: 13, ring: [170, 230] },
  pop: { hp: 1, speed: 50, wind: 0, r: 12, ring: [62, 112] },
  boss: { hp: 60, speed: 45, wind: 900, r: 46, ring: [0, 0] },
};
/** 방의 크기와 둘레 벽, 졸개가 나오는 구멍 넷 */
export const ROOM = { w: 560, h: 520, wall: 20 } as const;
export const HOLES: readonly Point[] = [
  { x: 280, y: 26 },
  { x: 534, y: 260 },
  { x: 280, y: 494 },
  { x: 26, y: 260 },
];
export const CHAIN_MS = 900;
/** 이만큼 이으면 글자가 뜬다 */
export const CHEERS = [5, 10, 20, 30] as const;
export const POP = { fuse: 900, again: 450, r: 80, hurt: 12, boss: 8 } as const;
const DOWN_MS = 1300;
export const FLAT_MS = 350;
const SAFE_MS = 600;
export const BOSS = { ball: 4, flips: 3, flipMs: 3000, grace: 2500 } as const;

export type Power = 'bolt' | 'shoulder' | 'ember' | 'echo' | 'fist' | 'sling';
export type Body = 'big' | 'twin' | 'fire';
export type BossAct = 'slam' | 'spin' | 'butt';

export interface Mob {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  dir: number;
  hp: number;
  mode: Mode;
  /** 지금 하는 짓이 끝나는 때 */
  until: number;
  /** 둘러선 자리: 나에게서의 각과 거리, 자리를 옮길 때 */
  slot: number;
  far: number;
  shift: number;
  ball: Bowl | null;
  /** 타는 동안(끝나는 때)과 다음에 델 때 */
  fire: number;
  fireTick: number;
  /** 뻥버섯이 터질 때. 0이면 아직 */
  fuse: number;
  /** 다음에 덤빌 수 있는 때 */
  rest: number;
  /** 덤빌 자리와 쪽. 예고를 시작할 때 굳는다 */
  aim: { x: number; y: number; dir: number };
  moving: boolean;
  /** 맞아서 밀리는 빠르기 */
  kx: number;
  ky: number;
  hitAt: number;
  /** 나를 때려서 붉게 빛나는 동안 */
  glow: number;
  /** 어느 이어짐에서 이미 셌나 */
  counted: number;
  trod: number;
  /** 쓰러진 채 한 번 돌았다: 다음에는 눕는다 */
  spun: boolean;
  /** 튀어 오른 때(발 구르기) */
  hopAt: number;
  /** 보스가 하는 짓과 잇달아 졸개에 맞은 수 */
  act: BossAct | null;
  last: BossAct | null;
  balls: number;
  ballAt: number;
  flipped: number;
  bounces: number;
}

export interface Me {
  x: number;
  y: number;
  dir: number;
  hp: number;
  moving: boolean;
  running: boolean;
  /** 마지막으로 휘두른 것. n: 몇째 가볍게(세게는 0) */
  swing: { at: number; dir: number; n: number; reach: number } | null;
  combo: number;
  comboUntil: number;
  ready: number;
  /** 눌러 둔 공격(멈칫·쉼 동안에도 잃지 않게) */
  wants: number;
  charge: number | null;
  dash: { at: number; dir: number; hit: Set<number> } | null;
  dashReady: number;
  dashWants: number;
  safe: number;
  stones: number;
  stonesAt: number;
  body: Body | null;
  /** 진화한 몸: 닿기 64, 셋째 700 */
  grown: boolean;
}
export interface Shot {
  kind: 'stone' | 'spit';
  x: number;
  y: number;
  vx: number;
  vy: number;
  until: number;
  /** 튕길 수 있는 횟수와 이미 맞힌 것 */
  skips: number;
  hit: Set<number>;
  by: number;
}
export interface Fire {
  x: number;
  y: number;
  r: number;
  until: number;
  tick: number;
}
/** 실로 묶인 공(꼬마 거미) */
export interface Clump {
  x: number;
  y: number;
  ids: number[];
  vx: number;
  vy: number;
  rolling: number;
  until: number;
  hit: Set<number>;
}
/** 때려서 고르는 것: 힘의 돌, 버섯 */
export interface Prop {
  id: string;
  x: number;
  y: number;
  r: number;
}
export type PetId = 'pup' | 'goat' | 'hog' | 'spider' | 'imugi' | 'tiger' | 'pony';
export interface HordePet {
  id: PetId;
  x: number;
  y: number;
  face: number;
  moving: boolean;
  ready: number;
  /** 부리는 중인 재주: 시작한 때, 그 재주가 쓰는 값들 */
  run: { at: number; dir: number; x: number; y: number; n: number; ids: Set<number> } | null;
}
export type HordeEvent =
  | { type: 'swing'; n: number; x: number; y: number; dir: number; reach: number; twin: boolean }
  /** 휘두른 것에 맞은 수. launched면 날렸다 */
  | { type: 'cut'; n: number; x: number; y: number; launched: boolean; heavy: boolean }
  | { type: 'hit'; x: number; y: number; dir: number }
  | { type: 'fly'; x: number; y: number; n: number; link: boolean }
  | { type: 'cheer'; n: number }
  | { type: 'wall'; x: number; y: number; dir: number }
  | { type: 'pop'; x: number; y: number; nth: number }
  | { type: 'hurt'; x: number; y: number; by: number }
  | { type: 'tink'; x: number; y: number }
  | { type: 'dash' | 'stone' | 'dead' | 'clear' | 'echo' | 'step' | 'spit' }
  | { type: 'bolt'; from: Point; to: Point }
  | { type: 'raise'; x: number; y: number }
  | { type: 'prop'; id: string }
  | { type: 'trick'; id: PetId; what: 'go' | 'hit' | 'end'; x: number; y: number; dir: number }
  | { type: 'warn'; kind: Kind; x: number; y: number }
  | { type: 'flame'; x: number; y: number; dir: number }
  | {
      type: 'boss';
      what: 'flip' | 'slam' | 'spin' | 'butt' | 'bounce' | 'dead' | 'hit';
      x: number;
      y: number;
    };

export interface Horde {
  mobs: Mob[];
  queue: Kind[];
  /** 방에 셋 밑으로 남아 겁먹었다 */
  cowed: boolean;
  /** 이만큼 아래로 줄면 다음 것이 들어온다 */
  waves: { when: number; kinds: Kind[] }[];
  /** 지금 덤비는 번호. 넷까지 */
  turns: Set<number>;
  turnAt: number;
  shots: Shot[];
  pools: Fire[];
  clump: Clump | null;
  /** 이무기의 물길 */
  wave: { x: number; dir: number } | null;
  me: Me;
  pets: HordePet[];
  props: Prop[];
  powers: Set<Power>;
  chain: { n: number; until: number; best: number; id: number };
  /** 뒤따르는 일: 메아리, 어깨에 스친 줄, 엉성한 나의 칼 */
  later: { at: number; run: () => void }[];
  trail: { t: number; x: number; y: number; dir: number; moving: boolean }[];
  /** 북재비가 일으킬 꼬물이가 쓰러진 자리 */
  fallen: Point[];
  room: 0 | 1 | 2 | 3;
  cap: number;
  t: number;
  nextId: number;
  spawnAt: number;
  raiseAt: number;
  downed: number;
  flown: number;
  pops: { n: number; at: number };
  over: 'won' | 'lost' | null;
  /** 덤비지 않고 둘러서기만(시험·맛보기) */
  tame: boolean;
  events: HordeEvent[];
  grid: Map<number, Mob[]>;
}

export const TAU = Math.PI * 2;
/** 두 각의 차이(0~π) */
export function apart(a: number, b: number): number {
  const d = Math.abs(a - b) % TAU;
  return d > Math.PI ? TAU - d : d;
}
export const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const toward = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
export const clampX = (x: number, r: number) =>
  Math.min(ROOM.w - ROOM.wall - r, Math.max(ROOM.wall + r, x));
export const clampY = (y: number, r: number) =>
  Math.min(ROOM.h - ROOM.wall - r, Math.max(ROOM.wall + r, y));

export const startMe = (): Me => ({
  x: 280,
  y: 290,
  dir: -Math.PI / 2,
  hp: 100,
  moving: false,
  running: false,
  swing: null,
  combo: 0,
  comboUntil: 0,
  ready: 0,
  wants: -1e9,
  charge: null,
  dash: null,
  dashReady: 0,
  dashWants: -1e9,
  safe: 0,
  stones: 3,
  stonesAt: 0,
  body: null,
  grown: false,
});

export function emptyHorde(): Horde {
  return {
    mobs: [],
    queue: [],
    cowed: false,
    waves: [],
    turns: new Set(),
    turnAt: 1400,
    shots: [],
    pools: [],
    clump: null,
    wave: null,
    me: startMe(),
    pets: [],
    props: [],
    powers: new Set(),
    chain: { n: 0, until: 0, best: 0, id: 1 },
    later: [],
    trail: [],
    fallen: [],
    room: 0,
    cap: 36,
    t: 0,
    nextId: 1,
    spawnAt: 0,
    raiseAt: 0,
    downed: 0,
    flown: 0,
    pops: { n: 0, at: -1e9 },
    over: null,
    tame: false,
    events: [],
    grid: new Map(),
  };
}

export function addMob(h: Horde, kind: Kind, at: Point, rng: Rng): Mob {
  const [near, wide] = KINDS[kind].ring;
  const m: Mob = {
    id: h.nextId++,
    kind,
    x: at.x,
    y: at.y,
    dir: toward(at, h.me),
    hp: KINDS[kind].hp,
    mode: 'come',
    until: 0,
    slot: toward(h.me, at),
    far: near + rng.next() * (wide - near),
    shift: h.t + 800 * rng.next(),
    ball: null,
    fire: 0,
    fireTick: 0,
    fuse: 0,
    rest: h.t + rng.next() * 900,
    aim: { x: 0, y: 0, dir: 0 },
    moving: false,
    kx: 0,
    ky: 0,
    hitAt: -1e9,
    glow: 0,
    counted: 0,
    trod: 0,
    spun: false,
    hopAt: -1e9,
    act: null,
    last: null,
    balls: 0,
    ballAt: -1e9,
    flipped: 0,
    bounces: 0,
  };
  h.mobs.push(m);
  return m;
}

// ── 가까운 것 찾기: 80px 칸 ────────────────────────────

const CELL = 80;
const keyOf = (cx: number, cy: number) => cy * 64 + cx;
export function fillGrid(h: Horde): void {
  h.grid.clear();
  for (const m of h.mobs) {
    const key = keyOf(Math.floor(m.x / CELL) + 1, Math.floor(m.y / CELL) + 1);
    const cell = h.grid.get(key);
    if (cell) cell.push(m);
    else h.grid.set(key, [m]);
  }
}
/** 그 점에서 r 안에 몸이 닿는 것. 한 걸음 동안 움직인 만큼은 덤으로 본다 */
export function near(h: Horde, p: Point, r: number): Mob[] {
  const out: Mob[] = [];
  const wide = r + KINDS.boss.r + 14;
  const [x0, x1] = [Math.floor((p.x - wide) / CELL) + 1, Math.floor((p.x + wide) / CELL) + 1];
  const [y0, y1] = [Math.floor((p.y - wide) / CELL) + 1, Math.floor((p.y + wide) / CELL) + 1];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      for (const m of h.grid.get(keyOf(x, y)) ?? [])
        if (gap(m, p) <= r + KINDS[m.kind].r * (m.kind === 'boss' ? 1 : 0.5)) out.push(m);
  return out;
}

/** 땅에 서서 맞을 수 있는가 */
export const standing = (m: Mob) => m.mode !== 'flat' && m.mode !== 'down' && m.mode !== 'fly';

// ── 한 대 ────────────────────────────────────────────

export interface Launch {
  dir: (m: Mob) => number;
  speed: number;
}
export interface Blow {
  by: 'me' | 'ball' | 'pop' | 'pet' | 'fire';
  /** 앞을 막는 것(등딱지·보스)이 어디서 온 것인지 본다 */
  from?: Point;
  /** 가볍게: 앞에서는 막힌다 */
  light?: boolean;
  /** 날아온 몸이 넘겨준 것 */
  ball?: Bowl;
}

const FRONT = Math.PI / 3;
/** 앞에서 온 가벼운 것을 막나 */
function guards(h: Horde, m: Mob, o: Blow): boolean {
  if (!o.light || !o.from || m.mode === 'spin' || m.mode === 'stun' || m.mode === 'herd')
    return false;
  if (m.kind === 'boss') {
    if (m.flipped > h.t || (m.act === 'butt' && m.mode === 'act')) return false;
  } else if (m.kind !== 'shell') return false;
  // 셋 밑으로 남으면 겁먹어 못 막는다: 끝에 등딱지만 쫓아다니며 '팅'거리지 않게
  else if (h.cowed) return false;
  return apart(toward(m, o.from), m.dir) <= FRONT;
}

/** 때린다. 맞은 수를 돌려준다. launch가 있으면 날린다 */
export function smite(
  h: Horde,
  ids: readonly number[],
  blows: number,
  launch: Launch | null,
  o: Blow = { by: 'me' },
): number {
  let n = 0;
  for (const id of ids) {
    const m = h.mobs.find((q) => q.id === id);
    if (!m || m.mode === 'flat' || (m.mode === 'down' && !launch)) continue;
    if (guards(h, m, o)) {
      h.events.push({ type: 'tink', x: m.x, y: m.y });
      continue;
    }
    n++;
    m.hitAt = h.t;
    if (m.kind === 'boss') {
      hitBoss(h, m, blows, o);
      continue;
    }
    if (m.mode !== 'down') m.hp -= blows;
    h.turns.delete(m.id);
    if (o.by !== 'ball' || !launch)
      h.events.push({ type: 'hit', x: m.x, y: m.y, dir: o.from ? toward(o.from, m) : m.dir });
    if (m.kind === 'pop' && m.fuse === 0) m.fuse = h.t + (o.by === 'pop' ? POP.again : POP.fuse);
    if (launch) fling(h, m, launch.dir(m), launch.speed, o.ball);
    else if (m.mode === 'fly' || m.mode === 'tied') continue;
    else if (m.kind === 'pop') m.mode = 'fuse';
    else if (m.hp <= 0) fell(h, m, 'down', DOWN_MS);
    else {
      m.mode = 'stun';
      m.until = h.t + 260;
    }
  }
  return n;
}

/** 날린다. 이어진 수는 여기서만 는다 */
export function fling(h: Horde, m: Mob, dir: number, speed: number, passed?: Bowl): void {
  const link = passed !== undefined;
  m.ball = passed ?? ballOf(dir, speed * (h.powers.has('fist') ? 1.5 : 1));
  m.ball.hit.add(m.id);
  m.mode = 'fly';
  m.kx = m.ky = 0;
  const c = h.chain;
  if (h.t > c.until) Object.assign(c, { n: 0, id: c.id + 1 });
  c.until = h.t + CHAIN_MS;
  if (m.counted === c.id) return;
  m.counted = c.id;
  c.n++;
  h.flown++;
  c.best = Math.max(c.best, c.n);
  h.events.push({ type: 'fly', x: m.x, y: m.y, n: c.n, link });
  if ((CHEERS as readonly number[]).includes(c.n)) h.events.push({ type: 'cheer', n: c.n });
}

/** 벌렁 눕거나 납작해진다 */
export function fell(h: Horde, m: Mob, mode: 'down' | 'flat', ms: number): void {
  if (mode === 'flat' && m.mode !== 'flat') {
    h.downed++;
    if (m.kind === 'wrig') h.fallen.push({ x: m.x, y: m.y });
    if (h.fallen.length > 8) h.fallen.shift();
  }
  h.turns.delete(m.id);
  m.mode = mode;
  m.until = h.t + ms;
  m.ball = null;
}

function hitBoss(h: Horde, m: Mob, blows: number, o: Blow): void {
  const flipped = m.flipped > h.t;
  const raw = o.by === 'ball' ? BOSS.ball : o.by === 'pop' ? POP.boss : blows;
  m.hp -= raw * (flipped ? 2 : 1);
  h.events.push({ type: 'boss', what: 'hit', x: m.x, y: m.y });
  if (m.hp <= 0) {
    if (h.over) return;
    h.over = 'won';
    m.mode = 'down';
    m.until = h.t + 1e9;
    h.turns.clear();
    h.events.push({ type: 'boss', what: 'dead', x: m.x, y: m.y });
    return;
  }
  if (o.by !== 'ball' || flipped || h.t < m.flipped + BOSS.grace) return;
  m.balls = h.t - m.ballAt < 3000 ? m.balls + 1 : 1;
  m.ballAt = h.t;
  if (m.balls < BOSS.flips) return;
  m.balls = 0;
  m.flipped = h.t + BOSS.flipMs;
  m.mode = 'ring';
  m.act = null;
  m.until = m.flipped + 400;
  h.events.push({ type: 'boss', what: 'flip', x: m.x, y: m.y });
}

/** 내가 맞는다. 때린 놈은 0.5초 붉게 빛난다 */
export function hurtMe(h: Horde, amount: number, by: Mob | null, at: Point): void {
  const { me } = h;
  if (h.t < me.safe || me.dash || h.over) return;
  me.hp = Math.max(0, me.hp - amount);
  me.safe = h.t + SAFE_MS;
  if (by) by.glow = h.t + 500;
  h.events.push({ type: 'hurt', x: at.x, y: at.y, by: by?.id ?? -1 });
  if (me.hp > 0) return;
  h.over = 'lost';
  h.events.push({ type: 'dead' });
}
/** 내 몸의 반지름: 커지면 맞는 데도 커진다 */
export const myR = (h: Horde) => 13 * (h.me.body === 'big' ? 1.6 : 1);

export function addFire(h: Horde, p: Point, r: number, ms: number): void {
  if (h.pools.length > 60) h.pools.shift();
  h.pools.push({ x: p.x, y: p.y, r, until: h.t + ms, tick: h.t + 80 });
}
