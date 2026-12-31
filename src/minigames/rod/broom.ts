/** 넷째 장면: 졸개 서른과 비질하는 사람(jobs/rod.md §2.6). 모자는 무슨 수로도 안 걸린다 */
import type { Catch, PullWorld } from '../../core/pull';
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

export const BANK = { w: 480, h: 560, river: 420, path: 300 } as const;
export const CREW = { wrig: 24, shell: 6 } as const;
export const SWEEP = { every: 1100, r: 150, speed: 620, walk: 60, count: 5 } as const;
/** 벅차지는 때, 비질 소리 뒤의 고요 */
const FIGHT = 7000;
export const HUSH = 600;
const HAT = 999;

export interface Bug extends Point {
  id: number;
  kind: 'wrig' | 'shell';
  mode: 'come' | 'wind' | 'pull' | 'float' | 'held' | 'fly' | 'down' | 'freeze' | 'slide' | 'swim';
  at: number;
  dir: number;
  vx: number;
  vy: number;
  slot: number;
  /** 몇째로 물에 빠졌나 */
  nth: number;
  moving: boolean;
}
export type Dodge = 'tilt' | 'bend' | 'brush';
export type BroomEvent =
  | { type: 'hook'; e: HookEvent }
  | { type: 'flee' | 'rise' | 'hush' | 'feet' | 'nudge' | 'left' | 'candy' | 'ouch' | 'dash' }
  | { type: 'bat'; hit: boolean }
  | { type: 'bonk'; x: number; y: number }
  | { type: 'swish'; n: number }
  | { type: 'plop'; n: number; x: number; y: number }
  | { type: 'dodge'; how: Dodge; n: number };
export interface Broom {
  t: number;
  me: Me;
  hook: Hook;
  bugs: Bug[];
  phase: 'rise' | 'fight' | 'hush' | 'sweep' | 'leave';
  since: number;
  /** 비질하는 사람. 오기 전에는 null */
  him:
    | (Point & { dodge: { how: Dodge; at: number } | null; strokeAt: number; strokes: number })
    | null;
  float: number | null;
  /** 모자를 노린 수 */
  tries: number;
  candy: number;
  wet: number;
  said: Set<string>;
  done: boolean;
  events: BroomEvent[];
}
export function openBroom(rng: Rng): Broom {
  const bugs: Bug[] = [];
  for (let i = 0; i < CREW.wrig + CREW.shell; i++)
    bugs.push({
      id: i,
      kind: i % 5 === 4 ? 'shell' : 'wrig',
      mode: 'come',
      at: 300 + i * 90,
      dir: -Math.PI / 2,
      vx: 0,
      vy: 0,
      x: 50 + rng.next() * 340,
      y: BANK.h + 150 + rng.next() * 40,
      slot: rng.next() * Math.PI * 2,
      nth: 0,
      moving: true,
    });
  return {
    t: 0,
    me: newMe(210, 330),
    hook: newHook(),
    bugs,
    phase: 'rise',
    since: 0,
    him: null,
    float: null,
    tries: 0,
    candy: 0,
    wet: 0,
    said: new Set(),
    done: false,
    events: [],
  };
}
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (p: Point): Point => ({
  x: Math.min(BANK.river - 10, Math.max(24, p.x)),
  y: Math.min(BANK.h - 24, Math.max(60, p.y)),
});
export const hatAt = (him: Point): Point => ({ x: him.x, y: him.y - 26 });

export function catchable(s: Broom): Catch[] {
  const list: Catch[] = s.bugs
    .filter(
      (b) =>
        ['come', 'wind', 'pull', 'held', 'down', 'freeze'].includes(b.mode) && b.y < BANK.h + 10,
    )
    .map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      r: b.kind === 'shell' ? 14 : 12,
      heft: b.kind === 'shell' ? 'even' : 'light',
    }));
  // 가벼운 것처럼 빛나지만 언제나 미끄러진다
  if (s.him && s.him.x > -20) list.push({ id: HAT, ...hatAt(s.him), r: 13, heft: 'slick' });
  return list;
}
export const isHat = (c: Catch | null): boolean => c?.id === HAT;

function send(s: Broom, b: Bug, dir: number, speed: number) {
  Object.assign(b, { mode: 'fly', at: s.t, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed });
  s.events.push({ type: 'bonk', x: b.x, y: b.y });
}
const world = (s: Broom): PullWorld => ({
  me: s.me,
  half: HOOK.half,
  mouth: HOOK.mouth,
  catches: () => catchable(s),
  open: () => true,
  move(id, p) {
    const b = s.bugs[id];
    if (b) Object.assign(b, { x: p.x, y: p.y, mode: b.kind === 'shell' ? 'held' : 'pull' });
  },
  moveMe: () => false,
  rod: {
    sweep(p, r, dir) {
      for (const b of s.bugs)
        if (['come', 'wind', 'down', 'freeze'].includes(b.mode) && gap(b, p) < r + 20)
          send(s, b, dir, 520);
    },
    fling: (id, dir) => send(s, s.bugs[id]!, dir, 480),
  },
});
const HOW: readonly Dodge[] = ['tilt', 'bend', 'brush'];

function stepBugs(s: Broom, dt: number) {
  const k = dt / 1000;
  const { me } = s;
  let turns = s.bugs.filter((b) => b.mode === 'wind').length;
  for (const b of s.bugs) {
    b.moving = false;
    switch (b.mode) {
      case 'come': {
        if (s.t < b.at) break;
        if (b.id % 7 === 0) b.slot += k * 0.3;
        const far = 46 + (b.id % 4) * 26;
        const near = gap(b, me);
        const to =
          near > 190 ? me : { x: me.x + Math.cos(b.slot) * far, y: me.y + Math.sin(b.slot) * far };
        const d = Math.hypot(to.x - b.x, to.y - b.y);
        b.dir = Math.atan2(me.y - b.y, me.x - b.x);
        if (d > 5) {
          const speed = b.kind === 'shell' ? 60 : 80;
          b.x = Math.min(BANK.river - 8, Math.max(16, b.x + ((to.x - b.x) / d) * speed * k));
          b.y += ((to.y - b.y) / d) * speed * k;
          b.moving = true;
        }
        if (turns < 4 && near < 66 && s.t > b.at + 900) {
          turns += 1;
          b.mode = 'wind';
          b.at = s.t;
        }
        break;
      }
      case 'wind':
        if (s.t < b.at + 520) break;
        b.mode = 'come';
        b.at = s.t + 900 + (b.id % 5) * 160;
        if (gap(b, me) < 58 && s.t > me.safe) {
          me.safe = s.t + 700;
          const a = Math.atan2(me.y - b.y, me.x - b.x);
          Object.assign(me, inside({ x: me.x + Math.cos(a) * 14, y: me.y + Math.sin(a) * 14 }));
          s.events.push({ type: 'ouch' });
        }
        break;
      case 'fly': {
        const q = (s.t - b.at) / 520;
        b.x += b.vx * k * (1 - q);
        b.y += b.vy * k * (1 - q);
        if (b.x > BANK.river + 8 && !(Math.abs(b.y - BANK.path) < 16)) {
          drown(s, b);
          break;
        }
        for (const o of s.bugs)
          if (o !== b && q < 0.7 && (o.mode === 'come' || o.mode === 'wind') && gap(o, b) < 24)
            send(
              s,
              o,
              Math.atan2(b.vy, b.vx) + (o.id % 2 ? 0.3 : -0.3),
              Math.hypot(b.vx, b.vy) * 0.6,
            );
        b.x = Math.max(16, b.x);
        b.y = Math.min(BANK.h - 10, Math.max(60, b.y));
        if (q >= 1) {
          b.mode = 'down';
          b.at = s.t + 1300;
        }
        break;
      }
      case 'down':
        if (s.t > b.at) b.mode = s.phase === 'fight' || s.phase === 'rise' ? 'come' : 'freeze';
        break;
      case 'freeze': {
        // 한 번 쓸고 나면 남은 놈들은 서로 붙어 뒷걸음친다
        if (!s.him || s.him.strokes === 0) break;
        const to = {
          x: Math.min(BANK.river - 16, Math.max(b.x, s.him.x + 70)),
          y: BANK.path + (b.id % 9) * 14 - 56,
        };
        const d = Math.hypot(to.x - b.x, to.y - b.y);
        b.dir = Math.PI;
        if (d > 4) {
          b.x += ((to.x - b.x) / d) * 100 * k;
          b.y += ((to.y - b.y) / d) * 100 * k;
          b.moving = true;
        }
        break;
      }
      case 'slide':
        if (s.t < b.at) break;
        b.x += SWEEP.speed * k;
        b.y += b.vy * k;
        if (b.x > BANK.river + 14) drown(s, b);
        break;
      case 'swim':
        // 먼저 빠진 것이 앞서가 줄이 된다
        b.y += (34 + (30 - b.nth) * 2.6) * k;
        b.x += Math.sin(s.t / 300 + b.id) * 6 * k;
        break;
      default:
        if ((b.mode === 'pull' || b.mode === 'held') && !s.hook.line) {
          b.mode = 'down';
          b.at = s.t + 700;
        }
    }
  }
}
function drown(s: Broom, b: Bug) {
  s.wet += 1;
  b.mode = 'swim';
  b.nth = s.wet;
  b.at = s.t;
  b.x = BANK.river + (s.wet % 2 ? 22 : 48);
  s.events.push({ type: 'plop', n: s.wet, x: b.x, y: b.y });
}
function stepHim(s: Broom, dt: number) {
  const h = s.him!;
  const { me } = s;
  h.x += (SWEEP.walk * dt) / 1000;
  // 나를 스쳐 지나다가 끝에는 다리로 간다
  const to = h.x > 300 ? BANK.path : Math.min(390, Math.max(220, me.y));
  h.y += Math.max(-26, Math.min(26, to - h.y)) * (dt / 1000) * 2;
  if (h.strokes < SWEEP.count && s.t > h.strokeAt + SWEEP.every && s.phase === 'sweep') {
    h.strokeAt = s.t;
    h.strokes += 1;
    const last = h.strokes === SWEEP.count;
    s.events.push({ type: 'swish', n: h.strokes });
    for (const b of s.bugs) {
      if (['slide', 'swim', 'pull', 'held', 'float'].includes(b.mode) && !last) continue;
      if (b.mode === 'swim' || b.mode === 'slide') continue;
      const d = gap(b, h);
      if (!last && (b.x < h.x - 20 || d > SWEEP.r)) continue;
      // 먼지가 먼저, 졸개는 조금 뒤에. 앉은 채 미끄러진다
      Object.assign(b, { mode: 'slide', at: s.t + 200 + d * 0.5, vy: (b.y - h.y) * 0.25 });
    }
    if (last) {
      s.float = null;
      s.phase = 'leave';
      s.since = s.t;
    }
  }
  const near = gap(h, me);
  if (near < 78 && me.x > h.x && !s.said.has('feet')) {
    s.said.add('feet');
    s.events.push({ type: 'feet' });
  }
  if (near < 26 && !s.said.has('nudge')) {
    s.said.add('nudge');
    me.y += me.y >= h.y ? 24 : -24;
    Object.assign(me, inside(me));
    s.events.push({ type: 'nudge' });
  }
  if (h.x > 425 && !s.said.has('left')) {
    s.said.add('left');
    s.events.push({ type: 'left' });
  }
  if (h.x > BANK.w + 90) s.done = true;
}

export function stepBroom(s: Broom, input: RodInput, real: number): void {
  const dt = real * (s.hook.aim !== null ? HOOK.slow : 1);
  const was = s.t;
  s.t += dt;
  const { me } = s;
  if (was < 500 && s.t >= 500) s.events.push({ type: 'flee' });
  if (s.phase === 'rise' && s.t > 1400) {
    s.phase = 'fight';
    s.since = s.t;
    s.events.push({ type: 'rise' });
  }
  if (s.phase === 'fight' && s.t - s.since > FIGHT) {
    s.phase = 'hush';
    s.since = s.t;
    s.events.push({ type: 'hush' });
    s.him = { x: -46, y: 300, dodge: null, strokeAt: s.t, strokes: 0 };
    for (const b of s.bugs)
      if (b.mode === 'come' || b.mode === 'wind') {
        b.mode = 'freeze';
        b.y = Math.min(BANK.h - 16, b.y);
      }
  }
  if (s.phase === 'hush' && s.t - s.since > HUSH) {
    s.phase = 'sweep';
    s.since = s.t;
    s.him!.strokeAt = s.t - 300;
  }
  if (stepMe(me, s.hook, input, s.t, dt, (to) => Object.assign(me, inside(to))))
    s.events.push({ type: 'dash' });
  if (s.float !== null) {
    const b = s.bugs[s.float]!;
    const dir = input.point ?? me.dir;
    Object.assign(b, { x: me.x + Math.cos(dir) * 28, y: me.y + Math.sin(dir) * 24 });
    if (s.t - b.at > 1000 || b.mode !== 'float') {
      if (b.mode === 'float') Object.assign(b, { mode: 'down', at: s.t + 700 });
      s.float = null;
    }
  }
  if (input.attack && s.t - me.swungAt > 260 && s.hook.aim === null) {
    me.swungAt = s.t;
    const dir = input.point ?? me.dir;
    const hit = s.bugs.filter(
      (b) =>
        b.id === s.float ||
        (['come', 'wind', 'down', 'freeze'].includes(b.mode) &&
          gap(b, me) < 50 &&
          Math.cos(Math.atan2(b.y - me.y, b.x - me.x) - dir) > -0.1),
    );
    for (const b of hit)
      send(s, b, b.id === s.float ? dir : Math.atan2(b.y - me.y, b.x - me.x), 480);
    s.float = null;
    s.events.push({ type: 'bat', hit: hit.length > 0 });
  }
  for (const e of stepHook(s.hook, me, world(s), input, s.t, dt, 700)) {
    s.events.push({ type: 'hook', e });
    if (!('c' in e) || !e.c) continue;
    const b = s.bugs[e.c.id];
    if (e.type === 'arrived' && b) {
      Object.assign(b, {
        mode: b.kind === 'wrig' ? 'float' : 'down',
        at: s.t + (b.kind === 'wrig' ? 0 : 900),
      });
      if (b.kind === 'wrig') s.float = b.id;
    }
  }
  // 모자에 닿을 뻔했다
  const line = s.hook.line;
  if (
    s.him &&
    line?.stage === 'back' &&
    gap(line.tip, hatAt(s.him)) < 34 &&
    s.t > (s.him.dodge?.at ?? -1e9) + 500
  ) {
    const how = HOW[s.tries % 3]!;
    s.tries += 1;
    s.him.dodge = { how, at: s.t };
    s.events.push({ type: 'dodge', how, n: s.tries });
    if (s.tries % 3 === 0) {
      s.candy += 1;
      s.events.push({ type: 'candy' });
    }
  }
  stepBugs(s, dt);
  if (s.him) stepHim(s, dt);
}
