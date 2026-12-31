/**
 * 달래와 씨름꾼 쫓아내기(jobs/brawl.md): 어질어질한 놈을 달래에게 날리면 국자로 받아쳐 문밖으로 보낸다.
 * 무거운 놈은 나에게 되돌아와 주고받는다. 숫자는 손으로 정한 목표
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';

export const BRAWL = {
  walk: 150,
  /** 치기가 닿는 거리와 쉬는 시간 */
  reach: 74,
  rest: 230,
  dizzy: 4500,
  roll: 320,
  rollSpeed: 330,
  rollRest: 620,
  fly: 430,
  /** 달래가 받는 둘레 */
  catch: 46,
  /** 되돌아올 때: 빠르기, 느려지는 둘레, 느려진 배수, 칠 수 있는 둘레 */
  back: 270,
  near: 125,
  slow: 0.3,
  bat: 92,
  /** 미리 누른 것을 기억하는 시간 */
  early: 500,
  wind: 950,
  charge: 620,
  chargeSpeed: 340,
  fall: 800,
  hearts: 4,
  door: 40,
  wall: 20,
  /** 문에 낀 맏형을 밀어낼 횟수, 달래가 뒤따라 치는 틈 */
  stuck: 7,
  after: 170,
  /** 이만큼 헛날리면 달래가 받으러 뛰어온다 */
  waste: 2,
} as const;
/** 달래와 문으로 붙는 각도 */
const TO_DALLAE = (32 * Math.PI) / 180;
const TO_DOOR = (18 * Math.PI) / 180;

export type Who = 'small' | 'middle' | 'big';
export type FoeMode =
  'enter' | 'walk' | 'wind' | 'charge' | 'dizzy' | 'fly' | 'back' | 'stuck' | 'flee' | 'out';
export interface Foe extends Point {
  id: number;
  who: Who;
  r: number;
  mode: FoeMode;
  at: number;
  /** 맞은 수 */
  taps: number;
  hurtAt: number;
  /** 남은 주고받기 */
  left: number;
  /** 오간 수 */
  passes: number;
  vx: number;
  vy: number;
  /** 누가 보냈나: 나이면 달래가 받는다 */
  to: 'dallae' | 'door' | 'wall' | 'me';
  dir: number;
  coolUntil: number;
  spin: number;
  face: number;
}
const BODY: Readonly<Record<Who, { r: number; speed: number; left: number; taps: number }>> = {
  small: { r: 20, speed: 66, left: 0, taps: 3 },
  middle: { r: 24, speed: 56, left: 1, taps: 4 },
  big: { r: 31, speed: 48, left: 3, taps: 5 },
};
/** 막내는 쫓겨나도 자꾸 돌아온다 */
export const WAVES: readonly (readonly Who[])[] = [
  ['small'],
  ['middle', 'small'],
  ['big', 'small'],
];
export const tapsOf = (who: Who): number => BODY[who].taps;

export interface Brawl {
  w: number;
  h: number;
  t: number;
  wave: number;
  nextAt: number | null;
  me: Point & {
    face: number;
    moving: boolean;
    swingAt: number;
    rollAt: number;
    rollDir: Point;
    downAt: number;
    hearts: number;
    pressAt: number;
  };
  dallae: Point & {
    face: number;
    moving: boolean;
    hitAt: number;
    spot: number;
    moveAt: number;
    ready: boolean;
  };
  foes: Foe[];
  slow: boolean;
  /** 지금 치면 날아갈 놈과 갈 곳 */
  line: { id: number; dir: number; to: 'dallae' | 'door' | 'wall' } | null;
  hits: number;
  /** 달래에게 안 간 날리기가 이어진 수 */
  waste: number;
  /** 낀 놈을 민 수와 달래가 칠 때 */
  pushes: number;
  pushAt: number | null;
  best: number;
  falls: number;
  soups: number;
  over: boolean;
  next: number;
  /** 싸움 앞의 연습. 배울 것을 할 때까지 판이 기다린다(drill.ts) */
  drill: boolean;
}
export type BrawlEvent =
  | { type: 'swing' }
  | { type: 'tap'; at: Point; n: number }
  | { type: 'dizzy'; at: Point; by: 'me' | 'wall' }
  | { type: 'send'; at: Point; to: 'dallae' | 'door' | 'wall'; n: number }
  | { type: 'clang'; at: Point; n: number; last: boolean; who: Who }
  | { type: 'near' }
  | { type: 'stuck'; at: Point }
  | { type: 'flee'; at: Point }
  | { type: 'push'; at: Point; n: number; by: 'me' | 'dallae' }
  | { type: 'bonk'; at: Point }
  | { type: 'miss'; at: Point }
  | { type: 'out'; at: Point; who: Who; by: 'me' | 'dallae' }
  | { type: 'wind'; at: Point }
  | { type: 'charge'; at: Point }
  | { type: 'hurt'; at: Point }
  | { type: 'soup' }
  | { type: 'roll' }
  | { type: 'enter'; who: Who }
  | { type: 'over' };

export interface BrawlInput {
  move: Point;
  /** 겨눈 자리(마우스). 없으면 스틱 */
  cursor: Point | null;
  hit: boolean;
  roll: boolean;
}
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const pushesOf = (s: Brawl): number => (s.drill ? 4 : BRAWL.stuck * 2);
export const doorOf = (s: Brawl): Point => ({ x: s.w / 2, y: 0 });
/** 달래가 서는 자리 셋 */
const spots = (s: Brawl): Point[] => [
  { x: s.w * 0.22, y: s.h * 0.56 },
  { x: s.w * 0.5, y: s.h * 0.4 },
  { x: s.w * 0.78, y: s.h * 0.56 },
];

export function startBrawl(w: number, h: number, wave = 0): Brawl {
  const s: Brawl = {
    w,
    h,
    t: 0,
    wave,
    nextAt: 0,
    me: {
      x: w * 0.5,
      y: h * 0.72,
      face: 1,
      moving: false,
      swingAt: -1e9,
      rollAt: -1e9,
      rollDir: { x: 1, y: 0 },
      downAt: -1e9,
      hearts: BRAWL.hearts,
      pressAt: -1e9,
    },
    dallae: { x: 0, y: 0, face: 1, moving: false, hitAt: -1e9, spot: 0, moveAt: 0, ready: false },
    foes: [],
    slow: false,
    line: null,
    hits: 0,
    waste: 0,
    pushes: 0,
    pushAt: null,
    best: 0,
    falls: 0,
    soups: 0,
    over: false,
    next: 1,
    drill: false,
  };
  Object.assign(s.dallae, spots(s)[0]);
  return s;
}
export function addFoe(s: Brawl, who: Who, i = 0): Foe {
  const { r, left } = BODY[who];
  const foe: Foe = {
    id: s.next++,
    who,
    r,
    x: s.w / 2,
    y: -30 - i * 60,
    mode: 'enter',
    at: s.t,
    taps: 0,
    hurtAt: -1e9,
    left,
    passes: 0,
    vx: 0,
    vy: 0,
    to: 'wall',
    dir: Math.PI / 2,
    coolUntil: s.t + 1800 + i * 1200,
    spin: 0,
    face: 1,
  };
  s.foes.push(foe);
  return foe;
}
function enter(s: Brawl, out: BrawlEvent[]): void {
  WAVES[s.wave]!.forEach((who, i) => {
    addFoe(s, who, i);
    out.push({ type: 'enter', who });
  });
}
/** 연습에서는 내가 붉은 길을 벗어날 때까지 달려들지 않는다 */
const inLane = (s: Brawl, f: Foe): boolean => {
  const [x, y] = [s.me.x - f.x, s.me.y - f.y];
  const along = x * Math.cos(f.dir) + y * Math.sin(f.dir);
  return along > 0 && Math.abs(y * Math.cos(f.dir) - x * Math.sin(f.dir)) < f.r + 16;
};
const keepIn = (s: Brawl, p: Point, r: number): boolean => {
  const x = Math.max(BRAWL.wall + r, Math.min(s.w - BRAWL.wall - r, p.x));
  const y = Math.max(BRAWL.wall + r, Math.min(s.h - BRAWL.wall - r, p.y));
  const hit = x !== p.x || y !== p.y;
  [p.x, p.y] = [x, y];
  return hit;
};
const go = (f: Foe, mode: FoeMode, t: number) => {
  f.mode = mode;
  f.at = t;
};
function stun(s: Brawl, f: Foe, by: 'me' | 'wall', out: BrawlEvent[]): void {
  go(f, 'dizzy', s.t);
  f.taps = 0;
  f.vx = f.vy = 0;
  out.push({ type: 'dizzy', at: { x: f.x, y: f.y }, by });
}
function launch(f: Foe, t: number, dir: number, v: number, to: Foe['to']): void {
  go(f, to === 'me' ? 'back' : 'fly', t);
  f.to = to;
  f.vx = Math.cos(dir) * v;
  f.vy = Math.sin(dir) * v;
}

/** 어질한 놈을 지금 치면 어디로 가나 */
function aim(s: Brawl, f: Foe, input: BrawlInput): NonNullable<Brawl['line']> {
  const { move, cursor } = input;
  const dir = cursor
    ? toward(f, cursor)
    : Math.hypot(move.x, move.y) > 0.3
      ? Math.atan2(move.y, move.x)
      : toward(s.me, f);
  const [a, b] = [toward(f, s.dallae), toward(f, doorOf(s))];
  // 마우스를 달래나 문 위에 올렸으면 볼 것도 없이 그쪽
  if (cursor && gap(cursor, s.dallae) < 50) return { id: f.id, dir: a, to: 'dallae' };
  if (s.waste >= BRAWL.waste || apart(dir, a) < TO_DALLAE)
    return { id: f.id, dir: a, to: 'dallae' };
  if (apart(dir, b) < TO_DOOR) return { id: f.id, dir: b, to: 'door' };
  return { id: f.id, dir, to: 'wall' };
}
const canHit = (s: Brawl) =>
  s.t - s.me.downAt > BRAWL.fall && s.t - s.me.rollAt > BRAWL.roll && !s.over;

function strike(s: Brawl, input: BrawlInput, out: BrawlEvent[]): void {
  const { me } = s;
  const ball = s.foes.find((f) => f.mode === 'back' && gap(f, me) < BRAWL.bat);
  if (ball && s.t - me.pressAt < BRAWL.early) {
    me.pressAt = -1e9;
    me.swingAt = s.t;
    ball.passes++;
    s.best = Math.max(s.best, ball.passes);
    me.face = Math.sign(s.dallae.x - me.x) || 1;
    const v = BRAWL.fly * (1 + ball.passes * 0.08);
    launch(ball, s.t, toward(ball, s.dallae), v, 'dallae');
    out.push({ type: 'send', at: { x: ball.x, y: ball.y }, to: 'dallae', n: ball.passes });
    return;
  }
  // 공이 오는 동안은 그것만 기다린다
  if (s.foes.some((f) => f.mode === 'back') || !input.hit) return;
  if (s.t - me.swingAt < BRAWL.rest) return;
  me.swingAt = s.t;
  me.pressAt = -1e9;
  out.push({ type: 'swing' });
  const plug = s.foes.find((f) => f.mode === 'stuck');
  if (plug && gap(plug, me) < 130) {
    if (s.pushAt !== null) return;
    s.pushes++;
    s.pushAt = s.t + BRAWL.after;
    plug.hurtAt = s.t;
    out.push({ type: 'push', at: { x: plug.x, y: plug.y }, n: s.pushes, by: 'me' });
    return;
  }
  const near = s.foes
    .filter((f) => ['walk', 'wind', 'dizzy'].includes(f.mode) && gap(f, me) < BRAWL.reach + f.r)
    .sort((a, b) => +(b.mode === 'dizzy') - +(a.mode === 'dizzy') || gap(a, me) - gap(b, me))[0];
  if (!near) return;
  me.face = Math.sign(near.x - me.x) || me.face;
  const at = { x: near.x, y: near.y };
  if (near.mode === 'dizzy') {
    // 막 어질해진 놈은 연달아 누르던 손에 딸려 날아가지 않게 한다
    if (s.t - near.at < 350) return;
    const l = aim(s, near, input);
    near.passes = 1;
    s.best = Math.max(s.best, 1);
    s.hits++;
    s.waste = l.to === 'dallae' || (l.to === 'door' && near.left <= 0) ? 0 : s.waste + 1;
    launch(near, s.t, l.dir, BRAWL.fly, l.to);
    out.push({ type: 'send', at, to: l.to, n: 1 });
    return;
  }
  near.taps++;
  near.hurtAt = s.t;
  const push = toward(me, near);
  near.x += Math.cos(push) * 9;
  near.y += Math.sin(push) * 9;
  keepIn(s, near, near.r);
  out.push({ type: 'tap', at, n: near.taps });
  if (near.taps >= tapsOf(near.who)) stun(s, near, 'me', out);
}
function tumble(s: Brawl, hurts: boolean, out: BrawlEvent[]): void {
  s.me.downAt = s.t;
  s.falls++;
  out.push({ type: 'hurt', at: { x: s.me.x, y: s.me.y } });
  if (!hurts || --s.me.hearts > 0) return;
  s.me.hearts = BRAWL.hearts;
  s.soups++;
  out.push({ type: 'soup' });
}
function leave(s: Brawl, f: Foe, by: 'me' | 'dallae', out: BrawlEvent[]): void {
  go(f, 'out', s.t);
  out.push({ type: 'out', at: doorOf(s), who: f.who, by });
  if (f.who !== 'big') return;
  // 맏형이 나가면 남은 놈은 제 발로 따라 나간다
  for (const o of s.foes) {
    if (o === f || o.mode === 'out') continue;
    go(o, 'flee', s.t);
    o.vx = o.vy = o.taps = 0;
    out.push({ type: 'flee', at: { x: o.x, y: o.y } });
  }
}

function stepFoe(s: Brawl, f: Foe, dt: number, out: BrawlEvent[]): void {
  const { me, dallae } = s;
  const age = s.t - f.at;
  const free = s.t - me.downAt > BRAWL.fall + 700 && s.t - me.rollAt > BRAWL.roll;
  if (f.vx || f.vy) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
  }
  switch (f.mode) {
    case 'enter':
      f.y += 90 * dt;
      if (f.y > 62 + f.r) go(f, 'walk', s.t);
      return;
    case 'walk': {
      if (s.drill) return;
      const d = gap(f, me);
      if (s.foes.some((o) => o.mode === 'stuck')) {
        // 낀 형님을 멀찍이서 보며 발만 구른다
        const a = toward(f, { x: s.w * 0.7, y: s.h * 0.6 });
        if (gap(f, { x: s.w * 0.7, y: s.h * 0.6 }) > 8) {
          f.x += Math.cos(a) * 130 * dt;
          f.y += Math.sin(a) * 130 * dt;
        }
        return;
      }
      const busy = s.foes.some((o) => o !== f && !['walk', 'enter', 'out'].includes(o.mode));
      f.face = Math.sign(me.x - f.x) || 1;
      if (d < 175 && s.t > f.coolUntil && !busy && free) {
        f.dir = toward(f, me);
        go(f, 'wind', s.t);
        out.push({ type: 'wind', at: { x: f.x, y: f.y } });
        return;
      }
      // 덤빌 차례가 아니면 조금 떨어져 어슬렁거린다
      const want = busy ? 130 : f.r + 34;
      if (d > want) {
        const a = toward(f, me);
        f.x += Math.cos(a) * BODY[f.who].speed * dt;
        f.y += Math.sin(a) * BODY[f.who].speed * dt;
      }
      for (const o of s.foes) {
        if (o === f || o.mode === 'out' || o.mode === 'fly' || o.mode === 'back') continue;
        const deep = f.r + o.r - gap(f, o);
        if (deep <= 0) continue;
        const a = toward(o, f);
        f.x += Math.cos(a) * deep;
        f.y += Math.sin(a) * deep;
      }
      keepIn(s, f, f.r);
      return;
    }
    case 'wind':
      if (s.drill && inLane(s, f)) f.at = Math.max(f.at, s.t - 500);
      if (age < BRAWL.wind) return;
      go(f, 'charge', s.t);
      f.vx = Math.cos(f.dir) * BRAWL.chargeSpeed;
      f.vy = Math.sin(f.dir) * BRAWL.chargeSpeed;
      out.push({ type: 'charge', at: { x: f.x, y: f.y } });
      return;
    case 'charge':
      if (free && gap(f, me) < f.r + 12) {
        tumble(s, true, out);
        f.vx = f.vy = 0;
        f.coolUntil = s.t + 2600;
        go(f, 'walk', s.t);
      } else if (keepIn(s, f, f.r)) {
        out.push({ type: 'bonk', at: { x: f.x, y: f.y } });
        stun(s, f, 'wall', out);
      } else if (age > BRAWL.charge) {
        f.vx = f.vy = 0;
        f.coolUntil = s.t + 2000;
        go(f, 'walk', s.t);
      }
      return;
    case 'dizzy':
      if (age < BRAWL.dizzy || s.drill) return;
      f.coolUntil = s.t + 1200;
      go(f, 'walk', s.t);
      return;
    case 'fly': {
      f.spin += dt * 13;
      if (f.to === 'dallae') {
        // 달래가 움직였어도 그리로 간다
        const a = toward(f, dallae);
        const v = Math.hypot(f.vx, f.vy);
        [f.vx, f.vy] = [Math.cos(a) * v, Math.sin(a) * v];
        if (gap(f, dallae) > BRAWL.catch) return;
        dallae.hitAt = s.t;
        const last = f.left <= 0;
        dallae.face = Math.sign((last ? s.w / 2 : me.x) - dallae.x) || 1;
        out.push({ type: 'clang', at: { x: f.x, y: f.y }, n: f.passes, last, who: f.who });
        if (last) launch(f, s.t, toward(f, doorOf(s)), BRAWL.fly * 1.35, 'door');
        else {
          f.left--;
          launch(f, s.t, toward(f, me), BRAWL.back * (1 + f.passes * 0.12), 'me');
        }
        return;
      }
      if (f.to === 'door') {
        if (f.y > -10) return;
        // 무거운 놈은 내가 바로 보내면 문틀을 잡고 버틴다
        if (f.left > 0) {
          f.y = BRAWL.wall + f.r + 10;
          out.push({ type: 'bonk', at: { x: f.x, y: f.y } });
          stun(s, f, 'wall', out);
        } else if (f.who === 'big') {
          go(f, 'stuck', s.t);
          [f.x, f.y, f.vx, f.vy, f.spin] = [s.w / 2, 16, 0, 0, 0];
          out.push({ type: 'stuck', at: { x: f.x, y: f.y } });
        } else leave(s, f, s.t - dallae.hitAt < 1500 ? 'dallae' : 'me', out);
        return;
      }
      if (!keepIn(s, f, f.r) && age < 900) return;
      out.push({ type: 'bonk', at: { x: f.x, y: f.y } });
      stun(s, f, 'wall', out);
      return;
    }
    case 'back': {
      f.spin -= dt * 11;
      const a = toward(f, me);
      const v = Math.hypot(f.vx, f.vy);
      [f.vx, f.vy] = [Math.cos(a) * v, Math.sin(a) * v];
      if (gap(f, me) > 20) return;
      out.push({ type: 'miss', at: { x: f.x, y: f.y } });
      tumble(s, false, out);
      stun(s, f, 'wall', out);
      // 겹쳐 눕지 않게 앞에 떨어진다
      f.y -= 40;
      keepIn(s, f, f.r);
      return;
    }
    case 'stuck':
      if (s.pushAt === null || s.t < s.pushAt) return;
      s.pushAt = null;
      s.pushes++;
      f.hurtAt = s.dallae.hitAt = s.t;
      out.push({ type: 'push', at: { x: f.x, y: f.y }, n: s.pushes, by: 'dallae' });
      if (s.pushes >= pushesOf(s)) leave(s, f, 'dallae', out);
      return;
    case 'flee': {
      if (age < 700) return;
      const a = toward(f, { x: s.w / 2, y: -30 });
      f.face = Math.sign(Math.cos(a)) || 1;
      f.x += Math.cos(a) * 300 * dt;
      f.y += Math.sin(a) * 300 * dt;
      if (f.y < -6) go(f, 'out', s.t);
      return;
    }
    case 'out':
      return;
  }
}

function stepDallae(s: Brawl, dt: number, rng: Rng): void {
  const { dallae, me } = s;
  const plug = s.foes.find((f) => f.mode === 'stuck');
  if (plug) {
    // 문 왼쪽에 붙어 나와 번갈아 친다
    const to = { x: plug.x - 46, y: 58 };
    const d = gap(dallae, to);
    const v = Math.min(d, 260 * dt);
    dallae.moving = d > 4;
    dallae.ready = d <= 4;
    dallae.face = d > 40 ? Math.sign(to.x - dallae.x) || 1 : 1;
    if (d > 1) {
      dallae.x += ((to.x - dallae.x) / d) * v;
      dallae.y += ((to.y - dallae.y) / d) * v;
    }
    return;
  }
  const waits = s.foes.some((f) => ['dizzy', 'fly', 'back'].includes(f.mode));
  dallae.ready = waits;
  dallae.moving = false;
  if (s.drill && !waits) return;
  // 누가 어질하면 멈춰 서서 국자를 든다
  if (waits) {
    dallae.moveAt = s.t + 900;
    return;
  }
  const all = spots(s);
  if (s.t > dallae.moveAt) {
    dallae.moveAt = s.t + 3600;
    const rest = all.map((_, i) => i).filter((i) => i !== dallae.spot && gap(all[i]!, me) > 80);
    dallae.spot = rest.length ? rest[rng.int(0, rest.length - 1)]! : dallae.spot;
  }
  const to = all[dallae.spot]!;
  const d = gap(dallae, to);
  if (d < 4) return;
  const v = Math.min(d, 130 * dt);
  dallae.moving = true;
  dallae.face = Math.sign(to.x - dallae.x) || 1;
  dallae.x += ((to.x - dallae.x) / d) * v;
  dallae.y += ((to.y - dallae.y) / d) * v;
}

export function stepBrawl(s: Brawl, input: BrawlInput, real: number, rng: Rng): BrawlEvent[] {
  const out: BrawlEvent[] = [];
  if (s.over) return out;
  const { me } = s;
  const was = s.slow;
  s.slow = s.foes.some((f) => f.mode === 'back' && gap(f, me) < (s.drill ? BRAWL.bat : BRAWL.near));
  if (s.slow && !was) out.push({ type: 'near' });
  // 연습에서는 되돌아온 놈이 코앞에서 멈춰 기다린다
  const ms = real * (s.slow ? (s.drill ? 0 : BRAWL.slow) : 1);
  const dt = ms / 1000;
  s.t += ms;
  if (s.nextAt !== null && s.t >= s.nextAt) {
    s.nextAt = null;
    enter(s, out);
  }
  if (input.hit) me.pressAt = s.t;
  me.moving = false;
  if (s.t - me.downAt > BRAWL.fall) {
    const far = Math.hypot(input.move.x, input.move.y);
    if (input.roll && s.t - me.rollAt > BRAWL.rollRest) {
      me.rollAt = s.t;
      me.rollDir =
        far > 0.2 ? { x: input.move.x / far, y: input.move.y / far } : { x: me.face, y: 0 };
      out.push({ type: 'roll' });
    }
    if (s.t - me.rollAt < BRAWL.roll) {
      me.x += me.rollDir.x * BRAWL.rollSpeed * dt;
      me.y += me.rollDir.y * BRAWL.rollSpeed * dt;
    } else if (far > 0.15) {
      me.moving = true;
      if (Math.abs(input.move.x) > 0.2) me.face = Math.sign(input.move.x);
      const k = Math.min(1, far) / far;
      me.x += input.move.x * k * BRAWL.walk * dt;
      me.y += input.move.y * k * BRAWL.walk * dt;
    }
    keepIn(s, me, 12);
  }
  if (canHit(s)) strike(s, input, out);
  for (const f of s.foes) stepFoe(s, f, dt, out);
  stepDallae(s, dt, rng);
  const mark = s.foes
    .filter((f) => f.mode === 'dizzy' && gap(f, me) < BRAWL.reach + f.r)
    .sort((a, b) => gap(a, me) - gap(b, me))[0];
  s.line = mark ? aim(s, mark, input) : null;
  if (!s.drill && s.nextAt === null && s.foes.length > 0 && s.foes.every((f) => f.mode === 'out')) {
    s.foes = [];
    if (s.wave + 1 < WAVES.length) {
      s.wave++;
      s.nextAt = s.t + 1500;
    } else {
      s.over = true;
      out.push({ type: 'over' });
    }
  }
  return out;
}
