/**
 * 수레 길의 규칙(M9-84): 끌기와 기울기, 보따리, 길의 거침새, 도적 삼 형제, 지키는 펫. 그림·소리 없음.
 * 숫자는 손으로 정한 시작값이다(docs/design/jobs/cart.md §2). 거리는 px, 때는 ms, 기울기는 도.
 */
import { slide, type Point } from '../../world/walk';
import type { FieldWalk } from '../field/map';
import { launch, roll, type Bowl } from '../horde/bowl';

export type Pass = 1 | 2 | 3;
export interface CartInput {
  mx: number;
  my: number;
  run: boolean;
  /** 새로 누름 / 누르고 있음 */
  attack: boolean;
  held: boolean;
  use: boolean;
  roll: boolean;
  pet: boolean;
}
export const IDLE: CartInput = {
  mx: 0,
  my: 0,
  run: false,
  attack: false,
  held: false,
  use: false,
  roll: false,
  pet: false,
};
export interface Bundle {
  id: number;
  worth: number;
  at: 'cart' | 'ground' | 'thief' | 'gone';
  x: number;
  y: number;
  /** 한 번이라도 뺏겼던 것 */
  stolen: boolean;
  /** 수레 맨 아래의 큰 물건. 쏟아지지 않는다 */
  big?: boolean;
}
export interface Thief {
  who: 'deop' | 'sal' | 'kku';
  x: number;
  y: number;
  dir: number;
  mode:
    | 'hide'
    | 'rustle'
    | 'look'
    | 'come'
    | 'grab'
    | 'haul'
    | 'windup'
    | 'dizzy'
    | 'bit'
    | 'fly'
    | 'flee'
    | 'gone';
  until: number;
  hits: number;
  carry: number[];
  body: Bowl | null;
  nap: boolean;
  /** 수레에 매달려 낑낑대는가(땅의 것이면 거짓) */
  clings: boolean;
}
export interface Guard {
  x: number;
  y: number;
  face: number;
  moving: boolean;
  post: 'cart' | 'me';
  hp: number;
  mode: 'walk' | 'bark' | 'cower' | 'chase' | 'hang' | 'vanish' | 'pounce';
  until: number;
  /** 다시 물 수 있는 때 */
  next: number;
  on: number | null;
}
export type CartEvent =
  | { type: 'stone' | 'plank' | 'creak' | 'rustle' | 'out' | 'bark' | 'cower' | 'no' | 'vanish' }
  | { type: 'spill' | 'pick' | 'lift' | 'lost' | 'dropped'; id: number; x: number; y: number }
  | { type: 'grip'; on: boolean }
  | { type: 'swing'; heavy: boolean }
  | { type: 'roll' | 'whack' | 'bonk' | 'yelp' | 'boss' | 'post' | 'sack' }
  | { type: 'grab' | 'haul' | 'hang' | 'nip'; i: number }
  | { type: 'hit'; i: number; x: number; y: number }
  | { type: 'fly'; i: number; n: number; x: number; y: number }
  | { type: 'pounce'; i: number; n: number; x: number; y: number; dir: number }
  | { type: 'after'; late: boolean };

export interface World {
  t: number;
  pass: Pass;
  me: Point & {
    dir: number;
    moving: boolean;
    holding: boolean;
    /** 손잡이를 놓은 때 */
    letGoAt: number;
    /** 끄는 빠르기와 그 쪽 */
    v: number;
    go: number;
    swing: { at: number; dir: number; heavy: boolean } | null;
    charge: number | null;
    dizzyUntil: number;
    rollUntil: number;
    rollDir: number;
  };
  axle: Point;
  /** 수레가 보는 쪽(rad) */
  dir: number;
  speed: number;
  /** 굴러간 거리(바퀴 그림) */
  rolled: number;
  tilt: number;
  /** 기울기의 빠르기 */
  lean: number;
  spilledAt: number;
  /** 아래에서 위로 */
  stack: number[];
  bundles: Bundle[];
  lift: { id: number; from: Point; until: number } | null;
  thieves: Thief[];
  guard: Guard;
  raid: 'before' | 'on' | 'after';
  raidAt: number;
  nextGrab: number;
  /** 판 3: 돼지가 길을 따라간 거리, 두목 앞에서 선다 */
  rail: number;
  halt: boolean;
  loot: { x: number; y: number; at: number }[];
  tally: { spilled: number; regained: number; lost: number; bonus: number };
  events: CartEvent[];
  done: boolean;
}

export const HITCH = 46;
export const WORTH = [50, 60, 70, 80, 90, 100, 120] as const;
export const BELL = 300;
export const SACK = 40;
export const SPILL_AT = 26;
export const CREAK_AT = 20;
export const PICK_REACH = 28;
export const GRIP_REACH = 30;
export const STONES: readonly Point[] = [
  { x: 470, y: 1330 },
  { x: 494, y: 1262 },
  { x: 468, y: 1180 },
];
export const BRIDGE = { x0: 448, x1: 512, y0: 1004, y1: 1082 } as const;
export const MUD = { x0: 430, x1: 530, y0: 905, y1: 960 } as const;
export const UPHILL = { x0: 440, x1: 520, y0: 520, y1: 640 } as const;
export const DOWNHILL = { x0: 612, x1: 664, y0: 140, y1: 380 } as const;
/** 길의 가운데 줄 */
export const ROUTE: readonly Point[] = [
  { x: 480, y: 1440 },
  { x: 480, y: 425 },
  { x: 638, y: 425 },
  { x: 638, y: 60 },
];
const GOAL_Y = 72;
const RUN_PULL = 1.6;
const RUN_FREE = 1.9;
/** 멈추고 빨라지는 데 걸리는 시간 */
const EASE_MS = 150;
const WAGON = { speed: 130, near: 160, far: 230, sway: 0.4 } as const;
const RAID_Y = 900;
const RAID_MS = 45_000;
const RUSTLE_MS = 700;
const GRAB_REACH = 26;
/** 첫 길에서는 손이 빠르다. 한 번은 털려 봐야 셋째 길이 통쾌하다 */
const GRAB_MS = { 1: 800, 2: 1200, 3: 1200 } as const;
export const GRAB_EVERY = 4000;
const FAR = 200;
const DIZZY_MS = 1600;
const WINDUP_MS = 700;
export const CLUB = 46;
const HANG_MS = 8000;
const HANG_REST = 4000;
export const CHARGE_MS = 550;
const SWING_MS = 420;
const ROLL_MS = 280;
const LIFT_MS = 400;
const VANISH_MS = 500;
const POUNCE_MS = 600;
/** 날아가기까지 맞는 수. 맏이는 덩치라 어질하지도 않는다. 세게 한 대면 누구든 날아간다 */
const TOUGH = { deop: 5, sal: 3, kku: 3 } as const;
const PACES = { deop: [110, 110], sal: [130, 165], kku: [110, 150] } as const;

export const paceOf = (layers: number) => 150 * (1 - 0.06 * layers);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (p: Point, r: { x0: number; x1: number; y0: number; y1: number }) =>
  p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 길을 따라 d만큼 간 자리 */
export function onRoute(d: number): Point {
  let left = d;
  for (let i = 1; i < ROUTE.length; i++) {
    const [a, b] = [ROUTE[i - 1]!, ROUTE[i]!];
    const len = far(a, b);
    if (left <= len)
      return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
    left -= len;
  }
  return { ...ROUTE.at(-1)! };
}
export const ROUTE_LONG = ROUTE.slice(1).reduce((sum, p, i) => sum + far(ROUTE[i]!, p), 0);
/** 둘째 굽이를 막 돈 자리 */
const BOSS_AT = ROUTE_LONG - far(ROUTE[2]!, ROUTE[3]!);

export function startWorld(pass: Pass, layers: number): World {
  const at = ROUTE[0]!;
  const bundles: Bundle[] = Array.from({ length: layers }, (_, id) => ({
    id,
    worth: WORTH[id]!,
    at: 'cart',
    x: 0,
    y: 0,
    stolen: false,
  }));
  const stack = bundles.map((b) => b.id);
  if (pass === 3)
    bundles.push({ id: 90, worth: BELL, at: 'cart', x: 0, y: 0, stolen: false, big: true });
  const thief = (who: Thief['who']): Thief => ({
    who,
    x: 0,
    y: 0,
    dir: 0,
    mode: 'hide',
    until: 0,
    hits: 0,
    carry: [],
    body: null,
    nap: false,
    clings: false,
  });
  return {
    t: 0,
    pass,
    me: {
      x: pass === 3 ? at.x + 22 : at.x,
      y: pass === 3 ? at.y + 30 : at.y,
      dir: -Math.PI / 2,
      moving: false,
      holding: pass !== 3,
      letGoAt: -1e9,
      v: 0,
      go: -Math.PI / 2,
      swing: null,
      charge: null,
      dizzyUntil: 0,
      rollUntil: 0,
      rollDir: 0,
    },
    axle: { x: at.x, y: at.y + HITCH },
    dir: -Math.PI / 2,
    speed: 0,
    rolled: 0,
    tilt: 0,
    lean: 0,
    spilledAt: -1e9,
    stack,
    bundles,
    lift: null,
    thieves: [thief('deop'), thief('sal'), thief('kku')],
    guard: {
      x: at.x - 24,
      y: at.y + HITCH + 14,
      face: 1,
      moving: false,
      post: 'cart',
      hp: 1,
      mode: 'walk',
      until: 0,
      next: 0,
      on: null,
    },
    raid: 'before',
    raidAt: 0,
    nextGrab: 0,
    rail: 0,
    halt: false,
    loot: [],
    tally: { spilled: 0, regained: 0, lost: 0, bonus: 0 },
    events: [],
    done: false,
  };
}

/** 수레를 끄는 자리(내 손, 판 3은 돼지) */
export const hauler = (w: World): Point => (w.pass === 3 ? onRoute(w.rail) : w.me);
/** 놓인 손잡이의 자리 */
export const gripOf = (w: World): Point => ({
  x: w.axle.x + Math.cos(w.dir) * HITCH,
  y: w.axle.y + Math.sin(w.dir) * HITCH,
});
const bundleOf = (w: World, id: number) => w.bundles.find((b) => b.id === id)!;
export const awake = (th: Thief) =>
  th.mode !== 'hide' &&
  th.mode !== 'rustle' &&
  th.mode !== 'fly' &&
  th.mode !== 'flee' &&
  th.mode !== 'gone';

// ── 수레 ──────────────────────────────────────────────

/** 끌기와 기울기만. 손잡이를 놓았으면 제자리에서 흔들림만 가라앉는다 */
export function push(w: World, dt: number): void {
  const s = dt / 1000;
  const { axle } = w;
  let spin = 0;
  // 기울이는 것은 끄는 쪽의 빠르기다. 직각으로 꺾는 참에는 축이 거의 제자리에서 돈다
  const haul = w.pass === 3 ? (w.halt ? 0 : WAGON.speed) : w.me.v;
  w.speed = 0;
  if (w.me.holding || w.pass === 3) {
    const h = hauler(w);
    const d = far(h, axle);
    if (d > 0.001) {
      const k = (d - HITCH) / d;
      const [dx, dy] = [(h.x - axle.x) * k, (h.y - axle.y) * k];
      axle.x += dx;
      axle.y += dy;
      const next = Math.atan2(h.y - axle.y, h.x - axle.x);
      spin = wrap(next - w.dir) / s;
      w.dir = next;
      w.speed = Math.hypot(dx, dy) / s;
      w.rolled += w.speed * s;
    }
  }
  const load = (w.stack.length / 5) ** 1.8 * (w.pass === 3 ? WAGON.sway : 1);
  w.lean += (420 * spin * (haul / 120) * load - 40 * w.tilt - 6 * w.lean) * s;
  w.tilt += w.lean * s;
}

/** 돌부리와 외나무다리. was = 이번에 가기 전의 축 */
export function rough(w: World, was: Point): void {
  const jolt = w.stack.length / 5;
  for (const stone of STONES) {
    if (far(was, stone) <= 14 || far(w.axle, stone) > 14 || w.speed <= 90) continue;
    const side = Math.sign(
      Math.cos(w.dir) * (stone.y - was.y) - Math.sin(w.dir) * (stone.x - was.x),
    );
    // 돌에 걸린 바퀴가 들려 반대쪽으로 기운다
    w.lean += (side || 1) * 110 * jolt;
    w.events.push({ type: 'stone' });
  }
  if (inside(w.axle, BRIDGE) && w.speed > 110) {
    const [a, b] = [Math.floor(was.y / 26), Math.floor(w.axle.y / 26)];
    if (a !== b) {
      w.lean += b % 2 === 0 ? 45 : -45;
      w.events.push({ type: 'plank' });
    }
  }
}

function spill(w: World, map: FieldWalk): void {
  const tipping = Math.abs(w.tilt);
  if (w.pass !== 3 && tipping > CREAK_AT && Math.floor(w.t / 250) !== Math.floor((w.t - 17) / 250))
    w.events.push({ type: 'creak' });
  if (tipping <= SPILL_AT || w.t - w.spilledAt < 500 || w.stack.length === 0) return;
  const b = bundleOf(w, w.stack.pop()!);
  const side = Math.sign(w.tilt);
  const reach = 34 + (b.id % 3) * 7;
  w.spilledAt = w.t;
  w.tilt /= 2;
  w.lean /= 2;
  w.tally.spilled += 1;
  drop(map, b, {
    x: w.axle.x + Math.sin(w.dir) * side * reach,
    y: w.axle.y - Math.cos(w.dir) * side * reach,
  });
  w.events.push({ type: 'spill', id: b.id, x: b.x, y: b.y });
}

/** 땅에 놓는다. 물이나 비탈로는 굴러가지 않는다 */
function drop(map: FieldWalk, b: Bundle, to: Point): void {
  const { width } = map.def;
  b.at = 'ground';
  b.x = Math.min(width - 24, Math.max(24, to.x));
  b.y = to.y;
  if (b.y > BRIDGE.y0 - 6 && b.y < BRIDGE.y1 + 6)
    b.x = Math.min(BRIDGE.x1 - 10, Math.max(BRIDGE.x0 + 10, b.x));
}

function backOnCart(w: World, b: Bundle): void {
  b.at = 'cart';
  w.stack.push(b.id);
  if (b.stolen) {
    b.stolen = false;
    w.tally.regained += 1;
  }
  w.events.push({ type: 'pick', id: b.id, x: b.x, y: b.y });
}

// ── 나 ────────────────────────────────────────────────

function letGo(w: World): void {
  if (!w.me.holding) return;
  w.me.holding = false;
  w.me.letGoAt = w.t;
  w.me.v = 0;
  w.events.push({ type: 'grip', on: false });
}

/** 지금 들어가기를 누르면 할 일. 보따리가 먼저 */
export function useOf(w: World): 'pick' | 'grip' | null {
  if (w.lift) return null;
  if (w.bundles.some((b) => b.at === 'ground' && far(b, w.me) <= PICK_REACH)) return 'pick';
  if (w.pass !== 3 && !w.me.holding && far(gripOf(w), w.me) <= GRIP_REACH) return 'grip';
  return null;
}

function use(w: World): void {
  const what = useOf(w);
  if (what === 'pick') {
    const near = w.bundles
      .filter((b) => b.at === 'ground')
      .sort((a, b) => far(a, w.me) - far(b, w.me))[0]!;
    w.lift = { id: near.id, from: { x: near.x, y: near.y }, until: w.t + LIFT_MS };
    w.events.push({ type: 'lift', id: near.id, x: near.x, y: near.y });
  } else if (what === 'grip') {
    const g = gripOf(w);
    Object.assign(w.me, { x: g.x, y: g.y, holding: true, v: 0, charge: null });
    w.events.push({ type: 'grip', on: true });
  }
}

function strike(w: World, map: FieldWalk, heavy: boolean): void {
  const { me } = w;
  const foes = w.thieves.map((th, i) => ({ th, i, d: far(th, me) })).filter((f) => awake(f.th));
  const near = foes.filter((f) => f.d < 64).sort((a, b) => a.d - b.d)[0];
  if (near) me.dir = Math.atan2(near.th.y - me.y, near.th.x - me.x);
  me.swing = { at: w.t, dir: me.dir, heavy };
  w.events.push({ type: 'swing', heavy });
  for (const { th, i, d } of foes) {
    const off = Math.abs(wrap(Math.atan2(th.y - me.y, th.x - me.x) - me.dir));
    if (heavy ? d <= 60 + 10 : d <= 44 + 10 && (off <= (55 * Math.PI) / 180 || d < 12))
      hit(w, map, i, heavy, Math.atan2(th.y - me.y, th.x - me.x));
  }
}

function hit(w: World, map: FieldWalk, i: number, heavy: boolean, dir: number): void {
  const th = w.thieves[i]!;
  th.hits += 1;
  unload(w, map, th);
  th.nap = false;
  w.events.push({ type: 'hit', i, x: th.x, y: th.y });
  if (heavy || th.hits >= TOUGH[th.who]) fling(w, map, i, launch(dir));
  else if (th.who !== 'deop') {
    th.mode = 'dizzy';
    th.until = w.t + DIZZY_MS;
  }
}

function fling(w: World, map: FieldWalk, i: number, body: Bowl): void {
  const th = w.thieves[i]!;
  unload(w, map, th);
  th.mode = 'fly';
  th.body = body;
  w.events.push({ type: 'fly', i, n: body.links + 1, x: th.x, y: th.y });
}

function unload(w: World, map: FieldWalk, th: Thief): void {
  for (const [n, id] of th.carry.entries()) {
    const b = bundleOf(w, id);
    drop(map, b, { x: th.x + (n % 2 ? 16 : -8) + n * 4, y: th.y + 10 });
    w.events.push({ type: 'dropped', id, x: b.x, y: b.y });
  }
  th.carry = [];
}

function moveMe(w: World, map: FieldWalk, input: CartInput, dt: number): void {
  const { me } = w;
  const s = dt / 1000;
  const mag = Math.min(1, Math.hypot(input.mx, input.my));
  const dizzy = w.t < me.dizzyUntil;
  let stick = mag > 0.15 && !dizzy;
  let go = stick ? Math.atan2(input.my, input.mx) : me.go;
  let pace: number;
  if (w.t < me.rollUntil) {
    pace = 360;
    go = me.rollDir;
    stick = true;
    me.v = pace;
  } else if (me.holding) {
    let k = input.run ? RUN_PULL : 1;
    if (inside(w.axle, MUD)) k *= 0.5;
    if (inside(w.axle, UPHILL)) k *= 0.6;
    if (inside(w.axle, DOWNHILL)) {
      const back = stick && input.my > 0.35;
      if (back || !stick) go = -Math.PI / 2;
      k = back ? 0.5 : Math.max(1.5, k);
      stick = true;
    }
    pace = paceOf(w.stack.length) * k * (inside(w.axle, DOWNHILL) ? 1 : Math.max(0.35, mag));
  } else pace = 150 * (input.run ? RUN_FREE : 1) * Math.max(0.35, mag);
  if (!stick) pace = 0;
  // 멈출 때도 빨라질 때도 0.15초. 쪽은 바로 바뀐다
  const ease = (150 * RUN_PULL * dt) / EASE_MS;
  me.v = pace > me.v ? Math.min(pace, me.v + ease) : Math.max(pace, me.v - ease);
  me.go = go;
  me.moving = me.v > 8;
  if (me.v <= 0) return;
  if (stick && w.t >= me.rollUntil) me.dir = go;
  const to = slide(map, me, Math.cos(go) * me.v * s, Math.sin(go) * me.v * s);
  // 맏이는 길을 막아선다
  const wall = w.thieves[0]!;
  if (awake(wall) && w.t >= me.rollUntil && far(to, wall) < 24 && far(to, wall) < far(me, wall))
    return;
  me.x = to.x;
  me.y = to.y;
}

// ── 삼 형제 ───────────────────────────────────────────

/** 한 걸음 다가간다. 나무와 바위는 저희 숲이라 다 피해 다니는 것으로 친다 */
function walk(p: Point & { dir: number }, to: Point, pace: number, dt: number): void {
  const d = far(p, to);
  if (d < 0.5) return;
  const k = Math.min(1, (pace * dt) / 1000 / d);
  p.dir = Math.atan2(to.y - p.y, to.x - p.x);
  p.x += (to.x - p.x) * k;
  p.y += (to.y - p.y) * k;
}

const away = (w: World) => w.pass !== 3 && !w.me.holding && far(w.me, w.axle) > FAR;

function startRaid(w: World): void {
  const { y } = w.axle;
  const at = [
    { x: 480, y: y - 130 },
    { x: 330, y: y + 20 },
    { x: 640, y: y + 20 },
  ];
  w.raid = 'on';
  w.raidAt = w.t;
  for (const [i, th] of w.thieves.entries())
    Object.assign(th, at[i], { mode: 'rustle', until: w.t + RUSTLE_MS });
  w.events.push({ type: 'rustle' });
}

function moveThief(w: World, map: FieldWalk, i: number, dt: number): void {
  const th = w.thieves[i]!;
  const { me, guard } = w;
  const [pace, haste] = PACES[th.who];
  const over = w.t >= th.until;
  switch (th.mode) {
    case 'rustle':
      if (!over) return;
      th.mode = w.pass === 3 ? 'look' : 'come';
      if (i > 0) return;
      w.events.push({ type: 'out' });
      if (w.pass === 3) {
        Object.assign(guard, { mode: 'vanish', until: w.t + VANISH_MS, on: 0 });
        w.events.push({ type: 'vanish' });
      }
      return;
    case 'dizzy':
      if (over) th.mode = 'come';
      return;
    case 'bit':
      if (over) th.mode = 'haul';
      return;
    case 'windup':
      if (!over) return;
      th.mode = 'come';
      th.until = w.t + 1300;
      w.events.push({ type: 'whack' });
      if (far(th, me) <= CLUB + 8 && w.t >= me.rollUntil) {
        letGo(w);
        const a = Math.atan2(me.y - th.y, me.x - th.x);
        for (let n = 0; n < 5; n++)
          Object.assign(me, slide(map, me, Math.cos(a) * 8, Math.sin(a) * 8));
        me.dizzyUntil = w.t + 500;
        me.charge = null;
        w.events.push({ type: 'bonk' });
      }
      return;
    case 'fly': {
      const b = th.body!;
      if (w.pass === 3) {
        // 흰 범의 한 방: 멎지 않고 숲 밖까지
        th.x += (b.vx * dt) / 1000;
        th.y += (b.vy * dt) / 1000;
        b.turned += (b.spin * dt) / 1000;
        b.age += dt;
        if (b.age > 900) th.mode = 'gone';
        return;
      }
      const others = w.thieves
        .map((o, id) => ({ id, x: o.x, y: o.y, r: 12, up: awake(o) && id !== i }))
        .filter((o) => o.up);
      if (!roll(b, th, others, dt, (id, next) => fling(w, map, id, next))) {
        th.mode = 'flee';
        th.body = null;
      }
      return;
    }
    case 'flee':
      walk(th, { x: th.x < map.def.width / 2 ? -40 : map.def.width + 40, y: th.y - 40 }, 175, dt);
      if (th.x < 0 || th.x > map.def.width || far(th, me) > 480) th.mode = 'gone';
      return;
    case 'haul': {
      if (napping(w, th)) return;
      const left = th.x < map.def.width / 2;
      walk(th, { x: left ? -20 : map.def.width + 20, y: th.y - 30 }, haste, dt);
      if (th.x > 8 && th.x < map.def.width - 8) return;
      for (const id of th.carry) {
        const b = bundleOf(w, id);
        b.at = 'gone';
        w.tally.lost += 1;
        w.events.push({ type: 'lost', id, x: th.x, y: th.y });
      }
      th.carry = [];
      th.mode = 'gone';
      return;
    }
    case 'grab': {
      const onCart = th.clings;
      if (onCart) Object.assign(th, { x: w.axle.x + (i === 1 ? -24 : 24), y: w.axle.y + 6 });
      if (!over) return;
      const b = onCart
        ? w.stack.length > 0
          ? bundleOf(w, w.stack.pop()!)
          : undefined
        : w.bundles.find((o) => o.at === 'ground' && far(o, th) < GRAB_REACH + 4);
      th.mode = 'come';
      if (!b || w.lift?.id === b.id) return;
      // 하나를 챙기면 한동안은 또 손대지 않는다. 못 챙기면 바로 다시 온다
      w.nextGrab = w.t + GRAB_EVERY;
      b.at = 'thief';
      b.stolen = true;
      th.carry.push(b.id);
      if (away(w)) return;
      th.mode = 'haul';
      w.events.push({ type: 'haul', i });
      return;
    }
    case 'come':
      if (th.who === 'deop') {
        if (!over) return;
        if (far(th, me) > 38) walk(th, me, pace, dt);
        else {
          th.mode = 'windup';
          th.until = w.t + WINDUP_MS;
          th.dir = Math.atan2(me.y - th.y, me.x - th.x);
        }
        return;
      }
      come(w, th, i, pace, dt);
  }
}

function napping(w: World, th: Thief): boolean {
  th.nap = th.who === 'kku' && (w.t - w.raidAt) % 3000 > 2200;
  return th.nap;
}

/** 살금과 꾸벅: 강아지가 막으면 때려 쫓고, 수레나 떨어진 보따리로 간다 */
function come(w: World, th: Thief, i: number, pace: number, dt: number): void {
  const { guard } = w;
  if (th.carry.length > 0 && !away(w)) {
    th.mode = 'haul';
    w.events.push({ type: 'haul', i });
    return;
  }
  if (napping(w, th)) return;
  if (
    w.pass === 1 &&
    th.who === 'sal' &&
    guard.mode !== 'cower' &&
    far(th, guard) < 120 &&
    guard.post === 'cart'
  ) {
    if (far(th, guard) > 24) walk(th, guard, pace, dt);
    else if (w.t >= guard.next) {
      guard.next = w.t + 800;
      guard.hp = guard.hp > 0.7 ? 0.6 : 0.2;
      w.events.push({ type: 'yelp' });
      if (guard.hp < 0.3) {
        guard.mode = 'cower';
        guard.post = 'me';
        w.events.push({ type: 'cower' });
      }
    }
    return;
  }
  const lying = w.bundles
    .filter((b) => b.at === 'ground' && w.lift?.id !== b.id)
    .sort((a, b) => far(a, th) - far(b, th))[0];
  const cart = w.stack.length > 0;
  const to = cart ? w.axle : lying;
  if (!to) {
    // 훔칠 것이 없다
    if (w.t - w.raidAt > 4000) th.mode = 'flee';
    return;
  }
  const d = far(th, to);
  if (d > GRAB_REACH || w.t < w.nextGrab) {
    if (d > GRAB_REACH + 14 || w.t >= w.nextGrab) walk(th, to, pace, dt);
    return;
  }
  th.mode = 'grab';
  th.until = w.t + GRAB_MS[w.pass];
  th.clings = cart;
  w.events.push({ type: 'grab', i });
}

// ── 펫 ────────────────────────────────────────────────

function moveGuard(w: World, map: FieldWalk, dt: number): void {
  const g = w.guard;
  const { me } = w;
  const go = (to: Point, pace: number) => {
    const p = { x: g.x, y: g.y, dir: 0 };
    walk(p, to, pace, dt);
    g.moving = far(p, g) > 0.3;
    if (Math.abs(p.x - g.x) > 0.2) g.face = p.x - g.x;
    g.x = p.x;
    g.y = p.y;
  };
  const wheel = {
    x: w.axle.x - Math.cos(w.dir) * 30 + Math.sin(w.dir) * 14,
    y: w.axle.y - Math.sin(w.dir) * 30 - Math.cos(w.dir) * 14,
  };
  const heel = { x: me.x - Math.cos(me.dir) * 22, y: me.y - Math.sin(me.dir) * 22 + 4 };
  if (g.mode === 'cower') return go(heel, 320);
  if (g.mode === 'vanish') {
    if (w.t < g.until) return;
    g.mode = 'pounce';
    g.until = w.t;
  }
  if (g.mode === 'pounce') {
    if (w.t < g.until) return;
    const i = g.on!;
    if (i >= w.thieves.length) {
      g.mode = 'walk';
      return;
    }
    const th = w.thieves[i]!;
    const dir = [-Math.PI / 2 - 0.55, Math.PI + 0.35, -0.35][i]!;
    // 등 뒤에서 덮친다
    Object.assign(g, { x: th.x - Math.cos(dir) * 26, y: th.y - Math.sin(dir) * 26 });
    g.face = Math.cos(dir);
    w.loot.push({ x: th.x, y: th.y, at: w.t });
    th.mode = 'fly';
    th.body = launch(dir, 700);
    w.events.push({ type: 'pounce', i, n: i + 1, x: th.x, y: th.y, dir });
    g.on = i + 1;
    g.until = w.t + POUNCE_MS;
    return;
  }
  if (w.pass === 2 && g.mode === 'hang') {
    const th = w.thieves[g.on!]!;
    if (th.mode !== 'bit') Object.assign(g, { mode: 'walk', next: w.t + HANG_REST, on: null });
    else Object.assign(g, { x: th.x + (th.x < 480 ? 13 : -13), y: th.y + 8, moving: false });
    return;
  }
  if (w.pass === 2 && w.t >= g.next) {
    const prey = w.thieves
      .map((th, i) => ({ th, i }))
      .filter(({ th }) => th.mode === 'haul')
      .sort((a, b) => far(a.th, g) - far(b.th, g))[0];
    if (prey) {
      const { th, i } = prey;
      g.mode = 'chase';
      go(th, 340);
      if (far(g, th) > 18) return;
      if (g.post === 'cart') {
        th.mode = 'bit';
        th.until = w.t + HANG_MS;
        Object.assign(g, { mode: 'hang', on: i });
        w.events.push({ type: 'hang', i });
      } else {
        unload(w, map, th);
        th.mode = 'dizzy';
        th.until = w.t + DIZZY_MS;
        Object.assign(g, { mode: 'walk', next: w.t + HANG_REST });
        w.events.push({ type: 'nip', i });
      }
      return;
    }
  }
  const alarm = w.thieves.some((th) => awake(th) && far(th, g) < 150);
  if (alarm && Math.floor(w.t / 700) !== Math.floor((w.t - dt) / 700))
    w.events.push({ type: 'bark' });
  g.mode = alarm ? 'bark' : 'walk';
  go(g.post === 'cart' ? wheel : heel, 300);
}

// ── 한 걸음 ───────────────────────────────────────────

export function step(w: World, map: FieldWalk, input: CartInput, dt: number): void {
  w.events = [];
  if (w.done) return;
  w.t += dt;
  const { me } = w;
  const free = w.t >= me.dizzyUntil && w.t >= me.rollUntil;
  if (free) {
    if (input.use) use(w);
    if (input.roll && !me.holding) {
      const pushed = Math.hypot(input.mx, input.my) > 0.15;
      me.rollDir = pushed ? Math.atan2(input.my, input.mx) : me.dir;
      me.rollUntil = w.t + ROLL_MS;
      me.charge = null;
      w.events.push({ type: 'roll' });
    }
    const ready = !me.swing || w.t - me.swing.at >= SWING_MS;
    if (input.attack && ready) {
      letGo(w);
      me.charge = w.t;
      strike(w, map, false);
    } else if (!input.held && me.charge !== null) {
      if (w.t - me.charge >= CHARGE_MS) strike(w, map, true);
      me.charge = null;
    }
  }
  if (input.pet) {
    if (w.guard.mode === 'cower') w.events.push({ type: 'no' });
    else {
      w.guard.post = w.guard.post === 'cart' ? 'me' : 'cart';
      w.events.push({ type: 'post' });
    }
  }
  moveMe(w, map, input, dt);
  const was = { ...w.axle };
  if (w.pass === 3 && !w.halt) {
    const pushed = Math.hypot(input.mx, input.my) > 0.15;
    if (far(me, w.axle) <= (pushed ? WAGON.far : WAGON.near)) {
      const before = w.rail;
      w.rail = Math.min(ROUTE_LONG, w.rail + (WAGON.speed * dt) / 1000);
      if (before < BOSS_AT && w.rail >= BOSS_AT) {
        w.halt = true;
        w.events.push({ type: 'boss' });
      }
    }
  }
  push(w, dt);
  rough(w, was);
  spill(w, map);
  if (w.lift && w.t >= w.lift.until) {
    const b = bundleOf(w, w.lift.id);
    w.lift = null;
    if (b.at === 'ground') backOnCart(w, b);
  }
  if (w.raid === 'before' && w.axle.y < RAID_Y) startRaid(w);
  if (w.raid === 'on') {
    for (const i of w.thieves.keys()) moveThief(w, map, i, dt);
    const late = w.t - w.raidAt > RAID_MS;
    if (late)
      for (const th of w.thieves)
        if (awake(th) && th.carry.length === 0 && th.mode !== 'bit') th.mode = 'flee';
    if (w.thieves.every((th) => th.mode === 'gone' || th.mode === 'flee')) {
      w.raid = 'after';
      w.events.push({ type: 'after', late });
    }
  } else if (w.raid === 'after') for (const i of w.thieves.keys()) moveThief(w, map, i, dt);
  moveGuard(w, map, dt);
  w.loot = w.loot.filter((l) => {
    if (w.t - l.at < 900) return true;
    w.tally.bonus += SACK;
    w.events.push({ type: 'sack' });
    return false;
  });
  w.done = w.pass === 3 ? w.rail >= ROUTE_LONG : me.holding && me.y < GOAL_Y;
}

/** 장에서 받는 돈: 수레에 있는 것을 위에서부터, 맨 끝이 큰 물건 */
export function goodsOf(w: World): { id: number; worth: number; big: boolean }[] {
  const top = [...w.stack].reverse().map((id) => bundleOf(w, id));
  return [...top, ...w.bundles.filter((b) => b.big && b.at === 'cart')].map((b) => ({
    id: b.id,
    worth: b.worth,
    big: b.big === true,
  }));
}
