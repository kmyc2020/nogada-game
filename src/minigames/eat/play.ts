/**
 * 먹으면 바뀌는 몸(M9-107)의 한 걸음: 나와 강아지, 숲의 졸개, 종 여섯. 그림도 소리도 모른다.
 * 졸개는 무리 싸움의 것을 그대로 쓴다. 그 방(560 × 520)을 숲 위에 얹었을 뿐이라 자리만 옮겨 셈한다.
 */
import {
  BOOM,
  FIRE,
  gaitOf,
  ICE,
  onHurt,
  onIce,
  ROLL,
  settle,
  startMove,
  stepMove,
  stepTrails,
  third,
  type BodyEvent,
  type BodyId,
  type BodyMove,
  type BodyWorld,
  type Trail,
} from '../../core/body';
import type { Rng } from '../../core/rng';
import type { SoulBody } from '../../core/souls';
import type { Point } from '../../world/walk';
import {
  addMob,
  clampX,
  clampY,
  emptyHorde,
  fell,
  fillGrid,
  fling,
  FLAT_MS,
  gap,
  KINDS,
  smite,
  toward,
  type Horde,
  type HordeEvent,
  type Kind,
  type Mob,
} from '../horde/horde';
import { bestDir, cut, SWORD } from '../horde/me';
import { stepMobs } from '../horde/mob';
import { blockAt, HEARTH, INN, inWood, LEDGE, ISLE, PILE, START, under } from './land';

/** 무리 싸움의 방이 놓인 자리 */
export const AT = { x: 425, y: 130 } as const;
export const WALK = 140;
export const RUN = 1.6;
const ME_R = 12;
const PUSHED = 30;
export const PET_LATE = 400;
/** 숲의 한가운데. 내가 마을에 있으면 졸개는 여기 둘레에서 논다 */
const MIDDLE = { x: 740 - AT.x, y: 310 - AT.y };
const CREW: readonly Kind[] = [
  ...Array.from({ length: 10 }, () => 'wrig' as const),
  'shell',
  'shell',
];
const BACK_MS = 5000;
/** 이보다 왼쪽은 마을 */
const FENCE = 440;

export type BellId = 0 | 1 | 2 | 3 | 4 | 5;
export interface Bell extends Point {
  /** 음의 높이 */
  up: number;
  rung: boolean;
  /** 마지막으로 흔들린 때와, 둔하게 닿은 때 */
  at: number;
  dull: number;
}
export const BELLS: readonly { x: number; y: number; up: number }[] = [
  { x: ISLE.x, y: ISLE.y, up: 0 },
  { x: 606, y: 190, up: 2 },
  { x: PILE.x, y: PILE.y - 16, up: 4 },
  { x: LEDGE.x, y: LEDGE.y, up: 7 },
  { x: 930, y: 540, up: 9 },
  { x: INN.art.x + INN.art.w / 2, y: 112, up: 12 },
];
const BELL_R = 14;

export type EatEvent =
  | { type: 'body'; e: BodyEvent }
  | { type: 'horde'; e: HordeEvent }
  | { type: 'bell'; i: number; first: boolean; all: boolean }
  | { type: 'dull'; x: number; y: number }
  | { type: 'turn'; who: 'me' | 'pup'; body: BodyId | null; x: number; y: number }
  | { type: 'hurt'; how: 'push' | 'none' | 'stick'; x: number; y: number }
  | { type: 'splash' | 'fallen' | 'snort' | 'pile'; x: number; y: number };

export interface EatMe extends Point {
  dir: number;
  vx: number;
  vy: number;
  moving: boolean;
  running: boolean;
  body: BodyId | null;
  /** 몸이 바뀐 때 */
  turned: number;
  move: BodyMove | null;
  ready: number;
  wants: number;
  /** 되밀리는 그림: 여기서 온다 */
  back: { x: number; y: number; at: number } | null;
  /** 맞아서 밀리거나 늘어난 때 */
  hurtAt: number;
  hurtDir: number;
  push: number;
  /** 공이 튕긴 때와 벽이 민 쪽 */
  bounceAt: number;
  bounceDir: number;
  snortAt: number;
  iceAt: Point;
  /** 이때까지 사람들이 붙들고 있어 못 움직인다 */
  heldUntil: number;
}
export interface EatPup extends Point {
  body: BodyId | null;
  turned: number;
  /** 바뀔 때 */
  due: { at: number; body: BodyId | null } | null;
  face: number;
  moving: boolean;
  hop: number;
}
export interface Eat {
  t: number;
  h: Horde;
  me: EatMe;
  pup: EatPup;
  world: BodyWorld;
  trails: Trail[];
  bells: Bell[];
  /** 장작더미가 타기 시작한 때 */
  pile: number;
  /** 쓰러진 만큼 다시 나올 때 */
  back: { at: number; kind: Kind }[];
  /** 여섯이 다 울린 때. 6초 동안 춤춘다 */
  party: number;
  events: EatEvent[];
  tried: Set<BodyId>;
  slipped: Map<number, number>;
}
export interface EatInput {
  x: number;
  y: number;
  run: boolean;
  aim: number | null;
  attack: boolean;
  dash: boolean;
}
export const IDLE: EatInput = { x: 0, y: 0, run: false, aim: null, attack: false, dash: false };

export function startEat(rng: Rng, body: BodyId | null = null): Eat {
  const h = emptyHorde();
  h.hurt = 0;
  h.seats = { near: 2, far: 0 };
  h.tame = true;
  Object.assign(h.me, MIDDLE);
  h.t = 6000;
  for (const kind of CREW)
    addMob(h, kind, { x: MIDDLE.x + rng.range(-150, 90), y: MIDDLE.y + rng.range(-90, 90) }, rng);
  const at = body ? { x: 520, y: 330 } : START;
  const s: Eat = {
    t: 0,
    h,
    me: {
      ...at,
      dir: body ? 0 : -Math.PI / 2,
      vx: 0,
      vy: 0,
      moving: false,
      running: false,
      body,
      turned: -1e9,
      move: null,
      ready: 0,
      wants: -1e9,
      back: null,
      hurtAt: -1e9,
      hurtDir: 0,
      push: 0,
      bounceAt: -1e9,
      bounceDir: 0,
      snortAt: 0,
      iceAt: { ...at },
      heldUntil: 0,
    },
    pup: {
      x: at.x - 34,
      y: at.y + 12,
      body,
      turned: -1e9,
      due: null,
      face: 1,
      moving: false,
      hop: 0,
    },
    world: null as unknown as BodyWorld,
    trails: [],
    bells: BELLS.map((b) => ({ ...b, rung: false, at: -1e9, dull: -1e9 })),
    pile: -1e9,
    back: [],
    party: -1e9,
    events: [],
    tried: new Set(body ? [body] : []),
    slipped: new Map(),
  };
  s.world = worldOf(s);
  return s;
}

const mobOf = (s: Eat, id: number) => s.h.mobs.find((m) => m.id === id);
/** 땅의 자리로 */
export const placeOf = (m: Point): Point => ({ x: m.x + AT.x, y: m.y + AT.y });

function worldOf(s: Eat): BodyWorld {
  const { h } = s;
  const alive = (m: Mob) => m.mode !== 'flat' && m.mode !== 'fly';
  return {
    me: Object.defineProperties({ r: ME_R } as BodyWorld['me'], {
      x: { get: () => s.me.x, set: (v: number) => void (s.me.x = v) },
      y: { get: () => s.me.y, set: (v: number) => void (s.me.y = v) },
    }),
    stuck: [],
    trails: s.trails,
    bodies: () =>
      h.mobs
        .filter((m) => alive(m) && !s.world.stuck.includes(m.id))
        .map((m): SoulBody => ({
          id: m.id,
          ...placeOf(m),
          r: KINDS[m.kind].r,
          big: false,
          still: false,
        })),
    block: (x, y, r, gait) => blockAt(x, y, r, gait)?.dir ?? null,
    hurt: (id, mul) => void smite(h, [id], mul, null, { by: 'pet' }),
    grip: (id) => {
      const m = mobOf(s, id);
      if (!m) return;
      h.turns.delete(id);
      Object.assign(m, { mode: 'held', until: 1e12, kx: 0, ky: 0, ball: null });
    },
    move: (id, x, y) => {
      const m = mobOf(s, id);
      if (m) [m.x, m.y] = [x - AT.x, y - AT.y];
    },
    fling: (id, dir, speed) => {
      const m = mobOf(s, id);
      if (m && m.mode !== 'flat') fling(h, m, dir, speed);
    },
    stagger: (id, _kind, ms) => {
      const m = mobOf(s, id);
      if (!m || m.mode === 'flat' || m.mode === 'fly' || m.mode === 'down') return;
      // 일어나자마자 또 자빠지지는 않는다
      if ((s.slipped.get(id) ?? -1e9) > s.t) return;
      s.slipped.set(id, s.t + ms + 900);
      h.turns.delete(id);
      Object.assign(m, { mode: 'held', until: h.t + ms, hopAt: h.t });
    },
    burn: (id, ms) => {
      const m = mobOf(s, id);
      if (m) Object.assign(m, { fire: h.t + ms, fireTick: h.t + 500 });
    },
    shoo: (id, from) => {
      const m = mobOf(s, id);
      if (!m || m.mode === 'fly' || m.mode === 'flat' || m.mode === 'down') return;
      const a = toward({ x: from.x - AT.x, y: from.y - AT.y }, m);
      h.turns.delete(id);
      Object.assign(m, {
        mode: 'stun',
        until: h.t + 700,
        kx: Math.cos(a) * 90,
        ky: Math.sin(a) * 90,
      });
    },
    tell: (e) => {
      if (e.type === 'bounce') [s.me.bounceAt, s.me.bounceDir] = [s.t, e.dir];
      if (e.type === 'back') s.me.back = { x: e.at.x, y: e.at.y, at: s.t };
      s.events.push({ type: 'body', e });
    },
  };
}

/** 몸을 바꾼다. 강아지는 0.4초 늦게 따로 */
export function become(s: Eat, body: BodyId | null): void {
  const { me } = s;
  me.move = null;
  me.body = body;
  me.turned = s.t;
  if (body) s.tried.add(body);
  shed(s);
  // 못 위나 벼랑에서 몸이 바뀌면 가까운 땅으로
  settle(s.world, body, null);
  s.pup.due = { at: s.t + PET_LATE, body };
  s.events.push({ type: 'turn', who: 'me', body, x: me.x, y: me.y });
}
function shed(s: Eat): void {
  for (const id of s.world.stuck) s.world.fling(id, id * 2.1, 300);
  s.world.stuck.length = 0;
}

export function stepEat(s: Eat, input: EatInput, rng: Rng, dt: number): void {
  s.t += dt;
  const { h, me } = s;
  h.t += dt;
  fillGrid(h);
  stepMe(s, input, dt);
  // 졸개가 보는 나
  const near = inWood(me);
  h.tame = !near;
  if (near) Object.assign(h.me, { x: me.x - AT.x, y: me.y - AT.y });
  else Object.assign(h.me, MIDDLE);
  h.me.dash = me.move ? { at: 0, dir: 0, hit: new Set(), far: 0 } : null;
  h.me.hp = 100;
  const due = h.later.filter((l) => h.t >= l.at);
  h.later = h.later.filter((l) => h.t < l.at);
  for (const l of due) l.run();
  stepMobs(h, rng, dt);
  spread(s, near ? 34 : 58, dt);
  stepCrew(s, rng);
  for (const e of h.events) {
    if (e.type === 'hurt') bitten(s, e.by);
    s.events.push({ type: 'horde', e });
  }
  h.events = [];
  h.fallen = [];
  stuckOn(s);
  const flames = [
    HEARTH,
    ...(s.t - s.pile < 4000 ? [{ ...PILE, r: PILE.r }] : []),
    ...h.mobs
      .filter((m) => m.fire > h.t && m.mode !== 'flat')
      .map((m) => ({ ...placeOf(m), r: 14 })),
  ];
  for (const at of stepTrails(s.world, flames, s.t)) boom(s, at);
  light(s);
  stepBells(s);
  stepPup(s, dt);
}

// ── 나 ─────────────────────────────────────────────

function stepMe(s: Eat, input: EatInput, dt: number): void {
  const { me, h } = s;
  const sec = dt / 1000;
  const len = Math.hypot(input.x, input.y);
  me.moving = false;
  if (input.attack) me.wants = s.t;
  if (s.t < me.heldUntil) {
    me.vx = me.vy = 0;
    return;
  }
  if (me.move) {
    stepMove(s.world, me.move, { mx: input.x, my: input.y, tap: input.dash }, s.t, dt);
    me.dir = me.move.dir;
    if (me.move.done) {
      me.move = null;
      me.ready = s.t + ROLL.rest;
    }
    freeze(s);
    return;
  }
  if (input.dash && s.t >= me.ready) {
    me.move = startMove(s.world, me.body, len > 0.2 ? Math.atan2(input.y, input.x) : me.dir, s.t);
    return;
  }
  const gait = gaitOf(me.body);
  const icy = me.body === 'ice' && onIce(s.trails, me);
  const v = WALK * (input.run ? RUN : 1) * gait.pace * (icy ? ICE.pace : 1);
  const k = len > 0.15 ? (Math.min(1, len) / len) * v : 0;
  const grip = icy ? 1 - Math.exp(-dt / 140) : 1;
  me.vx += (input.x * k - me.vx) * grip;
  me.vy += (input.y * k - me.vy) * grip;
  if (me.push > 0) {
    const go = Math.min(me.push, 300 * sec);
    me.push -= go;
    slide(s, Math.cos(me.hurtDir) * go, Math.sin(me.hurtDir) * go);
  }
  slide(s, me.vx * sec, me.vy * sec);
  me.moving = k > 0;
  me.running = me.moving && input.run;
  if (me.moving && s.t > h.me.ready - 200) me.dir = Math.atan2(input.y, input.x);
  freeze(s);
  if (me.body === 'fire' && s.t - me.snortAt > 4000) {
    me.snortAt = s.t;
    if (!me.moving) s.events.push({ type: 'snort', x: me.x, y: me.y });
  }
  if (s.t - me.wants < 260 && h.t >= h.me.ready) attack(s, input.aim);
}
/** 막힌 쪽은 두고 트인 쪽으로만 */
function slide(s: Eat, dx: number, dy: number): void {
  const { me } = s;
  const gait = gaitOf(me.body);
  if (!blockAt(me.x + dx, me.y + dy, ME_R, gait)) {
    me.x += dx;
    me.y += dy;
    return;
  }
  if (dx && !blockAt(me.x + dx, me.y, ME_R, gait)) me.x += dx;
  else if (dy && !blockAt(me.x, me.y + dy, ME_R, gait)) me.y += dy;
  else {
    // 둥근 모서리는 비껴 지나간다
    const b = blockAt(me.x + dx, me.y + dy, ME_R, gait)!;
    const along = -dx * Math.sin(b.dir) + dy * Math.cos(b.dir);
    // 똑바로 부딪힌 벽에서는 옆으로 흐르지 않는다
    if (Math.abs(along) < Math.hypot(dx, dy) * 0.12) return;
    const side = Math.sign(along);
    const go = Math.hypot(dx, dy) * 0.7;
    const [x, y] = [
      me.x - Math.sin(b.dir) * side * go + Math.cos(b.dir) * 0.4,
      me.y + Math.cos(b.dir) * side * go + Math.sin(b.dir) * 0.4,
    ];
    if (!blockAt(x, y, ME_R, gait)) [me.x, me.y] = [x, y];
  }
}
/** 얼음이면 디딘 자리마다 언다 */
function freeze(s: Eat): void {
  const { me } = s;
  if (me.body !== 'ice') return;
  if (gap(me, me.iceAt) < 10 && onIce(s.trails, me)) return;
  me.iceAt = { x: me.x, y: me.y };
  s.trails.push({ ...me.iceAt, r: ICE.width / 2 + 3, kind: 'ice', at: s.t, until: s.t + ICE.stay });
}
function attack(s: Eat, aim: number | null): void {
  const { me, h } = s;
  me.wants = -1e9;
  Object.assign(h.me, { x: me.x - AT.x, y: me.y - AT.y, dir: me.dir });
  const dir = aim ?? bestDir(h);
  const n = h.t < h.me.comboUntil ? (h.me.combo % 3) + 1 : 1;
  Object.assign(h.me, {
    dir,
    combo: n,
    comboUntil: h.t + 750,
    ready: h.t + (n === 3 ? SWORD.rest : SWORD.gap),
    swing: { at: h.t, dir, n, reach: SWORD.reach },
  });
  me.dir = dir;
  // 붙은 놈을 칼로 치지는 않는다
  const near = s.world.stuck.length;
  if (near === 0 || h.mobs.length > near) cut(h, h.me, dir, n);
  if (n === 3) third(s.world, me.body, dir);
}
function bitten(s: Eat, by: number): void {
  const { me } = s;
  const m = mobOf(s, by);
  const how = onHurt(s.world, me.body, by);
  me.hurtAt = s.t;
  me.hurtDir = m ? toward(placeOf(m), me) : me.dir + Math.PI;
  if (how === 'push') me.push = PUSHED;
  s.events.push({ type: 'hurt', how, x: me.x, y: me.y });
}
/** 꿀에 붙은 놈들을 업고 다닌다 */
function stuckOn(s: Eat): void {
  const { stuck } = s.world;
  for (let i = stuck.length - 1; i >= 0; i--) {
    const m = mobOf(s, stuck[i]!);
    if (!m || m.mode !== 'held') stuck.splice(i, 1);
  }
  for (const [i, id] of stuck.entries()) {
    const a = -Math.PI / 2 + (i - 1) * 1.9;
    s.world.move(id, s.me.x + Math.cos(a) * 15, s.me.y - 4 + Math.sin(a) * 13);
  }
}
function boom(s: Eat, at: Point): void {
  const { me } = s;
  const d = gap(me, at);
  if (gap(at, PILE) < BOOM.r + PILE.r + 6) kindle(s);
  if (me.move?.body === 'toot') {
    me.move.far += BOOM.far;
    me.move.lift = Math.max(me.move.lift, 6);
  } else if (d < BOOM.r + ME_R && !me.move && s.t >= me.heldUntil) {
    const dir = d > 1 ? toward(at, me) : me.dir;
    // 구름 없이 몸만 날아간다
    me.move = startMove(
      { ...s.world, trails: [], tell: () => undefined },
      'toot',
      dir,
      s.t,
      BOOM.far,
    );
  }
}

// ── 숲 ─────────────────────────────────────────────

/** 한 덩어리로 뭉치지 않는다: 걷는 것끼리 서로 비켜선다. 내가 없으면 더 넓게 논다 */
function spread(s: Eat, room: number, dt: number): void {
  const list = s.h.mobs.filter(
    (m) => (m.mode === 'come' || m.mode === 'ring') && !s.world.stuck.includes(m.id),
  );
  for (const [i, a] of list.entries())
    for (const b of list.slice(i + 1)) {
      const d = gap(a, b);
      if (d >= room) continue;
      const dir = d > 0.5 ? toward(a, b) : i * 2.4;
      const by = (1 - d / room) * 0.09 * dt;
      a.x -= Math.cos(dir) * by;
      a.y -= Math.sin(dir) * by;
      b.x += Math.cos(dir) * by;
      b.y += Math.sin(dir) * by;
    }
}
/** 땅에 막히고, 못과 골짜기에 빠지고, 5초 뒤에 다시 나온다 */
function stepCrew(s: Eat, rng: Rng): void {
  const { h } = s;
  for (const m of h.mobs) {
    if (m.mode === 'flat' || s.world.stuck.includes(m.id)) continue;
    const p = placeOf(m);
    // 꿀에 붙어 마을까지 온 놈은 내가 멀어지면 풀숲으로 돌아간다
    if (p.x < FENCE && m.mode !== 'fly' && gap(p, s.me) > 150) {
      fell(h, m, 'flat', 1);
      continue;
    }
    const { r } = KINDS[m.kind];
    const on = under(p.x, p.y);
    if (on === 'water' || on === 'pit') {
      const ice = on === 'water' && onIce(s.trails, p);
      if (m.mode === 'fly' || ice) continue;
      // 날아와 떨어진 것은 풍덩, 제 발로 온 것은 물러선다
      if (m.hitAt > h.t - 1600 || m.mode === 'spin') {
        s.events.push({ type: on === 'water' ? 'splash' : 'fallen', ...p });
        fell(h, m, 'flat', 1);
        continue;
      }
    }
    const b = blockAt(p.x, p.y, r * 0.8, gaitOf(null));
    if (!b || b.is === 'edge') continue;
    if (m.mode === 'fly') {
      if (b.is === 'water' || b.is === 'pit') continue;
      h.events.push({ type: 'wall', x: m.x, y: m.y, dir: b.dir });
      m.ball = null;
      if (--m.hp <= 0) fell(h, m, 'flat', FLAT_MS);
      else Object.assign(m, { mode: 'stun', until: h.t + 520 });
    }
    m.x = clampX(m.x + Math.cos(b.dir) * 2.5, r);
    m.y = clampY(m.y + Math.sin(b.dir) * 2.5, r);
  }
  const want = CREW.length - h.mobs.filter((m) => m.mode !== 'flat').length - s.back.length;
  for (let i = 0; i < want; i++) {
    const shells = h.mobs.filter((m) => m.kind === 'shell' && m.mode !== 'flat').length;
    const due = s.back.filter((b) => b.kind === 'shell').length;
    s.back.push({ at: s.t + BACK_MS, kind: shells + due < 2 ? 'shell' : 'wrig' });
  }
  s.back = s.back.filter((b) => {
    if (s.t < b.at) return true;
    // 풀숲에서: 내 코앞은 아니게
    const spots = [
      { x: 500, y: 90 },
      { x: 500, y: 580 },
      { x: 930, y: 330 },
      { x: 660, y: 330 },
    ].sort((p, q) => gap(q, s.me) - gap(p, s.me));
    const p = spots[rng.int(0, 1)]!;
    addMob(h, b.kind, { x: p.x - AT.x, y: p.y - AT.y }, rng);
    return false;
  });
}

/** 장작에 불이 붙나: 내 불, 바닥의 불, 불붙은 졸개 */
function light(s: Eat): void {
  if (s.t - s.pile < 5000) return;
  const { h, me } = s;
  const hot = (p: Point, r: number) => gap(p, PILE) < PILE.r + r;
  if (
    s.trails.some((q) => q.kind === 'fire' && hot(q, q.r + 6)) ||
    h.mobs.some((m) => m.fire > h.t && m.mode !== 'flat' && hot(placeOf(m), 16)) ||
    s.events.some((e) => e.type === 'body' && e.e.type === 'breath' && breathes(e.e.at, e.e.dir)) ||
    (me.body === 'fire' && me.move !== null && hot(me, ME_R + 6))
  )
    kindle(s);
}
const breathes = (at: Point, dir: number) =>
  gap(at, PILE) < FIRE.reach + PILE.r &&
  Math.abs(Math.atan2(Math.sin(toward(at, PILE) - dir), Math.cos(toward(at, PILE) - dir))) < 0.75;
function kindle(s: Eat): void {
  if (s.t - s.pile < 5000) return;
  s.pile = s.t;
  s.events.push({ type: 'pile', x: PILE.x, y: PILE.y });
}

// ── 종 ─────────────────────────────────────────────

function stepBells(s: Eat): void {
  const { me } = s;
  for (const [i, b] of s.bells.entries()) {
    if (s.t - b.at < 900) continue;
    let hit: boolean;
    if (i === 2) hit = s.pile > 0 && s.t - s.pile > 700 && s.t - s.pile < 900;
    else {
      hit = gap(me, b) < BELL_R + ME_R + (me.move?.body === 'dough' ? 16 : me.move ? 8 : 2);
      // 바위 사이의 무거운 종은 튕겨 온 공이라야 울린다
      if (i === 1 && hit && !(me.move?.body === 'dough' && me.move.bounces > 0)) {
        if (s.t - b.dull > 900 && !me.move) s.events.push({ type: 'dull', x: b.x, y: b.y });
        if (!me.move) b.dull = s.t;
        hit = false;
      }
    }
    if (hit) ring(s, i);
  }
}
export function ring(s: Eat, i: number): void {
  const b = s.bells[i]!;
  const first = !b.rung;
  b.rung = true;
  b.at = s.t;
  const all = first && s.bells.every((o) => o.rung);
  if (all) s.party = s.t + 900;
  s.events.push({ type: 'bell', i, first, all });
}
export const PARTY = { ms: 6000, beat: 360, note: 180 } as const;
/** 모두가 박자에 맞춰 폴짝 뛰는 높이 */
export function partyHop(s: Eat, seed = 0): number {
  const on = s.t - s.party - PARTY.note * 6;
  if (on < 0 || on > PARTY.ms) return 0;
  return Math.abs(Math.sin(((on + seed * 40) / PARTY.beat) * Math.PI)) * 12;
}

// ── 강아지 ───────────────────────────────────────────

function stepPup(s: Eat, dt: number): void {
  const { pup, me } = s;
  if (pup.due && s.t >= pup.due.at) {
    pup.body = pup.due.body;
    pup.turned = s.t;
    pup.due = null;
    s.events.push({ type: 'turn', who: 'pup', body: pup.body, x: pup.x, y: pup.y });
  }
  const glued = pup.body === 'honey';
  const to = glued
    ? { x: me.x - Math.cos(me.dir) * 9, y: me.y - 6 }
    : pup.body === 'puff'
      ? // 풍선은 옆에 떠서 나를 가리지 않는다
        { x: me.x - (Math.cos(me.dir) < 0 ? -1 : 1) * 34, y: me.y + 2 }
      : { x: me.x - Math.cos(me.dir) * 34, y: me.y - Math.sin(me.dir) * 22 + 8 };
  const d = gap(pup, to);
  const v = glued ? 900 : d > 160 ? 420 : d > 30 ? 230 : 110;
  const go = Math.min(d, (v * dt) / 1000);
  pup.moving = d > 5;
  if (pup.moving) {
    pup.x += ((to.x - pup.x) / d) * go;
    pup.y += ((to.y - pup.y) / d) * go;
    if (Math.abs(to.x - pup.x) > 2) pup.face = Math.sign(to.x - pup.x);
  }
}
