/**
 * 큰 빙어의 뱃속(jobs/belly.md): 벽을 세게 치면 간지러워 몸을 뒤집고, 방이 통째로 돌아 안의 것이 모두 쏟아진다.
 * 방은 가만히 있고 '아래'가 돈다. 자리는 방 한가운데가 0. 숫자는 손으로 정한 목표
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';

export type BellyRoom = 0 | 1 | 2;
export const TAU = Math.PI * 2;
export const R = 150;
/** 처음에 아래·오른쪽·위·왼쪽이던 벽 */
export const SIDE = { a: Math.PI / 2, b: 0, c: -Math.PI / 2, d: Math.PI } as const;

export const BELLY = {
  pull: 980,
  walk: 165,
  hop: 370,
  /** 휘두르기가 닿는 거리와 쉬는 시간 */
  swat: 60,
  rest: 260,
  charge: 380,
  slam: 170,
  roll: 640,
  flip: 760,
  /** 어지러운 동안만 떨어진다. 정신을 차리면 벽을 잡는다 */
  dizzy: 6000,
  grip: 7000,
  /** 주머니를 누른 것으로 치는 거리와 그대로 있어야 하는 시간 */
  zone: 112,
  hold: 200,
  after: 1700,
  /** 아가미: 닫힘·떨림·열림 */
  shut: 2600,
  shiver: 700,
  open: 1300,
  gill: 0.23,
  /** 아가미로 떨어졌다가 다시 삼켜지기까지 */
  lost: 1500,
  refill: 520,
} as const;

export interface Seg {
  a: Point;
  b: Point;
}
interface Plan {
  start: number;
  ember: number;
  need: number;
  /** 몇 번 바람을 내야 불이 붙나 */
  puffs: number;
  gills: readonly { at: number; shift: number }[];
  ribs: readonly Seg[];
  bugs: number;
  ice: number;
}
const seg = (ax: number, ay: number, bx: number, by: number): Seg => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});
/** 한가운데를 가로지른 가시뼈. 곧장 뒤집으면 여기 걸린다 */
const plate = (wide: number, lip: number): Seg[] => [
  seg(-wide, 0, wide, 0),
  seg(-wide, -lip, -wide, lip),
  seg(wide, -lip, wide, lip),
];
const spike = (at: number, long: number): Seg =>
  seg(Math.cos(at) * R, Math.sin(at) * R, Math.cos(at) * (R - long), Math.sin(at) * (R - long));
export const ROOMS: Readonly<Record<BellyRoom, Plan>> = {
  0: { start: SIDE.a, ember: SIDE.b, need: 5, puffs: 2, gills: [], ribs: [], bugs: 11, ice: 1 },
  1: {
    start: SIDE.a,
    ember: SIDE.c,
    need: 7,
    puffs: 2,
    gills: [{ at: SIDE.d, shift: 0 }],
    ribs: [...plate(80, 22), spike(-Math.PI / 4, 84)],
    bugs: 11,
    ice: 1,
  },
  2: {
    start: SIDE.c,
    ember: SIDE.a,
    need: 9,
    puffs: 3,
    gills: [
      { at: SIDE.d, shift: 0 },
      { at: SIDE.b, shift: 2300 },
    ],
    ribs: plate(84, 34),
    bugs: 11,
    ice: 2,
  },
};

export type BodyKind = 'me' | 'pup' | 'bug' | 'ice';
export interface Body extends Point {
  id: number;
  kind: BodyKind;
  vx: number;
  vy: number;
  r: number;
  w: number;
  /** 구른 각도 */
  spin: number;
  /** 땅을 딛고 있나 */
  stood: boolean;
  dizzy: number;
  /** 벽을 잡았나: 어느 자리, 언제까지 기어가고, 언제 놓치나 */
  grip: { at: number; dir: number; walk: number; until: number } | null;
  born: number;
  face: number;
}
export type Way = 'left' | 'right' | 'flip';
export interface Belly {
  room: BellyRoom;
  t: number;
  /** 아래쪽. 도는 동안은 사이의 값 */
  down: number;
  turn: { from: number; to: number; at: number; ms: number; way: Way } | null;
  slam: { from: Point; to: Point; at: number; way: Way } | null;
  me: Body;
  all: Body[];
  aim: Way;
  /** 꾹 누르기 시작한 때 */
  since: number | null;
  swatAt: number;
  turned: number;
  /** 주머니를 누른 무게와 넘은 때 */
  weight: number;
  heldAt: number | null;
  short: boolean;
  /** 낸 바람. 주머니는 바닥이 아닐 때 다시 부푼다 */
  puffs: number;
  flat: boolean;
  puffAt: number;
  litAt: number | null;
  /** 흰 담비. 방이 도는 동안은 벽 속에 */
  kit: { at: number; under: boolean; outAt: number; face: number; moving: boolean } | null;
  /** 아가미로 떨어진 때 */
  lostAt: number | null;
  gillFrom: number;
  spawnAt: number;
  turns: number;
  falls: number;
  over: boolean;
  next: number;
}
export type BellyEvent =
  | { type: 'swat'; at: Point; n: number }
  | { type: 'ready' }
  | { type: 'slam'; at: Point; way: Way }
  | { type: 'pour'; n: number }
  | { type: 'puff'; at: Point; n: number }
  | { type: 'lit'; at: Point }
  | { type: 'short'; at: Point; n: number }
  | { type: 'caught' }
  | { type: 'grab'; at: Point }
  | { type: 'shiver' }
  | { type: 'leak'; at: Point }
  | { type: 'lost'; at: Point }
  | { type: 'back' }
  | { type: 'gulp' }
  | { type: 'hop' }
  | { type: 'dig' }
  | { type: 'pop'; at: Point; n: number }
  | { type: 'over' };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const onWall = (a: number, off = 0): Point => ({
  x: Math.cos(a) * (R - off),
  y: Math.sin(a) * (R - off),
});
const same = (a: number, b: number) => Math.abs(wrap(a - b)) < 0.05;

function add(s: Belly, kind: BodyKind, at: Point): Body {
  const [r, w] = { me: [14, 0], pup: [10, 0], bug: [11, 1], ice: [17, 3] }[kind] as [
    number,
    number,
  ];
  const o: Body = {
    id: s.next++,
    kind,
    ...at,
    vx: 0,
    vy: 0,
    r,
    w,
    spin: 0,
    stood: false,
    dizzy: s.t + BELLY.dizzy,
    grip: null,
    born: s.t,
    face: 1,
  };
  s.all.push(o);
  return o;
}
export function startBelly(room: BellyRoom, rng: Rng, falls = 0): Belly {
  const plan = ROOMS[room];
  const s: Belly = {
    room,
    t: 0,
    down: plan.start,
    turn: null,
    slam: null,
    me: null as unknown as Body,
    all: [],
    aim: 'right',
    since: null,
    swatAt: -1e9,
    turned: 0,
    weight: 0,
    heldAt: null,
    short: true,
    puffs: 0,
    flat: false,
    puffAt: -1e9,
    litAt: null,
    kit: room ? { at: plan.start - 0.5, under: false, outAt: -1e9, face: 1, moving: false } : null,
    lostAt: null,
    gillFrom: 0,
    spawnAt: 0,
    turns: 0,
    falls,
    over: false,
    next: 1,
  };
  const up = plan.start + Math.PI;
  const side = up + Math.PI / 2;
  const at = (high: number, wide: number): Point => ({
    x: -Math.cos(up) * (R - 40) + Math.cos(up) * high + Math.cos(side) * wide,
    y: -Math.sin(up) * (R - 40) + Math.sin(up) * high + Math.sin(side) * wide,
  });
  s.me = add(s, 'me', at(4, 0));
  add(s, 'pup', at(4, 30));
  for (let i = 0; i < plan.ice; i++) add(s, 'ice', at(20, i ? 60 : -55));
  // 절반은 벌써 벽을 잡고 있다
  for (let i = 0; i < plan.bugs; i++) {
    const o = add(s, 'bug', at(24 + (i % 2) * 16, ((i % 5) - 2) * 24));
    if (i < 5) continue;
    const lean = (i % 2 ? 1 : -1) * (0.55 + (i - 5) * 0.13 + rng.next() * 0.1);
    grab(s, o, plan.start + lean, 0, 16000);
  }
  return s;
}
function grab(s: Belly, o: Body, at: number, walk: number, stay: number): void {
  o.grip = { at, dir: 1, walk: s.t + walk, until: s.t + stay };
  Object.assign(o, onWall(at, o.r));
  o.vx = o.vy = 0;
}
function loose(s: Belly, o: Body): void {
  o.grip = null;
  o.dizzy = s.t + BELLY.dizzy;
}

// ── 움직이는 셈 ─────────────────────────────────────

/** 선분에서 가장 가까운 점 */
function nearest(l: Seg, p: Point): Point {
  const [dx, dy] = [l.b.x - l.a.x, l.b.y - l.a.y];
  const k = Math.max(
    0,
    Math.min(1, ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / (dx * dx + dy * dy)),
  );
  return { x: l.a.x + dx * k, y: l.a.y + dy * k };
}
const BONE = 5;
function solve(s: Belly, h: number, pull: number): void {
  const plan = ROOMS[s.room];
  const [gx, gy] = [Math.cos(s.down), Math.sin(s.down)];
  const move = s.all.filter((o) => !o.grip && !(o === s.me && (s.slam || s.lostAt !== null)));
  const old = move.map((o) => ({ x: o.x, y: o.y }));
  for (const o of move) {
    o.vx += gx * pull * h;
    o.vy += gy * pull * h;
    const v = Math.hypot(o.vx, o.vy);
    if (v > 760) [o.vx, o.vy] = [(o.vx / v) * 760, (o.vy / v) * 760];
    o.x += o.vx * h;
    o.y += o.vy * h;
    o.stood = false;
  }
  const touch = new Set<Body>();
  const feel = (o: Body, nx: number, ny: number) => {
    touch.add(o);
    if (nx * gx + ny * gy < -0.35) o.stood = true;
  };
  for (let it = 0; it < 5; it++) {
    for (let i = 0; i < s.all.length; i++) {
      const a = s.all[i]!;
      if (a === s.me && (s.slam || s.lostAt !== null)) continue;
      for (let j = i + 1; j < s.all.length; j++) {
        const b = s.all[j]!;
        if (b === s.me && s.slam) continue;
        // 강아지는 아무도 안 민다
        if (a.kind === 'pup' || b.kind === 'pup') continue;
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const d = Math.hypot(dx, dy) || 0.01;
        const deep = a.r + b.r - d;
        if (deep <= 0) continue;
        const [nx, ny] = [dx / d, dy / d];
        const heavy = (o: Body) => (o.grip ? 0 : o.kind === 'ice' ? 0.4 : o === s.me ? 0.35 : 1);
        const sum = heavy(a) + heavy(b);
        if (!sum) continue;
        const ka = (deep * heavy(a)) / sum;
        const kb = (deep * heavy(b)) / sum;
        a.x -= nx * ka;
        a.y -= ny * ka;
        b.x += nx * kb;
        b.y += ny * kb;
        feel(a, -nx, -ny);
        feel(b, nx, ny);
      }
    }
    for (const o of move) {
      for (const l of plan.ribs) {
        const q = nearest(l, o);
        const [dx, dy] = [o.x - q.x, o.y - q.y];
        const d = Math.hypot(dx, dy) || 0.01;
        const deep = o.r + BONE - d;
        if (deep <= 0) continue;
        o.x += (dx / d) * deep;
        o.y += (dy / d) * deep;
        feel(o, dx / d, dy / d);
      }
      const d = Math.hypot(o.x, o.y);
      if (d <= R - o.r) continue;
      const k = (R - o.r) / d;
      feel(o, -o.x / d, -o.y / d);
      o.x *= k;
      o.y *= k;
    }
  }
  move.forEach((o, i) => {
    const p = old[i]!;
    // 겹친 것을 밀어낸 만큼 튀어 나가지는 않는다
    const [vx, vy] = [(o.x - p.x) / h, (o.y - p.y) / h];
    const v = Math.hypot(vx, vy);
    const k = v > 620 ? 620 / v : 1;
    const drag = !touch.has(o) ? 1 : o.kind === 'ice' ? 0.997 : 0.991;
    o.vx = vx * k * drag;
    o.vy = vy * k * drag;
    o.spin += ((o.vx * -gy + o.vy * gx) * h * -1) / o.r;
  });
}
/** 스스로 걷는 것: 딛고 있으면 비탈에도 선다 */
function stride(s: Belly, o: Body, want: number): void {
  // 화면의 오른쪽
  const [rx, ry] = [Math.sin(s.down), -Math.cos(s.down)];
  const [gx, gy] = [Math.cos(s.down), Math.sin(s.down)];
  const side = o.vx * rx + o.vy * ry;
  if (want) o.face = Math.sign(want);
  if (o.stood && !want) {
    const fall = o.vx * gx + o.vy * gy;
    // 뛰어오르는 중이면 그대로
    if (fall > -60) o.vx = o.vy = 0;
    return;
  }
  const k = o.stood ? 0.4 : 0.09;
  const to = side + (want * BELLY.walk - side) * k;
  o.vx += rx * (to - side);
  o.vy += ry * (to - side);
}

// ── 아가미 ──────────────────────────────────────

const CYCLE = BELLY.shut + BELLY.shiver + BELLY.open;
export type GillDo = 'shut' | 'shiver' | 'open';
export function gillDoes(s: Belly, i: number): GillDo {
  const g = ROOMS[s.room].gills[i]!;
  const q = (((s.t - s.gillFrom + g.shift) % CYCLE) + CYCLE) % CYCLE;
  return q < BELLY.shut ? 'shut' : q < BELLY.shut + BELLY.shiver ? 'shiver' : 'open';
}
function leak(s: Belly, out: BellyEvent[]): void {
  ROOMS[s.room].gills.forEach((g, i) => {
    if (s.turn || !same(s.down, g.at) || gillDoes(s, i) !== 'open') return;
    for (const o of [...s.all]) {
      if (o.kind === 'pup' || o.grip || Math.hypot(o.x, o.y) < R - o.r - 4) continue;
      if (Math.abs(wrap(Math.atan2(o.y, o.x) - g.at)) > BELLY.gill) continue;
      if (o === s.me) {
        if (s.slam || s.lostAt !== null || s.litAt !== null) continue;
        s.lostAt = s.t;
        s.falls++;
        s.since = null;
        out.push({ type: 'lost', at: onWall(g.at) });
      } else {
        s.all = s.all.filter((q) => q !== o);
        out.push({ type: 'leak', at: onWall(g.at) });
      }
    }
  });
}

// ── 한 걸음 ──────────────────────────────────────

/** 그쪽을 치면 어느 벽이 바닥이 되나 */
export const floorOf = (s: Belly, way: Way): number => {
  const now = s.turn?.to ?? s.down;
  return wrap(
    way === 'flip' ? now + Math.PI : way === 'right' ? now - Math.PI / 2 : now + Math.PI / 2,
  );
};
function startSlam(s: Belly, way: Way): void {
  const { me } = s;
  // 뒤집을 때는 제자리에서 뛰었다가 바닥을 찍는다
  const to = way === 'flip' ? onWall(s.down, me.r) : onWall(floorOf(s, way), me.r);
  s.slam = { from: { x: me.x, y: me.y }, to, at: s.t, way };
  me.grip = null;
}
function hitWall(s: Belly, out: BellyEvent[]): void {
  const { way, to } = s.slam!;
  const { me } = s;
  s.slam = null;
  Object.assign(me, to, { vx: 0, vy: 0 });
  // 지나간 둘레의 매달린 놈은 떨어진다
  for (const o of s.all) if (o.grip && Math.hypot(o.x - me.x, o.y - me.y) < 90) loose(s, o);
  const from = s.down;
  const goal = floorOf(s, way);
  const by = way === 'flip' ? Math.PI : way === 'right' ? -Math.PI / 2 : Math.PI / 2;
  s.turn = { from, to: goal, at: s.t, ms: way === 'flip' ? BELLY.flip : BELLY.roll, way };
  s.turn.to = from + by;
  s.turns++;
  s.short = false;
  let n = 0;
  const [ux, uy] = [-Math.cos(from), -Math.sin(from)];
  for (const o of s.all) {
    if (o.grip) continue;
    n++;
    o.dizzy = s.t + BELLY.dizzy;
    const k = way === 'flip' ? 330 : 70;
    o.vx += ux * k;
    o.vy += uy * k;
  }
  out.push({ type: 'slam', at: to, way }, { type: 'pour', n });
  if (s.kit) {
    s.kit.under = true;
    out.push({ type: 'dig' });
  }
}
function rolling(s: Belly): number {
  const t = s.turn!;
  const q = Math.min(1, (s.t - t.at) / t.ms);
  const e = q * q * (3 - 2 * q);
  s.down = t.from + (t.to - t.from) * e;
  if (q < 1) return t.way === 'flip' ? 0.35 : 1;
  s.down = wrap(t.to);
  s.turn = null;
  s.turned = s.t;
  // 막 쏟아진 때에 바로 열리지는 않는다
  ROOMS[s.room].gills.forEach((g, i) => {
    if (!same(g.at, s.down)) return;
    const wait = s.falls >= 2 ? 0 : 500;
    if (gillDoes(s, i) !== 'shut' || left(s, i) < 1300) s.gillFrom = s.t + g.shift - wait;
  });
  return 1;
}
/** 아가미가 떨리기까지 남은 시간 */
function left(s: Belly, i: number): number {
  const g = ROOMS[s.room].gills[i]!;
  const q = (((s.t - s.gillFrom + g.shift) % CYCLE) + CYCLE) % CYCLE;
  return Math.max(0, BELLY.shut - q);
}
/** 정신을 차린 놈은 벽을 기어올라 매달린다. 오래 매달리면 놓친다 */
function wake(s: Belly, dt: number, rng: Rng, out: BellyEvent[]): void {
  for (const o of s.all) {
    if (o.kind !== 'bug') continue;
    if (o.grip) {
      const { grip } = o;
      if (s.t > grip.until) {
        loose(s, o);
        continue;
      }
      if (s.t < grip.walk && !s.turn) {
        const next = grip.at + (grip.dir * 46 * (dt / 1000)) / R;
        // 가시뼈가 박힌 데와 바닥에서 너무 먼 데는 안 간다
        const blocked =
          Math.abs(wrap(next - s.down)) > 1.25 ||
          ROOMS[s.room].ribs.some((l) => {
            const q = nearest(l, onWall(next, o.r));
            const p = onWall(next, o.r);
            return Math.hypot(q.x - p.x, q.y - p.y) < o.r + BONE;
          });
        if (blocked) grip.walk = s.t;
        else grip.at = next;
        Object.assign(o, onWall(grip.at, o.r));
        o.face = -grip.dir;
      }
      continue;
    }
    if (s.t < o.dizzy || s.turn || Math.hypot(o.x, o.y) < R - o.r - 3) continue;
    const a = Math.atan2(o.y, o.x);
    const lean = wrap(a - s.down);
    grab(s, o, a, 1200 + rng.next() * 1100, BELLY.grip + rng.next() * 3000);
    o.grip!.dir = Math.abs(lean) < 0.12 ? (rng.next() < 0.5 ? 1 : -1) : Math.sign(lean);
    out.push({ type: 'grab', at: { x: o.x, y: o.y } });
  }
}
function press(s: Belly, out: BellyEvent[]): void {
  const plan = ROOMS[s.room];
  const at = onWall(plan.ember);
  s.weight = 0;
  if (s.turn || !same(s.down, plan.ember) || s.litAt !== null) {
    s.heldAt = null;
    if (!same(s.down, plan.ember)) s.flat = false;
    return;
  }
  if (s.flat) return;
  for (const o of s.all)
    if (!o.grip && Math.hypot(o.x - at.x, o.y - at.y) < BELLY.zone) s.weight += o.w;
  if (s.weight >= plan.need) {
    s.heldAt ??= s.t;
    if (s.t - s.heldAt < BELLY.hold) return;
    s.puffs++;
    s.flat = true;
    s.short = true;
    s.heldAt = null;
    s.puffAt = s.t;
    const done = s.puffs >= plan.puffs;
    if (done) s.litAt = s.t;
    const [ux, uy] = [-Math.cos(s.down), -Math.sin(s.down)];
    for (const o of s.all) {
      if (o.grip) loose(s, o);
      // 놀라서 금세 벽을 잡는다
      if (!done) o.dizzy = s.t + 900 + (o.id % 6) * 260;
      o.vx += ux * (360 + (o.id % 5) * 50) + uy * ((o.id % 7) - 3) * 40;
      o.vy += uy * (360 + (o.id % 5) * 50) - ux * ((o.id % 7) - 3) * 40;
    }
    s.since = null;
    out.push(done ? { type: 'lit', at } : { type: 'puff', at, n: s.puffs });
    return;
  }
  s.heldAt = null;
  if (!s.short && s.t - s.turned > 1000) {
    s.short = true;
    out.push({ type: 'short', at, n: s.weight });
  }
}
/** 흰 담비: 매달린 놈의 발밑에서 솟아올라 떼어 준다 */
function burrow(s: Belly, dt: number, out: BellyEvent[]): void {
  const { kit, me } = s;
  if (!kit || s.turn) return;
  const mine = Math.atan2(me.y, me.x);
  if (kit.under) {
    if (s.t - s.turned < 420) return;
    const near = (o: Body) => Math.abs(wrap(Math.atan2(o.y, o.x) - s.down));
    const [prey] = s.all.filter((o) => o.grip && near(o) < 1.7).sort((a, b) => near(a) - near(b));
    kit.at = prey ? Math.atan2(prey.y, prey.x) : wrap(s.down + 0.35);
    kit.under = false;
    kit.outAt = s.t;
    const at = onWall(kit.at);
    let n = 0;
    for (const o of s.all) {
      if (!o.grip || Math.hypot(o.x - at.x, o.y - at.y) > 52) continue;
      loose(s, o);
      n++;
      o.vx -= Math.cos(kit.at) * 260;
      o.vy -= Math.sin(kit.at) * 260;
    }
    out.push({ type: 'pop', at, n });
    return;
  }
  const gap = wrap(mine - kit.at);
  kit.moving = s.t - kit.outAt > 500 && s.lostAt === null && Math.abs(gap) > 0.3;
  if (!kit.moving) return;
  kit.at = wrap(kit.at + (Math.sign(gap) * 1.5 * dt) / 1000);
  kit.face = -Math.sign(gap);
}
/** 뼈에 걸린 것 */
const onPlate = (s: Belly) =>
  s.all.filter((o) => o.w > 0 && !o.grip && Math.hypot(o.x, o.y) < 78).length;
function feed(s: Belly, out: BellyEvent[]): void {
  const plan = ROOMS[s.room];
  if (s.litAt !== null || s.t < s.spawnAt) return;
  const bugs = s.all.filter((o) => o.kind === 'bug').length;
  const ice = s.all.filter((o) => o.kind === 'ice').length;
  if (bugs >= plan.bugs && ice >= plan.ice) return;
  s.spawnAt = s.t + BELLY.refill;
  const [ux, uy] = [-Math.cos(s.down), -Math.sin(s.down)];
  const side = (s.next % 3) - 1;
  add(s, ice < plan.ice ? 'ice' : 'bug', {
    x: ux * 44 - uy * side * 30,
    y: uy * 44 + ux * side * 30,
  });
  out.push({ type: 'gulp' });
}

export interface BellyInput {
  /** -1 ~ 1, 화면의 오른쪽이 + */
  x: number;
  aim: Way | null;
  pressed: boolean;
  held: boolean;
  hop: boolean;
}
export function stepBelly(s: Belly, input: BellyInput, dt: number, rng: Rng): BellyEvent[] {
  const out: BellyEvent[] = [];
  if (s.over) return out;
  s.t += dt;
  const { me } = s;
  const lost = s.lostAt !== null;
  const free = !lost && !s.slam && !s.turn && s.litAt === null;
  if (input.aim) s.aim = input.aim;
  if (lost && s.t - s.lostAt! > BELLY.lost) {
    s.lostAt = null;
    const [ux, uy] = [-Math.cos(s.down), -Math.sin(s.down)];
    Object.assign(me, { x: ux * 44, y: uy * 44, vx: 0, vy: 0 });
    // 돌아오자마자 또 새지는 않는다
    s.gillFrom = s.t;
    out.push({ type: 'back' });
  }
  if (free && input.pressed && s.t - s.swatAt > BELLY.rest) {
    s.swatAt = s.t;
    const hit = s.all.filter(
      (o) => o.w > 0 && Math.hypot(o.x - me.x, o.y - me.y) < BELLY.swat + o.r,
    );
    const [ux, uy] = [-Math.cos(s.down), -Math.sin(s.down)];
    for (const o of hit) {
      loose(s, o);
      const a = Math.atan2(o.y - me.y, o.x - me.x);
      const k = o.kind === 'ice' ? 0.6 : 1;
      o.vx += (Math.cos(a) * 150 + ux * 190) * k;
      o.vy += (Math.sin(a) * 150 + uy * 190) * k;
    }
    out.push({ type: 'swat', at: { x: me.x, y: me.y }, n: hit.length });
  }
  if (!free) s.since = null;
  else if (input.held) {
    const before = s.since !== null && s.t - dt - s.since >= BELLY.charge;
    s.since ??= s.t;
    if (!before && s.t - s.since >= BELLY.charge) out.push({ type: 'ready' });
  } else if (s.since !== null) {
    if (s.t - s.since >= BELLY.charge) startSlam(s, s.aim);
    s.since = null;
  }
  if (free && input.hop && me.stood) {
    me.vx -= Math.cos(s.down) * BELLY.hop;
    me.vy -= Math.sin(s.down) * BELLY.hop;
    out.push({ type: 'hop' });
  }
  if (s.slam) {
    const q = Math.min(1, (s.t - s.slam.at) / BELLY.slam);
    const { from, to, way } = s.slam;
    const up = way === 'flip' ? Math.sin(q * Math.PI) * 46 : Math.sin(q * Math.PI) * 26;
    me.x = from.x + (to.x - from.x) * q - Math.cos(s.down) * up;
    me.y = from.y + (to.y - from.y) * q - Math.sin(s.down) * up;
    if (q >= 1) hitWall(s, out);
  }
  const pull = s.turn ? rolling(s) : 1;
  const n = Math.max(1, Math.ceil(dt / 8.5));
  for (let i = 0; i < n; i++) {
    if (free && me.stood) stride(s, me, s.since !== null ? input.x * 0.5 : input.x);
    else if (free) stride(s, me, input.x);
    const pup = s.all.find((o) => o.kind === 'pup')!;
    const gap = (me.x - pup.x) * Math.sin(s.down) - (me.y - pup.y) * Math.cos(s.down);
    if (!s.turn) stride(s, pup, Math.abs(gap) > 34 ? Math.sign(gap) : 0);
    solve(s, dt / n / 1000, BELLY.pull * pull);
  }
  wake(s, dt, rng, out);
  burrow(s, dt, out);
  leak(s, out);
  press(s, out);
  feed(s, out);
  // 곧장 뒤집었더니 뼈에 걸렸다
  if (!s.turn && s.turned && s.t - s.turned >= 700 && s.t - s.turned - dt < 700)
    if (ROOMS[s.room].ribs.length && onPlate(s) >= 4) out.push({ type: 'caught' });
  ROOMS[s.room].gills.forEach((g, i) => {
    if (same(g.at, s.down) && left(s, i) === 0 && left({ ...s, t: s.t - dt }, i) > 0)
      out.push({ type: 'shiver' });
  });
  if (s.litAt !== null && s.t - s.litAt > BELLY.after) {
    s.over = true;
    out.push({ type: 'over' });
  }
  return out;
}
