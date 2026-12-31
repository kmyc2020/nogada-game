/** 셋째 장면: 엄니가 하나뿐인 멧돼지(jobs/rod.md §2.5). 앞에서는 미끄러지고, 옆과 뒤에서 걸면 등에 탄다 */
import { turn, type Catch, type PullWorld } from '../../core/pull';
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

export const FIELD = { w: 480, h: 560, edge: 34 } as const;
export const POLES: readonly Point[] = [
  { x: 90, y: 120 },
  { x: 390, y: 120 },
  { x: 90, y: 440 },
  { x: 390, y: 440 },
];
export const BOAR = {
  r: 30,
  stroll: 90,
  scrape: 800,
  charge: 330,
  /** 1초에 도는 각 */
  turn: (40 * Math.PI) / 180,
  pant: 1400,
  /** 바늘이 미끄러지는 앞쪽의 반 */
  face: (50 * Math.PI) / 180,
  ride: 2000,
  long: 3000,
  need: 4,
} as const;
export type BoarMode = 'stroll' | 'scrape' | 'charge' | 'pant' | 'ridden' | 'sit' | 'down';
export interface Boar extends Point {
  dir: number;
  mode: BoarMode;
  at: number;
}
export type BoarEvent =
  | { type: 'hook'; e: HookEvent }
  | {
      type:
        | 'scrape'
        | 'charge'
        | 'wall'
        | 'hit'
        | 'mount'
        | 'thrown'
        | 'sit'
        | 'sniff'
        | 'lie'
        | 'dash';
    }
  | { type: 'slap'; n: number }
  | { type: 'bat'; hit: boolean };
export interface Hunt {
  t: number;
  me: Me;
  hook: Hook;
  boar: Boar;
  /** 몇 번째 탔나, 이번에 친 수 */
  rides: number;
  slaps: number;
  ride: { at: number; good: number; lean: -1 | 1; leanAt: number } | null;
  /** 내팽개쳐지거나 받혀 날아가는 중 */
  toss: { from: Point; to: Point; at: number; ms: number } | null;
  done: boolean;
  events: BoarEvent[];
}
export const openHunt = (): Hunt => ({
  t: 0,
  me: { ...newMe(240, 470), dir: -Math.PI / 2 },
  hook: newHook(),
  boar: { x: 240, y: 160, dir: Math.PI / 2, mode: 'stroll', at: 0 },
  rides: 0,
  slaps: 0,
  ride: null,
  toss: null,
  done: false,
  events: [],
});
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (p: Point, pad: number = FIELD.edge): Point => ({
  x: Math.min(FIELD.w - pad, Math.max(pad, p.x)),
  y: Math.min(FIELD.h - pad, Math.max(pad + 20, p.y)),
});
/** 거기서 던지면 미끄러지나 */
export const slips = (b: Boar, from: Point): boolean =>
  b.mode !== 'pant' && Math.abs(turn(Math.atan2(from.y - b.y, from.x - b.x) - b.dir)) < BOAR.face;
export const POLE_ID = 1;
export function catchable(s: Hunt): Catch[] {
  const list: Catch[] = POLES.map((p, i) => ({
    ...p,
    id: POLE_ID + i,
    r: 14,
    heft: 'heavy' as const,
  })).filter((p) => gap(p, s.me) > 40);
  const b = s.boar;
  if (b.mode === 'ridden' || b.mode === 'sit' || b.mode === 'down') return list;
  // 이미 걸렸으면 끝까지 걸린 것이다
  const on = s.hook.line?.caught[0]?.id === 0;
  return [
    { id: 0, x: b.x, y: b.y, r: BOAR.r, heft: !on && slips(b, s.me) ? 'slick' : 'heavy' },
    ...list,
  ];
}
const world = (s: Hunt): PullWorld => ({
  me: s.me,
  half: HOOK.half,
  mouth: HOOK.mouth,
  catches: () => catchable(s),
  open: () => true,
  move: () => undefined,
  moveMe: (p) => (Object.assign(s.me, p), true),
  rod: { sweep: () => undefined, fling: () => undefined },
});
const mode = (s: Hunt, m: BoarMode) => {
  s.boar.mode = m;
  s.boar.at = s.t;
};
function toss(s: Hunt, dir: number, far: number, ms: number) {
  s.toss = {
    from: { x: s.me.x, y: s.me.y },
    to: inside({ x: s.me.x + Math.cos(dir) * far, y: s.me.y + Math.sin(dir) * far }),
    at: s.t,
    ms,
  };
}

function stepBoar(s: Hunt, rng: Rng, dt: number) {
  const b = s.boar;
  const { me } = s;
  const past = s.t - b.at;
  const go = (speed: number) => {
    const to = {
      x: b.x + (Math.cos(b.dir) * speed * dt) / 1000,
      y: b.y + (Math.sin(b.dir) * speed * dt) / 1000,
    };
    const at = inside(to, FIELD.edge + 14);
    Object.assign(b, at);
    return at.x !== to.x || at.y !== to.y;
  };
  const face = (rate: number) => {
    const off = turn(Math.atan2(me.y - b.y, me.x - b.x) - b.dir);
    const most = (rate * dt) / 1000;
    b.dir += Math.max(-most, Math.min(most, off));
  };
  switch (b.mode) {
    case 'stroll':
      face(1.5);
      if (gap(b, me) > 110) go(BOAR.stroll);
      if (past > 1300 + rng.next() * 40 && !s.toss) {
        mode(s, 'scrape');
        s.events.push({ type: 'scrape' });
      }
      return;
    case 'scrape':
      if (past < BOAR.scrape * 0.7) face(3.2);
      if (past > BOAR.scrape) {
        mode(s, 'charge');
        s.events.push({ type: 'charge' });
      }
      return;
    case 'charge':
      face(BOAR.turn);
      if (go(BOAR.charge) && past > 120) {
        mode(s, 'pant');
        s.events.push({ type: 'wall' });
      }
      if (gap(b, me) < BOAR.r + me.r - 3 && s.t > me.safe && !s.toss) {
        me.stun = s.t + 1000;
        me.safe = s.t + 1900;
        toss(s, b.dir, 120, 420);
        s.events.push({ type: 'hit' });
      }
      return;
    case 'pant':
      if (past > BOAR.pant) mode(s, 'stroll');
      return;
    case 'ridden':
      b.dir += (s.ride!.lean * 2.6 * dt) / 1000;
      if (go(210)) b.dir += Math.PI * 0.6;
      return;
    case 'sit':
      if (past - dt < 1100 && past >= 1100) s.events.push({ type: 'sniff' });
      if (past > 2600) {
        mode(s, 'down');
        s.events.push({ type: 'lie' });
      }
      return;
    case 'down':
      if (past > 1500) s.done = true;
  }
}
function stepRide(s: Hunt, input: RodInput, dt: number) {
  const r = s.ride!;
  const { me, boar } = s;
  Object.assign(me, { x: boar.x, y: boar.y + 1 });
  me.safe = s.t + 300;
  if (s.t > r.leanAt) {
    r.lean = r.lean === 1 ? -1 : 1;
    r.leanAt = s.t + 750;
  }
  // 기우는 쪽의 반대로 밀면 더 버틴다. 안 해도 2초는 탄다
  if (input.x * r.lean < -0.3) r.good += dt;
  if (input.attack && s.t - me.swungAt > 200) {
    me.swungAt = s.t;
    s.slaps += 1;
    s.events.push({ type: 'slap', n: s.slaps });
  }
  if (s.rides >= 3 && s.slaps >= BOAR.need) {
    s.ride = null;
    me.x = boar.x + (boar.x > FIELD.w / 2 ? -62 : 62);
    me.y = boar.y + 14;
    me.look = boar.x > me.x ? 1 : -1;
    boar.dir = me.look > 0 ? Math.PI : 0;
    Object.assign(me, inside(me));
    mode(s, 'sit');
    s.events.push({ type: 'sit' });
    return;
  }
  if (s.t - r.at < BOAR.ride + Math.min(BOAR.long - BOAR.ride, r.good)) return;
  s.ride = null;
  me.safe = s.t + 1200;
  toss(s, boar.dir + Math.PI, 80, 420);
  mode(s, 'pant');
  s.events.push({ type: 'thrown' });
}

export function stepHunt(s: Hunt, input: RodInput, rng: Rng, real: number): void {
  const dt = real * (s.hook.aim !== null ? HOOK.slow : 1);
  s.t += dt;
  const { me } = s;
  const calm = s.boar.mode === 'sit' || s.boar.mode === 'down';
  if (s.ride) stepRide(s, input, dt);
  else if (s.toss) {
    const q = Math.min(1, (s.t - s.toss.at) / s.toss.ms);
    me.x = s.toss.from.x + (s.toss.to.x - s.toss.from.x) * q;
    me.y = s.toss.from.y + (s.toss.to.y - s.toss.from.y) * q;
    if (q >= 1) s.toss = null;
  } else {
    if (stepMe(me, s.hook, input, s.t, dt, (to) => Object.assign(me, inside(to))))
      s.events.push({ type: 'dash' });
    if (input.attack && s.t - me.swungAt > 260 && s.hook.aim === null) {
      me.swungAt = s.t;
      s.events.push({ type: 'bat', hit: false });
    }
  }
  const busy = s.ride !== null || s.toss !== null || calm;
  if (busy && s.hook.line?.stage === 'zip') s.hook.line = null;
  if (busy) Object.assign(s.hook, { pressAt: null, aim: null, pick: null });
  if (!busy || s.hook.line)
    for (const e of stepHook(s.hook, me, world(s), input, s.t, dt, 900)) {
      s.events.push({ type: 'hook', e });
      if (e.type !== 'arrived' || e.c?.id !== 0) continue;
      s.rides += 1;
      // 셋째부터는 친 것이 쌓인다
      if (s.rides <= 3) s.slaps = 0;
      s.ride = { at: s.t, good: 0, lean: 1, leanAt: s.t + 750 };
      mode(s, 'ridden');
      s.events.push({ type: 'mount' });
    }
  stepBoar(s, rng, dt);
}
