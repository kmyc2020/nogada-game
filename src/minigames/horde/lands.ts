/**
 * 땅마다 졸개에게 생기는 짓과 업둥이(M9-101 다, jobs/abyss.md §13). 숫자는 손으로 정한 목표.
 * 안개: 가볍게 치면 옆에서 다시 / 달: 북 곁에서 둘로 / 얼음: 멀리 미끄러진다 / 이름 없음: 얼굴도 소리도 없다(그림과 소리는 장면이)
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import { BOWL_MS } from './bowl';
import {
  addMob,
  clampX,
  clampY,
  fling,
  gap,
  KINDS,
  myR,
  near,
  ROOM,
  smite,
  standing,
  toward,
  type Horde,
  type Kind,
  type Mob,
} from './horde';

const PLAIN: ReadonlySet<Kind> = new Set(['wrig', 'dart', 'shell', 'spit']);
/** 바닥이 다 이어진 방에서만: 다리와 무너지는 방에서는 옮기거나 미끄러뜨리지 않는다 */
const solid = (h: Horde) => h.den?.id !== 'bridge' && h.den?.id !== 'crumble';
/** 난수를 안 받는 데서 졸개를 더할 때 */
const plainRng = (h: Horde) => ({ next: () => (h.nextId * 0.618) % 1 });

// ── 안개 ─────────────────────────────────────────────
export const MIST = { one: 3, side: 44, ms: 700 } as const;
export const isMisty = (h: Horde, kind: Kind) =>
  h.land.has('mist') && solid(h) && PLAIN.has(kind) && h.nextId % MIST.one === 0;
/** 흐려졌다가 내 옆에서 비틀거리며 나타난다 */
export function vanish(h: Horde, m: Mob): void {
  const from = { x: m.x, y: m.y };
  m.misty = false;
  const a = toward(h.me, m) + (m.id % 2 ? 1.9 : -1.9);
  m.x = clampX(h.me.x + Math.cos(a) * MIST.side, KINDS[m.kind].r);
  m.y = clampY(h.me.y + Math.sin(a) * MIST.side, KINDS[m.kind].r);
  m.kx = m.ky = 0;
  m.mode = 'stun';
  m.until = h.t + MIST.ms;
  m.hazeAt = h.t;
  h.turns.delete(m.id);
  h.events.push({ type: 'haze', from, to: { x: m.x, y: m.y } });
}

// ── 달 ───────────────────────────────────────────────
export const SPLIT = { near: 200, hp: 0.6, over: 8 } as const;
function split(h: Horde, m: Mob): void {
  if (!h.land.has('split') || h.den || h.done || m.half || !PLAIN.has(m.kind)) return;
  if (!h.mobs.some((o) => o.kind === 'drum' && standing(o) && gap(o, m) < SPLIT.near)) return;
  if (h.mobs.length > h.cap + SPLIT.over) return;
  for (const s of [-1, 1]) {
    const x = clampX(m.x + 13 * s, 12);
    const o = addMob(h, m.kind, { x, y: m.y }, plainRng(h));
    Object.assign(o, { half: true, misty: false, hp: SPLIT.hp, mode: 'stun' });
    o.until = h.t + 500;
    o.kx = 170 * s;
  }
  h.events.push({ type: 'split', x: m.x, y: m.y });
}

// ── 얼음 ─────────────────────────────────────────────
export const ICE = { r: 34, ms: 14000, most: 12, first: 5, push: 50, dash: 1.6 } as const;
export const onIce = (h: Horde, p: Point) =>
  h.floe !== null || (h.ice.length > 0 && h.ice.some((i) => gap(i, p) < i.r + 6));
function freeze(h: Horde, p: Point): void {
  if (!h.land.has('ice') || !solid(h) || onIce(h, p)) return;
  // 처음부터 있던 것은 안 녹는다
  if (h.ice.length >= ICE.most) h.ice.splice(ICE.first, 1);
  h.ice.push({ x: p.x, y: p.y, r: ICE.r, from: h.t, until: h.t + ICE.ms });
}
/** 얼음 위를 나는 동안은 절반만 느려진다 */
export const slide = (h: Horde, m: Mob, dt: number) => {
  if (!m.ball || !onIce(h, m)) return false;
  m.ball.age = Math.max(0, m.ball.age - dt * (h.floe?.cave ? 0.7 : 0.55));
  return m.ball.age < BOWL_MS;
};

/** 땅을 연다 */
export function startLand(h: Horde, rng: Rng): void {
  if (!h.land.has('ice') || !solid(h)) return;
  for (let i = 0; i < ICE.first; i++) {
    const a = (i / ICE.first) * Math.PI * 2 + rng.range(-0.3, 0.3);
    h.ice.push({
      x: ROOM.w / 2 + Math.cos(a) * rng.range(110, 200),
      y: ROOM.h / 2 + Math.sin(a) * rng.range(100, 170),
      r: ICE.r + rng.range(4, 16),
      from: -1e9,
      until: Infinity,
    });
  }
}
/** 졸개가 쓰러졌다 */
export function onFell(h: Horde, m: Mob): void {
  freeze(h, m);
  split(h, m);
  if (m.kind === 'tote') spill(h, m);
}

// ── 업둥이 ────────────────────────────────────────────
export const RIDE = { kids: 4, stay: 12000, ms: 4000, speed: 330, turn: 5, touch: 26 } as const;
/** 업힌 것이 우수수 쏟아지고 등딱지가 남는다 */
function spill(h: Horde, m: Mob): void {
  if (h.done || h.over) return;
  const away = toward(h.me, m);
  for (let i = 0; i < RIDE.kids; i++) {
    const a = away + ((i - (RIDE.kids - 1) / 2) * Math.PI) / 3;
    const at = { x: m.x + Math.cos(a) * 14, y: m.y + Math.sin(a) * 14 };
    const kid = addMob(h, 'wrig', at, plainRng(h));
    kid.misty = false;
    fling(h, kid, a, 260);
  }
  h.rides.push({ x: m.x, y: m.y, until: h.t + RIDE.stay });
  h.events.push({ type: 'spill', x: m.x, y: m.y });
}
const hop = (h: Horde) => {
  h.me.ride = null;
  h.me.safe = h.t + 500;
};
/** 등딱지에 올라타기와 달리기. 타고 있으면 참 */
export function stepRide(h: Horde, x: number, y: number, off: boolean, dt: number): boolean {
  const { me } = h;
  h.rides = h.rides.filter((r) => h.t < r.until);
  if (!me.ride) {
    const i = h.rides.findIndex((r) => gap(r, me) < RIDE.touch);
    if (i < 0 || h.done || h.over) return false;
    h.rides.splice(i, 1);
    const dir = Math.hypot(x, y) > 0.15 ? Math.atan2(y, x) : me.dir;
    me.ride = { until: h.t + RIDE.ms, dir, hit: new Map() };
    me.dash = null;
    me.charge = null;
    me.swing = null;
    h.events.push({ type: 'ride', x: me.x, y: me.y });
  }
  const r = me.ride!;
  if (off || h.t >= r.until || h.done || h.over) {
    hop(h);
    return false;
  }
  if (Math.hypot(x, y) > 0.15) {
    const want = Math.atan2(y, x) - r.dir;
    const turn = Math.atan2(Math.sin(want), Math.cos(want));
    r.dir += Math.sign(turn) * Math.min(Math.abs(turn), (RIDE.turn * dt) / 1000);
  }
  let [vx, vy] = [Math.cos(r.dir), Math.sin(r.dir)];
  me.x += (vx * RIDE.speed * dt) / 1000;
  me.y += (vy * RIDE.speed * dt) / 1000;
  const [cx, cy] = [clampX(me.x, 18), clampY(me.y, 18)];
  if (cx !== me.x || cy !== me.y) {
    if (cx !== me.x) vx = -vx;
    if (cy !== me.y) vy = -vy;
    [me.x, me.y] = [cx, cy];
    r.dir = Math.atan2(vy, vx);
    h.events.push({ type: 'bump', x: cx, y: cy });
  }
  me.dir = r.dir;
  me.moving = me.running = false;
  // 닿는 것은 다 날아간다. 하나를 0.6초에 한 번만
  const hit = near(h, me, myR(h) + 16).filter(
    (m) => standing(m) && m.mode !== 'tied' && h.t > (r.hit.get(m.id) ?? 0),
  );
  if (hit.length === 0) return true;
  for (const m of hit) r.hit.set(m.id, h.t + 600);
  const at = { x: me.x - Math.cos(r.dir) * 20, y: me.y - Math.sin(r.dir) * 20 };
  const ids = hit.map((m) => m.id);
  smite(h, ids, 3, { dir: (m) => toward(at, m), speed: 640 }, { by: 'ball', from: at });
  const boss = hit.find((m) => m.kind === 'boss');
  if (boss) {
    r.dir = toward(boss, me);
    h.events.push({ type: 'bump', x: me.x, y: me.y });
  }
  h.events.push({ type: 'cut', n: hit.length, x: me.x, y: me.y, launched: true, heavy: false });
  return true;
}
/** 얼음은 녹는다 */
export function stepLand(h: Horde): void {
  if (h.ice.length > 0) h.ice = h.ice.filter((i) => h.t < i.until);
}
