/**
 * 얼음 알까기의 규칙(M9-117, ICE §9). 화면도 난수도 모른다: 같은 판에서 같게 튕기면 늘 같게 끝난다.
 * 그래서 하얀 길(`foresee`)이 거짓말을 하지 않고, 상대도 같은 셈으로 수를 고른다.
 */
export type Kind = 'clear' | 'flat' | 'bouncy' | 'ember';
/** 0: 나, 1: 상대 */
export type Side = 0 | 1;

export interface Stone {
  id: number;
  side: Side;
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m: number;
  /** 남에게 밀려 미끄러지는 중: 이때 또 부딪히면 볼링공처럼 뚫고 나가 줄줄이 이어진다 */
  rolled: boolean;
  /** 물에 빠졌다 */
  out: boolean;
  /** 이 알이 앉아 있던 자리가 떠나면 구멍이 되는 크기. 0이면 안 녹는다 */
  burn: number;
  /** 방금 떠난 자리. 녹을 만큼 멀어지면 구멍이 된다 */
  seat: { x: number; y: number } | null;
}
export interface Hole {
  x: number;
  y: number;
  r: number;
}
export interface Board {
  stones: Stone[];
  holes: Hole[];
}
export type Hit =
  | { type: 'knock'; x: number; y: number; power: number; a: number; b: number }
  | { type: 'plop'; id: number; x: number; y: number }
  | { type: 'stick'; id: number }
  | { type: 'melt'; x: number; y: number; r: number };

/** 판의 한 변 */
export const SIZE = 320;
export const R = 15;
/** 가장 센 튕기기의 빠르기와, 얼음이 늦추는 정도 */
const FAST = 540;
const DRAG = 420;
const BOUNCE = 0.92;
/** 이만큼 끝에 가까우면 대롱대롱 */
const EDGE = 7;
const MAX_HOLES = 4;
/** 부딪힘이 뚫고 지나가지 않게 잘게 나눈다(1초에 120번) */
export const TICK = 1 / 120;

const HOME: readonly (readonly [number, number])[] = [
  [112, 266],
  [208, 266],
  [84, 222],
  [236, 222],
  [160, 212],
];

export function setUp(mine: readonly Kind[], theirs: readonly Kind[]): Board {
  const put = (kind: Kind, i: number, side: Side): Stone => {
    // 하나뿐인 큰 알은 가운데에 앉는다
    const lone = side === 1 && theirs.length === 1;
    const [x, y] = lone ? [SIZE / 2, SIZE - 100] : HOME[i]!;
    return {
      id: side * 10 + i,
      side,
      kind,
      x,
      y: side === 0 ? y : SIZE - y,
      vx: 0,
      vy: 0,
      r: lone ? 32 : R,
      m: lone ? 5 : 1,
      rolled: false,
      out: false,
      burn: kind === 'ember' ? (lone ? 30 : 24) : 0,
      seat: null,
    };
  };
  return {
    stones: [...mine.map((k, i) => put(k, i, 0)), ...theirs.map((k, i) => put(k, i, 1))],
    holes: [],
  };
}

export const copy = (b: Board): Board => ({
  stones: b.stones.map((s) => ({ ...s })),
  holes: b.holes.map((h) => ({ ...h })),
});
export const leftOf = (b: Board, side: Side): number =>
  b.stones.filter((s) => s.side === side && !s.out).length;
export const isStill = (b: Board): boolean => b.stones.every((s) => s.out || (!s.vx && !s.vy));
/** 판의 끝까지 남은 거리. 음수면 밖이다 */
export const toEdge = (s: { x: number; y: number }): number =>
  Math.min(s.x, s.y, SIZE - s.x, SIZE - s.y);
export const isShaky = (s: Stone): boolean => !s.out && toEdge(s) < EDGE;

const isWet = (b: Board, s: Stone): boolean =>
  toEdge(s) < 0 || b.holes.some((h) => Math.hypot(s.x - h.x, s.y - h.y) < h.r);

/** 알을 튕긴다. power는 0~1 */
export function flick(b: Board, id: number, dir: number, power: number): void {
  const s = b.stones.find((o) => o.id === id && !o.out);
  if (!s) return;
  const v = FAST * Math.min(1, Math.max(0, power));
  for (const o of b.stones) o.rolled = false;
  s.vx = Math.cos(dir) * v;
  s.vy = Math.sin(dir) * v;
  sit(s);
}
const sit = (s: Stone): void => {
  s.seat = s.burn ? { x: s.x, y: s.y } : null;
};

/** 불씨 알이 자리를 벗어나면 그 자리가 구멍이 된다. 넷까지, 넘치면 가장 오래된 것이 다시 언다 */
function melt(b: Board, s: Stone, hits: Hit[]): void {
  if (!s.seat || Math.hypot(s.x - s.seat.x, s.y - s.seat.y) <= s.burn) return;
  const hole = { ...s.seat, r: s.burn };
  s.seat = null;
  b.holes.push(hole);
  if (b.holes.length > MAX_HOLES) b.holes.shift();
  hits.push({ type: 'melt', ...hole });
}

/** 판을 dt초만큼 민다 */
export function step(b: Board, dt: number): Hit[] {
  const hits: Hit[] = [];
  for (let left = dt; left > 1e-6; left -= TICK) tick(b, Math.min(left, TICK), hits);
  return hits;
}

function tick(b: Board, dt: number, hits: Hit[]): void {
  const live = b.stones.filter((s) => !s.out);
  for (const s of live) {
    const v = Math.hypot(s.vx, s.vy);
    if (!v) continue;
    // 납작 알은 천천히 끝을 지나면 딱 선다
    if (s.kind === 'flat' && v < 220 && toEdge(s) < 12) {
      s.vx = s.vy = 0;
      hits.push({ type: 'stick', id: s.id });
      continue;
    }
    const next = Math.max(0, v - DRAG * (s.kind === 'flat' ? 1.6 : 1) * dt);
    s.vx *= next / v;
    s.vy *= next / v;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length; j++) meet(live[i]!, live[j]!, hits);
  for (const s of live) {
    melt(b, s, hits);
    if (isWet(b, s)) {
      s.out = true;
      s.vx = s.vy = 0;
      hits.push({ type: 'plop', id: s.id, x: s.x, y: s.y });
    }
  }
}

const weigh = (s: Stone): number => s.m * (s.rolled ? 2 : 1);

function meet(p: Stone, q: Stone, hits: Hit[]): void {
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const far = Math.hypot(dx, dy);
  const gap = p.r + q.r - far;
  if (gap <= 0 || far === 0) return;
  const [nx, ny] = [dx / far, dy / far];
  const close = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
  const [pm, qm] = [weigh(p), weigh(q)];
  const sum = pm + qm;
  if (close > 0) {
    // 앉아 있다 밀린 알은 그 자리를 떠나는 것이다
    const [ps, qs] = [!p.vx && !p.vy, !q.vx && !q.vy];
    if (ps) sit(p);
    if (qs) sit(q);
    const push = ((1 + BOUNCE) * close) / sum;
    // 통통 알에 부딪힌 상대가 더 튕긴다
    const [toP, toQ] = [q.kind === 'bouncy' ? 1.7 : 1, p.kind === 'bouncy' ? 1.7 : 1];
    p.vx -= push * qm * nx * toP;
    p.vy -= push * qm * ny * toP;
    q.vx += push * pm * nx * toQ;
    q.vy += push * pm * ny * toQ;
    if (ps) p.rolled = true;
    if (qs) q.rolled = true;
    hits.push({
      type: 'knock',
      x: p.x + nx * p.r,
      y: p.y + ny * p.r,
      power: Math.min(1, close / FAST),
      a: p.id,
      b: q.id,
    });
  }
  // 겹친 만큼 가벼운 쪽이 더 물러난다
  p.x -= (nx * gap * qm) / sum;
  p.y -= (ny * gap * qm) / sum;
  q.x += (nx * gap * pm) / sum;
  q.y += (ny * gap * pm) / sum;
}

/** 튕기고 다 멎을 때까지 돌린 판. 원래 판은 그대로다 */
export function settle(b: Board, id: number, dir: number, power: number): Board {
  const next = copy(b);
  flick(next, id, dir, power);
  const sink: Hit[] = [];
  for (let i = 0; i < 900 && !isStill(next); i++) tick(next, TICK, sink);
  return next;
}

export interface Path {
  /** 튕긴 알이 가는 길의 끝(첫 부딪힘이거나 멎는 곳이거나 물) */
  end: { x: number; y: number };
  /** 처음 맞는 알과 그 알이 밀려가는 쪽 */
  hit: { id: number; x: number; y: number; dir: number } | null;
  /** 아무도 안 맞고 물에 빠진다 */
  wet: boolean;
}
/** 하얀 길: 첫 부딪힘과 그 뒤까지 */
export function foresee(b: Board, id: number, dir: number, power: number): Path {
  const next = copy(b);
  flick(next, id, dir, power);
  const me = next.stones.find((s) => s.id === id)!;
  const hits: Hit[] = [];
  for (let i = 0; i < 900 && !isStill(next); i++) {
    const at = { x: me.x, y: me.y };
    tick(next, TICK, hits);
    const knock = hits.find((h) => h.type === 'knock');
    if (knock?.type === 'knock') {
      const o = next.stones.find((s) => s.id === (knock.a === id ? knock.b : knock.a))!;
      return {
        end: at,
        hit: { id: o.id, x: o.x, y: o.y, dir: Math.atan2(o.vy, o.vx) },
        wet: false,
      };
    }
    if (me.out) return { end: at, hit: null, wet: true };
  }
  return { end: { x: me.x, y: me.y }, hit: null, wet: false };
}

/** 당긴 길이(px) → 세기. 짧으면 0(없던 일) */
export const PULL = { min: 12, max: 92 } as const;
export const powerOf = (pull: number): number =>
  pull < PULL.min ? 0 : 0.12 + 0.88 * Math.min(1, (pull - PULL.min) / (PULL.max - PULL.min));
