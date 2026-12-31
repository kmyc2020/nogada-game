/** 눈보라 능선(M9-64 가)의 규칙: 눈덩이에 올라타 굴리고, 작은 것을 붙여 키우고, 벼랑과 돌풍을 견딘다. 순수 함수 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import { dropPieces, startGiant, stepGiant, type Giant, type PieceId } from './giant';

export type RidgeRoom = 0 | 1 | 2;
export type Kind = 'wrig' | 'belly' | 'thud' | 'pine';
/** size: 몸의 크기, need: 눈덩이가 이만해야 붙는다 */
export const KINDS: Readonly<Record<Kind, { size: number; need: number; speed: number }>> = {
  wrig: { size: 11, need: 0, speed: 62 },
  belly: { size: 16, need: 30, speed: 55 },
  thud: { size: 26, need: 50, speed: 42 },
  pine: { size: 30, need: 62, speed: 0 },
};
export const BALL = { start: 26, least: 20, most: 118, grow: 1.5, snow: 0.35 } as const;
export const KICK = { push: 190, rest: 2200 } as const;
export const FALL_MS = 1100;
export const GUST = { every: 9000, warn: 1500, blow: 1700 } as const;
const HELP = { near: 34, pull: 520 } as const;
const BELLY = { wind: 900, speed: 340, slide: 950, see: 250 } as const;
const THUD = { wind: 1000, fly: 260, r: 58, see: 230 } as const;

export interface RoomShape {
  w: number;
  h: number;
  /** 둥근 꼭대기: 사방이 벼랑 */
  round: boolean;
  /** 위의 울타리를 뚫을 크기. 0이면 없다 */
  gate: number;
  /** 늘 이만큼은 남아 있게 다시 나오는 꼬물이 */
  keep: number;
  foes: Readonly<Partial<Record<Kind, number>>>;
}
export const ROOMS: Readonly<Record<RidgeRoom, RoomShape>> = {
  0: { w: 520, h: 720, round: false, gate: 66, keep: 9, foes: { wrig: 26, belly: 2, pine: 2 } },
  1: {
    w: 480,
    h: 860,
    round: false,
    gate: 86,
    keep: 14,
    foes: { wrig: 22, belly: 5, thud: 4, pine: 4 },
  },
  2: { w: 680, h: 680, round: true, gate: 0, keep: 5, foes: { wrig: 9, belly: 2 } },
};
export const GATE_HALF = 92;

export interface Foe extends Point {
  id: number;
  kind: Kind;
  dir: number;
  mode: 'idle' | 'wind' | 'go';
  until: number;
  /** 이때까지는 안 덤빈다 */
  rest: number;
  aim: Point;
  /** 눈 속에서 솟은 때 */
  bornAt: number;
}
/** 눈덩이에 박힌 것. n은 가운데에서 본 쪽(x 오른쪽, y 아래, z 내 눈 쪽) */
export interface Stuck {
  what: Kind | PieceId;
  n: [number, number, number];
  size: number;
}
export interface Ridge {
  room: RidgeRoom;
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  best: number;
  stuck: Stuck[];
  eaten: number;
  foes: Foe[];
  nextId: number;
  spawnAt: number;
  kickAt: number;
  bumpAt: number;
  /** 0이면 안 떨어지는 중. 떨어지면 다시 설 때 */
  fallUntil: number;
  fellAt: Point;
  falls: number;
  gust: { at: number; dir: number };
  giant: Giant | null;
  over: boolean;
}
export type RidgeEvent =
  | { type: 'stick'; what: Kind | PieceId; at: Point }
  | { type: 'small'; what: Kind | 'gate' | 'giant'; need: number; at: Point }
  | { type: 'chip'; by: 'belly' | 'thud' | 'sweep'; at: Point }
  | { type: 'land'; at: Point }
  | { type: 'kick' }
  | { type: 'fall' }
  | { type: 'back' }
  | { type: 'warn' }
  | { type: 'gust' }
  | { type: 'smash' }
  | { type: 'pop'; piece: PieceId; at: Point }
  | { type: 'regain'; piece: PieceId; at: Point }
  | { type: 'pelt'; at: Point }
  | { type: 'throw'; at: Point }
  | { type: 'won' };
export interface RidgeInput {
  x: number;
  y: number;
  kick: boolean;
}

export const topSpeed = (r: number) => 235 - Math.max(0, r - 24) * 0.76;
export const turnOf = (r: number) => 900 * (24 / Math.max(24, r)) ** 0.75;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** 벼랑까지 남은 거리(넘으면 음수)와 바깥쪽 */
export function edgeAt(room: RidgeRoom, p: Point): { left: number; out: Point } {
  const { w, h, round } = ROOMS[room];
  if (round) {
    const [dx, dy] = [p.x - w / 2, p.y - h / 2];
    const d = Math.hypot(dx, dy);
    return { left: w / 2 - d, out: d < 1 ? { x: 0, y: 1 } : { x: dx / d, y: dy / d } };
  }
  return p.x < w / 2 ? { left: p.x, out: { x: -1, y: 0 } } : { left: w - p.x, out: { x: 1, y: 0 } };
}
/** 땅 안의 아무 데 */
function somewhere(s: Ridge, rng: Rng, pad: number, away: number): Point {
  const { w, h } = ROOMS[s.room];
  let p = { x: w / 2, y: h / 2 };
  for (let i = 0; i < 24; i++) {
    p = { x: pad + rng.next() * (w - pad * 2), y: pad + 30 + rng.next() * (h - pad * 2 - 30) };
    if (edgeAt(s.room, p).left > pad && far(p, s) > away) return p;
  }
  return p;
}
function addFoe(s: Ridge, kind: Kind, at: Point, rng: Rng, bornAt: number) {
  s.foes.push({
    id: s.nextId++,
    kind,
    x: at.x,
    y: at.y,
    dir: rng.next() * 6.28,
    mode: 'idle',
    until: 0,
    rest: s.t + 1800 + rng.next() * 2600,
    aim: { x: 0, y: 0 },
    bornAt,
  });
}

export function startRidge(room: RidgeRoom, rng: Rng, falls = 0): Ridge {
  const { w, h, round, foes } = ROOMS[room];
  const s: Ridge = {
    room,
    t: 0,
    x: w / 2,
    y: round ? h * 0.76 : h - 90,
    vx: 0,
    vy: 0,
    r: BALL.start,
    best: BALL.start,
    stuck: [],
    eaten: 0,
    foes: [],
    nextId: 1,
    spawnAt: 0,
    kickAt: -1e9,
    bumpAt: -1e9,
    fallUntil: 0,
    fellAt: { x: 0, y: 0 },
    falls,
    gust: { at: 6000, dir: 0 },
    giant: room === 2 ? startGiant({ x: w / 2, y: h * 0.3 }) : null,
    over: false,
  };
  for (const [kind, n] of Object.entries(foes) as [Kind, number][])
    for (let i = 0; i < n; i++)
      addFoe(
        s,
        kind,
        somewhere(s, rng, kind === 'pine' ? 60 : 30, kind === 'wrig' ? 80 : 300),
        rng,
        -1e9,
      );
  return s;
}

/** 넓이로 큰다 */
export function grow(s: Ridge, area: number) {
  s.r = clamp(Math.sqrt(Math.max(0, s.r * s.r + area)), BALL.least, BALL.most);
  s.best = Math.max(s.best, s.r);
}
export function chip(s: Ridge, by: number) {
  s.r = Math.max(BALL.least, s.r - by);
}
/** 붙은 것이 튀어 나간다. 거인의 덩이는 안 빠진다 */
export function shed(s: Ridge, n: number) {
  for (let i = s.stuck.length - 1; i >= 0 && n > 0; i--)
    if (s.stuck[i]!.what in KINDS) {
      s.stuck.splice(i, 1);
      n--;
    }
}
export function stick(s: Ridge, what: Kind | PieceId, at: Point, size: number) {
  const [dx, dy] = [at.x - s.x, at.y - s.y];
  const d = Math.max(1, Math.hypot(dx, dy));
  const z = 0.15;
  const k = Math.sqrt(1 - z * z);
  s.stuck.push({ what, n: [(dx / d) * k, (dy / d) * k, z], size });
  // 오래된 것은 눈에 파묻힌다
  if (s.stuck.length > 46) {
    const i = s.stuck.findIndex((x) => x.what in KINDS);
    s.stuck.splice(i, 1);
  }
  grow(s, BALL.grow * size * size);
}
export function shove(s: Ridge, dir: Point, by: number) {
  const d = Math.max(1e-6, Math.hypot(dir.x, dir.y));
  s.vx += (dir.x / d) * by;
  s.vy += (dir.y / d) * by;
}
/** 나보다 큰 것에 부딪혔다: 튕겨 나온다 */
export function bounce(
  s: Ridge,
  from: Point,
  ev: RidgeEvent[],
  what: Kind | 'gate' | 'giant',
  need: number,
) {
  const d = Math.max(1, far(s, from));
  const n = { x: (s.x - from.x) / d, y: (s.y - from.y) / d };
  const into = s.vx * n.x + s.vy * n.y;
  if (into < 0) {
    s.vx -= n.x * into * 1.6;
    s.vy -= n.y * into * 1.6;
  }
  if (s.t - s.bumpAt < 500) return;
  s.bumpAt = s.t;
  chip(s, what === 'gate' ? 0 : 2);
  ev.push({ type: 'small', what, need, at: { x: from.x, y: from.y } });
}

/** 구르는 만큼 박힌 것도 돈다 */
function spin(s: Ridge, dx: number, dy: number) {
  const d = Math.hypot(dx, dy);
  if (d < 1e-4) return;
  const a = d / s.r;
  const [ax, ay] = [-dy / d, dx / d];
  const [c, q] = [Math.cos(a), Math.sin(a)];
  for (const k of s.stuck) {
    const [x, y, z] = k.n;
    const dot = (ax * x + ay * y) * (1 - c);
    k.n = [
      x * c + ay * z * q + ax * dot,
      y * c - ax * z * q + ay * dot,
      z * c + (ax * y - ay * x) * q,
    ];
  }
}

function roll(s: Ridge, input: RidgeInput, dt: number, ev: RidgeEvent[]) {
  const q = dt / 1000;
  const push = Math.min(1, Math.hypot(input.x, input.y));
  const on = push > 0.12;
  const len = Math.max(1e-6, Math.hypot(input.x, input.y));
  const want = on ? { x: input.x / len, y: input.y / len } : { x: 0, y: 0 };
  const top = topSpeed(s.r);
  const turn = turnOf(s.r) * (on ? 1 : 0.6) * q;
  const v = Math.hypot(s.vx, s.vy);
  if (v > top * 1.05) {
    // 박차거나 밀려서 빠를 때: 천천히 줄고 조금은 꺾인다
    const slow = Math.max(top, v - 420 * q) / v;
    s.vx = s.vx * slow + want.x * turn * 0.5;
    s.vy = s.vy * slow + want.y * turn * 0.5;
  } else {
    const [dx, dy] = [want.x * top * push - s.vx, want.y * top * push - s.vy];
    const d = Math.hypot(dx, dy);
    const k = d < turn ? 1 : turn / d;
    s.vx += dx * k;
    s.vy += dy * k;
  }
  if (input.kick && s.t - s.kickAt >= KICK.rest) {
    s.kickAt = s.t;
    const dir = on ? want : v > 10 ? { x: s.vx, y: s.vy } : { x: 0, y: -1 };
    shove(s, dir, KICK.push);
    ev.push({ type: 'kick' });
  }
  const wind = blowing(s);
  if (wind) {
    const a = (120 + s.r * 1.5) * q;
    s.vx += Math.cos(s.gust.dir) * a;
    s.vy += Math.sin(s.gust.dir) * a;
  }
  // 벼랑 끝: 일부러 나가는 것이 아니면 안쪽으로 당겨 준다
  const { left, out } = edgeAt(s.room, s);
  if (left < HELP.near && want.x * out.x + want.y * out.y < 0.35) {
    s.vx -= out.x * HELP.pull * q;
    s.vy -= out.y * HELP.pull * q;
  }
  const [dx, dy] = [s.vx * q, s.vy * q];
  s.x += dx;
  s.y += dy;
  spin(s, dx, dy);
  grow(s, Math.hypot(dx, dy) * BALL.snow);

  const { h, w, round, gate } = ROOMS[s.room];
  if (!round) {
    if (s.y > h - s.r * 0.6) {
      s.y = h - s.r * 0.6;
      s.vy = Math.min(0, s.vy);
    }
    if (s.y < s.r * 0.8) {
      s.y = s.r * 0.8;
      if (Math.abs(s.x - w / 2) < GATE_HALF) {
        if (s.r >= gate) {
          s.over = true;
          ev.push({ type: 'smash' });
          return;
        }
        if (s.vy < -40) bounce(s, { x: s.x, y: -s.r }, ev, 'gate', gate);
      }
      s.vy = Math.max(0, s.vy);
    }
  }
  if (edgeAt(s.room, s).left < 0) {
    s.fallUntil = s.t + FALL_MS;
    s.fellAt = { x: s.x, y: s.y };
    s.falls++;
    ev.push({ type: 'fall' });
  }
}
export const warning = (s: Ridge) => s.room > 0 && s.t >= s.gust.at && !blowing(s);
export const blowing = (s: Ridge) => s.room > 0 && s.t >= s.gust.at + GUST.warn;
function wind(s: Ridge, rng: Rng, ev: RidgeEvent[], was: number) {
  if (s.room === 0) return;
  if (was < s.gust.at && s.t >= s.gust.at) {
    s.gust.dir =
      s.room === 1 ? (rng.next() < 0.5 ? 0 : Math.PI) : (Math.floor(rng.next() * 4) * Math.PI) / 2;
    ev.push({ type: 'warn' });
  }
  const at = s.gust.at + GUST.warn;
  if (was < at && s.t >= at) ev.push({ type: 'gust' });
  if (s.t >= at + GUST.blow) s.gust.at = s.t + GUST.every - GUST.warn - GUST.blow;
}

function moveFoe(s: Ridge, f: Foe, dt: number, rng: Rng, ev: RidgeEvent[]) {
  const q = dt / 1000;
  const k = KINDS[f.kind];
  if (f.kind === 'pine') return;
  const d = far(f, s);
  const away = Math.atan2(f.y - s.y, f.x - s.x);
  const go = (dir: number, speed: number) => {
    const next = { x: f.x + Math.cos(dir) * speed * q, y: f.y + Math.sin(dir) * speed * q };
    f.dir = dir;
    // 졸개는 제 발로 벼랑에 안 간다
    const e = edgeAt(s.room, next);
    if (e.left < 20 && e.left < edgeAt(s.room, f).left) return void (f.dir += 1.2);
    f.x = next.x;
    f.y = clamp(next.y, 40, ROOMS[s.room].h - 20);
  };
  const live = s.fallUntil === 0;
  if (f.mode === 'idle') {
    if (live && s.r >= k.need && d < s.r + 95)
      return go(away, k.speed * (f.kind === 'wrig' ? 1.35 : 1));
    if (
      live &&
      f.kind !== 'wrig' &&
      s.t > f.rest &&
      d < (f.kind === 'belly' ? BELLY.see : THUD.see) + s.r
    ) {
      f.mode = 'wind';
      f.until = s.t + (f.kind === 'belly' ? BELLY.wind : THUD.wind);
      f.dir = away + Math.PI;
      f.aim = { x: s.x, y: s.y };
      return;
    }
    if (rng.next() < 0.012) f.dir = rng.next() * 6.28;
    return go(f.kind === 'thud' && live ? away + Math.PI : f.dir, k.speed * 0.45);
  }
  if (f.mode === 'wind') {
    if (s.t < f.until) {
      // 쿵이의 자리는 뛰기 0.35초 전에 굳는다
      if (f.kind === 'thud' && f.until - s.t > 350) f.aim = { x: s.x, y: s.y };
      return;
    }
    f.mode = 'go';
    f.until = s.t + (f.kind === 'belly' ? BELLY.slide : THUD.fly);
    return;
  }
  if (f.kind === 'belly') {
    f.x += Math.cos(f.dir) * BELLY.speed * q;
    f.y = clamp(f.y + Math.sin(f.dir) * BELLY.speed * q, 30, ROOMS[s.room].h - 10);
  } else {
    const left = Math.max(1, f.until - s.t + dt);
    f.x += (f.aim.x - f.x) * Math.min(1, dt / left);
    f.y += (f.aim.y - f.y) * Math.min(1, dt / left);
  }
  if (s.t < f.until) return;
  f.mode = 'idle';
  f.rest = s.t + 2600 + rng.next() * 2200;
  if (f.kind !== 'thud') return;
  ev.push({ type: 'land', at: { x: f.x, y: f.y } });
  if (!live || s.r >= k.need || far(f, s) > THUD.r + s.r * 0.5) return;
  chip(s, 7);
  shed(s, 3);
  shove(s, { x: s.x - f.x || 1, y: s.y - f.y }, 160);
  s.bumpAt = s.t;
  ev.push({ type: 'chip', by: 'thud', at: { x: f.x, y: f.y } });
}
function touch(s: Ridge, ev: RidgeEvent[]) {
  s.foes = s.foes.filter((f) => {
    const { size, need } = KINDS[f.kind];
    if (far(f, s) > s.r * 0.92 + size * 0.8) return true;
    // 하늘에 뜬 쿵이는 내려와야 닿는다
    if (f.kind === 'thud' && f.mode === 'go') return true;
    if (s.r >= need) {
      stick(s, f.kind, f, size);
      s.eaten++;
      ev.push({ type: 'stick', what: f.kind, at: { x: f.x, y: f.y } });
      return false;
    }
    if (f.kind === 'belly' && f.mode === 'go') {
      shove(s, { x: Math.cos(f.dir), y: Math.sin(f.dir) }, 200);
      chip(s, 4);
      f.mode = 'idle';
      f.rest = s.t + 3200;
      s.bumpAt = s.t;
      ev.push({ type: 'chip', by: 'belly', at: { x: f.x, y: f.y } });
      return true;
    }
    bounce(s, f, ev, f.kind, need);
    return true;
  });
  // 미끄러지다 벼랑을 넘은 배밀이
  s.foes = s.foes.filter((f) => edgeAt(s.room, f).left > -14);
}

export function stepRidge(s: Ridge, input: RidgeInput, dt: number, rng: Rng): RidgeEvent[] {
  const ev: RidgeEvent[] = [];
  if (s.over) return ev;
  const was = s.t;
  s.t += dt;
  wind(s, rng, ev, was);
  if (s.fallUntil > 0) {
    if (s.t >= s.fallUntil) {
      const { out } = edgeAt(s.room, s.fellAt);
      s.fallUntil = 0;
      s.x = s.fellAt.x - out.x * 110;
      s.y = s.fellAt.y - out.y * 110;
      s.vx = s.vy = 0;
      s.r = BALL.start;
      s.stuck = [];
      // 서자마자 또 밀리지 않게
      if (s.room > 0) s.gust.at = Math.max(s.gust.at, s.t + 2500);
      ev.push({ type: 'back' });
    }
  } else {
    roll(s, input, dt, ev);
    if (s.over) return ev;
    if (s.fallUntil > 0) dropPieces(s, rng);
  }
  for (const f of s.foes) moveFoe(s, f, dt, rng, ev);
  if (s.fallUntil === 0) touch(s, ev);
  if (s.giant) stepGiant(s, s.giant, dt, rng, ev);
  if (s.t > s.spawnAt && s.foes.filter((f) => f.kind === 'wrig').length < ROOMS[s.room].keep) {
    s.spawnAt = s.t + (s.giant ? 1300 : 700);
    addFoe(s, 'wrig', somewhere(s, rng, 34, s.r + 110), rng, s.t);
  }
  return ev;
}
