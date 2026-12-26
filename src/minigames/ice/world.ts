/**
 * 빙판 밀치기의 규칙(M9-61). 화면을 모르는 순수 셈이다.
 * 때려서 쓰러뜨리지 않는다. 맞으면 나도 적도 미끄러지고, 물에 빠져야 끝난다.
 */
import { createRng, type Rng } from '../../core/rng';

/** 얼음 조각(육각형)의 반지름 */
export const HEX = 23;
const ROWS = 5;
const REACH = 196;
export const HEARTS = 4;

export interface Tile {
  x: number;
  y: number;
  /** 0이면 깨져서 물 */
  hp: number;
  max: number;
  /** 마지막으로 바뀐 때(초) */
  at: number;
}

export type Kind = 'hero' | 'imp' | 'belly' | 'stomper' | 'giant' | 'block';
export type Mode =
  /** 걷기 */
  | 'walk'
  /** 노리기: 곧 달려든다 */
  | 'aim'
  /** 달려들기 */
  | 'rush'
  /** 뛰어올라 내려찍기 */
  | 'jump'
  /** 붙어 있으면 팔을 휘두른다(장사) */
  | 'sweep'
  /** 숨 고르기·어질어질 */
  | 'rest'
  /** 밀려서 미끄러지는 중 */
  | 'slide'
  /** 가장자리에서 허우적 */
  | 'teeter'
  /** 물에 빠짐 */
  | 'sink'
  /** 물에서 기어 나옴 */
  | 'climb';

export interface Body {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** 무거울수록 덜 밀린다 */
  mass: number;
  /** 바라보는 쪽(라디안) */
  face: number;
  mode: Mode;
  /** 이 상태가 된 지(초) */
  t: number;
  /** 맞을수록 금이 가서 더 멀리 밀린다 */
  crack: number;
  /** 뛰어오른 높이 */
  z: number;
  /** 내려찍을 자리 */
  mark: { x: number; y: number } | null;
  /** 마지막으로 맞은 때 */
  hitAt: number;
  /** 물에 닿았나 */
  wet: boolean;
  /** 장사: 몇 번 더 빠뜨려야 하나 */
  lives: number;
  wait: number;
}

export type IceEvent =
  | { type: 'swing'; heavy: boolean; x: number; y: number; face: number }
  | { type: 'hit'; heavy: boolean; x: number; y: number; face: number; kind: Kind }
  | { type: 'bump'; x: number; y: number; speed: number }
  | { type: 'ouch'; x: number; y: number; speed: number }
  | { type: 'splash'; x: number; y: number; kind: Kind; self: boolean }
  | { type: 'combo'; n: number; x: number; y: number }
  | { type: 'rush'; kind: Kind; x: number; y: number }
  | { type: 'stomp'; x: number; y: number; big: boolean }
  | { type: 'crack'; x: number; y: number; gone: boolean }
  | { type: 'guard'; x: number; y: number }
  | { type: 'sweep'; x: number; y: number }
  | { type: 'dash'; x: number; y: number }
  | { type: 'charged' }
  | { type: 'heart'; left: number }
  | { type: 'climb'; x: number; y: number; lives: number }
  /** 빠질 뻔하다 가장자리를 붙잡음 */
  | { type: 'grab'; x: number; y: number }
  | { type: 'call'; x: number; y: number }
  | { type: 'more' }
  | { type: 'clear' }
  | { type: 'lost' };

export interface IceInput {
  moveX: number;
  moveY: number;
  attack: boolean;
  held: boolean;
  dash: boolean;
  /** 마우스로 겨눈 쪽(라디안). 없으면 알아서 겨눈다 */
  aim?: number | null;
}
export const IDLE: IceInput = { moveX: 0, moveY: 0, attack: false, held: false, dash: false };

export interface World {
  /** 처음 손을 댔는가. 그 전에는 아무도 달려들지 않는다(안내를 읽는 동안 빠지지 않게) */
  awake: boolean;
  wave: number;
  lap: number;
  time: number;
  tiles: Map<string, Tile>;
  hero: Body;
  bodies: Body[];
  later: Kind[][];
  hearts: number;
  /** 이 판의 하트 수 */
  full: number;
  /** 같은 판을 다시 할수록 붙는 도움(0~3): 하트가 늘고 적이 느긋해진다 */
  help: number;
  safe: number;
  /** 가장자리를 마지막으로 붙잡은 때 */
  grabAt: number;
  /** 이 미끄럼이 물을 건너뛰어 얼음에 닿나 */
  leap: boolean;
  /** 힘 모은 지(초). 안 모으면 null */
  charge: number | null;
  swing: { t: number; heavy: boolean } | null;
  swingWait: number;
  dash: number;
  dashWait: number;
  dashedAt: number;
  combo: number;
  comboAt: number;
  best: number;
  done: 'clear' | 'lost' | null;
  events: IceEvent[];
  rng: Rng;
  next: number;
}

const HERO_SPEED = 152;
const DASH_SPEED = 440;
export const DASH_TIME = 0.3;
export const DASH_WAIT = 0.62;
export const CHARGE_TIME = 0.38;
const SWING_TIME = 0.24;
/** 휘두르고 다시 휘두를 때까지 */
const SWING_WAIT = 0.36;
/** 밀린 뒤의 미끄러짐: 클수록 빨리 선다 */
const SLIDE = 1.75;
const COMBO_GAP = 1.5;
export const SWEEP_TIME = 0.8;
/** 뛰어올라 내려찍기까지. 앞의 JUMP_LOCK까지만 나를 따라온다 */
export const JUMP_TIME = 1.3;
const JUMP_LOCK = 0.5;
/** 가장자리를 한 번 붙잡으면 다시 붙잡을 때까지 */
export const GRAB_WAIT = 2.6;
export const HELP_MOST = 3;
export const SWEEP_REACH = 84;

const SPEC: Record<Kind, { r: number; mass: number; speed: number }> = {
  hero: { r: 12, mass: 1, speed: HERO_SPEED },
  imp: { r: 13, mass: 1, speed: 72 },
  belly: { r: 15, mass: 1.15, speed: 56 },
  stomper: { r: 20, mass: 2.6, speed: 38 },
  giant: { r: 31, mass: 4.4, speed: 36 },
  block: { r: 17, mass: 1.25, speed: 0 },
};

// ── 얼음 바닥 ──────────────────────────────────────
const W = Math.sqrt(3) * HEX;
const key = (q: number, r: number) => `${q},${r}`;

function axial(x: number, y: number): [number, number] {
  const q = (Math.sqrt(3) / 3) * (x / HEX) - y / HEX / 3;
  const r = ((2 / 3) * y) / HEX;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(-q - r);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs + q + r);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return [rq, rr];
}

export function tileAt(w: World, x: number, y: number): Tile | null {
  const [q, r] = axial(x, y);
  const tile = w.tiles.get(key(q, r));
  return tile && tile.hp > 0 ? tile : null;
}

/** 판마다 다른 바닥: 0 물, 1 얇은 얼음, 2 두꺼운 얼음 */
type Shape = (x: number, y: number, col: number, row: number) => 0 | 1 | 2;
const near = (x: number, y: number, cx: number, cy: number, d: number) =>
  Math.hypot(x - cx, y - cy) < d;

const SHAPES: readonly Shape[] = [
  // 가운데에 물구멍 하나, 양옆에 하나씩
  (x, y) => (near(x, y, 0, 0, 25) || near(x, y, 112, -62, 22) || near(x, y, -112, 62, 22) ? 0 : 2),
  // 구멍 없는 넓은 판: 비켜서면 제풀에 미끄러져 나간다
  (x, y) => (near(x, y, 0, 0, 22) ? 1 : 2),
  // 가운데 골짜기: 다리 둘
  (x, y) => (Math.abs(y + 28) < 20 && Math.abs(x) > 28 && Math.abs(x) < 125 ? 0 : 2),
  // 얇은 얼음이 많다
  (x, y, col, row) => (near(x, y, 0, 0, 40) ? 2 : (col + row * 2) % 3 === 0 ? 1 : 2),
  // 씨름판
  () => 2,
];

function freeze(shape: Shape, now: number): Map<string, Tile> {
  const tiles = new Map<string, Tile>();
  for (let r = -ROWS; r <= ROWS; r++)
    for (let q = -10; q <= 10; q++) {
      const x = W * (q + r / 2);
      const y = HEX * 1.5 * r;
      if (Math.hypot(x, y) > REACH - 14) continue;
      const hp = shape(x, y, q + 20, r + 20);
      if (hp) tiles.set(key(q, r), { x, y, hp, max: 2, at: now });
    }
  return tiles;
}

/** 얼음에 금을 낸다. 두 번이면 깨진다 */
function breakAt(w: World, x: number, y: number, reach: number): void {
  for (const tile of w.tiles.values()) {
    if (tile.hp <= 0 || Math.hypot(tile.x - x, tile.y - y) > reach) continue;
    tile.hp -= 1;
    tile.at = w.time;
    w.events.push({ type: 'crack', x: tile.x, y: tile.y, gone: tile.hp <= 0 });
  }
}

// ── 판 차리기 ──────────────────────────────────────
type Spawn = readonly [Kind, number, number];
const ring = (kind: Kind, n: number, d: number, from = 0): Spawn[] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return [kind, Math.cos(a) * d, Math.sin(a) * d] as const;
  });
const pins = (x: number, y: number, rows: number): Spawn[] =>
  Array.from({ length: rows }, (_, row) =>
    Array.from({ length: row + 1 }, (_, i): Spawn => ['imp', x + (i - row / 2) * 30, y - row * 26]),
  ).flat();

interface Plan {
  hero: [number, number];
  list: Spawn[];
  /** 거의 다 빠뜨리면 물에서 기어 나오는 다음 무리 */
  later?: Kind[][];
}
const many = (kind: Kind, n: number): Kind[] => Array.from({ length: n }, () => kind);
const WAVES: readonly ((lap: number) => Plan)[] = [
  (lap) => ({
    hero: [0, 120],
    list: ring('imp', 3 + lap, 100, -Math.PI * 0.83),
    later: [many('imp', 3 + lap), many('imp', 4 + lap)],
  }),
  (lap) => ({
    hero: [0, 40],
    list: [
      ...ring('belly', 3 + lap, 140, -Math.PI / 2),
      ...ring('imp', 1 + lap, 120, Math.PI * 0.2),
    ],
    later: [
      ['belly', 'belly', ...many('imp', 2 + lap)],
      [...many('belly', 3 + lap), 'imp'],
    ],
  }),
  (lap) => ({
    hero: [0, 140],
    list: [
      ['block', -62, 78],
      ['block', 0, 88],
      ['block', 62, 78],
      ...pins(0, -72, 3),
      ['imp', -110, -74],
      ['imp', 110, -74],
      ...ring('belly', lap, 100, 1),
    ],
    later: [
      ['block', 'block', ...many('imp', 5 + lap)],
      ['block', 'block', 'belly', ...many('imp', 4 + lap)],
    ],
  }),
  (lap) => ({
    hero: [0, 110],
    list: [...ring('stomper', 2 + lap, 96, -Math.PI * 0.75), ...ring('imp', 3 + lap, 150, 0.3)],
    later: [['stomper', 'belly', ...many('imp', 2 + lap)]],
  }),
  (lap) => ({ hero: [0, 120], list: [['giant', 0, -80], ...ring('imp', lap * 2, 130, 0)] }),
];
export const WAVE_COUNT = WAVES.length;
/** 장사를 빠뜨려야 하는 수 */
export const GIANT_LIVES = 3;

function body(w: { next: number }, kind: Kind, x: number, y: number): Body {
  const { r, mass } = SPEC[kind];
  return {
    id: w.next++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    r,
    mass,
    face: kind === 'hero' ? -Math.PI / 2 : Math.PI / 2,
    mode: 'walk',
    t: 0,
    crack: 0,
    z: 0,
    mark: null,
    hitAt: -9,
    wet: false,
    lives: kind === 'giant' ? GIANT_LIVES : 1,
    wait: 0,
  };
}

export function startWave(seed: string, wave: number, lap = 0, best = 0, help = 0): World {
  const { hero, list, later } = WAVES[wave]!(lap);
  const rng = createRng(seed, wave, lap);
  const ids = { next: 1 };
  const w: World = {
    awake: false,
    wave,
    lap,
    time: 0,
    tiles: freeze(SHAPES[wave]!, 0),
    hero: body(ids, 'hero', hero[0], hero[1]),
    bodies: [],
    later: later ?? [],
    hearts: HEARTS + Math.min(help, HELP_MOST),
    full: HEARTS + Math.min(help, HELP_MOST),
    help: Math.min(help, HELP_MOST),
    safe: 1,
    grabAt: -9,
    leap: false,
    charge: null,
    swing: null,
    swingWait: 0,
    dash: 0,
    dashWait: 0,
    dashedAt: -9,
    combo: 0,
    comboAt: -9,
    best,
    done: null,
    events: [],
    rng,
    next: ids.next,
  };
  for (const [kind, x, y] of list) {
    const b = body(w, kind, x, y);
    b.wait = 0.5 + rng.next() * 1.4;
    w.bodies.push(b);
  }
  return w;
}

// ── 셈 ────────────────────────────────────────────
const speedOf = (b: Body) => Math.hypot(b.vx, b.vy);
const waiting = (w: World) => w.later.flat().filter((k) => k !== 'block').length;
export const foesLeft = (w: World): number =>
  waiting(w) +
  w.bodies.filter((b) => b.kind !== 'block' && b.mode !== 'sink').length +
  w.bodies.filter((b) => b.kind === 'giant' && b.mode === 'sink' && b.lives > 1).length;

/** 앞으로 빠뜨려야 하는 수. 장사는 남은 판만큼 센다 */
export const dunksLeft = (w: World): number =>
  foesLeft(w) +
  w.bodies
    .filter((b) => b.kind === 'giant')
    .reduce((n, b) => n + Math.max(0, b.lives - (b.mode === 'sink' ? 2 : 1)), 0);

const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function set(b: Body, mode: Mode): void {
  b.mode = mode;
  b.t = 0;
}

/** 벼르는 끝과 달려드는 동안은 살살 쳐서는 안 밀린다. 비켜서거나 힘껏 쳐야 한다 */
export const braced = (w: World, b: Body): boolean =>
  // 조무래기는 언제 쳐도 밀린다
  b.kind !== 'imp' &&
  (b.mode === 'rush' || b.mode === 'sweep' || (b.mode === 'aim' && b.t > aimTime(w, b) * 0.45));

/** 힘껏 친 것인가 */
const STRONG = 380;

/** 미는 힘. 허우적거리는 것과 금 간 것은 더 멀리 간다. 버티면 false */
function push(w: World, b: Body, a: number, power: number): boolean {
  if (b.mode === 'sink' || b.mode === 'climb' || b.z > 14) return true;
  if (power < STRONG && braced(w, b)) return false;
  // 장사는 살살 쳐서는 꿈쩍도 않는다
  if (power < STRONG && b.kind === 'giant') return false;
  const tip = b.mode === 'teeter' || (b.kind === 'belly' && b.mode === 'rest') ? 2.2 : 1;
  const v =
    (power * (1 + b.crack * 0.16) * (b.kind === 'giant' ? Math.max(1, tip * 1.5) : tip)) / b.mass;
  b.vx = b.vx * 0.2 + Math.cos(a) * v;
  b.vy = b.vy * 0.2 + Math.sin(a) * v;
  b.crack += 1;
  b.hitAt = w.time;
  if (b.kind === 'giant' && tip === 1 && b.mode !== 'walk' && b.mode !== 'rest') return true;
  if (b.kind !== 'block') set(b, 'slide');
  return true;
}

/** 치는 쪽을 가까운 물 쪽으로(얼음덩이는 적 쪽으로) 조금 틀어 준다 */
function bend(w: World, b: Body, way: number): number {
  let [best, least] = [way, Infinity];
  for (let i = -4; i <= 4; i++) {
    const a = way + i * 0.15;
    let far = 210;
    if (b.kind === 'block') {
      for (const o of w.bodies) {
        if (o.kind === 'block' || o.mode === 'sink') continue;
        const d = Math.hypot(o.x - b.x, o.y - b.y);
        if (Math.abs(turn(Math.atan2(o.y - b.y, o.x - b.x) - a)) * d < 16) far = Math.min(far, d);
      }
    } else
      for (let d = 20; d < far; d += 15)
        if (!tileAt(w, b.x + Math.cos(a) * d, b.y + Math.sin(a) * d)) far = d;
    const cost = far + Math.abs(i) * 4;
    if (cost < least) [best, least] = [a, cost];
  }
  return best;
}

function swing(w: World, heavy: boolean, at: number | null): void {
  const { hero } = w;
  const reach = heavy ? 66 : 50;
  const wide = heavy ? 1.75 : 1.15;
  // 마우스로 겨누면 그쪽, 아니면 닿는 것 가운데 바라보는 쪽에 가까운 것으로 돌아선다
  if (at !== null) hero.face = at;
  let aim: Body | null = null;
  let least = at === null ? 2.6 : 0.5;
  for (const b of w.bodies) {
    const d = Math.hypot(b.x - hero.x, b.y - hero.y) - b.r;
    const off = Math.abs(turn(Math.atan2(b.y - hero.y, b.x - hero.x) - hero.face));
    if (d < reach + 8 && off < least && b.mode !== 'sink') [aim, least] = [b, off];
  }
  if (aim) hero.face = Math.atan2(aim.y - hero.y, aim.x - hero.x);
  w.swing = { t: 0, heavy };
  w.swingWait = SWING_WAIT;
  w.events.push({ type: 'swing', heavy, x: hero.x, y: hero.y, face: hero.face });
  const step = heavy ? 150 : 70;
  hero.vx += Math.cos(hero.face) * step;
  hero.vy += Math.sin(hero.face) * step;
  for (const b of w.bodies) {
    const a = Math.atan2(b.y - hero.y, b.x - hero.x);
    if (Math.hypot(b.x - hero.x, b.y - hero.y) - b.r > reach) continue;
    if (Math.abs(turn(a - hero.face)) > wide || b.mode === 'sink' || b.z > 14) continue;
    const way = bend(w, b, hero.face + turn(a - hero.face) * 0.4);
    if (!push(w, b, way, b.kind === 'block' ? (heavy ? 760 : 520) : heavy ? 660 : 240)) {
      w.events.push({ type: 'guard', x: (b.x + hero.x) / 2, y: (b.y + hero.y) / 2 });
      continue;
    }
    w.events.push({
      type: 'hit',
      heavy,
      x: (b.x + hero.x) / 2,
      y: (b.y + hero.y) / 2,
      face: way,
      kind: b.kind,
    });
  }
}

function heroStep(w: World, input: IceInput, dt: number): void {
  const { hero } = w;
  w.safe = Math.max(0, w.safe - dt);
  w.dashWait = Math.max(0, w.dashWait - dt);
  w.dash = Math.max(0, w.dash - dt);
  w.swingWait = Math.max(0, w.swingWait - dt);
  if (w.swing && (w.swing.t += dt) > SWING_TIME) w.swing = null;
  if (hero.mode === 'sink') {
    w.charge = null;
    if (hero.t > 0.95) rescue(w);
    return;
  }
  const push = Math.hypot(input.moveX, input.moveY);
  const mx = push > 1 ? input.moveX / push : input.moveX;
  const my = push > 1 ? input.moveY / push : input.moveY;
  const stunned = hero.mode === 'slide' && hero.t < 0.28;
  if (hero.mode === 'slide' && !stunned && speedOf(hero) < 210) set(hero, 'walk');
  if (hero.mode === 'teeter' && hero.t > 0.3) set(hero, 'walk');

  if (push > 0.2 && w.dash <= 0 && !w.swing) hero.face = Math.atan2(my, mx);
  if (input.dash && w.dashWait <= 0 && !stunned) {
    const a = push > 0.2 ? Math.atan2(my, mx) : hero.face;
    hero.face = a;
    hero.vx = Math.cos(a) * DASH_SPEED;
    hero.vy = Math.sin(a) * DASH_SPEED;
    w.dash = DASH_TIME;
    // 닿을 데에 얼음이 있을 때만 물을 건너뛴다. 없으면 가장자리에서 선다: 제 발로 빠지지 않는다
    w.leap = [100, 118, 136].every((d) =>
      tileAt(w, hero.x + Math.cos(a) * d, hero.y + Math.sin(a) * d),
    );
    w.dashWait = DASH_WAIT;
    w.dashedAt = w.time;
    set(hero, 'walk');
    w.events.push({ type: 'dash', x: hero.x, y: hero.y });
  }
  if (input.attack && w.swingWait <= 0 && !stunned) {
    swing(w, false, input.aim ?? null);
    w.charge = 0;
  } else if (w.charge !== null) {
    if (input.held) {
      const before = w.charge;
      w.charge += dt;
      if (before < CHARGE_TIME && w.charge >= CHARGE_TIME) w.events.push({ type: 'charged' });
    } else {
      if (w.charge >= CHARGE_TIME && !stunned) swing(w, true, input.aim ?? null);
      w.charge = null;
    }
  } else if (input.held && !w.swing) w.charge = 0;

  const slow = w.charge !== null && w.charge > 0.12 ? 0.62 : 1;
  const grip = w.dash > 0 ? 0.6 : stunned ? 0.8 : push > 0.1 ? 6.2 : 2.3;
  const k = 1 - Math.exp(-grip * dt);
  hero.vx += (mx * HERO_SPEED * slow - hero.vx) * k;
  hero.vy += (my * HERO_SPEED * slow - hero.vy) * k;
}

/** 물에서 건져 가까운 단단한 얼음에 세운다 */
function rescue(w: World): void {
  const { hero } = w;
  let best: Tile | null = null;
  let least = Infinity;
  for (const tile of w.tiles.values()) {
    if (tile.hp <= 0) continue;
    // 가장자리는 피하고 적이 없는 쪽으로
    let cost = Math.hypot(tile.x - hero.x, tile.y - hero.y) + Math.hypot(tile.x, tile.y) * 0.5;
    for (const b of w.bodies)
      if (b.mode !== 'sink') cost += Math.max(0, 90 - Math.hypot(b.x - tile.x, b.y - tile.y));
    if (cost < least) [best, least] = [tile, cost];
  }
  if (!best) return;
  Object.assign(hero, { x: best.x, y: best.y, vx: 0, vy: 0, wet: false });
  set(hero, 'walk');
  w.safe = 1.6;
}

/** 물을 피해 가는 쪽. 막히면 옆으로 돈다 */
function steer(w: World, b: Body, a: number): number {
  for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6]) {
    const side = b.id % 2 ? off : -off;
    const ok = [26, 48].every((d) =>
      tileAt(w, b.x + Math.cos(a + side) * d, b.y + Math.sin(a + side) * d),
    );
    if (ok) return a + side;
  }
  return Math.atan2(-b.y, -b.x);
}

function walk(b: Body, a: number, speed: number, dt: number): void {
  const k = 1 - Math.exp(-4 * dt);
  b.vx += (Math.cos(a) * speed - b.vx) * k;
  b.vy += (Math.sin(a) * speed - b.vy) * k;
}

/** 노리는 시간. 바퀴가 돌수록 조금 짧다 */
const aimTime = (w: World, b: Body) =>
  ((b.kind === 'imp' ? 0.85 : b.kind === 'belly' ? 1.05 : 1.1) * (1 + w.help * 0.15)) /
  (1 + w.lap * 0.15);

function foeStep(w: World, b: Body, dt: number): void {
  const { hero } = w;
  const dx = hero.x - b.x;
  const dy = hero.y - b.y;
  const d = Math.hypot(dx, dy);
  const to = Math.atan2(dy, dx);
  const quick = (1 + w.lap * 0.15) * (1 - w.help * 0.08);
  const drag = (k: number) => {
    b.vx *= Math.exp(-k * dt);
    b.vy *= Math.exp(-k * dt);
  };
  const lost = hero.mode === 'sink' || w.safe > 0.5;
  switch (b.mode) {
    case 'slide':
      drag(SLIDE);
      if (speedOf(b) < 46) set(b, 'walk');
      return;
    case 'teeter':
      drag(6);
      if (b.t > (b.kind === 'giant' ? 2.4 : 0.9)) {
        // 겨우 몸을 가눈다: 안쪽으로 한 걸음
        const a = Math.atan2(-b.y, -b.x);
        b.vx = Math.cos(a) * 80;
        b.vy = Math.sin(a) * 80;
        set(b, 'rest');
      }
      return;
    case 'rest':
      drag(3);
      if (
        b.t > (b.kind === 'imp' ? 0.7 : b.kind === 'belly' ? 1.25 : b.kind === 'giant' ? 1.5 : 1)
      ) {
        set(b, 'walk');
        b.wait = (b.kind === 'giant' ? 0.9 : 0.4) + w.rng.next() * 0.9;
      }
      return;
    case 'climb':
      if (b.t > 0.8) {
        set(b, 'walk');
        b.wait = 0.5;
      }
      return;
    case 'aim': {
      drag(6);
      // 끝에 가서는 겨눈 쪽을 바꾸지 않는다: 보고 비킬 틈
      if (b.t < aimTime(w, b) * 0.5) b.face = to;
      if (b.t < aimTime(w, b)) return;
      const v = (b.kind === 'imp' ? 320 : b.kind === 'belly' ? 430 : 400) * quick;
      b.vx = Math.cos(b.face) * v;
      b.vy = Math.sin(b.face) * v;
      set(b, 'rush');
      w.events.push({ type: 'rush', kind: b.kind, x: b.x, y: b.y });
      return;
    }
    case 'rush':
      drag(b.kind === 'imp' ? 2.4 : b.kind === 'belly' ? 0.55 : 0.8);
      if (b.t > (b.kind === 'imp' ? 0.45 : b.kind === 'belly' ? 1.1 : 0.85)) set(b, 'rest');
      return;
    case 'sweep':
      drag(6);
      if (b.t < SWEEP_TIME) return;
      w.events.push({ type: 'sweep', x: b.x, y: b.y });
      if (d < SWEEP_REACH && w.safe <= 0 && w.dash <= 0) shove(w, to, 420);
      set(b, 'rest');
      return;
    case 'jump': {
      const all = JUMP_TIME;
      if (b.t < JUMP_LOCK && !lost) b.mark = { x: hero.x, y: hero.y };
      const mark = b.mark!;
      const k = Math.min(1, b.t / all);
      b.z = Math.sin(k * Math.PI) * 78;
      const rest = Math.max(dt, all - b.t);
      b.vx = b.vy = 0;
      b.x += ((mark.x - b.x) * dt) / rest;
      b.y += ((mark.y - b.y) * dt) / rest;
      if (b.t < all) return;
      b.z = 0;
      b.x = mark.x;
      b.y = mark.y;
      b.mark = null;
      const big = b.kind === 'giant';
      w.events.push({ type: 'stomp', x: b.x, y: b.y, big });
      breakAt(w, b.x, b.y, big ? 46 : 28);
      const reach = big ? 104 : 74;
      if (d < reach && hero.mode !== 'sink' && w.safe <= 0 && w.dash <= 0)
        shove(w, d < 1 ? 0 : Math.atan2(hero.y - b.y, hero.x - b.x), big ? 430 : 350);
      for (const o of w.bodies)
        if (o !== b && Math.hypot(o.x - b.x, o.y - b.y) < reach)
          push(w, o, Math.atan2(o.y - b.y, o.x - b.x), 280);
      set(b, 'rest');
      return;
    }
    case 'walk': {
      b.wait -= dt;
      if (lost) {
        walk(b, steer(w, b, Math.atan2(-b.y, -b.x)), SPEC[b.kind].speed * 0.4, dt);
        return;
      }
      b.face = to;
      const busy = w.bodies.filter(
        (o) => o.mode === 'aim' || o.mode === 'rush' || o.mode === 'jump',
      );
      const free = busy.length < (w.wave ? 2 : 1) + w.lap;
      if (b.kind === 'imp') {
        if (d < 62 && b.wait <= 0 && free) set(b, 'aim');
        else walk(b, steer(w, b, d < 46 ? to + 1.7 : to), SPEC.imp.speed * quick, dt);
      } else if (b.kind === 'belly') {
        if (b.wait <= 0 && d < 260 && free) set(b, 'aim');
        else walk(b, steer(w, b, d < 120 ? to + Math.PI : to + 1.3), SPEC.belly.speed, dt);
      } else if (b.kind === 'stomper') {
        if (d < 150 && b.wait <= 0 && free) {
          set(b, 'jump');
          b.mark = { x: hero.x, y: hero.y };
        } else walk(b, steer(w, b, to), SPEC.stomper.speed * quick, dt);
      } else {
        walk(b, steer(w, b, to), SPEC.giant.speed * quick, dt);
        if (d < 66) {
          set(b, 'sweep');
          return;
        }
        if (b.wait > 0) return;
        const roll = w.rng.next();
        if (b.lives <= 3 && roll < 0.42) {
          set(b, 'jump');
          b.mark = { x: hero.x, y: hero.y };
        } else if (b.lives <= 2 && roll < 0.62 && foesLeft(w) < 3) {
          // 제 몸에서 떼어 낸 눈덩이가 조무래기가 된다
          for (const side of [-1, 1]) {
            const o = body(w, 'imp', b.x + side * 44, b.y + 10);
            if (tileAt(w, o.x, o.y)) w.bodies.push(o);
          }
          w.events.push({ type: 'call', x: b.x, y: b.y });
          b.wait = 1.1;
        } else set(b, 'aim');
      }
    }
  }
}

/** 내가 밀린다. 아프지는 않다. 빠지면 아프다 */
function shove(w: World, a: number, power: number): void {
  const { hero } = w;
  const v = power * (0.74 - w.help * 0.08);
  hero.vx = Math.cos(a) * v;
  hero.vy = Math.sin(a) * v;
  set(hero, 'slide');
  hero.hitAt = w.time;
  w.dash = 0;
  w.charge = null;
  w.events.push({ type: 'ouch', x: hero.x, y: hero.y, speed: power });
}

function fall(w: World, b: Body): void {
  // 뭍에서 살짝 튀어 나가 풍덩
  const v = speedOf(b);
  const k = v > 1 ? Math.min(1, 150 / v) : 0;
  b.vx *= k;
  b.vy *= k;
  b.wet = false;
  b.z = 0;
  const self = b.mode === 'rush' && w.time - b.hitAt > 2;
  set(b, 'sink');
  b.mark = self ? { x: 0, y: 0 } : null;
}

function splash(w: World, b: Body): void {
  b.wet = true;
  b.vx = b.vy = 0;
  w.events.push({ type: 'splash', x: b.x, y: b.y, kind: b.kind, self: b.mark !== null });
  if (b.kind === 'hero') {
    w.hearts -= 1;
    w.combo = 0;
    w.events.push({ type: 'heart', left: w.hearts });
    if (w.hearts <= 0) {
      w.done = 'lost';
      w.events.push({ type: 'lost' });
    }
    return;
  }
  if (b.kind === 'block') return;
  w.combo = w.time - w.comboAt < COMBO_GAP ? w.combo + 1 : 1;
  w.comboAt = w.time;
  w.best = Math.max(w.best, w.combo);
  if (w.combo > 1) w.events.push({ type: 'combo', n: w.combo, x: b.x, y: b.y });
}

/** 바닥이 있는지 본다. 걸어서는 빠지지 않는다: 밀리거나 미끄러질 때만 빠진다 */
function floor(w: World, b: Body, ox: number, oy: number): void {
  if (b.z > 14) return;
  if (tileAt(w, b.x, b.y)) return;
  const hero = b.kind === 'hero';
  if (hero && w.dash > 0 && w.leap) return;
  // 나와 장사는 발끝만 걸쳐도 선다. 되돌릴 때도 같은 잣대로 본다
  const slack = hero ? 5 : b.kind === 'giant' ? 8 : 0;
  const ground = (x: number, y: number) =>
    !!tileAt(w, x, y) ||
    (slack > 0 &&
      [0, 1, 2, 3, 4, 5].some((i) => {
        const a = (i / 6) * Math.PI * 2;
        return tileAt(w, x + Math.cos(a) * slack, y + Math.sin(a) * slack);
      }));
  if (ground(b.x, b.y)) return;
  const stood = ground(ox, oy);
  const v = speedOf(b);
  // 허우적거리다 걸어 나가는 것도 걷는 것이다: 나는 밀릴 때만 빠진다
  const forced =
    b.mode === 'slide' ||
    (!hero && (b.kind === 'block' || b.mode === 'rush' || b.mode === 'teeter'));
  // 장사는 달려들다 끝에 닿으면 버틴다. 그때가 밀 때다
  if (stood && b.kind === 'giant' && b.mode !== 'teeter' && !(b.mode === 'slide' && v > 190)) {
    b.x = ox;
    b.y = oy;
    b.vx = b.vy = 0;
    set(b, 'teeter');
    return;
  }
  // 내가 빠지는 것은 밀렸을 때와 미끄러져 나갔을 때뿐이다. 휘두르다 빠지지는 않는다
  const flung = hero && w.leap && w.time - w.dashedAt < DASH_TIME + 0.12;
  // 밀려 나가도 한 번은 가장자리를 붙잡는다. 붙잡은 지 얼마 안 되어 또 밀리면 빠진다
  if (hero && stood && b.mode === 'slide' && w.time - w.grabAt > GRAB_WAIT) {
    Object.assign(b, { x: ox, y: oy, vx: 0, vy: 0 });
    set(b, 'teeter');
    w.grabAt = w.time;
    w.safe = Math.max(w.safe, 0.7);
    w.events.push({ type: 'grab', x: b.x, y: b.y });
    return;
  }
  if (stood && !flung && (!forced || (v < 95 && b.kind !== 'block'))) {
    // 가장자리를 따라 미끄러지게 한 축씩만 되돌린다
    if (ground(b.x, oy)) {
      b.y = oy;
      b.vy = 0;
    } else if (ground(ox, b.y)) {
      b.x = ox;
      b.vx = 0;
    } else {
      b.x = ox;
      b.y = oy;
      b.vx = b.vy = 0;
    }
    if (forced || hero) if (b.mode !== 'teeter') set(b, 'teeter');
    return;
  }
  fall(w, b);
}

function collide(w: World, a: Body, b: Body): void {
  if (a.mode === 'sink' || b.mode === 'sink' || a.z > 14 || b.z > 14) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 0.01;
  const over = a.r + b.r - d;
  if (over <= 0) return;
  const nx = dx / d;
  const ny = dy / d;
  // 얼음덩이는 부딪힐 때만 무겁다: 줄줄이 쓸고 간다
  // 장사는 걸어서 떠밀리지 않는다: 힘껏 쳐야만 밀린다
  const heft = (o: Body) => (o.kind === 'block' ? 4.5 : o.mass);
  const ma = a.kind === 'giant' && b === w.hero ? 1e6 : heft(a);
  const mb = b.kind === 'giant' && a === w.hero ? 1e6 : heft(b);
  a.x -= (nx * over * mb) / (ma + mb);
  a.y -= (ny * over * mb) / (ma + mb);
  b.x += (nx * over * ma) / (ma + mb);
  b.y += (ny * over * ma) / (ma + mb);
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return;
  const { hero } = w;
  const mine = a === hero ? b : b === hero ? a : null;
  if (mine) {
    const a0 = Math.atan2(mine.y - hero.y, mine.x - hero.x);
    if (w.dash > 0) {
      // 미끄러져 들이받기: 당구공처럼 나는 서고 저쪽이 나간다
      push(w, mine, a0, mine.kind === 'block' ? 560 : 400);
      hero.vx *= 0.1;
      hero.vy *= 0.1;
      w.dash = 0;
      w.events.push({ type: 'hit', heavy: false, x: hero.x, y: hero.y, face: a0, kind: mine.kind });
      return;
    }
    const v = speedOf(mine);
    const hurts =
      mine.mode === 'rush' || ((mine.mode === 'slide' || mine.kind === 'block') && v > 210);
    if (hurts && w.safe <= 0 && hero.mode !== 'slide') {
      const way = Math.atan2(
        -Math.sin(a0) + mine.vy / (v || 1),
        -Math.cos(a0) + mine.vx / (v || 1),
      );
      shove(w, way, mine.kind === 'imp' ? 390 : mine.kind === 'giant' ? 500 : 450);
      mine.vx *= 0.25;
      mine.vy *= 0.25;
      if (mine.mode === 'rush') set(mine, 'rest');
    }
    return;
  }
  const bounce = 0.86;
  const j = ((1 + bounce) * rel) / (1 / ma + 1 / mb);
  a.vx -= (j / ma) * nx;
  a.vy -= (j / ma) * ny;
  b.vx += (j / mb) * nx;
  b.vy += (j / mb) * ny;
  if (rel < 110) return;
  w.events.push({ type: 'bump', x: a.x + nx * a.r, y: a.y + ny * a.r, speed: rel });
  for (const o of [a, b])
    if (o.kind !== 'block' && o.mode !== 'rush' && o.kind !== 'giant' && speedOf(o) > 60) {
      o.hitAt = w.time;
      set(o, 'slide');
    }
}

export function step(w: World, input: IceInput, dt: number): void {
  w.time += dt;
  w.awake ||= input.attack || input.held || input.dash || !!input.moveX || !!input.moveY;
  const { hero } = w;
  const all = [hero, ...w.bodies];
  for (const b of all) b.t += dt;
  heroStep(w, input, dt);
  for (const b of w.bodies) {
    if (b.kind === 'block') {
      if (b.mode === 'sink') continue;
      b.vx *= Math.exp(-0.42 * dt);
      b.vy *= Math.exp(-0.42 * dt);
      if (speedOf(b) < 14) b.vx = b.vy = 0;
    } else if (b.mode !== 'sink' && w.awake) foeStep(w, b, dt);
  }
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) collide(w, all[i]!, all[j]!);
  for (const b of all) {
    const [ox, oy] = [b.x, b.y];
    if (b.mode === 'sink') {
      if (!b.wet) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.t > 0.2) splash(w, b);
      }
      continue;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    floor(w, b, ox, oy);
  }
  for (const b of w.bodies) {
    if (b.kind !== 'giant' || b.mode !== 'sink' || b.t < 1.5 || b.lives <= 1) continue;
    climb(w, b);
  }
  w.bodies = w.bodies.filter((b) => b.mode !== 'sink' || b.t < 1.6);
  if (w.later.length && foesLeft(w) - waiting(w) <= 1 && w.hero.mode !== 'sink') arrive(w);
  const airborne = w.bodies.some((b) => b.mode === 'sink' && !b.wet && b.kind !== 'block');
  if (!w.done && foesLeft(w) === 0 && !airborne && hero.mode !== 'sink') {
    w.done = 'clear';
    w.events.push({ type: 'clear' });
  }
}

/** 다음 무리가 가장자리로 기어 나온다. 내 곁은 피한다 */
function arrive(w: World): void {
  const kinds = w.later.shift()!;
  const spots = [...w.tiles.values()].filter(
    (t) =>
      t.hp > 0 &&
      Math.hypot(t.x, t.y) > 110 &&
      Math.hypot(t.x - w.hero.x, t.y - w.hero.y) > 95 &&
      w.bodies.every((b) => Math.hypot(t.x - b.x, t.y - b.y) > 40),
  );
  for (const kind of kinds) {
    const spot = spots.splice(w.rng.int(0, Math.max(0, spots.length - 1)), 1)[0];
    if (!spot) continue;
    const b = body(w, kind, spot.x, spot.y);
    if (kind !== 'block') set(b, 'climb');
    b.t = -w.rng.next() * 0.5;
    b.wait = 0.4 + w.rng.next() * 1.2;
    w.bodies.push(b);
  }
  w.events.push({ type: 'more' });
}

/** 장사가 다른 데로 기어오른다. 나온 자리의 얼음에는 금이 간다 */
function climb(w: World, b: Body): void {
  b.lives -= 1;
  let best: Tile | null = null;
  let far = -1;
  for (const tile of w.tiles.values()) {
    if (tile.hp <= 0) continue;
    const d = Math.hypot(tile.x - w.hero.x, tile.y - w.hero.y) - Math.hypot(tile.x, tile.y) * 0.8;
    if (d > far || !best) [best, far] = [tile, d];
  }
  if (!best) return;
  Object.assign(b, { x: best.x, y: best.y, vx: 0, vy: 0, wet: false, crack: 0, mark: null });
  set(b, 'climb');
  w.events.push({ type: 'climb', x: b.x, y: b.y, lives: b.lives });
}
