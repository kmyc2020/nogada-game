/**
 * 솥뚜껑을 들고 달아나기(M9-109, jobs/mask.md §2.5): 쫓아오기·매달리기·뎅, 길을 막는 것 셋.
 * 0.6초에 하나씩만 매달린다. 이 뚜껑이 없으면 아무도 못 나간다. 숫자는 손으로 정한 목표
 */
import type { Rng } from '../../core/rng';
import { clearLine, findPath, type Point } from '../../world/walk';
import type { FieldWalk } from '../field/map';
import { gap, GATE, HOLES, HOME, NECK, walkOn, type Bar } from './land';

export const RUN = {
  speed: 170,
  roll: { speed: 430, ms: 220, rest: 900 },
  lid: { r: 110, push: 60, ears: 900, rest: 1600 },
  gang: 15,
  pace: 185,
  chief: 200,
  /** 바지를 찾느라 늦는다 */
  late: 6000,
  slow: 0.88,
  fall: 5,
  every: 600,
  /** 처음에는 안내를 읽고 몸을 뺄 틈을 준다 */
  grace: 1500,
  touch: 17,
} as const;
export const BARREL = { warn: 900, speed: 260, r: 15, n: 3, every: 1000 } as const;
export const BOLT = { rings: 2, near: 125 } as const;

export interface Chaser extends Point {
  id: number;
  mode: 'wait' | 'run' | 'cling' | 'ears' | 'astray' | 'down';
  until: number;
  pace: number;
  chief: boolean;
  face: number;
  path: Point[];
  /** 샐 때 가는 곳 */
  to: Point | null;
  /** 붙은 자리 */
  hold: Point;
}
export interface Barrel extends Point {
  dx: number;
  dy: number;
  /** 굴러 오기 시작하는 때 */
  at: number;
  turned: number;
  gone: boolean;
}
export interface Run {
  t: number;
  me: Point & { dir: number; moving: boolean };
  roll: { until: number; dx: number; dy: number } | null;
  rollReady: number;
  lidReady: number;
  lidAt: number;
  clingReady: number;
  /** 술통에 치여 비틀거리는 동안 */
  dizzyUntil: number;
  gang: Chaser[];
  /** 길목에 늘어선 다섯. 뎅이나 가랑이 사이로 지나간다 */
  neck: { state: 'stand' | 'ears' | 'passed'; at: number };
  barrels: Barrel[];
  thrown: number;
  throwAt: number;
  bolt: { rings: number; at: number; open: boolean };
  forks: number;
  look: number;
  over: 'fell' | 'out' | null;
}
export interface RunInput {
  x: number;
  y: number;
  lid: boolean;
  roll: boolean;
}
export type RunEvent =
  | { type: 'lid'; n: number }
  | { type: 'cling' | 'fell' | 'out' | 'roll' | 'chief' | 'neck' | 'under' | 'dizzy' }
  | { type: 'astray'; fork: number }
  | { type: 'barrel' | 'crash' | 'break'; x: number; y: number }
  | { type: 'bolt'; n: number; open: boolean };

/** 갈림길: 여기를 지나면 뒤의 셋이 엉뚱한 데로 샌다 */
export const FORKS: readonly { y: number; to: Point }[] = [
  { y: 600, to: { x: 120, y: 660 } },
  { y: 1070, to: { x: 120, y: 1160 } },
];

export function openRun(at: Point, rng: Rng): Run {
  const gang: Chaser[] = Array.from({ length: RUN.gang + 1 }, (_, id) => {
    const hole = HOLES[id % HOLES.length]!;
    const chief = id === RUN.gang;
    return {
      id,
      x: hole.x + rng.range(-6, 6),
      y: hole.y + rng.range(0, 8),
      mode: 'wait',
      until: chief ? RUN.late : 250 + Math.floor(id / 5) * 130 + rng.range(0, 90),
      pace: chief ? RUN.chief : RUN.pace * rng.range(0.96, 1.04),
      chief,
      face: 1,
      path: [],
      to: null,
      hold: { x: 0, y: 0 },
    };
  });
  return {
    t: 0,
    me: { ...at, dir: Math.PI / 2, moving: false },
    roll: null,
    rollReady: 0,
    lidReady: 0,
    lidAt: -1e9,
    clingReady: RUN.grace,
    dizzyUntil: 0,
    gang,
    neck: { state: 'stand', at: 0 },
    barrels: [],
    thrown: 0,
    throwAt: 0,
    bolt: { rings: 0, at: -1e9, open: false },
    forks: 0,
    look: 0,
    over: null,
  };
}
export const clings = (r: Run): number => r.gang.filter((c) => c.mode === 'cling').length;
export const neckBar: Bar = { y: NECK.y, left: NECK.left, right: NECK.right };
export const gateBar: Bar = { y: GATE.sill, left: GATE.left - 10, right: GATE.right + 10 };

export function stepRun(
  r: Run,
  walk: FieldWalk,
  input: RunInput,
  rng: Rng,
  dt: number,
): RunEvent[] {
  const out: RunEvent[] = [];
  if (r.over) return out;
  r.t += dt;
  const s = dt / 1000;
  const { t, me } = r;

  // ── 뎅 ──
  if (input.lid && t >= r.lidReady) {
    r.lidReady = t + RUN.lid.rest;
    r.lidAt = t;
    let n = 0;
    for (const c of r.gang) {
      const d = gap(c, me);
      if (c.mode === 'wait' || c.mode === 'down' || (c.mode !== 'cling' && d > RUN.lid.r)) continue;
      const a = c.mode === 'cling' ? c.id * 2.4 : Math.atan2(c.y - me.y, c.x - me.x);
      Object.assign(
        c,
        walkOn(walk, c, Math.cos(a) * RUN.lid.push, Math.sin(a) * RUN.lid.push, bars(r)),
      );
      Object.assign(c, { mode: 'ears', until: t + RUN.lid.ears, path: [], to: null });
      n++;
    }
    out.push({ type: 'lid', n });
    if (r.neck.state === 'stand' && gap(me, NECK) < RUN.lid.r + 20) {
      r.neck = { state: 'ears', at: t };
      out.push({ type: 'neck' });
    }
    if (!r.bolt.open && gap(me, GATE) < BOLT.near) {
      r.bolt.rings++;
      r.bolt.at = t;
      r.bolt.open = r.bolt.rings >= BOLT.rings;
      out.push({ type: 'bolt', n: r.bolt.rings, open: r.bolt.open });
    }
  }

  // ── 나 ──
  const len = Math.hypot(input.x, input.y);
  me.moving = len > 0.15 || r.roll !== null;
  if (len > 0.15) me.dir = Math.atan2(input.y, input.x);
  if (input.roll && t >= r.rollReady && t >= r.dizzyUntil) {
    r.roll = { until: t + RUN.roll.ms, dx: Math.cos(me.dir), dy: Math.sin(me.dir) };
    r.rollReady = t + RUN.roll.ms + RUN.roll.rest;
    out.push({ type: 'roll' });
  }
  if (r.roll && t >= r.roll.until) r.roll = null;
  const was = me.y;
  const slow = RUN.slow ** clings(r) * (t < r.dizzyUntil ? 0.4 : 1);
  const v = r.roll ? RUN.roll.speed : RUN.speed * slow * Math.min(1, len);
  const [dx, dy] = r.roll
    ? [r.roll.dx, r.roll.dy]
    : len > 0.15
      ? [input.x / len, input.y / len]
      : [0, 0];
  const block = bars(r).filter((b) => !(b === neckBar && r.roll));
  Object.assign(me, walkOn(walk, me, dx * v * s, dy * v * s, block));
  if (r.neck.state !== 'passed' && was < NECK.y && me.y >= NECK.y) {
    if (r.neck.state === 'stand') out.push({ type: 'under' });
    r.neck = { state: 'passed', at: t };
  }

  // ── 갈림길 ──
  const fork = FORKS[r.forks];
  if (fork && me.y > fork.y) {
    r.forks++;
    const tail = r.gang
      .filter((c) => c.mode === 'run' && !c.chief)
      .sort((a, b) => gap(b, me) - gap(a, me))
      .slice(0, 3);
    for (const c of tail)
      Object.assign(c, { mode: 'astray', to: fork.to, path: [], until: t + 1e9 });
    if (tail.length > 0) out.push({ type: 'astray', fork: r.forks - 1 });
  }

  chase(r, walk, s, out);
  barrels(r, walk, rng, s, out);
  if (clings(r) >= RUN.fall) {
    r.over = 'fell';
    out.push({ type: 'fell' });
  } else if (gap(me, HOME) < 42) {
    r.over = 'out';
    out.push({ type: 'out' });
  }
  return out;
}
const bars = (r: Run): Bar[] => [
  ...(r.neck.state === 'stand' ? [neckBar] : []),
  ...(r.bolt.open ? [] : [gateBar]),
];

function chase(r: Run, walk: FieldWalk, s: number, out: RunEvent[]) {
  const { me, t } = r;
  let plans = 3;
  if (t >= r.look) r.look = t + 500;
  const fresh = r.look === t + 500;
  for (const c of r.gang) {
    if (c.mode === 'cling') {
      c.x = me.x + c.hold.x;
      c.y = me.y + c.hold.y;
      continue;
    }
    if (c.mode === 'wait') {
      if (t < c.until) continue;
      c.mode = 'run';
      if (c.chief) out.push({ type: 'chief' });
    }
    if (c.mode === 'ears' || c.mode === 'down') {
      if (t < c.until) continue;
      c.mode = 'run';
    }
    const goal = c.to ?? me;
    let aim: Point = goal;
    if (!clearLine(walk, c, goal)) {
      if ((fresh || c.path.length === 0) && plans > 0) {
        plans--;
        c.path = findPath(walk, c, goal) ?? [];
      }
      while (c.path[0] && gap(c, c.path[0]) < 8) c.path.shift();
      aim = c.path[0] ?? goal;
    } else c.path = [];
    const d = gap(c, aim);
    if (d < 4) continue;
    let [dx, dy] = [(aim.x - c.x) / d, (aim.y - c.y) / d];
    // 서로 비켜선다
    for (const o of r.gang) {
      if (o === c || o.mode === 'wait' || o.mode === 'cling') continue;
      const k = gap(c, o);
      if (k > 17 || k < 0.01) continue;
      dx += ((c.x - o.x) / k) * 0.6;
      dy += ((c.y - o.y) / k) * 0.6;
    }
    const n = Math.max(1, Math.hypot(dx, dy));
    // 길목의 다섯은 제 편을 가랑이 사이로 보낸다. 빗장은 모두를 막는다
    const at = walkOn(
      walk,
      c,
      (dx / n) * c.pace * s,
      (dy / n) * c.pace * s,
      r.bolt.open ? [] : [gateBar],
    );
    if (Math.abs(at.x - c.x) > 0.3) c.face = at.x > c.x ? 1 : -1;
    c.x = at.x;
    c.y = at.y;
    if (c.mode !== 'run' || r.roll || t < r.clingReady || gap(c, me) > RUN.touch) continue;
    r.clingReady = t + RUN.every;
    const a = c.id * 2.1;
    Object.assign(c, { mode: 'cling', hold: { x: Math.cos(a) * 13, y: Math.sin(a) * 6 + 3 } });
    out.push({ type: 'cling' });
  }
}

/** 두목이 방에서 던진 술통. 비탈을 넘어 마당 위쪽에 떨어져 굴러 온다 */
function barrels(r: Run, walk: FieldWalk, rng: Rng, s: number, out: RunEvent[]) {
  const { me, t } = r;
  if (r.thrown < BARREL.n && me.y > 590 && me.y < 860 && t >= r.throwAt) {
    r.thrown++;
    r.throwAt = t + BARREL.every;
    const from = { x: Math.min(560, me.x + rng.range(-40, 90)), y: 592 };
    // 닿을 즈음 내가 있을 데를 어림해 던진다
    const lead = BARREL.warn / 1000;
    const to = {
      x: me.x + Math.cos(me.dir) * RUN.speed * lead + rng.range(-50, 50),
      y: Math.max(700, me.y + Math.sin(me.dir) * RUN.speed * lead + 60),
    };
    const d = gap(from, to);
    r.barrels.push({
      ...from,
      dx: (to.x - from.x) / d,
      dy: (to.y - from.y) / d,
      at: t + BARREL.warn,
      turned: 0,
      gone: false,
    });
    out.push({ type: 'barrel', ...from });
  }
  for (const b of r.barrels) {
    if (t < b.at) continue;
    const next = walkOn(walk, b, b.dx * BARREL.speed * s, b.dy * BARREL.speed * s);
    const went = gap(next, b);
    b.x = next.x;
    b.y = next.y;
    b.turned += (BARREL.speed * s) / BARREL.r;
    for (const c of r.gang)
      if ((c.mode === 'run' || c.mode === 'ears') && !c.chief && gap(b, c) < BARREL.r + 9) {
        Object.assign(c, { mode: 'down', until: t + 1200, path: [] });
        out.push({ type: 'crash', x: c.x, y: c.y });
      }
    if (!r.roll && t >= r.dizzyUntil + 600 && gap(b, me) < BARREL.r + 8) {
      r.dizzyUntil = t + 450;
      out.push({ type: 'dizzy' });
      b.gone = true;
    }
    if (went < BARREL.speed * s * 0.4 || b.y > 930) b.gone = true;
    if (b.gone) out.push({ type: 'break', x: b.x, y: b.y });
  }
  r.barrels = r.barrels.filter((b) => !b.gone);
}
