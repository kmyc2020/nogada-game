/**
 * 대장간(M9-104, 지시서 §2.2): 넋을 꾀어 어질하게 하고, 어질한 동안 두들겨 납작하게.
 * 넋마다 어질하게 하는 법이 다르다(MAKE §2.3): 엄니는 쇠받침에 박고, 혀는 달군 쇠에 붙고, 비늘은 물길이 화덕에 끊긴다.
 * 세 번 납작해지면 집어다 쇠받침에 올린다. 나는 안 다친다. 문이 세 번 박히면 진다.
 * 그림과 소리는 모른다. 일어난 일은 `events`에 쌓인다.
 */
import type { Rng } from '../../core/rng';
import type { SoulId } from '../../core/souls';
import type { Point } from '../../world/walk';

/** 손으로 정한 목표 숫자들 */
export const FORGE = {
  left: 14,
  right: 346,
  top: 78,
  bottom: 474,
  door: { x: 180, y: 78, half: 32, most: 3 },
  anvil: { x: 180, y: 300, r: 30 },
  fire: { x: 58, y: 150, r: 28, ms: 6000, haste: 1.5 },
  tub: { x: 302, y: 150, r: 24, ms: 8000 },
  rack: { x: 306, y: 410, r: 26, tools: 5 },
} as const;
export const ME = {
  r: 13,
  walk: 150,
  run: 1.4,
  tap: 280,
  reach: 40,
  heavyMs: 500,
  heavyReach: 50,
  heavy: 3,
  shove: 60,
  starMs: 500,
  dash: { speed: 520, ms: 210, rest: 450 },
  carry: 0.7,
  sway: { every: 400, by: 26 },
} as const;
export const GHOST = {
  r: 19,
  walk: 110,
  charge: 380,
  gate: 420,
  tell: { charge: 700, tip: 500, door: 900 },
  rest: 700,
  dizzy: 2400,
  /** 두 번 진 뒤 */
  dizzyEasy: 3200,
  stuck: 1000,
  stuckDents: 2,
  perFlat: 6,
  sidle: 1200,
  /** 쇠받침이 줄에서 이만큼 안이면 가로막은 것 */
  shade: 34,
  hail: 1500,
  throwAt: 260,
} as const;
/** 혀: 뻗는 빠르기, 다시 말리는 빠르기, 끝의 크기, 쇠에 붙어 딸려 가는 빠르기 */
export const LASH = { out: 620, back: 900, r: 8, zip: 640 } as const;
/** 물길: 뻗는 빠르기, 굵기, 남아 있는 시간 */
export const POUR = { out: 560, r: 13, ms: 2600 } as const;
/** 납작 한 단계마다의 높이 */
export const TALL = [1, 0.7, 0.45, 0.15] as const;

export type Does =
  | 'roam'
  | 'sidle'
  | 'aim'
  | 'charge'
  | 'lash'
  | 'zip'
  | 'pour'
  | 'rest'
  | 'tipWalk'
  | 'tipAim'
  | 'tipGo'
  | 'bite'
  | 'doorWalk'
  | 'doorAim'
  | 'doorGo'
  | 'stuck'
  | 'what'
  | 'dizzy'
  | 'flap'
  | 'held';
export type Thing = 'tub' | 'rack';
export interface Tool extends Point {
  id: number;
  vx: number;
  vy: number;
  /** 내가 걷어찬 것만 넋에 맞는다 */
  kicked: boolean;
  /** 넋이 던진 것: 나를 맞힌다 */
  foul: boolean;
  spin: number;
}
export type ForgeEvent = Point &
  (
    | { type: 'hail' | 'snort' | 'clang' | 'bonk' | 'stuck' | 'what' | 'fire' | 'pan' | 'lift' }
    | { type: 'lash' | 'burnt' | 'pour' | 'steam' | 'slip' }
    | { type: 'won' | 'lost' | 'swing' | 'roll' | 'kick' | 'hurt' | 'huff' | 'spit' | 'thump' }
    | { type: 'tell'; what: 'charge' | 'tip' | 'door' }
    | { type: 'dent'; n: number; heavy: boolean; ping: boolean }
    | { type: 'flat'; level: number }
    | { type: 'door'; n: number }
    | { type: 'tip'; id: Thing }
  );
export interface ForgeInput {
  x: number;
  y: number;
  run: boolean;
  attack: boolean;
  held: boolean;
  dash: boolean;
  pick: boolean;
}
/** 뻗은 혀. 무엇을 노렸나에 따라 닿은 뒤가 다르다 */
export interface Lash extends Point {
  dir: number;
  stage: 'out' | 'stuck' | 'back';
  aim: 'me' | 'thing' | 'door' | 'tool';
}
export interface Pour {
  from: Point;
  to: Point;
  dir: number;
  /** 화덕에 닿아 김이 되었나 */
  steam: boolean;
  /** 다 뻗었나 */
  full: boolean;
  until: number;
}
export interface Smithy {
  kind: SoulId;
  lash: Lash | null;
  pour: Pour | null;
  t: number;
  losses: number;
  me: Point & {
    dir: number;
    vx: number;
    vy: number;
    moving: boolean;
    running: boolean;
    charge: number | null;
    swing: { at: number; heavy: boolean; dir: number } | null;
    ready: number;
    wants: number;
    dash: { at: number; dir: number } | null;
    dashReady: number;
    star: number;
    push: { dir: number; left: number } | null;
    hold: boolean;
  };
  soul: Point & {
    dir: number;
    does: Does;
    at: number;
    /** 이 일이 끝나는 때 */
    until: number;
    flat: number;
    dents: number;
    burning: number;
    goal: Point | null;
    thing: Thing | null;
    /** 이번에 문에 끼어 맞은 수 */
    took: number;
    /** 이어서 돌아간 수 */
    dodged: number;
    flinch: number;
  };
  turn: number;
  hailed: boolean;
  cracks: number;
  tipped: Set<Thing>;
  wet: number;
  tools: Tool[];
  over: 'won' | 'lost' | null;
  overAt: number;
  events: ForgeEvent[];
}

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 점에서 두 점을 이은 줄까지 */
export function offLine(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const k = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(a.x + dx * k - p.x, a.y + dy * k - p.y);
}
/** 넋을 꾀어 갈 자리: 비늘만 화덕이다 */
export const lureOf = (kind: SoulId) => (kind === 'scale' ? FORGE.fire : FORGE.anvil);
export const isShaded = (from: Point, to: Point) => offLine(FORGE.anvil, from, to) < GHOST.shade;
/** 하는 일의 차례 */
const ORDER = ['charge', 'tip', 'charge', 'door'] as const;

export function startSmithy(losses = 0, kind: SoulId = 'tusk'): Smithy {
  return {
    kind,
    lash: null,
    pour: null,
    t: 0,
    losses,
    me: {
      x: 180,
      y: 392,
      dir: -Math.PI / 2,
      vx: 0,
      vy: 0,
      moving: false,
      running: false,
      charge: null,
      swing: null,
      ready: 0,
      wants: -1e9,
      dash: null,
      dashReady: 0,
      star: 0,
      push: null,
      hold: false,
    },
    soul: {
      x: 130,
      y: 210,
      dir: 0,
      does: 'roam',
      at: 0,
      until: 1700,
      flat: losses > 0 ? 1 : 0,
      dents: 0,
      burning: 0,
      goal: { x: 250, y: 220 },
      thing: null,
      took: 0,
      dodged: 0,
      flinch: -1e9,
    },
    turn: 0,
    hailed: false,
    cracks: 0,
    tipped: new Set(),
    wet: 0,
    tools: [],
    over: null,
    overAt: 0,
    events: [],
  };
}

const solids = (s: Smithy) => [
  FORGE.anvil,
  FORGE.fire,
  ...(s.tipped.has('tub') ? [] : [FORGE.tub]),
  ...(s.tipped.has('rack') ? [] : [FORGE.rack]),
];
/** 물건과 벽 밖으로 밀어낸다 */
function keep(s: Smithy, p: Point, r: number): void {
  for (const o of solids(s)) {
    const d = gap(p, o);
    const least = o.r + r;
    if (d >= least) continue;
    const a = d > 0.01 ? toward(o, p) : -Math.PI / 2;
    p.x = o.x + Math.cos(a) * least;
    p.y = o.y + Math.sin(a) * least;
  }
  p.x = clamp(p.x, FORGE.left + r, FORGE.right - r);
  p.y = clamp(p.y, FORGE.top + r, FORGE.bottom - r);
}

// ── 나 ─────────────────────────────────────────────

const inReach = (s: Smithy, heavy: boolean) =>
  gap(s.me, s.soul) <= (heavy ? ME.heavyReach : ME.reach) + GHOST.r;

function hammer(s: Smithy, heavy: boolean): void {
  const { me, soul } = s;
  const near = inReach(s, heavy);
  if (near) me.dir = toward(me, soul);
  me.swing = { at: s.t, heavy, dir: me.dir };
  me.ready = s.t + (heavy ? ME.tap * 1.3 : ME.tap);
  s.events.push({ type: 'swing', x: me.x, y: me.y });
  if (!near) return;
  if (soul.does === 'doorAim' || soul.does === 'doorWalk') {
    go(s, 'what', 700);
    s.events.push({ type: 'what', x: soul.x, y: soul.y });
    return;
  }
  dent(s, heavy ? ME.heavy : 1, heavy, false);
}
/** 두들긴 만큼 납작해진다. 어질하지 않으면 통 튈 뿐이다 */
function dent(s: Smithy, n: number, heavy: boolean, ping: boolean): void {
  const { soul } = s;
  const at = { x: soul.x, y: soul.y };
  if (soul.does === 'flap' || soul.does === 'held') return;
  const soft = soul.does === 'dizzy' || soul.does === 'stuck' || ping;
  const room = soul.does === 'stuck' ? GHOST.stuckDents - soul.took : 99;
  const put = soft ? Math.min(n, room) : 0;
  soul.flinch = s.t;
  if (put <= 0) {
    s.events.push({ type: 'bonk', ...at });
    return;
  }
  soul.took += put;
  soul.dents += put;
  s.events.push({ type: 'dent', n: soul.dents, heavy, ping, ...at });
  while (soul.dents >= GHOST.perFlat && soul.flat < 3) {
    soul.dents -= GHOST.perFlat;
    soul.flat++;
    s.events.push({ type: 'flat', level: soul.flat, ...at });
  }
  if (soul.flat >= 3) {
    go(s, 'flap', 1e9);
    s.events.push({ type: 'pan', ...at });
  }
}

function hurt(s: Smithy, dir: number, by = ME.shove as number): void {
  const { me } = s;
  me.star = s.t + ME.starMs;
  me.push = { dir, left: by };
  me.charge = null;
  me.dash = null;
  s.events.push({ type: 'hurt', x: me.x, y: me.y });
}

function stepMe(s: Smithy, input: ForgeInput, rng: Rng, dt: number): void {
  const { me, soul } = s;
  const sec = dt / 1000;
  const len = Math.hypot(input.x, input.y);
  me.moving = false;
  if (me.push) {
    const v = Math.min(me.push.left, 420 * sec);
    me.x += Math.cos(me.push.dir) * v;
    me.y += Math.sin(me.push.dir) * v;
    me.push.left -= v;
    if (me.push.left <= 0) me.push = null;
  }
  if (input.attack) me.wants = s.t;
  if (s.t < me.star) {
    keep(s, me, ME.r);
    return;
  }
  if (input.dash && !me.dash && s.t >= me.dashReady && !me.hold) {
    const dir = len > 0.2 ? Math.atan2(input.y, input.x) : me.dir;
    me.dash = { at: s.t, dir };
    me.dashReady = s.t + ME.dash.ms + ME.dash.rest;
    s.events.push({ type: 'roll', x: me.x, y: me.y });
  }
  if (me.dash) {
    me.x += Math.cos(me.dash.dir) * ME.dash.speed * sec;
    me.y += Math.sin(me.dash.dir) * ME.dash.speed * sec;
    if (s.t - me.dash.at >= ME.dash.ms) me.dash = null;
  } else {
    const on = len > 0.2;
    const v = ME.walk * (input.run && !me.hold ? ME.run : 1) * (me.hold ? ME.carry : 1);
    const k = Math.min(1, len) / (len || 1);
    const [wx, wy] = on ? [input.x * k * v, input.y * k * v] : [0, 0];
    // 물이 쏟아졌으면 0.6초쯤 미끄러진다
    const grip = s.t < s.wet ? 1 - Math.exp(-dt / 200) : 1;
    me.vx += (wx - me.vx) * grip;
    me.vy += (wy - me.vy) * grip;
    me.x += me.vx * sec;
    me.y += me.vy * sec;
    me.moving = on;
    me.running = on && input.run && !me.hold;
    if (on && !(me.swing && s.t - me.swing.at < 200)) me.dir = Math.atan2(input.y, input.x);
  }
  if (me.hold) {
    // 파닥거려 옆으로 휘청인다
    const { every, by } = ME.sway;
    if (Math.floor(s.t / every) !== Math.floor((s.t - dt) / every)) {
      const side = me.dir + (rng.chance(0.5) ? 1 : -1) * (Math.PI / 2);
      me.push = { dir: side, left: by };
    }
    keep(s, me, ME.r);
    soul.x = me.x;
    soul.y = me.y - 26;
    if (gap(me, FORGE.anvil) < FORGE.anvil.r + 50) {
      s.over = 'won';
      s.overAt = s.t;
      s.events.push({ type: 'won', x: FORGE.anvil.x, y: FORGE.anvil.y });
    }
    return;
  }
  keep(s, me, ME.r);
  if (soul.does === 'flap' && gap(me, soul) < 40 + ME.r && (input.pick || input.attack)) {
    me.hold = true;
    me.charge = null;
    go(s, 'held', 1e9);
    s.events.push({ type: 'lift', x: me.x, y: me.y });
    return;
  }
  if (!me.dash && s.t - me.wants < 200 && s.t >= me.ready) {
    me.wants = -1e9;
    hammer(s, false);
    me.charge = s.t;
  }
  if (!input.held && me.charge !== null) {
    if (s.t - me.charge >= ME.heavyMs && !me.dash) hammer(s, true);
    me.charge = null;
  }
}

// ── 넋 ─────────────────────────────────────────────

function go(s: Smithy, does: Does, ms: number): void {
  s.soul.does = does;
  s.soul.at = s.t;
  s.soul.until = s.t + ms;
  if (does === 'stuck' || does === 'dizzy') s.soul.took = 0;
  if (does === 'flap' || does === 'what') curl(s);
}
const pace = (s: Smithy) => (s.t < s.soul.burning ? FORGE.fire.haste : 1);

/** 다음에 할 일을 고른다 */
function next(s: Smithy): void {
  const { soul } = s;
  const what = ORDER[s.turn % ORDER.length]!;
  if (what === 'charge') {
    if (!s.hailed) {
      s.hailed = true;
      s.events.push({ type: 'hail', ...FORGE.door });
      return go(s, 'roam', GHOST.hail);
    }
    if (isShaded(soul, s.me) && soul.dodged < 2) {
      if (soul.dodged === 0) s.events.push({ type: 'snort', x: soul.x, y: soul.y });
      soul.dodged++;
      return go(s, 'sidle', GHOST.sidle);
    }
    s.turn++;
    // 끝까지 쇠받침 뒤에 숨으면 다른 짓을 하러 간다
    if (isShaded(soul, s.me)) return next(s);
    soul.dodged = 0;
    s.events.push({ type: 'tell', what: 'charge', x: soul.x, y: soul.y });
    return go(s, 'aim', GHOST.tell.charge);
  }
  soul.dodged = 0;
  s.turn++;
  if (what === 'tip') {
    const left = (['tub', 'rack'] as const).filter((id) => !s.tipped.has(id));
    // 혀는 집어 던질 연장부터 쏟는다
    const id =
      s.kind === 'tongue'
        ? left.at(-1)
        : left.sort((a, b) => gap(soul, FORGE[a]) - gap(soul, FORGE[b]))[0];
    if (id) {
      soul.thing = id;
      // 쇠받침이 막지 않는 자리에서 들이받는다
      const o = FORGE[id];
      soul.goal = { x: 180 + (o.x - 180) * 0.35, y: o.y + (o.y < 300 ? 40 : -10) };
      return go(s, 'tipWalk', 1600);
    }
    if (s.tools.some((t) => !t.foul)) return go(s, 'bite', 2600);
    return next(s);
  }
  soul.goal = { x: soul.x < 180 ? 118 : 242, y: 206 };
  s.events.push({ type: 'huff', x: soul.x, y: soul.y });
  go(s, 'doorWalk', 2600);
}

/** 걸어서 다가간다. 닿으면 참 */
function walk(s: Smithy, to: Point, dt: number, k = 1): boolean {
  const { soul } = s;
  const d = gap(soul, to);
  if (d < 6) return true;
  soul.dir = toward(soul, to);
  const v = Math.min(d, (GHOST.walk * k * pace(s) * dt) / 1000);
  soul.x += Math.cos(soul.dir) * v;
  soul.y += Math.sin(soul.dir) * v;
  keep(s, soul, GHOST.r);
  return false;
}

type Bump = 'anvil' | 'fire' | 'door' | 'wall' | Thing | null;
/** 그쪽으로 가는 둥근 것이 무엇에 닿았나. 벽을 넘었으면 벽에 붙인다 */
function touch(s: Smithy, p: Point, dir: number, r: number): Bump {
  for (const id of ['anvil', 'fire', 'tub', 'rack'] as const) {
    if ((id === 'tub' || id === 'rack') && s.tipped.has(id)) continue;
    const o = FORGE[id];
    // 스쳐 멀어지는 것은 부딪힌 것이 아니다
    if (gap(p, o) < o.r + r && Math.cos(toward(p, o) - dir) > 0.1) return id;
  }
  const { door } = FORGE;
  if (p.y <= FORGE.top + r && Math.sin(dir) < 0) {
    p.y = FORGE.top + r;
    return Math.abs(p.x - door.x) < door.half + 6 ? 'door' : 'wall';
  }
  if (
    (p.x <= FORGE.left + r && Math.cos(dir) < 0) ||
    (p.x >= FORGE.right - r && Math.cos(dir) > 0) ||
    (p.y >= FORGE.bottom - r && Math.sin(dir) > 0)
  )
    return 'wall';
  return null;
}
/** 곧게 나아간다. 무엇에 닿았나. each는 한 걸음마다 먼저 보는 것 */
function shoot<T>(
  s: Smithy,
  p: Point,
  dir: number,
  v: number,
  r: number,
  each: () => T | null = () => null,
): Bump | T {
  const n = Math.max(1, Math.ceil(v / 5));
  for (let i = 0; i < n; i++) {
    p.x += (Math.cos(dir) * v) / n;
    p.y += (Math.sin(dir) * v) / n;
    const hit = each() ?? touch(s, p, dir, r);
    if (hit) return hit;
  }
  return null;
}
/** 곧게 들이받는다 */
const rush = (s: Smithy, speed: number, dt: number): Bump =>
  shoot<never>(s, s.soul, s.soul.dir, (speed * pace(s) * dt) / 1000, GHOST.r);

/** 혀를 뻗는다 */
function lick(s: Smithy, aim: Lash['aim']): void {
  const { soul } = s;
  s.lash = { x: soul.x, y: soul.y, dir: soul.dir, stage: 'out', aim };
  s.events.push({ type: 'lash', x: soul.x, y: soul.y });
  go(s, 'lash', 1500);
}
const curl = (s: Smithy) => {
  if (s.lash) s.lash.stage = 'back';
};
/** 혀끝이 나아간다. 나·연장·물건·문·쇠받침 가운데 먼저 닿은 것 */
function stepLash(s: Smithy, rng: Rng, dt: number): void {
  const { me, soul } = s;
  const l = s.lash!;
  const v = (LASH.out * pace(s) * dt) / 1000;
  const hit = shoot<'me' | Tool>(s, l, l.dir, v, LASH.r, () => {
    if (!me.dash && s.t >= me.star && gap(me, l) < ME.r + LASH.r - 5) return 'me';
    return (l.aim === 'tool' && s.tools.find((t) => !t.foul && gap(t, l) < LASH.r + 8)) || null;
  });
  if (hit === null) {
    if (s.t < soul.until) return;
    curl(s);
    return go(s, 'rest', GHOST.rest);
  }
  if (hit === 'me') {
    // 혀에 붙어 끌려가다 떨어진다
    curl(s);
    hurt(s, l.dir + Math.PI);
    return go(s, 'rest', GHOST.rest);
  }
  if (typeof hit === 'object') {
    curl(s);
    return hurl(s, hit);
  }
  if (hit === 'anvil') {
    l.stage = 'stuck';
    s.events.push({ type: 'burnt', x: l.x, y: l.y });
    return go(s, 'zip', 900);
  }
  if (hit === 'door') {
    l.stage = 'stuck';
    land(s, hit, rng);
    return;
  }
  curl(s);
  land(s, hit, rng);
}

/** 물길을 뻗는다. 넋은 다 뻗은 뒤에 그 위로 미끄러진다 */
function spill(s: Smithy): void {
  const { soul } = s;
  const from = { x: soul.x, y: soul.y };
  s.pour = { from, to: { ...from }, dir: soul.dir, steam: false, full: false, until: 1e9 };
  s.events.push({ type: 'pour', ...from });
  go(s, 'pour', 1500);
}
function stepPour(s: Smithy, dt: number): void {
  const w = s.pour!;
  const hit = shoot<never>(s, w.to, w.dir, (POUR.out * dt) / 1000, POUR.r);
  if (!hit && s.t < s.soul.until) return;
  w.full = true;
  w.until = s.t + POUR.ms;
  if (hit === 'fire') {
    w.steam = true;
    s.events.push({ type: 'steam', ...w.to });
  }
  go(s, 'charge', 1600);
}

/** 연장을 나에게 던진다 */
function hurl(s: Smithy, t: Tool): void {
  const { me, soul } = s;
  const a = toward(t, me);
  const [vx, vy] = [Math.cos(a) * GHOST.throwAt, Math.sin(a) * GHOST.throwAt];
  Object.assign(t, { foul: true, vx, vy });
  soul.dir = toward(soul, me);
  s.events.push({ type: 'spit', x: soul.x, y: soul.y });
  go(s, 'rest', GHOST.rest);
}
function tip(s: Smithy, id: Thing, rng: Rng): void {
  const o = FORGE[id];
  s.tipped.add(id);
  s.events.push({ type: 'tip', id, x: o.x, y: o.y });
  if (id === 'tub') {
    s.wet = s.t + FORGE.tub.ms;
    return;
  }
  for (let i = 0; i < FORGE.rack.tools; i++) {
    const a = Math.PI + (i - 2) * 0.42;
    const v = rng.range(150, 260);
    s.tools.push({
      id: i,
      x: o.x,
      y: o.y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      foul: false,
      kicked: false,
      spin: i * 1.3,
    });
  }
}
function land(s: Smithy, hit: Bump, rng: Rng): void {
  const { soul } = s;
  const at = { x: soul.x, y: soul.y };
  // 비늘은 쇠받침에 안 박힌다. 휘감고 미끄러질 뿐이다
  if (hit === 'anvil' && s.kind === 'scale') {
    s.events.push({ type: 'slip', ...at });
    return go(s, 'rest', GHOST.rest);
  }
  if (hit === (s.kind === 'scale' ? 'fire' : 'anvil')) {
    const long = s.losses >= 2 ? GHOST.dizzyEasy : GHOST.dizzy;
    go(s, 'dizzy', long * (s.t < soul.burning ? 2 : 1));
    s.events.push({ type: 'clang', ...at });
    // 벌렁 튕겨 나온다
    soul.x -= Math.cos(soul.dir) * 10;
    soul.y -= Math.sin(soul.dir) * 10;
    return;
  }
  if (hit === 'door') {
    s.cracks++;
    s.events.push({ type: 'door', n: s.cracks, ...FORGE.door });
    if (s.cracks >= FORGE.door.most) {
      s.over = 'lost';
      s.overAt = s.t;
      s.events.push({ type: 'lost', ...FORGE.door });
      return;
    }
    go(s, 'stuck', GHOST.stuck);
    s.events.push({ type: 'stuck', ...at });
    return;
  }
  if (hit === 'fire') {
    soul.burning = s.t + FORGE.fire.ms;
    s.events.push({ type: 'fire', ...at });
  } else if (hit === 'tub' || hit === 'rack') tip(s, hit, rng);
  else s.events.push({ type: 'thump', ...at });
  go(s, 'rest', GHOST.rest);
}

function stepSoul(s: Smithy, rng: Rng, dt: number): void {
  const { me, soul } = s;
  const due = s.t >= soul.until;
  switch (soul.does) {
    case 'roam':
      // 첫 덤비기 전에는 한 바퀴 돌 뿐이다
      if (soul.goal && walk(s, soul.goal, dt)) soul.goal = null;
      if (s.hailed) soul.dir = toward(soul, me);
      if (due) {
        if (!s.hailed) return next(s);
        soul.goal = null;
        next(s);
      }
      break;
    case 'sidle': {
      // 쇠받침을 끼고 트인 쪽으로 돈다
      const { anvil } = FORGE;
      const a = toward(anvil, soul);
      const b = toward(anvil, me);
      const side = Math.sin(b - a) >= 0 ? 1 : -1;
      const far = clamp(gap(anvil, soul), 90, 120);
      walk(
        s,
        {
          x: clamp(anvil.x + Math.cos(a + side * 0.5) * far, 40, 320),
          y: clamp(anvil.y + Math.sin(a + side * 0.5) * far, 110, 450),
        },
        dt,
        1.5,
      );
      // 스치지도 않을 만큼 트이거나, 내가 쇠받침 앞으로 나와야 덤빈다
      const open =
        offLine(anvil, soul, me) > anvil.r + GHOST.r + 4 || gap(soul, me) < gap(soul, anvil);
      if ((open && !isShaded(soul, me)) || due) next(s);
      break;
    }
    case 'aim': {
      soul.dir = toward(soul, me);
      // 코앞이면 뒷걸음쳐서 피할 틈을 준다
      if (gap(soul, me) < 130) {
        soul.x -= (Math.cos(soul.dir) * 90 * dt) / 1000;
        soul.y -= (Math.sin(soul.dir) * 90 * dt) / 1000;
        keep(s, soul, GHOST.r);
      }
      if (!due) break;
      if (s.kind === 'tongue') lick(s, 'me');
      else if (s.kind === 'scale') spill(s);
      else go(s, 'charge', 1600);
      break;
    }
    case 'lash':
      stepLash(s, rng, dt);
      break;
    case 'zip': {
      // 쇠에 붙은 혀에 제 몸이 딸려 간다
      soul.dir = toward(soul, FORGE.anvil);
      const hit = rush(s, LASH.zip, dt);
      if (!hit && !due) break;
      curl(s);
      land(s, 'anvil', rng);
      break;
    }
    case 'pour':
      stepPour(s, dt);
      break;
    case 'charge': {
      const hit = rush(s, GHOST.charge, dt);
      if (!me.dash && s.t >= me.star && gap(me, soul) < GHOST.r + ME.r - 7) {
        const side = Math.sin(toward(soul, me) - soul.dir) >= 0 ? 1 : -1;
        hurt(s, soul.dir + side * 0.9);
        return go(s, 'rest', GHOST.rest);
      }
      if (hit) land(s, hit, rng);
      else if (due) go(s, 'rest', GHOST.rest);
      break;
    }
    case 'rest':
    case 'what':
      if (soul.does === 'what') soul.dir = toward(soul, me);
      if (due) {
        // 문을 보다 들켰으면 다음은 덤빔이다
        if (soul.does === 'what') s.turn = 0;
        next(s);
      }
      break;
    case 'tipWalk':
      if (walk(s, soul.goal!, dt, 1.3) || due) {
        s.events.push({ type: 'tell', what: 'tip', x: soul.x, y: soul.y });
        go(s, 'tipAim', GHOST.tell.tip);
      }
      break;
    case 'tipAim':
      soul.dir = toward(soul, FORGE[soul.thing!]);
      if (due) {
        if (s.kind === 'tongue') lick(s, 'thing');
        else go(s, 'tipGo', 900);
      }
      break;
    case 'tipGo': {
      const hit = rush(s, GHOST.charge, dt);
      if (hit || due) land(s, hit, rng);
      break;
    }
    case 'bite': {
      const t = s.tools.filter((x) => !x.foul).sort((a, b) => gap(a, soul) - gap(b, soul))[0];
      if (!t || due) return go(s, 'rest', 300);
      if (s.kind === 'tongue') {
        soul.dir = toward(soul, t);
        if (s.t - soul.at > GHOST.tell.tip) lick(s, 'tool');
        break;
      }
      if (!walk(s, t, dt, 1.4) && gap(soul, t) > 16) break;
      hurl(s, t);
      break;
    }
    case 'doorWalk':
      if (walk(s, soul.goal!, dt, 1.2) || due) {
        s.events.push({ type: 'tell', what: 'door', x: soul.x, y: soul.y });
        go(s, 'doorAim', GHOST.tell.door);
      }
      break;
    case 'doorAim':
      soul.dir = toward(soul, FORGE.door);
      if (due) {
        if (s.kind === 'tongue') lick(s, 'door');
        else go(s, 'doorGo', 1200);
      }
      break;
    case 'doorGo': {
      const hit = rush(s, GHOST.gate, dt);
      if (hit || due) land(s, hit, rng);
      break;
    }
    case 'stuck':
    case 'dizzy':
      if (due) {
        curl(s);
        go(s, 'rest', 350);
      }
      break;
    default:
  }
}

function stepTools(s: Smithy, dt: number): void {
  const { me, soul } = s;
  const drag = Math.exp(-dt / 420);
  s.tools = s.tools.filter((t) => {
    t.x += (t.vx * dt) / 1000;
    t.y += (t.vy * dt) / 1000;
    const v = Math.hypot(t.vx, t.vy);
    t.spin += (v * dt) / 9000;
    if (!t.foul) {
      t.vx *= drag;
      t.vy *= drag;
    }
    const wall =
      t.x < FORGE.left + 8 ||
      t.x > FORGE.right - 8 ||
      t.y < FORGE.top + 8 ||
      t.y > FORGE.bottom - 8;
    if (wall && t.foul) return false;
    t.x = clamp(t.x, FORGE.left + 8, FORGE.right - 8);
    t.y = clamp(t.y, FORGE.top + 8, FORGE.bottom - 8);
    if (t.foul) {
      if (me.dash || gap(t, me) > ME.r + 8) return true;
      hurt(s, Math.atan2(t.vy, t.vx), 30);
      return false;
    }
    if (
      t.kicked &&
      v > 150 &&
      soul.does !== 'flap' &&
      soul.does !== 'held' &&
      gap(t, soul) < GHOST.r + 9
    ) {
      dent(s, 1, false, true);
      return false;
    }
    // 걸어가 닿으면 걷어찬다
    if (v < 150 && (me.moving || me.dash) && gap(t, me) < ME.r + 9) {
      // 넋이 얼추 그쪽이면 그리로 간다
      const mine = me.dash?.dir ?? me.dir;
      const his = toward(me, soul);
      const dir = Math.cos(his - mine) > 0.8 ? his : mine;
      t.kicked = true;
      t.vx = Math.cos(dir) * 380;
      t.vy = Math.sin(dir) * 380;
      s.events.push({ type: 'kick', x: t.x, y: t.y });
    }
    return true;
  });
}

export function stepSmithy(s: Smithy, input: ForgeInput, rng: Rng, dt: number): void {
  s.t += dt;
  if (s.over) return;
  stepMe(s, input, rng, dt);
  if (s.over) return;
  stepSoul(s, rng, dt);
  if (s.lash?.stage === 'back') {
    const l = s.lash;
    const v = (LASH.back * dt) / 1000;
    if (gap(l, s.soul) <= v + 6) s.lash = null;
    else {
      const a = toward(l, s.soul);
      l.x += Math.cos(a) * v;
      l.y += Math.sin(a) * v;
    }
  }
  if (s.pour && s.t > s.pour.until) s.pour = null;
  stepTools(s, dt);
}

// ── 밀어 넣기 ───────────────────────────────────────

/** 쇠 속의 넋이 불룩거리는 자리: 등·날·끝 */
export const SPOTS = [
  { x: 180, y: 262 },
  { x: 180, y: 338 },
  { x: 296, y: 300 },
] as const;
export const KNEAD = { r: 26, near: 56, need: 3, stay: [900, 1400], move: 300 } as const;
export interface Knead {
  t: number;
  spot: number;
  from: number;
  /** 이 자리에 온 때 */
  at: number;
  until: number;
  done: number;
  /** 마지막으로 쑥 들어간 때와 자리 */
  pushed: { at: number; spot: number } | null;
}
export function startKnead(rng: Rng): Knead {
  return {
    t: 0,
    spot: 0,
    from: 1,
    at: 0,
    until: rng.range(1500, 1900),
    done: 0,
    pushed: null,
  };
}
const hop = (k: Knead, rng: Rng) => {
  k.from = k.spot;
  k.spot = (k.spot + (rng.chance(0.5) ? 1 : 2)) % 3;
  k.at = k.t;
  k.until = k.t + KNEAD.move + rng.range(...(KNEAD.stay as unknown as [number, number]));
};
export function stepKnead(k: Knead, rng: Rng, dt: number): void {
  k.t += dt;
  if (k.done < KNEAD.need && k.t >= k.until) hop(k, rng);
}
/** 불룩한 자리를 눌렀나. 맞으면 쑥 들어가고 딴 데로 옮긴다 */
export function push(k: Knead, spot: number, rng: Rng): boolean {
  if (k.done >= KNEAD.need || spot !== k.spot || k.t - k.at < KNEAD.move * 0.5) return false;
  k.done++;
  k.pushed = { at: k.t, spot };
  hop(k, rng);
  return true;
}
