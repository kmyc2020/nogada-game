/**
 * 우기는 잔치(M9-110 §2.1): 좌판을 들고 뛰며 넉살보다 먼저 팔기.
 * 손님은 더 가까운 펼친 좌판으로 간다. 그림도 소리도 모른다
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import { bend, bent, has, type Bend, type Live } from './bend';

export const MARKET = { w: 620, h: 520 } as const;
/** 평상·우물. 빨랫줄은 밑으로 지나다닌다 */
export const BENCH = { x: 200, y: 200, w: 70, h: 40 } as const;
export const WELL = { x: 400, y: 300, r: 24 } as const;
export const LINE = { x: 260, y: 366, w: 100, h: 8 } as const;
export const DOORS: readonly Point[] = [
  { x: 30, y: 260 },
  { x: 310, y: 495 },
  { x: 590, y: 260 },
];
export const ME = { speed: 168, carry: 140, run: 1.35, lift: 200, drop: 450, reach: 46 } as const;
export const HIM = { speed: 126, lift: 260, drop: 560, think: 380, ahead: 46, close: 30 } as const;
export const GUEST = { speed: 62, near: 26, pick: 700, warn: 1500, look: 1300 } as const;
const GOOD_SPEED = 50;
const FRIEND_MS = 2600;

export type Side = 'me' | 'him';
export interface Seller extends Point {
  side: Side;
  vx: number;
  vy: number;
  face: number;
  moving: boolean;
  hold: boolean;
  stall: Point;
  /** 들거나 놓는 중 */
  act: { kind: 'lift' | 'drop'; from: number; until: number } | null;
  /** 납작해졌거나 뻗은 때까지 */
  downUntil: number;
  safeUntil: number;
  sold: number;
}
export interface Guest extends Point {
  id: number;
  mode: 'come' | 'pick' | 'leave' | 'lost';
  since: number;
  /** 이쪽 좌판이 더 가깝게 보인다 */
  bound: Side | null;
  /** 누구의 얼굴인가 */
  mask: Side | null;
  /** 삿갓을 깊이 쓴 맨 처음 손님 */
  first: boolean;
  friend: boolean;
  at: Side | null;
  out: Point;
  bag: number | null;
  face: number;
  /** 들어와서 둘러보기 시작하는 때. 그 전에는 안으로 걷기만 한다 */
  eyes: number;
}
export interface Good extends Point {
  id: number;
  to: Side;
  wait: number;
}
export type StallEvent =
  | { type: 'coming'; door: number }
  | { type: 'enter'; id: number }
  | { type: 'lift' | 'drop'; side: Side }
  | { type: 'sold'; side: Side; x: number; y: number; n: number; good: boolean }
  | { type: 'flat' | 'fall'; side: Side }
  | { type: 'back'; side: Side; x: number; y: number }
  | { type: 'far' }
  | { type: 'end'; side: Side };

export interface Stall {
  t: number;
  me: Seller;
  him: Seller;
  himIn: boolean;
  guests: Guest[];
  goods: Good[];
  bends: Live[];
  goal: number;
  /** 다음 손님이 들어올 때와 문 */
  next: { at: number; door: number; told: boolean };
  every: number;
  ids: number;
  mind: { at: number; to: Point | null; turnUntil: number; dir: number };
  end: Side | null;
  events: StallEvent[];
}
const seller = (side: Side, x: number, y: number): Seller => ({
  side,
  x,
  y,
  vx: 0,
  vy: 0,
  face: side === 'me' ? 1 : -1,
  moving: false,
  hold: false,
  stall: { x, y: y - 26 },
  act: null,
  downUntil: 0,
  safeUntil: 0,
  sold: 0,
});

/** lone: 맨 처음 손님 하나를 혼자 맞는 그날의 처음 */
export function openStall(goal: number, lone: boolean): Stall {
  return {
    t: 0,
    me: seller('me', 250, 310),
    him: seller('him', lone ? 660 : 420, lone ? 130 : 200),
    himIn: !lone,
    guests: [],
    goods: [],
    bends: [],
    goal,
    next: { at: lone ? 1600 : 1200, door: lone ? 0 : 2, told: false },
    every: lone ? 6000 : 5200,
    ids: 0,
    mind: { at: 0, to: null, turnUntil: 0, dir: 0 },
    end: null,
    events: [],
  };
}
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const sellerOf = (s: Stall, side: Side) => (side === 'me' ? s.me : s.him);
const stallKey = (side: Side) => (side === 'me' ? 'myStall' : 'theirStall') as 'myStall';
const bodyKey = (side: Side) => (side === 'me' ? 'me' : 'them') as 'me';
/** 펼쳐 놓은 좌판인가 */
export const open = (o: Seller) => !o.hold && o.act === null;

/** 손님 눈에 그 좌판까지의 거리 */
export function pull(s: Stall, g: Point & { bound: Side | null }, side: Side): number {
  const o = sellerOf(s, side);
  if (!open(o) || (side === 'him' && !s.himIn)) return Infinity;
  if (has(s.bends, stallKey(side), 'small', s.t)) return Infinity;
  const d = far(g, o.stall);
  const wide = has(s.bends, stallKey(side), 'big', s.t) ? 60 : 0;
  return Math.max(0, d - wide) * (g.bound === side ? 0.45 : 1);
}
export function choice(s: Stall, g: Guest): Side | null {
  const [a, b] = [pull(s, g, 'me'), pull(s, g, 'him')];
  if (a === Infinity && b === Infinity) return null;
  return a <= b ? 'me' : 'him';
}

/** 막는 것 밖으로 */
function clear(s: Stall, p: Point, r: number): void {
  {
    const b = BENCH;
    const nx = Math.max(b.x, Math.min(b.x + b.w, p.x));
    const ny = Math.max(b.y, Math.min(b.y + b.h, p.y));
    const d = Math.hypot(p.x - nx, p.y - ny);
    if (d < r && d > 0.01) {
      p.x = nx + ((p.x - nx) / d) * r;
      p.y = ny + ((p.y - ny) / d) * r;
    } else if (d < r) p.y = p.y < b.y + b.h / 2 ? b.y - r : b.y + b.h + r;
  }
  const rounds = [{ ...WELL }] as (Point & { r: number })[];
  if (has(s.bends, 'theirStall', 'big', s.t) && open(s.him)) rounds.push({ ...s.him.stall, r: 44 });
  for (const c of rounds) {
    const d = far(p, c) || 1;
    if (d >= c.r + r) continue;
    p.x = c.x + ((p.x - c.x) / d) * (c.r + r);
    p.y = c.y + ((p.y - c.y) / d) * (c.r + r);
  }
  p.x = Math.max(16, Math.min(MARKET.w - 16, p.x));
  p.y = Math.max(70, Math.min(MARKET.h - 16, p.y));
}
const LUMPS = [
  { x: BENCH.x + BENCH.w / 2, y: BENCH.y + BENCH.h / 2, w: BENCH.w / 2 + 13, h: BENCH.h / 2 + 13 },
  { x: WELL.x, y: WELL.y, w: WELL.r + 12, h: WELL.r + 12 },
];
type Lump = (typeof LUMPS)[number];
/** 그 사이를 이 덩어리가 막는가 (앞쪽 reach까지만) */
function blocks(c: Lump, a: Point, b: Point, reach = 999): boolean {
  const d = far(a, b);
  const n = Math.ceil(Math.min(d, reach) / 9);
  for (let i = 1; i < n; i++) {
    const k = (i * 9) / (d || 1);
    if (
      Math.abs(a.x + (b.x - a.x) * k - c.x) < c.w - 2 &&
      Math.abs(a.y + (b.y - a.y) * k - c.y) < c.h - 2
    )
      return true;
  }
  return false;
}
/** 덩어리에 붙지 않게 가까운 변 밖으로 */
export function outside(p: Point): Point {
  const out = { ...p };
  for (const c of LUMPS) {
    const [dx, dy] = [out.x - c.x, out.y - c.y];
    if (Math.abs(dx) >= c.w || Math.abs(dy) >= c.h) continue;
    if (c.w - Math.abs(dx) < c.h - Math.abs(dy)) out.x = c.x + (dx < 0 ? -c.w : c.w);
    else out.y = c.y + (dy < 0 ? -c.h : c.h);
  }
  return out;
}
/** 앞을 막은 것의 가까운 모서리로 돌아가는 쪽 */
export function heading(from: Point, to: Point): number {
  for (const c of LUMPS) {
    if (!blocks(c, from, to, 130)) continue;
    let best = { cost: Infinity, x: to.x, y: to.y };
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const at = { x: c.x + sx * (c.w + 4), y: c.y + sy * (c.h + 4) };
        const step = far(from, at);
        if (step < 5) continue;
        const cost =
          step + far(at, to) + (blocks(c, from, at) ? 400 : 0) + (blocks(c, at, to) ? 120 : 0);
        if (cost < best.cost) best = { cost, ...at };
      }
    return Math.atan2(best.y - from.y, best.x - from.x);
  }
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function guest(s: Stall, at: Point, o: Partial<Guest> = {}): Guest {
  const g: Guest = {
    id: s.ids++,
    x: at.x,
    y: at.y,
    mode: 'come',
    since: s.t,
    bound: null,
    mask: null,
    first: false,
    friend: false,
    at: null,
    out: at,
    bag: null,
    face: 1,
    eyes: s.t,
    ...o,
  };
  s.guests.push(g);
  return g;
}
/** 구경꾼 하나가 내 편이 되어 들어온다 */
export function befriend(s: Stall): Guest {
  return guest(s, { x: 310, y: 74 }, { bound: 'me', friend: true, since: s.t + FRIEND_MS / 4 });
}
/** 말 하나가 판을 바꾼다 */
export function apply(s: Stall, bends: readonly Bend[]): void {
  for (const b of bends) {
    const side: Side = b.on === 'me' || b.on === 'myStall' ? 'me' : 'him';
    if (b.kind === 'face' || b.kind === 'call') {
      const n = b.kind === 'face' ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const door = DOORS[(i * 2 + (side === 'me' ? 0 : 1)) % 3]!;
        guest(
          s,
          { x: door.x + (i - 1) * 16, y: door.y + (i % 2) * 18 - 9 },
          { bound: side, mask: b.kind === 'face' ? side : null, since: s.t + i * 350 },
        );
      }
    }
    if (b.kind === 'walk') {
      const from = sellerOf(s, side);
      const at = from.hold ? from : from.stall;
      for (let i = 0; i < 3; i++)
        s.goods.push({
          id: s.ids++,
          x: at.x + (i - 1) * 14,
          y: at.y + 8,
          to: side === 'me' ? 'him' : 'me',
          wait: s.t + 500 + i * 500,
        });
    }
    if (b.kind === 'freeze') sellerOf(s, side).downUntil = s.t + (b.ms ?? 2000);
    s.bends.push(bend(b, s.t));
  }
}

function begin(s: Stall, o: Seller, kind: 'lift' | 'drop', ms: number) {
  o.act = { kind, from: s.t, until: s.t + ms };
  if (kind === 'drop') {
    o.hold = false;
    o.stall = outside({ x: o.x + o.face * 4, y: o.y - 22 });
  }
  s.events.push({ type: kind, side: o.side });
}
function settle(s: Stall, o: Seller) {
  if (!o.act || s.t < o.act.until) return;
  if (o.act.kind === 'lift') o.hold = true;
  o.act = null;
}

export interface StallInput {
  x: number;
  y: number;
  run: boolean;
  use: boolean;
}
export const REST: StallInput = { x: 0, y: 0, run: false, use: false };

function walk(s: Stall, o: Seller, vx: number, vy: number, dt: number) {
  const b = bent(s.bends, bodyKey(o.side), s.t);
  const k = b.slip ? 1 - Math.exp(-dt / 330) : 1;
  o.vx += (vx * b.pace - o.vx) * k;
  o.vy += (vy * b.pace - o.vy) * k;
  o.x += (o.vx * dt) / 1000;
  o.y += (o.vy * dt) / 1000;
  o.moving = Math.hypot(vx, vy) > 10;
  if (Math.abs(vx) > 12) o.face = Math.sign(vx);
  if (!b.fly) clear(s, o, 11 * b.size);
  else {
    o.x = Math.max(16, Math.min(MARKET.w - 16, o.x));
    o.y = Math.max(70, Math.min(MARKET.h - 16, o.y));
  }
}

function stepMe(s: Stall, input: StallInput, dt: number) {
  const o = s.me;
  settle(s, o);
  if (s.t < o.downUntil) return walk(s, o, 0, 0, dt);
  if (input.use && !o.act) {
    if (o.hold) begin(s, o, 'drop', ME.drop);
    else if (far(o, o.stall) < ME.reach) begin(s, o, 'lift', ME.lift);
    else s.events.push({ type: 'far' });
  }
  const len = Math.max(1, Math.hypot(input.x, input.y));
  const v = o.act ? 0 : (o.hold ? ME.carry : ME.speed) * (input.run ? ME.run : 1);
  walk(s, o, (input.x / len) * v, (input.y / len) * v, dt);
  // 요만해진 나는 밟힌다
  if (!has(s.bends, 'me', 'small', s.t) || s.t < o.safeUntil) return;
  for (const p of [s.him, ...s.guests.filter((g) => g.mode !== 'pick')])
    if (far(p, o) < 13) {
      o.downUntil = s.t + 800;
      o.safeUntil = s.t + 2600;
      s.events.push({ type: 'flat', side: 'me' });
      return;
    }
}

/** 넉살(과 시험의 봇)의 머리: 뺏길 손님의 앞을 노린다. 가만있어도 되면 null */
export function plan(s: Stall, side: Side, ahead: number): Point | null {
  const o = sellerOf(s, side);
  const rival = sellerOf(s, side === 'me' ? 'him' : 'me');
  const heads = s.guests
    .filter((g) => (g.mode === 'come' || g.mode === 'lost') && s.t >= g.since)
    .map((g) => {
      const mine = choice(s, g) === side;
      const goal = open(rival) ? rival.stall : { x: 310, y: 280 };
      return { g, mine, goal, d: far(g, goal) };
    })
    .sort((a, b) => a.d - b.d);
  const lost = heads.find((h) => !h.mine && far(o, h.g) / 126 < h.d / GUEST.speed + 1.2);
  if (lost) {
    const dir = Math.atan2(lost.goal.y - lost.g.y, lost.goal.x - lost.g.x);
    const to = outside({
      x: lost.g.x + Math.cos(dir) * Math.min(ahead, lost.d),
      y: lost.g.y + Math.sin(dir) * Math.min(ahead, lost.d) + 22,
    });
    clear(s, to, 14);
    return to;
  }
  if (heads.length > 0) return null;
  // 아무도 없으면 다음 문 쪽으로 미리
  if (!s.next.told) return null;
  const door = DOORS[s.next.door]!;
  const to = { x: door.x + (310 - door.x) * 0.3, y: door.y + (280 - door.y) * 0.3 + 20 };
  return far(o.stall, to) > 70 ? to : null;
}
function stepHim(s: Stall, dt: number) {
  const o = s.him;
  if (!s.himIn) return;
  settle(s, o);
  const b = bent(s.bends, 'them', s.t);
  if (s.t < o.downUntil || b.still) return walk(s, o, 0, 0, dt);
  if (o.act) return walk(s, o, 0, 0, dt);
  const { mind } = s;
  if (s.t >= mind.at) {
    mind.at = s.t + HIM.think;
    mind.to = plan(s, 'him', far(o, s.me.stall) < 90 ? HIM.close : HIM.ahead);
    if (mind.to && !o.hold) return begin(s, o, 'lift', b.size < 1 ? 1500 : HIM.lift);
    if (!mind.to && o.hold) return begin(s, o, 'drop', HIM.drop);
  }
  if (!mind.to || !o.hold) return walk(s, o, 0, 0, dt);
  if (far(o, mind.to) < 9) {
    begin(s, o, 'drop', HIM.drop);
    mind.at = s.t + HIM.drop + 250;
    return;
  }
  const dir = b.fly ? Math.atan2(mind.to.y - o.y, mind.to.x - o.x) : heading(o, mind.to);
  const turn = Math.abs(Math.atan2(Math.sin(dir - mind.dir), Math.cos(dir - mind.dir)));
  if (turn > 0.7) mind.turnUntil = s.t + 300;
  mind.dir = dir;
  const v = HIM.speed * (s.t < mind.turnUntil ? 0.6 : 1);
  walk(s, o, Math.cos(dir) * v, Math.sin(dir) * v, dt);
}

function sell(s: Stall, side: Side, at: Point, good = false) {
  const o = sellerOf(s, side);
  o.sold++;
  s.events.push({ type: 'sold', side, x: at.x, y: at.y, n: o.sold, good });
  if (s.end || !s.himIn || o.sold < s.goal) return;
  s.end = side;
  s.events.push({ type: 'end', side });
}
function stepGuests(s: Stall, dt: number) {
  for (const g of s.guests) {
    if (s.t < g.since && g.mode === 'come') continue;
    if (g.mode === 'leave') {
      const dir = heading(g, g.out);
      g.x += (Math.cos(dir) * GUEST.speed * 1.25 * dt) / 1000;
      g.y += (Math.sin(dir) * GUEST.speed * 1.25 * dt) / 1000;
      g.face = Math.cos(dir) > 0 ? 1 : -1;
      continue;
    }
    if (g.mode === 'pick') {
      const o = sellerOf(s, g.at!);
      if (!open(o)) {
        g.mode = 'come';
        g.at = null;
      } else if (s.t - g.since > GUEST.pick) {
        sell(s, g.at!, o.stall);
        g.bag = g.id;
        g.mode = 'leave';
        g.out = DOORS.reduce((a, b) => (far(b, g) < far(a, g) ? b : a));
      }
      continue;
    }
    if (s.t < g.eyes) {
      const dir = Math.atan2(280 - g.y, 310 - g.x);
      g.x += (Math.cos(dir) * GUEST.speed * dt) / 1000;
      g.y += (Math.sin(dir) * GUEST.speed * dt) / 1000;
      g.face = Math.cos(dir) > 0 ? 1 : -1;
      continue;
    }
    const at = choice(s, g);
    g.mode = at ? 'come' : 'lost';
    if (!at) continue;
    const to = sellerOf(s, at).stall;
    const near = GUEST.near + (has(s.bends, stallKey(at), 'big', s.t) ? 46 : 0);
    if (far(g, to) < near) {
      Object.assign(g, { mode: 'pick', at, since: s.t });
      continue;
    }
    const dir = heading(g, to);
    g.x += (Math.cos(dir) * GUEST.speed * dt) / 1000;
    g.y += (Math.sin(dir) * GUEST.speed * dt) / 1000;
    g.face = Math.cos(dir) > 0 ? 1 : -1;
  }
  s.guests = s.guests.filter((g) => g.mode !== 'leave' || far(g, g.out) > 14);
}
function stepGoods(s: Stall, dt: number) {
  s.goods = s.goods.filter((p) => {
    if (s.t < p.wait) return true;
    const to = sellerOf(s, p.to);
    const from = sellerOf(s, p.to === 'me' ? 'him' : 'me');
    const goal = to.hold ? to : to.stall;
    const dir = heading(p, goal);
    p.x += (Math.cos(dir) * GOOD_SPEED * dt) / 1000;
    p.y += (Math.sin(dir) * GOOD_SPEED * dt) / 1000;
    if (far(p, goal) < 20) {
      sell(s, p.to, p, true);
      return false;
    }
    if (far(p, from) < 24 && s.t > p.wait + 500 && s.t >= from.downUntil) {
      s.events.push({ type: 'back', side: from.side, x: p.x, y: p.y });
      return false;
    }
    return true;
  });
}

export function stepStall(s: Stall, input: StallInput, rng: Rng, dt: number): void {
  s.t += dt;
  // 날던 사람은 떨어져 뻗는다
  for (const b of s.bends)
    if (b.kind === 'fly' && s.t >= b.until) {
      const side: Side = b.on === 'me' ? 'me' : 'him';
      const o = sellerOf(s, side);
      o.downUntil = s.t + 2000;
      clear(s, o, 11);
      s.events.push({ type: 'fall', side });
    }
  s.bends = s.bends.filter((b) => s.t < b.until);
  if (!s.end) {
    const { next } = s;
    if (!next.told && s.t > next.at - GUEST.warn) {
      next.told = true;
      s.events.push({ type: 'coming', door: next.door });
    }
    if (s.t > next.at) {
      const first = !s.himIn;
      if (!first || s.guests.length === 0) {
        const g = guest(s, DOORS[next.door]!, { first, eyes: s.t + GUEST.look });
        s.events.push({ type: 'enter', id: g.id });
      }
      s.next = {
        at: first ? Infinity : s.t + s.every,
        door: (next.door + rng.int(1, 2)) % 3,
        told: false,
      };
    }
    stepMe(s, input, dt);
    stepHim(s, dt);
    stepGoods(s, dt);
  }
  stepGuests(s, dt);
}
/** 맨 처음 손님이 가면 넉살이 좌판을 밀고 나온다 */
export function bringHim(s: Stall): void {
  s.himIn = true;
  s.me.sold = 0;
  Object.assign(s.him, { x: 420, y: 200, stall: { x: 420, y: 178 }, hold: false, act: null });
  s.next = { at: s.t + 1800, door: 2, told: false };
}
/** 봇: 넉살과 같은 머리로 나를 움직인다. think: 생각하는 사이(ms) */
export function createBot(think: number) {
  let at = 0;
  let to: Point | null = null;
  return (s: Stall): StallInput => {
    const o = s.me;
    if (s.t >= at) {
      at = s.t + think;
      const mine = s.goods.find((p) => p.to === 'him');
      to = mine && !o.hold ? mine : plan(s, 'me', 40);
      if (mine && !o.hold) return go(o, mine);
    }
    if (o.act) return REST;
    if (!to) return o.hold ? { ...REST, use: true } : REST;
    if (!o.hold) return far(o, o.stall) < ME.reach ? { ...REST, use: true } : go(o, o.stall);
    if (far(o, to) < 12) {
      at = s.t + ME.drop + 200;
      to = null;
      return { ...REST, use: true };
    }
    return go(o, to);
  };
}
const go = (from: Point, to: Point): StallInput => {
  const dir = heading(from, to);
  return { x: Math.cos(dir), y: Math.sin(dir), run: false, use: false };
};
