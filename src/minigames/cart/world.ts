/**
 * 수레 길의 규칙(M9-84): 끌기와 기울기, 보따리, 길의 거침새, 도적 삼 형제, 지키는 펫. 그림·소리 없음.
 * 숫자는 손으로 정한 시작값이다(docs/design/jobs/cart.md §2). 거리는 px, 때는 ms, 기울기는 도.
 */
import { canStand, CELL, nearestFree, slide, type Point } from '../../world/walk';
import type { FieldWalk } from '../field/map';
import { launch, roll, type Bowl } from '../horde/bowl';
import { alongOf, COURSES, dirAt, longOf, onCourse, type Course, type Zone } from './course';

export type Pass = 1 | 2 | 3;
/**
 * 지키는 펫이 하는 짓(WORK 4.4). 없음 / 벌벌: 두 대 맞고 달아난다 / 버팀: 물고 매달린다 /
 * 막아 냄: 하나를 날리고 수레 앞에 버틴다 / 쓸어버림: 셋을 숲 밖으로 / 절함: 도적이 절하고 수레를 민다
 */
export type Power = 'none' | 'cower' | 'hold' | 'block' | 'sweep' | 'bow';
export interface RoadSetup {
  course: Course;
  /** 아래에서 위로, 보따리의 값 */
  worth: readonly number[];
  /** 보따리의 번호. 앞 숲에서 이어 올 때만 */
  ids?: readonly number[];
  power: Power;
  /** 펫이 끈다. 나는 손이 빈다 */
  wagon: boolean;
  /** 끄는 펫이 혼자 지키기까지 한다. 습격 동안 수레가 선다 */
  lone?: boolean;
  /** 도둑이 낑낑대는 시간. null이면 아무도 안 나온다 */
  grabMs: number | null;
  /** 내가 날린 도둑도 돈주머니를 떨군다 */
  sacks: boolean;
  /** 맨 아래의 큰 물건과, 마지막 굽이에서 기다리는 두목(첫 판의 셋째 길) */
  bell: boolean;
}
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
    | 'bow'
    | 'push'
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
  mode: 'walk' | 'bark' | 'cower' | 'chase' | 'hang' | 'vanish' | 'pounce' | 'none';
  until: number;
  /** 다시 물 수 있는 때 */
  next: number;
  on: number | null;
}
export type CartEvent =
  | {
      type:
        | 'stone'
        | 'plank'
        | 'creak'
        | 'rustle'
        | 'out'
        | 'bark'
        | 'cower'
        | 'no'
        | 'vanish'
        | 'bow'
        | 'push';
    }
  | { type: 'spill' | 'pick' | 'lift' | 'lost' | 'dropped'; id: number; x: number; y: number }
  | { type: 'grip'; on: boolean }
  | { type: 'swing'; heavy: boolean }
  | { type: 'roll' | 'whack' | 'bonk' | 'yelp' | 'boss' | 'post' | 'sack' }
  | { type: 'grab' | 'haul' | 'hang' | 'nip' | 'shove'; i: number }
  | { type: 'hit'; i: number; x: number; y: number }
  | { type: 'fly'; i: number; n: number; x: number; y: number }
  | { type: 'pounce'; i: number; n: number; x: number; y: number; dir: number }
  | { type: 'after'; late: boolean };

export interface World {
  t: number;
  set: RoadSetup;
  /** 습격이 벌어지는 자리: 길을 따라 간 거리, 길이 가는 쪽 */
  ambush: { d: number; dir: number } & Point;
  long: number;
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
/** 길 끝을 이만큼 남기고 닿은 것으로 친다 */
const GOAL = 12;
const RUN_PULL = 1.6;
const RUN_FREE = 1.9;
/** 멈추고 빨라지는 데 걸리는 시간 */
const EASE_MS = 150;
const WAGON = { speed: 130, near: 160, far: 230, sway: 0.4, most: 0.74 } as const;
const RAID_MS = 45_000;
const RUSTLE_MS = 700;
const GRAB_REACH = 26;
/** 첫 길에서는 손이 빠르다. 한 번은 털려 봐야 셋째 길이 통쾌하다 */
const GRAB_MS = { 1: 800, 2: 1200, 3: 1200 } as const;
/** 습격 자리에서 이만큼 달아나면 놓친 것이다 */
const LOST_AT = 470;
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
/** 절한 도적들이 뒤에서 밀어 준다 */
const PUSH = 1.35;
const BOW_MS = 2600;
const BLOCK_MS = 1500;
const VANISH_MS = 500;
const POUNCE_MS = 600;
/** 날아가기까지 맞는 수. 맏이는 덩치라 어질하지도 않는다. 세게 한 대면 누구든 날아간다 */
const TOUGH = { deop: 5, sal: 3, kku: 3 } as const;
const PACES = { deop: [110, 110], sal: [130, 165], kku: [110, 150] } as const;

export const paceOf = (layers: number) => 150 * (1 - 0.06 * layers);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const within = (p: Point, r: Zone) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
const inside = (p: Point, list: readonly Zone[]) => list.find((z) => within(p, z));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const BAMBOO = COURSES['field.bamboo']!;
const POWERS = { 1: 'cower', 2: 'hold', 3: 'sweep' } as const;
/** 첫 판의 세 길 */
export const passSetup = (pass: Pass, layers: number): RoadSetup => ({
  course: BAMBOO,
  worth: WORTH.slice(0, layers),
  power: POWERS[pass],
  wagon: pass === 3,
  grabMs: GRAB_MS[pass],
  sacks: false,
  bell: pass === 3,
});
export const startWorld = (pass: Pass, layers: number): World => startRoad(passSetup(pass, layers));

export function startRoad(set: RoadSetup): World {
  const { course, wagon } = set;
  const at = course.route[0]!;
  const { dir } = alongOf(course, onCourse(course, 1));
  const back = (d: number): Point => ({
    x: at.x - Math.cos(dir) * d,
    y: at.y - Math.sin(dir) * d,
  });
  /** 길 왼쪽으로 s만큼 비켜선 자리 */
  const aside = (p: Point, s: number): Point => ({
    x: p.x + Math.sin(dir) * s,
    y: p.y - Math.cos(dir) * s,
  });
  const raid = alongOf(course, course.raid);
  const bundles: Bundle[] = set.worth.map((worth, i) => ({
    id: set.ids?.[i] ?? i,
    worth,
    at: 'cart',
    x: 0,
    y: 0,
    stolen: false,
  }));
  const stack = bundles.map((b) => b.id);
  if (set.bell)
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
    set,
    ambush: { d: raid.d, dir: raid.dir, ...course.raid },
    long: longOf(course),
    me: {
      ...(wagon ? aside(back(30), -22) : at),
      dir,
      moving: false,
      holding: !wagon,
      letGoAt: -1e9,
      v: 0,
      go: dir,
      swing: null,
      charge: null,
      dizzyUntil: 0,
      rollUntil: 0,
      rollDir: 0,
    },
    axle: back(HITCH),
    dir,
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
      ...aside(back(HITCH + 14), 24),
      face: 1,
      moving: false,
      post: 'cart',
      hp: 1,
      mode: set.power === 'none' ? 'none' : 'walk',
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
export const hauler = (w: World): Point => (w.set.wagon ? onCourse(w.set.course, w.rail) : w.me);
/** 놓인 손잡이의 자리 */
export const gripOf = (w: World): Point => ({
  x: w.axle.x + Math.cos(w.dir) * HITCH,
  y: w.axle.y + Math.sin(w.dir) * HITCH,
});
export const inMud = (w: World): boolean => inside(w.axle, w.set.course.mud) !== undefined;
const bundleOf = (w: World, id: number) => w.bundles.find((b) => b.id === id)!;
export const awake = (th: Thief) =>
  th.mode !== 'hide' &&
  th.mode !== 'rustle' &&
  th.mode !== 'fly' &&
  th.mode !== 'flee' &&
  th.mode !== 'bow' &&
  th.mode !== 'push' &&
  th.mode !== 'gone';
/** 펫이 끄는 수레가 멈춰 섰는가: 두목이 막았거나, 앞을 막은 도적을 펫이 못 치운다 */
const stuck = (w: World) =>
  w.halt ||
  (w.raid === 'on' && w.set.power !== 'bow' && (w.set.power !== 'sweep' || w.set.lone === true));
/** 끌던 펫이 멍에를 벗고 나서 있는가 */
export const unhooked = (w: World) => w.set.lone === true && stuck(w) && !w.halt;
const pushed = (w: World) => w.thieves.some((th) => th.mode === 'push');

// ── 수레 ──────────────────────────────────────────────

/** 끌기와 기울기만. 손잡이를 놓았으면 제자리에서 흔들림만 가라앉는다 */
export function push(w: World, dt: number): void {
  const s = dt / 1000;
  const { axle } = w;
  let spin = 0;
  // 기울이는 것은 끄는 쪽의 빠르기다. 직각으로 꺾는 참에는 축이 거의 제자리에서 돈다
  const haul = w.set.wagon ? (stuck(w) ? 0 : WAGON.speed) : w.me.v;
  w.speed = 0;
  if (w.me.holding || w.set.wagon) {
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
  // 펫이 끌면 높이 쌓아도 저절로는 안 쏟는다
  const load = (w.stack.length / 5) ** 1.8;
  const sway = w.set.wagon ? Math.min(WAGON.most, load * WAGON.sway) : load;
  w.lean += (420 * spin * (haul / 120) * sway - 40 * w.tilt - 6 * w.lean) * s;
  w.tilt += w.lean * s;
}

/** 돌부리와 외나무다리. was = 이번에 가기 전의 축 */
export function rough(w: World, was: Point): void {
  const jolt = Math.min(w.stack.length, 7) / 5;
  for (const stone of w.set.course.stones) {
    if (far(was, stone) <= 14 || far(w.axle, stone) > 14 || w.speed <= 90) continue;
    const side = Math.sign(
      Math.cos(w.dir) * (stone.y - was.y) - Math.sin(w.dir) * (stone.x - was.x),
    );
    // 돌에 걸린 바퀴가 들려 반대쪽으로 기운다
    w.lean += (side || 1) * 110 * jolt;
    w.events.push({ type: 'stone' });
  }
  const bridge = inside(w.axle, w.set.course.bridges);
  if (bridge && w.speed > 110) {
    const wide = Math.abs(Math.cos(dirAt(w.set.course, bridge))) > 0.5;
    const board = (p: Point) => Math.floor((wide ? p.x : p.y) / 26);
    const [a, b] = [board(was), board(w.axle)];
    if (a !== b) {
      w.lean += b % 2 === 0 ? 45 : -45;
      w.events.push({ type: 'plank' });
    }
  }
}

function spill(w: World, map: FieldWalk): void {
  const tipping = Math.abs(w.tilt);
  if (!w.set.wagon && tipping > CREAK_AT && Math.floor(w.t / 250) !== Math.floor((w.t - 17) / 250))
    w.events.push({ type: 'creak' });
  if (tipping <= SPILL_AT || w.t - w.spilledAt < 500 || w.stack.length === 0) return;
  const b = bundleOf(w, w.stack.pop()!);
  const side = Math.sign(w.tilt);
  const reach = 34 + (b.id % 3) * 7;
  w.spilledAt = w.t;
  w.tilt /= 2;
  w.lean /= 2;
  w.tally.spilled += 1;
  drop(w, map, b, {
    x: w.axle.x + Math.sin(w.dir) * side * reach,
    y: w.axle.y - Math.cos(w.dir) * side * reach,
  });
  w.events.push({ type: 'spill', id: b.id, x: b.x, y: b.y });
}

/** 땅에 놓는다. 물이나 비탈로는 굴러가지 않는다. 내가 갈 수 있는 땅에 놓인다 */
function drop(w: World, map: FieldWalk, b: Bundle, to: Point): void {
  const { width, height } = map.def;
  b.at = 'ground';
  b.x = Math.min(width - 24, Math.max(24, to.x));
  b.y = Math.min(height - 24, Math.max(24, to.y));
  for (const z of w.set.course.bridges) {
    if (!within(b, { x0: z.x0 - 80, x1: z.x1 + 80, y0: z.y0 - 80, y1: z.y1 + 80 })) continue;
    const wide = Math.abs(Math.cos(dirAt(w.set.course, z))) > 0.5;
    if (!wide && b.y > z.y0 - 6 && b.y < z.y1 + 6)
      b.x = Math.min(z.x1 - 10, Math.max(z.x0 + 10, b.x));
    if (wide && b.x > z.x0 - 6 && b.x < z.x1 + 6)
      b.y = Math.min(z.y1 - 10, Math.max(z.y0 + 10, b.y));
  }
  if (canStand(map.def, b.x, b.y, 2)) return;
  const cell = nearestFree(map, b);
  if (cell === null) return;
  b.x = ((cell % map.cols) + 0.5) * CELL;
  b.y = (Math.floor(cell / map.cols) + 0.5) * CELL;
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
  if (!w.set.wagon && !w.me.holding && far(gripOf(w), w.me) <= GRIP_REACH) return 'grip';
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
  if (w.set.sacks) w.loot.push({ x: th.x, y: th.y, at: w.t });
  w.events.push({ type: 'fly', i, n: body.links + 1, x: th.x, y: th.y });
}

function unload(w: World, map: FieldWalk, th: Thief): void {
  for (const [n, id] of th.carry.entries()) {
    const b = bundleOf(w, id);
    drop(w, map, b, { x: th.x + (n % 2 ? 16 : -8) + n * 4, y: th.y + 10 });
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
    const { course } = w.set;
    if (inside(w.axle, course.mud)) k *= 0.5;
    if (inside(w.axle, course.up)) k *= 0.6;
    if (pushed(w)) k *= PUSH;
    const slope = inside(w.axle, course.down);
    if (slope) {
      const fall = dirAt(course, slope);
      const back = stick && input.mx * Math.cos(fall) + input.my * Math.sin(fall) < -0.35;
      if (back || !stick) go = fall;
      k = back ? 0.5 : Math.max(1.5, k);
      stick = true;
    }
    pace = paceOf(w.stack.length) * k * (slope ? 1 : Math.max(0.35, mag));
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

const away = (w: World) => !w.set.wagon && !w.me.holding && far(w.me, w.axle) > FAR;

function startRaid(w: World): void {
  // 맏이는 앞을 막고 둘은 양옆에서 나온다
  const { dir } = w.ambush;
  const [c, s] = [Math.cos(dir), Math.sin(dir)];
  const spot = (ahead: number, left: number) => ({
    x: w.axle.x + c * ahead + s * left,
    y: w.axle.y + s * ahead - c * left,
  });
  const at = [spot(130, 0), spot(-20, 150), spot(-20, -160)];
  w.raid = 'on';
  w.raidAt = w.t;
  for (const [i, th] of w.thieves.entries())
    Object.assign(th, at[i], { mode: 'rustle', until: w.t + RUSTLE_MS });
  w.events.push({ type: 'rustle' });
}

/** 길을 가로질러 가까운 지도 끝으로. over = 끝을 지나 이만큼, up = 비스듬히 */
function awayFrom(w: World, map: FieldWalk, th: Point, over: number, up: number): Point {
  const { width, height } = map.def;
  if (Math.abs(Math.cos(w.ambush.dir)) > 0.5)
    return { x: th.x - up, y: th.y < w.ambush.y ? -over : height + over };
  return { x: th.x < w.ambush.x ? -over : width + over, y: th.y - up };
}
function outside(w: World, map: FieldWalk, p: Point, edge: number): boolean {
  const { width, height } = map.def;
  const wide = Math.abs(Math.cos(w.ambush.dir)) > 0.5;
  const [at, from, size] = wide ? [p.y, w.ambush.y, height] : [p.x, w.ambush.x, width];
  return at <= edge || at >= size - edge || Math.abs(at - from) > LOST_AT + 8 - edge;
}

function moveThief(w: World, map: FieldWalk, i: number, dt: number): void {
  const th = w.thieves[i]!;
  const { me, guard } = w;
  const { power } = w.set;
  const [pace, haste] = PACES[th.who];
  const over = w.t >= th.until;
  switch (th.mode) {
    case 'rustle':
      if (!over) return;
      th.mode = power === 'sweep' ? 'look' : power === 'bow' ? 'bow' : 'come';
      th.until = power === 'bow' ? w.t + BOW_MS : w.t;
      if (i > 0) return;
      w.events.push({ type: power === 'bow' ? 'bow' : 'out' });
      if (power === 'sweep') {
        Object.assign(guard, { mode: 'vanish', until: w.t + VANISH_MS, on: 0 });
        w.events.push({ type: 'vanish' });
      }
      return;
    case 'bow': {
      // 길을 비켜 주고 엎드린다. 수레가 지나가면 뒤에 붙어 민다
      const { d, dir } = alongOf(w.set.course, th);
      if (i === 0) {
        const side = onCourse(w.set.course, d);
        walk(th, { x: side.x + Math.sin(dir) * 62, y: side.y - Math.cos(dir) * 62 }, 240, dt);
      }
      th.dir = Math.atan2(w.axle.y - th.y, w.axle.x - th.x);
      if (!over || alongOf(w.set.course, w.axle).d < d + 20) return;
      if (!pushed(w)) w.events.push({ type: 'push' });
      th.mode = 'push';
      return;
    }
    case 'push': {
      const [c, s] = [Math.cos(w.dir), Math.sin(w.dir)];
      const left = [0, 20, -20][i]!;
      const at = { x: w.axle.x - c * 36 + s * left, y: w.axle.y - s * 36 - c * left };
      walk(th, at, 330, dt);
      if (far(th, at) < 4) th.dir = w.dir;
      return;
    }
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
      if (power === 'sweep') {
        // 펫의 한 방: 멎지 않고 숲 밖까지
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
      walk(th, awayFrom(w, map, th, 40, 40), 175, dt);
      if (outside(w, map, th, -8) || far(th, me) > 480) th.mode = 'gone';
      return;
    case 'haul': {
      if (napping(w, th)) return;
      walk(th, awayFrom(w, map, th, 20, 30), haste, dt);
      if (!outside(w, map, th, 8)) return;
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
    w.set.power === 'cower' &&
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
  th.until = w.t + (w.set.grabMs ?? 0);
  th.clings = cart;
  w.events.push({ type: 'grab', i });
}

// ── 펫 ────────────────────────────────────────────────

function moveGuard(w: World, map: FieldWalk, dt: number): void {
  const g = w.guard;
  const { me } = w;
  const { power } = w.set;
  if (g.mode === 'none') return;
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
    // 내가 먼저 날린 놈은 건너뛴다
    const i = w.thieves.findIndex((o, n) => n >= g.on! && awake(o));
    if (i < 0) {
      g.mode = 'walk';
      return;
    }
    const th = w.thieves[i]!;
    const dir = w.ambush.dir + [-0.55, 1.5 * Math.PI + 0.35, Math.PI / 2 - 0.35][i]!;
    // 등 뒤에서 덮친다
    Object.assign(g, { x: th.x - Math.cos(dir) * 26, y: th.y - Math.sin(dir) * 26 });
    g.face = Math.cos(dir);
    unload(w, map, th);
    w.loot.push({ x: th.x, y: th.y, at: w.t });
    th.mode = 'fly';
    th.body = launch(dir, 700);
    w.events.push({ type: 'pounce', i, n: i + 1, x: th.x, y: th.y, dir });
    g.on = i + 1;
    g.until = w.t + POUNCE_MS;
    return;
  }
  if (g.mode === 'hang') {
    const th = w.thieves[g.on!]!;
    if (th.mode !== 'bit') Object.assign(g, { mode: 'walk', next: w.t + HANG_REST, on: null });
    else Object.assign(g, { x: th.x + (th.x < w.ambush.x ? 13 : -13), y: th.y + 8, moving: false });
    return;
  }
  if (power === 'block' && w.raid === 'on') {
    // 처음에는 수레로 오는 둘째를 날리고, 그 뒤로는 지키는 것 곁의 놈을 밀쳐 낸다
    const post = g.post === 'cart' ? w.axle : me;
    const reach = g.post === 'cart' ? 74 : 130;
    const prey = w.thieves
      .map((th, i) => ({ th, i }))
      .filter(({ th }) => awake(th) && th.mode !== 'dizzy' && far(th, post) < reach)
      .sort((a, b) => far(a.th, g) - far(b.th, g))[0];
    if (prey && w.t >= g.next) {
      const { th, i } = prey;
      g.mode = 'chase';
      go(th, 360);
      if (far(g, th) > 20) return;
      g.next = w.t + BLOCK_MS;
      const out = Math.atan2(th.y - post.y, th.x - post.x);
      // 덩치 큰 맏이는 한 번에 안 날아간다
      const first = g.on === null && th.who !== 'deop';
      if (first) g.on = i;
      w.events.push({ type: 'shove', i });
      hit(w, map, i, first, out);
      if (th.mode !== 'fly') {
        th.x += Math.cos(out) * 34;
        th.y += Math.sin(out) * 34;
      }
      return;
    }
  }
  if (power === 'hold' && w.t >= g.next) {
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

/** 두목: 마지막 굽이를 막 돈 자리 */
function bossAt(w: World): number {
  const [a, b] = w.set.course.route.slice(-2) as [Point, Point];
  return w.long - far(a, b);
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
  if (w.set.wagon && !stuck(w)) {
    const steered = Math.hypot(input.mx, input.my) > 0.15;
    if (far(me, w.axle) <= (steered ? WAGON.far : WAGON.near)) {
      const before = w.rail;
      const pace = WAGON.speed * (pushed(w) ? PUSH : 1);
      w.rail = Math.min(w.long, w.rail + (pace * dt) / 1000);
      if (w.set.bell && before < bossAt(w) && w.rail >= bossAt(w)) {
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
  if (w.raid === 'before' && w.set.grabMs !== null && alongOf(w.set.course, w.axle).d >= w.ambush.d)
    startRaid(w);
  if (w.raid === 'on') {
    for (const i of w.thieves.keys()) moveThief(w, map, i, dt);
    const late = w.t - w.raidAt > RAID_MS;
    if (late)
      for (const th of w.thieves)
        if (awake(th) && th.carry.length === 0 && th.mode !== 'bit') th.mode = 'flee';
    if (w.thieves.every((th) => ['gone', 'flee', 'push'].includes(th.mode))) {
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
  w.done = w.set.wagon
    ? w.rail >= w.long
    : me.holding && w.long - alongOf(w.set.course, me).d <= GOAL;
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
