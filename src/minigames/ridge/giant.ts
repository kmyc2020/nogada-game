/** 눈거인: 머리·배·다리. 들이받아 떨어뜨린 덩이를 내 눈덩이에 붙여 이긴다. 순수 함수 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import {
  bounce,
  chip,
  edgeAt,
  far,
  grow,
  shed,
  shove,
  stick,
  type Ridge,
  type RidgeEvent,
} from './ball';

export type PieceId = 'head' | 'chest' | 'legs';
export const ORDER: readonly PieceId[] = ['head', 'chest', 'legs'];
/** r: 덩이의 크기, need: 이만해야 떨어뜨린다 */
export const PIECES: Readonly<Record<PieceId, { r: number; need: number }>> = {
  head: { r: 28, need: 48 },
  chest: { r: 38, need: 66 },
  legs: { r: 46, need: 86 },
};
/** 떨어진 덩이는 이만큼 지나면 거인이 도로 얹는다 */
export const BACK_MS = 12000;
export const ACT = { throw: 1000, sweep: 1000, reach: 125, ball: 14, speed: 260 } as const;

export interface Loose extends Point {
  id: PieceId;
  vx: number;
  vy: number;
  turn: number;
  /** 도로 얹히는 때 */
  backAt: number;
  since: number;
}
export interface Giant extends Point {
  /** 아직 얹혀 있는 것, 위에서부터 */
  on: PieceId[];
  loose: Loose[];
  act: 'walk' | 'throw' | 'sweep' | 'dizzy';
  until: number;
  aim: Point;
  dir: number;
  shots: (Point & { vx: number; vy: number })[];
  hurtAt: number;
}
export const startGiant = (at: Point): Giant => ({
  ...at,
  on: [...ORDER],
  loose: [],
  act: 'walk',
  until: 3000,
  aim: { x: 0, y: 0 },
  dir: Math.PI / 2,
  shots: [],
  hurtAt: -1e9,
});
/** 지금 떨어뜨리려면 얼마나 커야 하나 */
export const needOf = (b: Giant) => (b.on[0] ? PIECES[b.on[0]].need : 0);
export const girthOf = (b: Giant) => (b.on.length ? PIECES[b.on.at(-1)!].r : 0);

function loosen(b: Giant, id: PieceId, at: Point, dir: number, t: number, speed: number) {
  b.loose.push({
    id,
    x: at.x,
    y: at.y,
    vx: Math.cos(dir) * speed,
    vy: Math.sin(dir) * speed,
    turn: 0,
    backAt: t + BACK_MS,
    since: t,
  });
}
/** 내가 벼랑에 떨어지면 붙었던 덩이는 꼭대기에 남아 굴러다닌다 */
export function dropPieces(s: Ridge, rng: Rng) {
  const b = s.giant;
  if (!b) return;
  const { out } = edgeAt(s.room, s);
  for (const k of s.stuck)
    if (k.what in PIECES) {
      const at = { x: s.x - out.x * 70, y: s.y - out.y * 70 };
      const dir = Math.atan2(-out.y, -out.x) + (rng.next() - 0.5) * 1.6;
      loosen(b, k.what as PieceId, at, dir, s.t, 170);
    }
  s.stuck = [];
}

export function stepGiant(s: Ridge, b: Giant, dt: number, rng: Rng, ev: RidgeEvent[]) {
  const q = dt / 1000;
  const live = s.fallUntil === 0;
  // 굴러다니는 덩이: 벼랑 앞에서 돌아선다
  b.loose = b.loose.filter((p) => {
    const { r } = PIECES[p.id];
    p.x += p.vx * q;
    p.y += p.vy * q;
    p.turn += (Math.hypot(p.vx, p.vy) * q * Math.sign(p.vx || 1)) / r;
    const e = edgeAt(s.room, p);
    if (e.left < r + 14) {
      p.x -= e.out.x * (r + 14 - e.left);
      p.y -= e.out.y * (r + 14 - e.left);
      const into = p.vx * e.out.x + p.vy * e.out.y;
      if (into > 0) {
        p.vx -= e.out.x * into * 1.8;
        p.vy -= e.out.y * into * 1.8;
      }
    }
    // 굴러 달아난다. 내가 더 빠르다
    if (live && far(p, s) < s.r + 150) {
      const away = Math.atan2(p.y - s.y, p.x - s.x);
      p.vx += Math.cos(away) * 190 * q;
      p.vy += Math.sin(away) * 190 * q;
    }
    const v = Math.hypot(p.vx, p.vy);
    if (v > 60) {
      p.vx *= 1 - 1.3 * q;
      p.vy *= 1 - 1.3 * q;
    }
    if (live && s.t - p.since > 250 && far(p, s) < s.r * 0.92 + r * 0.85) {
      stick(s, p.id, p, r);
      ev.push({ type: 'stick', what: p.id, at: { x: p.x, y: p.y } });
      return false;
    }
    // 다 떨어져 나간 거인은 도로 얹을 몸이 없다
    if (s.t < p.backAt || b.on.length === 0) return true;
    b.on = ORDER.filter((id) => b.on.includes(id) || id === p.id);
    ev.push({ type: 'regain', piece: p.id, at: { x: b.x, y: b.y } });
    return false;
  });
  if (b.on.length === 0) {
    if (b.loose.length === 0 && live) {
      s.over = true;
      ev.push({ type: 'won' });
    }
    return;
  }
  shots(s, b, q, live, ev);
  act(s, b, q, live, rng, ev);

  // 들이받기
  if (!live || far(s, b) > s.r * 0.9 + girthOf(b)) return;
  const top = b.on[0]!;
  if (s.t - b.hurtAt < 1200) return;
  if (s.r < PIECES[top].need) return bounce(s, b, ev, 'giant', PIECES[top].need);
  b.hurtAt = s.t;
  b.on = b.on.slice(1);
  if (b.on.length === 0) {
    stick(s, top, b, PIECES[top].r);
    return void ev.push({ type: 'stick', what: top, at: { x: b.x, y: b.y } });
  }
  const dir = Math.atan2(b.y - s.y, b.x - s.x) + (rng.next() - 0.5) * 1.2;
  loosen(b, top, b, dir, s.t, 240);
  b.act = 'dizzy';
  b.until = s.t + 1500;
  ev.push({ type: 'pop', piece: top, at: { x: b.x, y: b.y } });
  const back = { x: s.x - b.x, y: s.y - b.y };
  s.vx *= 0.2;
  s.vy *= 0.2;
  shove(s, back, 90);
}
function shots(s: Ridge, b: Giant, q: number, live: boolean, ev: RidgeEvent[]) {
  b.shots = b.shots.filter((p) => {
    p.x += p.vx * q;
    p.y += p.vy * q;
    if (live && far(p, s) < s.r + ACT.ball * 0.6) {
      // 눈이니 붙는다. 대신 밀린다
      grow(s, 1.5 * ACT.ball * ACT.ball);
      shove(s, { x: p.vx, y: p.vy }, 140);
      ev.push({ type: 'pelt', at: { x: p.x, y: p.y } });
      return false;
    }
    return edgeAt(s.room, p).left > -60;
  });
}
function act(s: Ridge, b: Giant, q: number, live: boolean, rng: Rng, ev: RidgeEvent[]) {
  const d = far(s, b);
  const to = Math.atan2(s.y - b.y, s.x - b.x);
  const walk = (dir: number, speed: number) => {
    const next = { x: b.x + Math.cos(dir) * speed * q, y: b.y + Math.sin(dir) * speed * q };
    const e = edgeAt(s.room, next);
    if (e.left < 70) {
      // 벼랑을 따라 돈다
      const side = Math.sign(Math.cos(dir) * -e.out.y + Math.sin(dir) * e.out.x) || 1;
      next.x = b.x + (-e.out.y * side - e.out.x * 0.6) * speed * q;
      next.y = b.y + (e.out.x * side - e.out.y * 0.6) * speed * q;
    }
    b.x = next.x;
    b.y = next.y;
    b.dir = dir;
  };
  // 다리만 남으면 달아나기만 한다
  if (b.on.length === 1) {
    b.act = 'walk';
    if (live && d < 260) walk(to + Math.PI, 128);
    return;
  }
  if (b.act === 'dizzy') {
    if (s.t >= b.until) {
      b.act = 'walk';
      b.until = s.t + 1800;
    }
    return;
  }
  if (b.act === 'walk') {
    if (live && d > 90) walk(to, 34);
    if (s.t < b.until || !live) return;
    b.act = d < ACT.reach + s.r ? 'sweep' : 'throw';
    b.until = s.t + ACT[b.act];
    b.aim = { x: s.x, y: s.y };
    return;
  }
  if (b.act === 'throw' && b.until - s.t > 320 && live) b.aim = { x: s.x, y: s.y };
  if (s.t < b.until) return;
  if (b.act === 'throw') {
    const dir = Math.atan2(b.aim.y - b.y, b.aim.x - b.x);
    b.shots.push({
      x: b.x + Math.cos(dir) * 40,
      y: b.y + Math.sin(dir) * 40,
      vx: Math.cos(dir) * ACT.speed,
      vy: Math.sin(dir) * ACT.speed,
    });
    ev.push({ type: 'throw', at: { x: b.x, y: b.y } });
  } else if (live && d < ACT.reach + s.r * 0.5) {
    chip(s, 8);
    shed(s, 4);
    shove(s, { x: s.x - b.x, y: s.y - b.y }, 250);
    ev.push({ type: 'chip', by: 'sweep', at: { x: s.x, y: s.y } });
  }
  b.act = 'walk';
  b.until = s.t + 1400 + rng.next() * 900;
}
