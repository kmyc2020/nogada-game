/** 둘째 장면: 이불에 말린 채 도적 소굴(jobs/rod.md §2.4). 셋을 낚으면 이불이 풀린다. 지는 일은 없다 */
import type { Catch, PullWorld } from '../../core/pull';
import { turn } from '../../core/pull';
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

export const DEN = { w: 360, h: 640, pot: { x: 180, y: 264 }, door: { x: 180, y: 92 } } as const;
export type Loot = 'key' | 'lid' | 'sash';
export const LOOT: Readonly<Record<Loot, Point>> = {
  key: { x: 310, y: 380 },
  lid: { x: 180, y: 250 },
  sash: { x: 110, y: 252 },
};
/** 덥석·살금·꾸벅. 솥 둘레에 등을 보이고 있다 */
const HOMES = [
  { x: 110, y: 240 },
  { x: 250, y: 240 },
  { x: 180, y: 200 },
] as const;
const GUARD = [
  { x: 106, y: 132 },
  { x: 254, y: 132 },
  { x: 180, y: 118 },
] as const;
export const LOOK = { stir: 500, look: 1000, gap: [2200, 3600] } as const;
const TUCK = 1500;
const ROLL = 1300;

export interface Bro extends Point {
  id: 0 | 1 | 2;
  mode: 'pot' | 'stir' | 'look' | 'walk' | 'held' | 'roll' | 'down' | 'out';
  at: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  look: -1 | 1;
  /** 문 앞에서 날아간 수 */
  flown: number;
}
export type DenEvent =
  | { type: 'hook'; e: HookEvent }
  | { type: 'loot'; id: Loot; n: number }
  | { type: 'stir' | 'look'; id: number }
  | { type: 'caught' | 'tucked' | 'free' | 'freed' | 'open' | 'scarf' | 'hug' | 'dash' }
  | { type: 'bat'; hit: boolean }
  | { type: 'fly'; id: number; x: number; y: number; n: number };
export interface Den {
  t: number;
  me: Me;
  hook: Hook;
  phase: 'wrap' | 'tuck' | 'roll' | 'door' | 'out';
  since: number;
  got: Loot[];
  /** 코앞이나 손에 온 것 */
  bros: Bro[];
  /** 다음에 들썩일 때와 누가 */
  nextLook: number;
  stare: number;
  tucks: number;
  scarf: number | null;
  float: number | null;
  done: boolean;
  events: DenEvent[];
}
export function openDen(from: 'wrap' | 'door' = 'wrap'): Den {
  const s: Den = {
    t: 0,
    me: { ...newMe(180, 560), dir: -Math.PI / 2 },
    hook: newHook(350),
    phase: 'wrap',
    since: 0,
    got: [],
    bros: HOMES.map((p, i) => ({
      ...p,
      id: i as 0 | 1 | 2,
      mode: 'pot',
      at: 0,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      look: i === 1 ? -1 : 1,
      flown: 0,
    })),
    nextLook: 2600,
    stare: -1e9,
    tucks: 0,
    scarf: null,
    float: null,
    done: false,
    events: [],
  };
  if (from === 'door') {
    s.got = ['key', 'lid', 'sash'];
    s.phase = 'roll';
  }
  return s;
}
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const looking = (s: Den): boolean => s.bros.some((b) => b.mode === 'look');
const ORDER: readonly Loot[] = ['key', 'lid', 'sash'];

export function catchable(s: Den): Catch[] {
  if (s.phase === 'wrap')
    return ORDER.filter((id) => !s.got.includes(id)).map((id) => ({
      ...LOOT[id],
      ...(s.hook.line?.caught[0]?.id === ORDER.indexOf(id) && s.hook.line.tip),
      id: ORDER.indexOf(id),
      r: 15,
      heft: 'light',
    }));
  if (s.phase !== 'door') return [];
  return s.bros
    .filter((b) => b.mode === 'walk' || b.mode === 'held' || (b.mode === 'down' && s.t > b.at))
    .map((b) => ({ id: 10 + b.id, x: b.x, y: b.y, r: 15, heft: 'even' }));
}
const wall = (p: Point): Point => {
  const q = { x: Math.min(332, Math.max(28, p.x)), y: Math.min(604, Math.max(104, p.y)) };
  const d = gap(q, DEN.pot);
  if (d < 40) {
    const a = Math.atan2(q.y - DEN.pot.y, q.x - DEN.pot.x);
    q.x = DEN.pot.x + Math.cos(a) * 40;
    q.y = DEN.pot.y + Math.sin(a) * 40;
  }
  return q;
};
function fling(s: Den, b: Bro, dir: number, speed: number) {
  Object.assign(b, { mode: 'roll', at: s.t, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed });
  Object.assign(b, { z: 6, vz: 170, flown: b.flown + 1 });
  s.events.push({ type: 'fly', id: b.id, x: b.x, y: b.y, n: b.flown });
  if (b.id === 2 && s.scarf === null) {
    s.scarf = s.t;
    s.events.push({ type: 'scarf' });
  }
}
function world(s: Den): PullWorld {
  const bro = (id: number) => s.bros[id - 10];
  return {
    me: s.me,
    half: HOOK.half,
    mouth: HOOK.mouth,
    catches: () => catchable(s),
    open: () => true,
    move(id, p) {
      const b = bro(id);
      if (b) Object.assign(b, { x: p.x, y: p.y, mode: 'held', z: 8 });
    },
    moveMe: () => false,
    rod: {
      sweep(p, r, dir) {
        for (const b of s.bros)
          if (b.mode !== 'held' && b.mode !== 'roll' && b.mode !== 'out' && s.phase === 'door')
            if (gap(b, p) < r + 24) fling(s, b, dir, 520);
      },
      fling: (id, dir) => fling(s, bro(id)!, dir, 400),
    },
  };
}
const set = (s: Den, phase: Den['phase']) => {
  s.phase = phase;
  s.since = s.t;
};

/** 솥가의 셋: 들썩, 돌아보고, 다시 솥 */
function watch(s: Den, rng: Rng) {
  for (const b of s.bros) {
    if (b.mode === 'stir' && s.t > b.at + LOOK.stir) {
      b.mode = 'look';
      b.at = s.t;
      s.events.push({ type: 'look', id: b.id });
    } else if (b.mode === 'look' && s.t > b.at + LOOK.look) {
      b.mode = 'pot';
      s.nextLook = s.t + rng.range(LOOK.gap[0], LOOK.gap[1]);
    }
  }
  const idle = s.bros.every((b) => b.mode === 'pot');
  if (s.t < s.stare) {
    // 뚜껑이 없어진 솥만 들여다본다
    for (const b of s.bros) if (b.mode !== 'pot') b.mode = 'pot';
    s.nextLook = Math.max(s.nextLook, s.stare + 600);
  } else if (idle && s.t > s.nextLook) {
    const b = s.bros[Math.floor(rng.next() * 3)]!;
    b.mode = 'stir';
    b.at = s.t;
    s.events.push({ type: 'stir', id: b.id });
  }
}

export function stepDen(s: Den, input: RodInput, rng: Rng, real: number): void {
  const dt = real * (s.hook.aim !== null ? HOOK.slow : 1);
  s.t += dt;
  const { me, hook } = s;
  if (s.phase === 'wrap') {
    // 못 걷는다. 스틱은 도는 데만
    const to =
      input.point ?? (Math.hypot(input.x, input.y) > 0.3 ? Math.atan2(input.y, input.x) : null);
    if (to !== null) {
      const most = (6 * Math.pow(0.85, s.tucks) * dt) / 1000;
      const off = turn(to - me.dir);
      me.dir += Math.max(-most, Math.min(most, off));
    }
    watch(s, rng);
    pull(s, { ...input, point: me.dir }, dt);
    // 줄이 나가 있는데 돌아봤다
    if (looking(s) && hook.line && hook.line.stage !== 'back') {
      hook.line.stage = 'back';
      hook.line.caught = [];
      s.tucks = Math.min(2, s.tucks + 1);
      set(s, 'tuck');
      s.events.push({ type: 'caught' });
    }
    return;
  }
  if (s.phase === 'tuck') {
    pull(s, { ...input, hook: false, held: false, point: me.dir }, dt);
    const b = s.bros[2]!;
    const past = s.t - s.since;
    const q = Math.min(1, past / 500) - Math.max(0, Math.min(1, (past - TUCK) / 400));
    Object.assign(b, { x: 180 + q * 34, y: 200 + q * 338, look: -1 });
    if (past - dt < 600 && past >= 600) s.events.push({ type: 'tucked' });
    if (past < TUCK + 400) return;
    for (const o of s.bros) o.mode = 'pot';
    Object.assign(b, HOMES[2], { look: 1 });
    s.nextLook = s.t + 1800;
    set(s, 'wrap');
    return;
  }
  if (s.phase === 'roll') {
    const q = Math.min(1, (s.t - s.since) / ROLL);
    me.x = 180 - Math.sin(q * Math.PI * 0.5) * 120;
    me.y = 560;
    for (const b of s.bros) {
      const [a, z] = [HOMES[b.id]!, GUARD[b.id]!];
      const k = Math.max(0, Math.min(1, (s.t - s.since - 500) / 800));
      Object.assign(b, {
        x: a.x + (z.x - a.x) * k,
        y: a.y + (z.y - a.y) * k,
        mode: 'walk',
        at: s.t,
      });
    }
    if (q < 1) return;
    Object.assign(hook, newHook(), { casts: hook.casts });
    set(s, 'door');
    s.events.push({ type: 'freed' });
    return;
  }
  if (stepMe(me, hook, input, s.t, dt, (to) => Object.assign(me, wall(to))))
    s.events.push({ type: 'dash' });
  if (input.attack && s.t - me.swungAt > 260 && hook.aim === null) {
    me.swungAt = s.t;
    const near = s.bros.filter((b) => ['walk', 'down'].includes(b.mode) && gap(b, me) < 48);
    for (const b of near) fling(s, b, Math.atan2(b.y - me.y, b.x - me.x), 420);
    s.events.push({ type: 'bat', hit: near.length > 0 });
  }
  pull(s, input, dt);
  gang(s, dt);
  if (s.phase === 'door' && s.bros.every((b) => b.mode === 'out')) {
    set(s, 'out');
    s.events.push({ type: 'open' });
  }
  if (s.phase === 'out' && me.y < 118 && Math.abs(me.x - DEN.door.x) < 40) s.done = true;
}
function gang(s: Den, dt: number) {
  const k = dt / 1000;
  const { me } = s;
  for (const b of s.bros) {
    if (b.mode === 'roll') {
      b.x += b.vx * k;
      b.y += b.vy * k;
      b.vz -= 520 * k;
      b.z += b.vz * k;
      const at = wall(b);
      if (at.x !== b.x) b.vx *= -0.5;
      if (at.y !== b.y) b.vy *= -0.5;
      Object.assign(b, at);
      if (b.z > 0) continue;
      b.z = 0;
      b.mode = b.flown >= 2 ? 'out' : 'down';
      b.at = s.t + 900;
    } else if (b.mode === 'down') {
      if (s.t > b.at) b.mode = 'walk';
    } else if (b.mode === 'held') {
      if (!s.hook.line) {
        b.mode = 'walk';
        b.z = 0;
      }
    } else if (b.mode === 'walk') {
      const near = gap(b, me);
      // 팔을 벌려 한마디 하고는 안아 들러 온다
      const to = s.phase === 'door' && s.t - s.since > 1200 ? me : GUARD[b.id]!;
      const d = gap(b, to);
      if (Math.abs(to.x - b.x) > 2) b.look = to.x > b.x ? 1 : -1;
      if (d > 4) {
        b.x += ((to.x - b.x) / d) * 60 * k;
        b.y += ((to.y - b.y) / d) * 60 * k;
      }
      for (const o of s.bros)
        if (o.id < b.id && o.mode === 'walk' && gap(o, b) < 34)
          b.x += (b.x >= o.x ? 1 : -1) * 50 * k;
      Object.assign(b, wall(b));
      if (near < 28 && s.t > me.safe) {
        me.stun = s.t + 1000;
        me.safe = s.t + 2600;
        s.events.push({ type: 'hug' });
      }
    }
  }
}
function pull(s: Den, input: RodInput, dt: number) {
  for (const e of stepHook(
    s.hook,
    s.me,
    world(s),
    input,
    s.t,
    dt,
    s.phase === 'wrap' ? 500 : 900,
  )) {
    s.events.push({ type: 'hook', e });
    if (e.type !== 'arrived' || s.phase !== 'wrap' || !e.c) continue;
    const id = ORDER[e.c.id]!;
    s.got.push(id);
    s.events.push({ type: 'loot', id, n: s.got.length });
    if (id === 'lid') s.stare = s.t + 3000;
    if (s.got.length < 3) continue;
    set(s, 'roll');
    s.events.push({ type: 'free' });
  }
}
