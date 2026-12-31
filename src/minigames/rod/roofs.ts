/**
 * 첫 장면: 지붕 위의 막둥이(jobs/rod.md §2.2·2.3). 아무것도 안 알려 준다. 던지면 무엇이든 일어난다.
 * 규칙만. 그림은 art.ts.
 */
import type { Catch, Heft, PullWorld } from '../../core/pull';
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import {
  HOOK,
  newHook,
  newMe,
  stepHook,
  stepMe,
  type Hook,
  type HookEvent,
  type Me,
  type RodInput,
} from './hook';

export const LAND = { width: 900, height: 600, river: 556 } as const;
/** 지붕 다섯. 아래에 앞벽이 WALL만큼 있다 */
export const ROOFS = [
  { x: 120, y: 110, w: 160, h: 90 },
  { x: 360, y: 80, w: 170, h: 90 },
  { x: 620, y: 130, w: 160, h: 90 },
  { x: 230, y: 290, w: 190, h: 90 },
  { x: 520, y: 310, w: 180, h: 90 },
] as const;
export const WALL = 38;
export const DOCK = { x: 450, y: 540 } as const;
export const TREE = { x: 470, y: 268 } as const;
const PERSIMMONS = [
  { x: 446, y: 222 },
  { x: 464, y: 208 },
  { x: 484, y: 214 },
  { x: 496, y: 230 },
  { x: 470, y: 232 },
] as const;
export const KITE = { x: 300, y: 48 } as const;
export const NEST = { x: 760, y: 136 } as const;

export type Kind =
  | 'ridge'
  | 'laundry'
  | 'persimmon'
  | 'chicken'
  | 'fan'
  | 'hat'
  | 'tofu'
  | 'nest'
  | 'chime'
  | 'kite'
  | 'neoksal'
  | 'seller'
  | 'walker';
/**
 * rest 제자리 / pull 끌려오는 중 / float 코앞에 떠 있음 / fly 쳐서 날아감 / roll 휘둘려 날아감 /
 * down 땅에 떨어져 있음 / hand 손에 듦 / gone 없음 / perch 지붕에 앉아 화냄
 */
export type Mode = 'rest' | 'pull' | 'float' | 'fly' | 'roll' | 'down' | 'hand' | 'gone' | 'perch';
export interface Thing extends Point {
  id: number;
  kind: Kind;
  r: number;
  heft: Heft;
  mode: Mode;
  at: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  home: Point;
  look: -1 | 1;
  roof: number | null;
  /** 머리에 빨래를 쓴 때, 감을 맞은 때 */
  sheet: number;
  splat: number;
  hue: number;
}
export type RoofEvent =
  | { type: 'hook'; e: HookEvent; kind: Kind | null }
  | { type: 'dash' }
  | { type: 'hop'; down: boolean }
  | { type: 'bat'; hit: boolean }
  | { type: 'land'; kind: Kind; x: number; y: number }
  | { type: 'splat' | 'sheet' | 'bump'; id: number; x: number; y: number }
  | { type: 'coins' | 'spill' | 'magpie' | 'snap' | 'ding' | 'blank' | 'snatch' | 'dodge' }
  | { type: 'say'; id: number; key: string; ms: number };

export interface Hop {
  from: Point;
  to: Point;
  at: number;
  ms: number;
  high: number;
  roof: number | null;
}
export type Chase = 'stand' | 'blank' | 'chase' | 'rest' | 'ladder' | 'fan' | 'warn';
export interface Roofs {
  t: number;
  me: Me;
  hook: Hook;
  /** 올라서 있는 지붕 */
  roof: number | null;
  hop: Hop | null;
  things: Thing[];
  /** 내 앞에 떠 있는 것, 손에 든 것 */
  float: number | null;
  hand: number | null;
  /** 빨래가 나를 덮은 때 */
  blind: number;
  hatOn: boolean;
  /** 매달린 것: 풍경, 연 */
  hang: { id: number; at: number } | null;
  neoksal: { mode: Chase; at: number; since: number; windAt: number; roof: number | null };
  dodged: number;
  /** 배의 이불이 들썩인다 */
  boat: boolean;
  /** 이불 속에 들어간 때 */
  hidAt: number | null;
  done: boolean;
  bag: Set<Kind>;
  coins: number;
  magpie: { at: number } | null;
  events: RoofEvent[];
}
export const BLIND = 800;
export const FLOAT = 1000;
export const HIDE = 7600;
const BAT = { r: 34, ms: 260, speed: 480 } as const;
const HOP = 260;
const NEOK = {
  speed: 150,
  wind: 4000,
  rest: 1000,
  blank: 1000,
  climb: 3000,
  warn: 90_000,
} as const;
/** 부채를 낚은 뒤 이만큼 지나면 몇 번 피했든 배가 부른다 */
const LATE = 45_000;
export const GROW = 6000;
const SHOP = { x: 640, y: 462 } as const;
const HANG = { chime: 1300, kite: 1500 } as const;

export function openRoofs(): Roofs {
  const things: Thing[] = [];
  const add = (
    kind: Kind,
    x: number,
    y: number,
    r: number,
    heft: Heft,
    roof: number | null = null,
  ) =>
    things.push({
      id: things.length,
      kind,
      x,
      y,
      r,
      heft,
      mode: 'rest',
      at: 0,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      home: { x, y },
      look: -1,
      roof,
      sheet: -1e9,
      splat: -1e9,
      hue: things.length % 4,
    });
  ROOFS.forEach((o, i) => {
    for (const x of [o.x + 16, o.x + o.w / 2, o.x + o.w - 16])
      add('ridge', x, o.y + 26, 10, 'heavy', i);
  });
  for (const x of [296, 312, 328, 344]) add('laundry', x, 122, 11, 'light');
  for (const p of PERSIMMONS) add('persimmon', p.x, p.y, 9, 'light');
  add('chicken', 180, 440, 11, 'light');
  add('chicken', 330, 470, 11, 'light');
  add('neoksal', SHOP.x, SHOP.y, 14, 'even');
  add('fan', SHOP.x - 14, SHOP.y - 6, 9, 'light');
  add('seller', 300, 508, 14, 'even');
  add('hat', 300, 490, 9, 'light');
  add('walker', 700, 250, 14, 'even');
  add('nest', NEST.x, NEST.y, 11, 'light');
  add('chime', 530, 178, 10, 'heavy');
  add('kite', KITE.x, KITE.y, 14, 'heavy');
  const d = ROOFS[3];
  return {
    t: 0,
    me: newMe(d.x + d.w / 2, d.y + 58),
    hook: newHook(),
    roof: 3,
    hop: null,
    things,
    float: null,
    hand: null,
    blind: -1e9,
    hatOn: false,
    hang: null,
    neoksal: { mode: 'stand', at: 0, since: 0, windAt: 0, roof: null },
    dodged: 0,
    boat: false,
    hidAt: null,
    done: false,
    bag: new Set(),
    coins: 0,
    magpie: null,
    events: [],
  };
}
export const one = (s: Roofs, kind: Kind): Thing => s.things.find((o) => o.kind === kind)!;
export const isPerson = (o: Thing): boolean =>
  o.kind === 'neoksal' || o.kind === 'seller' || o.kind === 'walker';
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** 걸 수 있는 것들. 그림이 빛낼 때도 쓴다 */
export function catchable(s: Roofs): Catch[] {
  return s.things.filter((o) => {
    if (o.mode === 'gone' || o.mode === 'hand' || o.mode === 'float' || o.mode === 'fly')
      return false;
    if (o.mode === 'roll') return s.hook.line?.caught[0]?.id === o.id;
    // 지금 선 지붕의 용마루에는 안 건다. 딴 데로 가고 싶어 던지는 것이다
    if (o.kind === 'ridge') return o.roof !== s.roof;
    // 부채와 모자를 쥐고 쓴 동안은 그것이 먼저다
    if (o.kind === 'neoksal') return one(s, 'fan').mode !== 'rest' && s.t > o.at;
    if (o.kind === 'seller') return s.hatOn && s.t > o.at;
    if (o.kind === 'walker') return s.t > o.at;
    return true;
  });
}

const inRoof = (i: number, p: Point) => {
  const o = ROOFS[i]!;
  return p.x > o.x && p.x < o.x + o.w && p.y > o.y && p.y < o.y + o.h;
};
/** 집의 몸통: 지붕과 앞벽. 땅에서는 막혀 있다 */
export const blocked = (x: number, y: number, pad = 7): boolean =>
  x < 14 ||
  x > LAND.width - 14 ||
  y < 40 ||
  y > LAND.river - 8 ||
  ROOFS.some(
    (o) => x > o.x - pad && x < o.x + o.w + pad && y > o.y + 22 && y < o.y + o.h + WALL + 4,
  );
/** 땅으로 내려설 때 가장 가까운 빈자리 */
export function ground(p: Point): Point {
  const q = {
    x: Math.min(LAND.width - 20, Math.max(20, p.x)),
    y: Math.min(LAND.river - 14, Math.max(46, p.y)),
  };
  for (let far = 0; far < 160; far += 6)
    for (let k = 0; k < 16; k++) {
      const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
      const o = { x: q.x + Math.cos(a) * far, y: q.y + Math.sin(a) * far };
      if (!blocked(o.x, o.y)) return o;
    }
  return q;
}
function hopTo(s: Roofs, to: Point, roof: number | null, ms: number = HOP, high = 22) {
  s.hop = { from: { x: s.me.x, y: s.me.y }, to, at: s.t, ms, high, roof };
  s.events.push({ type: 'hop', down: roof === null });
}
function walk(s: Roofs, to: Point) {
  const { me } = s;
  if (s.roof !== null) {
    if (inRoof(s.roof, to)) return void Object.assign(me, to);
    const o = ROOFS[s.roof]!;
    const low = to.y >= o.y + o.h;
    const side = to.x <= o.x ? -20 : to.x >= o.x + o.w ? 20 : 0;
    hopTo(
      s,
      ground({ x: to.x + side, y: low ? o.y + o.h + WALL + 14 : side ? to.y : o.y + 8 }),
      null,
    );
    return;
  }
  if (!blocked(to.x, me.y)) me.x = to.x;
  if (!blocked(me.x, to.y)) me.y = to.y;
}

/** 앞에 떠 있거나 손에 든 것, 가까이 떨어진 것을 막대기로 친다 */
function bat(s: Roofs, input: RodInput) {
  const { me } = s;
  me.swungAt = s.t;
  const dir = input.point ?? me.dir;
  const mine = s.things.filter((o) => o.id === s.float || o.id === s.hand);
  const near = s.things.filter(
    (o) =>
      (o.mode === 'down' || (o.kind === 'chicken' && o.mode === 'rest')) &&
      gap(o, me) < BAT.r &&
      o.kind !== 'nest',
  );
  const list = mine.length > 0 ? mine : near;
  // 앞에 사람이 있으면 그쪽으로 조금 굽혀 준다
  const mark = s.things
    .filter((o) => isPerson(o) && gap(o, me) < 260)
    .map((o) => ({ a: Math.atan2(o.y - me.y, o.x - me.x), d: gap(o, me) }))
    .filter(({ a }) => Math.abs(Math.atan2(Math.sin(a - dir), Math.cos(a - dir))) < 0.6)
    .sort((a, b) => a.d - b.d)[0];
  const to = mark?.a ?? dir;
  for (const o of list) {
    if (mine.length > 0)
      Object.assign(o, { x: me.x + Math.cos(to) * 18, y: me.y + Math.sin(to) * 18 });
    Object.assign(o, {
      mode: 'fly',
      at: s.t,
      vx: Math.cos(to) * BAT.speed,
      vy: Math.sin(to) * BAT.speed,
    });
    Object.assign(o, { z: 14, vz: 130, roof: null });
    if (o.kind === 'laundry') s.blind = -1e9;
  }
  if (mine.length > 0) {
    s.float = null;
    s.hand = null;
  }
  s.events.push({ type: 'bat', hit: list.length > 0 });
}

const say = (s: Roofs, o: Thing, key: string, ms = 1900) =>
  s.events.push({ type: 'say', id: o.id, key, ms });

/** 날아온 것이나 휘둘린 사람에 부딪혔다 */
function struck(s: Roofs, who: Thing, by: Thing, dir: number) {
  if (by.kind === 'laundry') {
    who.sheet = s.t;
    by.mode = 'gone';
    by.at = s.t;
    s.events.push({ type: 'sheet', id: who.id, x: who.x, y: who.y });
    who.at = s.t + 1600;
  } else if (by.kind === 'persimmon') {
    who.splat = s.t;
    s.events.push({ type: 'splat', id: who.id, x: who.x, y: who.y });
    who.at = s.t + 700;
  } else {
    roll(s, who, dir, 260);
    s.events.push({ type: 'bump', id: who.id, x: who.x, y: who.y });
  }
}
function roll(s: Roofs, o: Thing, dir: number, speed: number) {
  Object.assign(o, { mode: 'roll', at: s.t, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed });
  Object.assign(o, { z: 6, vz: 170, roof: null });
}

function stepThings(s: Roofs, dt: number, rng: Rng) {
  const k = dt / 1000;
  const held = s.hook.line?.caught[0]?.id;
  for (const o of s.things) {
    if (o.id === held && s.hook.line?.stage !== 'back') continue;
    if (o.mode === 'fly' || o.mode === 'roll') {
      o.x += o.vx * k;
      o.y += o.vy * k;
      o.vz -= 520 * k;
      o.z += o.vz * k;
      o.x = Math.min(LAND.width - 12, Math.max(12, o.x));
      const dir = Math.atan2(o.vy, o.vx);
      for (const who of s.things) {
        if (who === o || !isPerson(who) || who.mode === 'roll') continue;
        if (gap(o, who) < o.r + who.r + 3 && s.t > who.splat + 400 && s.t > who.sheet + 400) {
          struck(s, who, o, dir);
          if (o.kind === 'laundry') break;
          if (o.kind === 'persimmon') {
            o.mode = 'gone';
            o.at = s.t;
            break;
          }
        }
      }
      if (o.z > 0 || (o.mode as Mode) === 'gone') continue;
      fell(s, o);
      continue;
    }
    if (o.kind === 'persimmon' && o.mode === 'gone' && s.t - o.at > GROW) {
      Object.assign(o, { ...o.home, mode: 'rest', at: s.t });
    }
    if (o.kind === 'laundry' && o.mode === 'gone' && s.t - o.at > 3400)
      Object.assign(o, { ...o.home, mode: 'rest', at: s.t });
    if (o.kind === 'chicken') chicken(s, o, k, rng);
    if (o.kind === 'tofu' && o.mode === 'down') {
      const slow = Math.exp(-0.9 * k);
      o.vx *= slow;
      o.x += o.vx * k;
      o.z = Math.abs(Math.sin((s.t - o.at) / 130)) * Math.min(12, Math.abs(o.vx) / 6);
    }
  }
}
/** 땅에 닿았다 */
function fell(s: Roofs, o: Thing) {
  o.z = 0;
  o.vz = 0;
  if (o.mode === 'roll') {
    o.mode = 'down';
    o.at = s.t + 1200;
    Object.assign(o, ground(o));
    s.events.push({ type: 'land', kind: o.kind, x: o.x, y: o.y });
    return;
  }
  s.events.push({
    type: o.kind === 'persimmon' ? 'splat' : 'land',
    kind: o.kind,
    id: o.id,
    x: o.x,
    y: o.y,
  } as RoofEvent);
  if (o.kind === 'persimmon') o.mode = 'gone';
  else if (o.kind === 'chicken') o.mode = 'rest';
  else {
    o.mode = 'down';
    if (o.kind === 'fan') Object.assign(o, ground(o));
  }
  o.at = s.t;
}
function chicken(s: Roofs, o: Thing, k: number, rng: Rng) {
  if (o.mode === 'perch') {
    if (s.t > o.at + 5000) {
      const to = ground({ x: o.x, y: o.y + 90 });
      Object.assign(o, to, { mode: 'rest', at: s.t, roof: null, home: to });
    }
    return;
  }
  if (o.mode !== 'rest') return;
  if (s.t > o.at) {
    o.at = s.t + 700 + rng.next() * 1500;
    const a = Math.atan2(o.home.y - o.y, o.home.x - o.x) + (rng.next() - 0.5) * 3;
    const stop = rng.next() < 0.4;
    o.vx = stop ? 0 : Math.cos(a) * 34;
    o.vy = stop ? 0 : Math.sin(a) * 26;
    if (o.vx) o.look = o.vx > 0 ? 1 : -1;
  }
  const to = { x: o.x + o.vx * k, y: o.y + o.vy * k };
  if (!blocked(to.x, to.y)) Object.assign(o, to);
}

/** 땅의 사람들이 그리로 걷는다. 집은 돌아간다 */
function stride(o: Thing, to: Point, speed: number, k: number) {
  const a = Math.atan2(to.y - o.y, to.x - o.x);
  if (Math.abs(to.x - o.x) > 2) o.look = to.x > o.x ? 1 : -1;
  for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.2, -2.2]) {
    const p = { x: o.x + Math.cos(a + off) * speed * k, y: o.y + Math.sin(a + off) * speed * k };
    const far = { x: o.x + Math.cos(a + off) * 26, y: o.y + Math.sin(a + off) * 26 };
    if (blocked(p.x, p.y) || (gap(o, to) > 30 && blocked(far.x, far.y))) continue;
    return void Object.assign(o, p);
  }
}
function stepPeople(s: Roofs, dt: number) {
  const k = dt / 1000;
  const held = s.hook.line?.caught[0]?.id;
  for (const o of s.things) {
    if (!isPerson(o) || o.id === held) continue;
    if (o.mode === 'down' && s.t > o.at) o.mode = 'rest';
    if (o.mode !== 'rest' || s.t < o.at) continue;
    if (o.kind === 'seller') {
      if (o.x > 800) o.look = -1;
      if (o.x < 100) o.look = 1;
      const to = o.x + o.look * 42 * k;
      o.x = to;
      o.y += (508 - o.y) * Math.min(1, k * 2);
      if (blocked(o.x, o.y)) Object.assign(o, ground(o));
    } else if (o.kind === 'walker') {
      const to = o.look > 0 ? { x: 860, y: 268 } : { x: 60, y: 268 };
      if (Math.abs(o.x - to.x) < 16) o.look = o.look > 0 ? -1 : 1;
      const { look } = o;
      stride(o, to, 38, k);
      o.look = look;
    } else neoksal(s, o, k);
  }
  const [seller, hat] = [one(s, 'seller'), one(s, 'hat')];
  if (hat.mode === 'rest') Object.assign(hat, { x: seller.x, y: seller.y - 20 });
  const [boss, fan] = [one(s, 'neoksal'), one(s, 'fan')];
  if (fan.mode === 'rest') Object.assign(fan, { x: boss.x + boss.look * 15, y: boss.y - 6 });
}
function neoksal(s: Roofs, o: Thing, k: number) {
  const n = s.neoksal;
  const fan = one(s, 'fan');
  const set = (mode: Chase) => {
    n.mode = mode;
    n.at = s.t;
  };
  if (n.mode === 'stand') {
    o.look = s.me.x > o.x ? 1 : -1;
    if (s.t > NEOK.warn) {
      say(s, o, 'warn', 2400);
      set('warn');
      n.since = s.t;
      n.windAt = s.t;
    }
    return;
  }
  if (n.mode === 'blank') {
    if (s.t - n.at < NEOK.blank) return;
    say(s, o, 'mine', 2300);
    set('chase');
    n.since ||= s.t;
    n.windAt = s.t;
    return;
  }
  if (n.mode === 'fan') {
    if (s.t - n.at > 1600) set('chase');
    return;
  }
  if (n.mode === 'rest') {
    if (s.t - n.at < NEOK.rest) return;
    set('chase');
    n.windAt = s.t;
    if (gap(o, s.me) > 90) dodge(s, o);
    return;
  }
  if (n.mode === 'ladder') {
    if (s.t - n.at < NEOK.climb) return;
    // 올라와 보니 없다
    if (s.roof === n.roof && !s.hop) {
      const r = ROOFS[n.roof!]!;
      o.roof = n.roof;
      stride2(o, s.me, k);
      if (s.t - n.at < NEOK.climb + 2600) return void grab(s, o, fan, set);
      Object.assign(o, ground({ x: r.x + r.w / 2, y: r.y + r.h + WALL + 16 }));
    } else dodge(s, o);
    const r = ROOFS[n.roof!]!;
    Object.assign(o, ground({ x: o.x, y: r.y + r.h + WALL + 16 }));
    o.roof = null;
    n.roof = null;
    set('chase');
    n.windAt = s.t;
    return;
  }
  // 쫓는다
  if (s.t - n.windAt > NEOK.wind) return set('rest');
  if (s.hop) return;
  if (s.roof !== null) {
    const r = ROOFS[s.roof]!;
    const foot = ground({ x: r.x + r.w / 2, y: r.y + r.h + WALL + 16 });
    if (gap(o, foot) < 14) {
      n.roof = s.roof;
      set('ladder');
      say(s, o, 'come', 2600);
      return;
    }
    return stride(o, foot, NEOK.speed, k);
  }
  stride(o, s.me, NEOK.speed, k);
  grab(s, o, fan, set);
}
const stride2 = (o: Thing, to: Point, k: number) => {
  const a = Math.atan2(to.y - o.y, to.x - o.x);
  o.look = to.x > o.x ? 1 : -1;
  o.x += Math.cos(a) * 70 * k;
  o.y += Math.sin(a) * 70 * k;
};
/** 붙잡으면 부채를 도로 가져가 한숨 돌린다. 또 낚으면 된다 */
function grab(s: Roofs, o: Thing, fan: Thing, set: (m: Chase) => void) {
  if (gap(o, s.me) > 26 || s.t < s.me.safe) return;
  if (fan.mode !== 'rest') {
    fan.mode = 'rest';
    if (s.hand === fan.id) s.hand = null;
    if (s.float === fan.id) s.float = null;
  }
  s.me.stun = s.t + 350;
  s.me.safe = s.t + 1500;
  s.events.push({ type: 'snatch' });
  o.at = s.t + 900;
  if (o.roof === null) set('fan');
}
function dodge(s: Roofs, o: Thing) {
  s.dodged += 1;
  s.events.push({ type: 'dodge' });
  if (s.dodged === 2) say(s, o, 'come', 2400);
}

/** 끌려온 것이 코앞에 닿았다 */
function arrive(s: Roofs, o: Thing) {
  s.bag.add(o.kind);
  o.roof = null;
  switch (o.kind) {
    case 'hat':
      o.mode = 'hand';
      s.hatOn = true;
      spill(s);
      return;
    case 'nest':
      o.mode = 'hand';
      o.at = s.t;
      s.coins += 3;
      s.magpie = { at: s.t };
      s.events.push({ type: 'coins' });
      return;
    case 'neoksal':
    case 'seller':
    case 'walker':
      o.mode = 'down';
      o.at = s.t + 500;
      return;
    default:
      if (s.float !== null) drop(s, s.float);
      o.mode = 'float';
      o.at = s.t;
      s.float = o.id;
      if (o.kind === 'laundry') s.blind = s.t;
  }
}
function drop(s: Roofs, id: number) {
  const o = s.things[id]!;
  Object.assign(o, { mode: 'down', at: s.t, vx: 0, vy: 0, z: 0 });
  if (s.roof === null) Object.assign(o, ground(o));
}
function spill(s: Roofs) {
  const seller = one(s, 'seller');
  seller.at = s.t + 1600;
  s.events.push({ type: 'spill' });
  for (let i = 0; i < 6; i++)
    s.things.push({
      ...seller,
      id: s.things.length,
      kind: 'tofu',
      r: 8,
      heft: 'light',
      mode: 'down',
      at: s.t - i * 90,
      x: seller.x + (i - 2.5) * 6,
      y: seller.y + 4 + (i % 3) * 5,
      vx: (i % 2 ? 1 : -1) * (50 + i * 26),
      vy: 0,
      z: 0,
      vz: 0,
      home: { x: 0, y: 0 },
      roof: null,
    });
}
/** 떠 있던 것이 어떻게 되나 */
function stepFloat(s: Roofs, input: RodInput) {
  const { me } = s;
  const dir = input.point ?? me.dir;
  if (s.float !== null) {
    const o = s.things[s.float]!;
    Object.assign(o, {
      x: me.x + Math.cos(dir) * 26,
      y: me.y + Math.sin(dir) * 20,
      z: 12 + Math.sin(s.t / 90) * 3,
    });
    const wait = o.kind === 'laundry' ? BLIND : o.kind === 'chicken' ? 3000 : FLOAT;
    if (s.t - o.at > wait) {
      s.float = null;
      if (o.kind === 'persimmon' || o.kind === 'fan' || o.kind === 'tofu') {
        if (s.hand !== null) drop(s, s.hand);
        o.mode = 'hand';
        s.hand = o.id;
      } else if (o.kind === 'chicken') {
        const i = ROOFS.map((r, n) => ({ n, d: gap(me, { x: r.x + r.w / 2, y: r.y + 40 }) })).sort(
          (a, b) => a.d - b.d,
        )[0]!.n;
        const r = ROOFS[i]!;
        Object.assign(o, {
          mode: 'perch',
          at: s.t,
          roof: i,
          z: 0,
          x: r.x + 40 + ((o.id * 47) % 80),
          y: r.y + 24,
        });
        s.events.push({ type: 'land', kind: 'chicken', x: o.x, y: o.y });
      } else drop(s, o.id);
    }
  }
  if (s.hand !== null) {
    const o = s.things[s.hand]!;
    Object.assign(o, { x: me.x + me.look * 13, y: me.y + 3, z: 4 });
  }
}

function stepHang(s: Roofs, input: RodInput) {
  const h = s.hang!;
  const o = s.things[h.id]!;
  const { me } = s;
  const past = s.t - h.at;
  if (o.kind === 'chime') {
    const a = Math.sin(past / 210) * 0.9 * (1 - past / (HANG.chime * 1.6));
    Object.assign(me, { x: o.home.x + Math.sin(a) * 34, y: o.home.y + Math.cos(a) * 34 });
    if (Math.floor(past / 420) !== Math.floor((past - 17) / 420)) s.events.push({ type: 'ding' });
    if (past < HANG.chime) return;
    s.hang = null;
    const dir = input.x < -0.3 ? -46 : 46;
    hopTo(s, ground({ x: o.home.x + dir, y: o.home.y + 70 }), null, 420, 30);
    return;
  }
  // 연: 끌려 올라가다 줄이 끊겨 다른 지붕에 떨어진다
  const q = Math.min(1, past / HANG.kite);
  o.x = KITE.x + q * 150;
  o.y = KITE.y - Math.sin(q * 3) * 16;
  Object.assign(me, { x: o.x, y: o.y + 40 });
  if (q < 1) return;
  s.hang = null;
  o.mode = 'gone';
  s.events.push({ type: 'snap' });
  const r = ROOFS[4];
  hopTo(s, { x: r.x + 70, y: r.y + 50 }, 4, 900, 60);
}

function world(s: Roofs): PullWorld {
  return {
    me: s.me,
    half: HOOK.half,
    mouth: HOOK.mouth,
    catches: () => catchable(s),
    open: () => true,
    move(id, p) {
      const o = s.things[id]!;
      Object.assign(o, { x: p.x, y: p.y });
      if (!isPerson(o)) o.mode = 'pull';
      else o.mode = 'roll';
      o.z = 10;
      o.vz = 0;
    },
    moveMe(p) {
      Object.assign(s.me, p);
      return true;
    },
    rod: {
      sweep(p, r, dir) {
        const by = s.things[s.hook.line!.caught[0]!.id]!;
        for (const o of s.things) {
          if (o === by || o.mode === 'gone' || o.mode === 'roll' || o.mode === 'fly') continue;
          if (gap(o, p) > r + o.r + 4) continue;
          if (isPerson(o) && s.t > o.at) {
            roll(s, o, dir, 520);
            s.events.push({ type: 'bump', id: o.id, x: o.x, y: o.y });
          } else if (o.kind === 'chicken' && isPerson(by)) {
            Object.assign(o, {
              mode: 'fly',
              vx: Math.cos(dir) * 300,
              vy: Math.sin(dir) * 300,
              z: 10,
              vz: 150,
            });
            o.at = s.t;
          }
        }
      },
      fling: (id, dir) => roll(s, s.things[id]!, dir, 400),
    },
  };
}

function hooked(s: Roofs, c: Catch) {
  if (c.heft === 'heavy') s.hop = null;
  const o = s.things[c.id]!;
  if (o.kind !== 'ridge') s.bag.add(o.kind);
  if (o.kind === 'fan' && o.mode === 'rest') {
    s.neoksal.mode = 'blank';
    s.neoksal.at = s.t;
    s.events.push({ type: 'blank' });
  }
  if (c.heft === 'light') o.mode = 'pull';
}
function reached(s: Roofs, c: Catch) {
  const o = s.things[c.id]!;
  if (o.kind === 'ridge') {
    const r = ROOFS[o.roof!]!;
    s.roof = o.roof;
    Object.assign(s.me, { x: Math.min(r.x + r.w - 12, Math.max(r.x + 12, o.x)), y: o.y + 6 });
  } else if (o.kind === 'chime' || o.kind === 'kite') {
    s.roof = null;
    s.hang = { id: o.id, at: s.t };
  } else arrive(s, o);
}

export function stepRoofs(s: Roofs, input: RodInput, rng: Rng, real: number): void {
  const dt = real * (s.hook.aim !== null ? HOOK.slow : 1);
  s.t += dt;
  const { me } = s;
  if (s.hidAt !== null) {
    const boss = one(s, 'neoksal');
    const past = s.t - s.hidAt;
    boss.look = -1;
    if (past < 3400) Object.assign(boss, { x: 640 - past * 0.1, y: 512, mode: 'rest', roof: null });
    if (past - dt < 900 && past >= 900) say(s, boss, 'lost', 2200);
    if (past > HIDE) s.done = true;
    return;
  }
  if (s.hop) {
    const q = Math.min(1, (s.t - s.hop.at) / s.hop.ms);
    const { from, to } = s.hop;
    Object.assign(me, { x: from.x + (to.x - from.x) * q, y: from.y + (to.y - from.y) * q });
    s.roof = null;
    if (q >= 1) {
      s.roof = s.hop.roof;
      s.hop = null;
    }
  } else if (s.hang) stepHang(s, input);
  else {
    if (stepMe(me, s.hook, input, s.t, dt, (to) => walk(s, to))) s.events.push({ type: 'dash' });
    if (input.attack && s.t - me.swungAt > BAT.ms && s.hook.aim === null) bat(s, input);
  }
  const busy = s.hop !== null || s.hang !== null;
  // 뛰어내리거나 매달린 동안에는 새로 던지지 않는다
  if (busy && !s.hook.line) Object.assign(s.hook, { pressAt: null, aim: null, pick: null });
  const got = busy && !s.hook.line ? [] : stepHook(s.hook, me, world(s), input, s.t, dt, 400);
  for (const e of got) {
    const c = 'c' in e ? e.c : null;
    s.events.push({ type: 'hook', e, kind: c ? s.things[c.id]!.kind : null });
    if (e.type === 'hooked') hooked(s, e.c);
    if (e.type === 'arrived' && c) reached(s, c);
    if (e.type === 'slipped' && c && isPerson(s.things[c.id]!)) s.things[c.id]!.mode = 'rest';
  }
  if (s.hook.line?.stage === 'zip') s.roof = null;
  stepFloat(s, input);
  stepThings(s, dt, rng);
  stepPeople(s, dt);
  if (s.magpie && s.t - s.magpie.at > 3200) {
    const nest = one(s, 'nest');
    Object.assign(nest, { ...nest.home, mode: 'rest', at: s.t });
    s.magpie = null;
    s.events.push({ type: 'magpie' });
  }
  const kite = one(s, 'kite');
  if (kite.mode === 'gone' && !s.hop && s.t % 9000 < dt)
    Object.assign(kite, { ...KITE, mode: 'rest' });
  const n = s.neoksal;
  if (!s.boat && n.since > 0 && (s.dodged >= 3 || s.t - n.since > LATE)) s.boat = true;
  if (s.boat && !busy && s.roof === null && gap(me, DOCK) < 46) s.hidAt = s.t;
}
