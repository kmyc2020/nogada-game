/**
 * 먹으면 바뀌는 몸 여섯(M9-107, docs/design/jobs/eat.md §2.4). 몸이 바뀌어도 단추는 그대로고, 구르기가 하는 짓이 달라진다.
 * 싸움터를 모른다: 판이 `BodyWorld`를 채워 준다(때리기·날리기의 이름은 core/souls.ts의 것 그대로). 그림도 소리도 모른다.
 * 숫자는 손으로 정한 목표다.
 */
import { gap, type Point, type SoulBody, type SoulWorld } from './souls';

export type BodyId = 'fire' | 'dough' | 'puff' | 'ice' | 'honey' | 'toot';
export const BODY_IDS: readonly BodyId[] = ['fire', 'dough', 'puff', 'ice', 'honey', 'toot'];

/** 가장 많이 넣은 것. 모두 다르면 처음 넣은 것 */
export function bodyOf(put: readonly BodyId[]): BodyId | null {
  let [best, most] = [put[0] ?? null, 0];
  for (const id of put) {
    const n = put.filter((o) => o === id).length;
    if (n > most) [best, most] = [id, n];
  }
  return best;
}

/** 발을 막는 것 */
export type Stuff = 'water' | 'pit' | 'hill' | 'rock' | 'house' | 'fence' | 'thing' | 'edge';
export interface Gait {
  /** 떠서 무엇이든 넘나(all), 골짜기만 넘나(low) */
  over: 'all' | 'low' | null;
  climb: boolean;
  onWater: boolean;
  pace: number;
  /** 멈추는 데 드는 초 */
  slip: number;
}
const FEET: Gait = { over: null, climb: false, onWater: false, pace: 1, slip: 0 };
export const passes = (g: Gait, s: Stuff): boolean =>
  s !== 'edge' &&
  (g.over === 'all' ||
    (g.over === 'low' && s === 'pit') ||
    (g.climb && s !== 'water' && s !== 'pit') ||
    (g.onWater && s === 'water'));

export interface Trail extends Point {
  r: number;
  kind: 'ice' | 'fume' | 'fire';
  at: number;
  until: number;
}
export type BodyEvent =
  | { type: 'roll' | 'slam' | 'back' | 'shed' | 'land'; at: Point; dir: number }
  | { type: 'bounce'; at: Point; dir: number; n: number }
  | { type: 'breath'; at: Point; dir: number }
  | { type: 'boom'; at: Point };

export interface BodyWorld extends Pick<SoulWorld, 'hurt' | 'grip' | 'move' | 'fling' | 'stagger'> {
  me: Point & { r: number };
  bodies(): readonly SoulBody[];
  /** 막는 것이 나를 미는 쪽(라디안). 비었으면 null */
  block(x: number, y: number, r: number, gait: Gait): number | null;
  burn(id: number, ms: number): void;
  /** 코를 쥐고 물러선다 */
  shoo(id: number, from: Point): void;
  /** 나에게 붙은 것들 */
  stuck: number[];
  trails: Trail[];
  tell(e: BodyEvent): void;
}
export interface BodyMove {
  body: BodyId | null;
  at: number;
  dir: number;
  bounces: number;
  /** 땅에서 뜬 높이 */
  lift: number;
  from: Point;
  /** 마지막으로 딛고 설 수 있던 자리 */
  last: Point;
  gone: number;
  far: number;
  until: number;
  hit: Set<number>;
  done: boolean;
}
export interface RollInput {
  mx: number;
  my: number;
  tap: boolean;
}

export const ROLL = { far: 130, ms: 240, rest: 700 } as const;
export const DOUGH = {
  speed: 480,
  bounces: 3,
  ms: 1400,
  turn: Math.PI / 3,
  fling: 380,
  after: 160,
} as const;
export const PUFF = { ms: 1600, lift: 40, speed: 130, slam: 50, rise: 220 } as const;
export const ICE = { far: 220, ms: 430, width: 30, stay: 2500, pace: 1.4, slip: 1000 } as const;
export const HONEY = { shed: 420, most: 3, pace: 0.8 } as const;
export const TOOT = { far: 260, ms: 420, lift: 14, r: 40, stay: 1200 } as const;
export const BOOM = { r: 70, far: 160 } as const;
export const FIRE = { ms: 3000, behind: 40, arc: Math.PI / 3, reach: 90 } as const;
/** 설 데가 없을 때 이만큼 안에 땅이 있으면 거기로 */
const NEAR = 30;

const toward = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** 걸을 때의 몸 */
export const gaitOf = (body: BodyId | null): Gait =>
  body === 'ice'
    ? { ...FEET, onWater: true }
    : body === 'honey'
      ? { ...FEET, climb: true, pace: HONEY.pace }
      : FEET;
/** 구르는 동안의 몸 */
const flying = (body: BodyId | null): Gait =>
  body === 'puff'
    ? { ...FEET, over: 'all' }
    : body === 'toot'
      ? { ...FEET, over: 'low' }
      : gaitOf(body);

export const startMove = (
  w: BodyWorld,
  body: BodyId | null,
  dir: number,
  t: number,
  far: number = body === 'ice' ? ICE.far : body === 'toot' ? TOOT.far : ROLL.far,
): BodyMove => {
  const at = { x: w.me.x, y: w.me.y };
  w.tell({ type: 'roll', at, dir });
  const m: BodyMove = {
    body,
    at: t,
    dir,
    bounces: 0,
    lift: 0,
    from: at,
    last: at,
    gone: 0,
    far,
    until: t + (body === 'dough' ? DOUGH.ms : body === 'puff' ? PUFF.ms : 1e6),
    hit: new Set(),
    done: false,
  };
  const back = (r: number) => ({
    x: at.x - Math.cos(dir) * r,
    y: at.y - Math.sin(dir) * r,
  });
  if (body === 'toot')
    w.trails.push({ ...back(16), r: TOOT.r, kind: 'fume', at: t, until: t + TOOT.stay });
  if (body === 'fire') {
    const p = back(FIRE.behind / 2);
    w.trails.push({ ...p, r: 20, kind: 'fire', at: t, until: t + 600 });
    for (const b of w.bodies()) if (gap(b, p) < 24 + b.r) w.burn(b.id, FIRE.ms);
  }
  if (body === 'honey' && w.stuck.length > 0) {
    for (const [i, id] of w.stuck.entries()) w.fling(id, dir + Math.PI + (i - 1) * 1.7, HONEY.shed);
    w.stuck.length = 0;
    w.tell({ type: 'shed', at, dir });
  }
  return m;
};

/** 구르기의 한 걸음 */
export function stepMove(w: BodyWorld, m: BodyMove, input: RollInput, t: number, dt: number): void {
  if (m.done) return;
  const { me } = w;
  const gait = flying(m.body);
  const push = Math.hypot(input.mx, input.my);
  let speed: number;
  if (m.body === 'dough') {
    speed = DOUGH.speed;
    if (push > 0.3) {
      const want = Math.atan2(input.my, input.mx);
      const off = Math.atan2(Math.sin(want - m.dir), Math.cos(want - m.dir));
      m.dir += Math.sign(off) * Math.min(Math.abs(off), (DOUGH.turn * dt) / 1000);
    }
  } else if (m.body === 'puff') {
    if (push > 0.2) m.dir = Math.atan2(input.my, input.mx);
    speed = PUFF.speed * (push > 0.2 ? Math.min(1, push) : 0.35);
    m.lift = PUFF.lift * Math.min(1, (t - m.at) / PUFF.rise, Math.max(0, m.until - t) / PUFF.rise);
    if (input.tap && t - m.at > 120) return stop(w, m, true);
  } else {
    const ms = m.body === 'ice' ? ICE.ms : m.body === 'toot' ? TOOT.ms : ROLL.ms;
    const base = m.body === 'ice' ? ICE.far : m.body === 'toot' ? TOOT.far : ROLL.far;
    speed = (base / ms) * 1000;
    if (m.body === 'toot') m.lift = Math.sin(Math.min(1, m.gone / m.far) * Math.PI) * TOOT.lift;
  }
  let left = Math.min(
    (speed * dt) / 1000,
    m.body === 'dough' || m.body === 'puff' ? 1e9 : m.far - m.gone,
  );
  while (left > 0.01 && !m.done) {
    const go = Math.min(5, left);
    left -= go;
    m.gone += go;
    const [x, y] = [me.x + Math.cos(m.dir) * go, me.y + Math.sin(m.dir) * go];
    const wall = w.block(x, y, me.r, gait);
    if (wall !== null) {
      if (m.body === 'dough') {
        bounce(w, m, wall, t);
        continue;
      }
      // 벽을 따라 미끄러진다
      if (w.block(x, me.y, me.r, gait) === null) me.x = x;
      else if (w.block(me.x, y, me.r, gait) === null) me.y = y;
      continue;
    }
    [me.x, me.y] = [x, y];
    touch(w, m);
    if (w.block(x, y, me.r, gaitOf(m.body)) === null) m.last = { x, y };
  }
  if (m.done) return;
  const timed = m.body === 'dough' || m.body === 'puff';
  if (timed ? t >= m.until : m.gone >= m.far - 0.01) stop(w, m, false);
}
/** 들어온 각 그대로 튕긴다 */
function bounce(w: BodyWorld, m: BodyMove, wall: number, t: number): void {
  const [nx, ny] = [Math.cos(wall), Math.sin(wall)];
  const [dx, dy] = [Math.cos(m.dir), Math.sin(m.dir)];
  const into = dx * nx + dy * ny;
  // 세 번을 다 튕겼으면 다음에 닿는 데서 철퍼덕
  if (m.bounces >= DOUGH.bounces) return stop(w, m, false);
  // 이미 멀어지는 쪽이면(모서리) 벽이 미는 쪽으로 나간다
  m.dir = into < 0 ? Math.atan2(dy - 2 * into * ny, dx - 2 * into * nx) : wall;
  m.bounces++;
  m.hit.clear();
  w.tell({ type: 'bounce', at: { x: w.me.x, y: w.me.y }, dir: wall, n: m.bounces });
  if (m.bounces >= DOUGH.bounces) m.until = Math.min(m.until, t + DOUGH.after);
}
/** 구르다 닿은 것 */
function touch(w: BodyWorld, m: BodyMove): void {
  if (m.body === 'puff' || m.body === 'toot') return;
  for (const b of w.bodies()) {
    if (b.still || m.hit.has(b.id) || gap(b, w.me) > b.r + w.me.r + 3) continue;
    m.hit.add(b.id);
    if (m.body === 'dough') {
      w.hurt(b.id, 1);
      w.fling(b.id, m.dir + Math.sign(Math.sin(toward(w.me, b) - m.dir)) * 0.35, DOUGH.fling);
    } else if (m.body === 'ice') w.stagger(b.id, 'slip', ICE.slip);
  }
}
/** 멎는다. slam: 엉덩방아 */
function stop(w: BodyWorld, m: BodyMove, slam: boolean): void {
  m.done = true;
  m.lift = 0;
  settle(w, m.body, m.last);
  const at = { x: w.me.x, y: w.me.y };
  if (!slam) {
    if (m.body === 'puff') w.tell({ type: 'land', at, dir: m.dir });
    return;
  }
  w.tell({ type: 'slam', at, dir: m.dir });
  for (const b of w.bodies())
    if (!b.still && gap(b, at) < PUFF.slam + b.r) {
      w.hurt(b.id, 2);
      w.fling(b.id, toward(at, b), 420);
    }
}
/** 설 수 없는 데면 가까운 땅으로, 없으면 마지막에 딛던 데로 */
export function settle(w: BodyWorld, body: BodyId | null, last: Point | null): boolean {
  const { me } = w;
  const gait = gaitOf(body);
  if (w.block(me.x, me.y, me.r, gait) === null) return false;
  const from = { x: me.x, y: me.y };
  const free = nearest(w, from, gait, last ? NEAR : 400) ?? last;
  if (!free) return false;
  [me.x, me.y] = [free.x, free.y];
  w.tell({ type: 'back', at: from, dir: toward(from, free) });
  return true;
}
function nearest(w: BodyWorld, p: Point, gait: Gait, most: number): Point | null {
  for (let r = 3; r <= most; r += 3)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const [x, y] = [p.x + Math.cos(a) * r, p.y + Math.sin(a) * r];
      if (w.block(x, y, w.me.r, gait) === null) return { x, y };
    }
  return null;
}

/** 셋째 가볍게: 불이면 입에서 뿜는다 */
export function third(w: BodyWorld, body: BodyId | null, dir: number): void {
  if (body !== 'fire') return;
  const at = { x: w.me.x, y: w.me.y };
  w.tell({ type: 'breath', at, dir });
  for (const b of w.bodies())
    if (gap(b, at) < FIRE.reach + b.r && apart(toward(at, b), dir) < FIRE.arc / 2) {
      w.hurt(b.id, 1);
      w.burn(b.id, FIRE.ms);
    }
}
/** 맞았다. 밀리나, 늘어나기만 하나, 그놈이 붙나 */
export function onHurt(w: BodyWorld, body: BodyId | null, by: number): 'push' | 'none' | 'stick' {
  if (body === 'dough') return 'none';
  if (body !== 'honey') return 'push';
  if (!w.stuck.includes(by) && w.stuck.length < HONEY.most) {
    w.stuck.push(by);
    w.grip(by);
  }
  return 'stick';
}

/** 얼음 위인가 */
export const onIce = (trails: readonly Trail[], p: Point): boolean =>
  trails.some((q) => q.kind === 'ice' && gap(q, p) < q.r);
/** 바닥에 남은 것들. flames: 모닥불처럼 늘 타는 것과 불붙은 졸개. 구름이 터졌으면 그 자리들 */
export function stepTrails(
  w: BodyWorld,
  flames: readonly (Point & { r: number })[],
  t: number,
): Point[] {
  const fires = [...flames, ...w.trails.filter((q) => q.kind === 'fire')];
  const booms: Point[] = [];
  const live = w.trails.filter((q) => {
    if (t >= q.until) return false;
    if (q.kind === 'ice')
      for (const b of w.bodies()) {
        if (!b.still && gap(b, q) < q.r) w.stagger(b.id, 'slip', ICE.slip);
      }
    if (q.kind !== 'fume') return true;
    if (!fires.some((f) => gap(f, q) < f.r + q.r)) {
      for (const b of w.bodies()) if (!b.still && gap(b, q) < q.r + b.r) w.shoo(b.id, q);
      return true;
    }
    booms.push({ x: q.x, y: q.y });
    return false;
  });
  w.trails.splice(0, w.trails.length, ...live);
  for (const at of booms) {
    w.tell({ type: 'boom', at });
    for (const b of w.bodies())
      if (!b.still && gap(b, at) < BOOM.r + b.r) {
        w.hurt(b.id, 2);
        w.fling(b.id, toward(at, b), 520);
      }
  }
  return booms;
}
