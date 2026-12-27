/** 우기는 잔치(M9-110 §2.5): 내가 부풀린 대로 덤비는 심술 멧돼지 하나·셋·일곱. 저희끼리 박게 하면 크게 다친다 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';

export const YARD = 520;
export const COUNTS = [1, 3, 7] as const;
export const TOOLS = ['stick', 'ladle', 'pup'] as const;
export type Tool = (typeof TOOLS)[number];
export const BOAR = {
  hp: 8,
  r: 28,
  roam: 90,
  paw: 800,
  dash: 330,
  turn: (40 * Math.PI) / 180,
  pant: 1400,
  dizzy: 2000,
  bump: 3,
  together: 3,
  pawing: 2,
} as const;
export const HERO = {
  speed: 176,
  run: 1.3,
  lives: 5,
  roll: 280,
  rollSpeed: 430,
  wait: 650,
} as const;
export const HIT: Record<Tool, { reach: number; gap: number; dmg: number }> = {
  stick: { reach: 44, gap: 280, dmg: 1 },
  ladle: { reach: 36, gap: 400, dmg: 2 },
  pup: { reach: 44, gap: 280, dmg: 1 },
};

export type BoarMode = 'enter' | 'roam' | 'paw' | 'dash' | 'pant' | 'dizzy' | 'fallen';
export interface Boar extends Point {
  id: number;
  hp: number;
  mode: BoarMode;
  until: number;
  dir: number;
  /** 어슬렁거리며 가는 쪽 */
  want: Point;
  flash: number;
  bitten: number;
}
export type BoastEvent =
  | { type: 'enter'; x: number; y: number }
  | { type: 'paw' | 'dash' | 'wall'; x: number; y: number }
  | { type: 'swing'; x: number; y: number; dir: number }
  | { type: 'hit'; x: number; y: number; dmg: number }
  | { type: 'bump'; x: number; y: number }
  | { type: 'fall'; x: number; y: number; left: number }
  | { type: 'hurt'; x: number; y: number; lives: number }
  | { type: 'bite'; x: number; y: number }
  | { type: 'roll' }
  | { type: 'end'; won: boolean };
export interface Boast {
  t: number;
  tool: Tool;
  count: number;
  me: Point & {
    face: number;
    lives: number;
    swingAt: number;
    swingDir: number;
    rollUntil: number;
    rollDir: number;
    rollAt: number;
    safeUntil: number;
    moving: boolean;
    fly: { until: number; dir: number };
  };
  boars: Boar[];
  /** 아직 안 들어온 */
  waiting: number;
  down: number;
  pup: (Point & { next: number; at: number | null; until: number }) | null;
  ids: number;
  end: 'won' | 'lost' | null;
  events: BoastEvent[];
}
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (p: Point, r: number) => {
  p.x = Math.max(r, Math.min(YARD - r, p.x));
  p.y = Math.max(r + 40, Math.min(YARD - r, p.y));
};
const GATES: readonly Point[] = [
  { x: 60, y: 90 },
  { x: 460, y: 90 },
  { x: 260, y: 80 },
  { x: 40, y: 330 },
  { x: 480, y: 330 },
];

function comeIn(s: Boast, i: number, wait = 700) {
  const at = GATES[i % GATES.length]!;
  s.boars.push({
    ...at,
    id: s.ids++,
    hp: BOAR.hp,
    mode: 'enter',
    until: s.t + wait,
    dir: Math.atan2(260 - at.y, 260 - at.x),
    want: { x: 260, y: 260 },
    flash: -999,
    bitten: 0,
  });
  s.waiting--;
  s.events.push({ type: 'enter', ...at });
}
export function openBoast(count: number, tool: Tool): Boast {
  const s: Boast = {
    t: 0,
    tool,
    count,
    me: {
      x: 260,
      y: 390,
      face: 1,
      lives: HERO.lives,
      swingAt: -999,
      swingDir: -Math.PI / 2,
      rollUntil: 0,
      rollDir: 0,
      rollAt: -999,
      safeUntil: 0,
      moving: false,
      fly: { until: 0, dir: 0 },
    },
    boars: [],
    waiting: count,
    down: 0,
    pup: tool === 'pup' ? { x: 220, y: 410, next: 2500, at: null, until: 0 } : null,
    ids: 0,
    end: null,
    events: [],
  };
  for (let i = 0; i < Math.min(count, BOAR.together); i++) comeIn(s, i, 900 + i * 700);
  return s;
}

function harm(s: Boast, b: Boar, dmg: number) {
  b.hp -= dmg;
  b.flash = s.t;
  if (b.hp > 0 || b.mode === 'fallen') return;
  b.mode = 'fallen';
  b.until = s.t + 1600;
  s.down++;
  s.events.push({ type: 'fall', x: b.x, y: b.y, left: s.count - s.down });
  if (s.waiting > 0) comeIn(s, s.down + 2, 1100);
  if (s.down >= s.count && !s.end) {
    s.end = 'won';
    s.events.push({ type: 'end', won: true });
  }
}
const turnTo = (from: number, to: number, most: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, d));
};

export interface BoastInput {
  x: number;
  y: number;
  run: boolean;
  roll: boolean;
  hit: boolean;
  /** 겨눈 쪽. 없으면 가까운 놈 쪽 */
  aim: number | null;
}
function stepMe(s: Boast, input: BoastInput, dt: number) {
  const { me } = s;
  const sec = dt / 1000;
  const len = Math.hypot(input.x, input.y);
  if (s.t < me.fly.until) {
    me.x += Math.cos(me.fly.dir) * 260 * sec;
    me.y += Math.sin(me.fly.dir) * 260 * sec;
    return inside(me, 12);
  }
  if (input.roll && s.t - me.rollAt > HERO.wait) {
    me.rollAt = s.t;
    me.rollUntil = s.t + HERO.roll;
    me.rollDir = len > 0.1 ? Math.atan2(input.y, input.x) : me.face > 0 ? 0 : Math.PI;
    me.safeUntil = Math.max(me.safeUntil, s.t + HERO.roll + 60);
    s.events.push({ type: 'roll' });
  }
  if (s.t < me.rollUntil) {
    me.x += Math.cos(me.rollDir) * HERO.rollSpeed * sec;
    me.y += Math.sin(me.rollDir) * HERO.rollSpeed * sec;
    return inside(me, 12);
  }
  const v = HERO.speed * (input.run ? HERO.run : 1);
  me.moving = len > 0.1;
  if (me.moving) {
    me.x += (input.x / Math.max(1, len)) * v * sec;
    me.y += (input.y / Math.max(1, len)) * v * sec;
    if (Math.abs(input.x) > 0.2) me.face = Math.sign(input.x);
  }
  inside(me, 12);
  const w = HIT[s.tool];
  if (!input.hit || s.t - me.swingAt < w.gap) return;
  const live = s.boars.filter((b) => b.mode !== 'fallen');
  const near = [...live].sort((a, b) => far(a, me) - far(b, me))[0];
  me.swingAt = s.t;
  me.swingDir =
    input.aim ?? (near ? Math.atan2(near.y - me.y, near.x - me.x) : me.face > 0 ? 0 : Math.PI);
  me.face = Math.cos(me.swingDir) >= 0 ? 1 : -1;
  s.events.push({ type: 'swing', x: me.x, y: me.y, dir: me.swingDir });
  for (const b of live) {
    if (far(b, me) > w.reach + BOAR.r) continue;
    const off = Math.atan2(b.y - me.y, b.x - me.x) - me.swingDir;
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 1.15) continue;
    s.events.push({ type: 'hit', x: b.x, y: b.y - 6, dmg: w.dmg });
    harm(s, b, w.dmg);
  }
}
function stepBoar(s: Boast, b: Boar, rng: Rng, dt: number) {
  const sec = dt / 1000;
  const { me } = s;
  if (b.mode === 'fallen' || s.t < b.bitten) return;
  if (b.mode === 'dash') {
    b.dir = turnTo(b.dir, Math.atan2(me.y - b.y, me.x - b.x), BOAR.turn * sec);
    b.x += Math.cos(b.dir) * BOAR.dash * sec;
    b.y += Math.sin(b.dir) * BOAR.dash * sec;
    for (const o of s.boars) {
      if (o === b || o.mode === 'fallen' || o.mode === 'enter' || far(o, b) > BOAR.r * 1.7)
        continue;
      const at = { x: (o.x + b.x) / 2, y: (o.y + b.y) / 2 };
      const dir = Math.atan2(o.y - b.y, o.x - b.x);
      for (const [p, k] of [
        [b, -1],
        [o, 1],
      ] as const) {
        p.x += Math.cos(dir) * 16 * k;
        p.y += Math.sin(dir) * 16 * k;
        inside(p, BOAR.r);
        p.mode = 'dizzy';
        p.until = s.t + BOAR.dizzy;
      }
      s.events.push({ type: 'bump', ...at });
      harm(s, b, BOAR.bump);
      harm(s, o, BOAR.bump);
      return;
    }
    if (far(me, b) < BOAR.r + 6 && s.t > me.safeUntil) {
      me.lives--;
      me.safeUntil = s.t + 1700;
      me.fly = { until: s.t + 380, dir: b.dir };
      s.events.push({ type: 'hurt', x: me.x, y: me.y, lives: me.lives });
      if (me.lives <= 0 && !s.end) {
        s.end = 'lost';
        s.events.push({ type: 'end', won: false });
      }
    }
    const wall = b.x < BOAR.r || b.x > YARD - BOAR.r || b.y < BOAR.r + 40 || b.y > YARD - BOAR.r;
    if (!wall && s.t < b.until) return;
    inside(b, BOAR.r);
    if (wall) s.events.push({ type: 'wall', x: b.x, y: b.y });
    b.mode = 'pant';
    b.until = s.t + BOAR.pant;
    return;
  }
  if (b.mode === 'paw') {
    if (b.until - s.t > 220) b.dir = Math.atan2(me.y - b.y, me.x - b.x);
    if (s.t < b.until) return;
    b.mode = 'dash';
    b.until = s.t + 1500;
    s.events.push({ type: 'dash', x: b.x, y: b.y });
    return;
  }
  if (s.t < b.until && b.mode !== 'roam') return;
  if (b.mode !== 'roam') {
    b.mode = 'roam';
    b.until = s.t + rng.int(700, 1700);
    const a = rng.range(0, Math.PI * 2);
    b.want = { x: me.x + Math.cos(a) * 170, y: me.y + Math.sin(a) * 150 };
    inside(b.want, 50);
    return;
  }
  b.dir = Math.atan2(b.want.y - b.y, b.want.x - b.x);
  if (far(b, b.want) > 8) {
    b.x += Math.cos(b.dir) * BOAR.roam * sec;
    b.y += Math.sin(b.dir) * BOAR.roam * sec;
    inside(b, BOAR.r);
  }
  if (s.t < b.until) return;
  const busy = s.boars.filter((o) => o.mode === 'paw' || o.mode === 'dash').length;
  if (busy >= BOAR.pawing) {
    b.until = s.t + 300;
    return;
  }
  b.mode = 'paw';
  b.until = s.t + BOAR.paw;
  s.events.push({ type: 'paw', x: b.x, y: b.y });
}
function stepPup(s: Boast, dt: number) {
  const p = s.pup;
  if (!p) return;
  const prey = s.boars.find((b) => b.id === p.at && b.mode !== 'fallen');
  if (prey && s.t < p.until) {
    p.x = prey.x - Math.cos(prey.dir) * 26;
    p.y = prey.y - Math.sin(prey.dir) * 14 + 10;
    return;
  }
  p.at = null;
  const pick =
    s.t >= p.next
      ? (s.boars.find((b) => b.mode === 'paw') ?? s.boars.find((b) => b.mode === 'roam'))
      : undefined;
  const to = pick ?? { x: s.me.x - s.me.face * 30, y: s.me.y + 12 };
  const d = far(p, to);
  const v = pick ? 420 : Math.min(260, d * 5);
  if (d > 4) {
    p.x += (((to.x - p.x) / d) * v * dt) / 1000;
    p.y += (((to.y - p.y) / d) * v * dt) / 1000;
  }
  if (!pick || d > 30) return;
  p.at = pick.id;
  p.until = s.t + 1500;
  p.next = s.t + 6000;
  pick.bitten = s.t + 1500;
  pick.mode = 'pant';
  pick.until = s.t + 1600;
  s.events.push({ type: 'bite', x: pick.x, y: pick.y });
}
export function stepBoast(s: Boast, input: BoastInput, rng: Rng, dt: number): void {
  s.t += dt;
  if (!s.end) stepMe(s, input, dt);
  if (s.end) return;
  for (const b of [...s.boars]) if (!s.end) stepBoar(s, b, rng, dt);
  // 서로 겹쳐 서지 않게
  for (const a of s.boars)
    for (const b of s.boars) {
      if (a.id >= b.id || a.mode === 'fallen' || b.mode === 'fallen') continue;
      if (a.mode === 'dash' || b.mode === 'dash') continue;
      const d = far(a, b) || 1;
      if (d > BOAR.r * 1.7) continue;
      const k = (BOAR.r * 1.7 - d) / 2 / d;
      const [dx, dy] = [(a.x - b.x) * k, (a.y - b.y) * k];
      a.x += dx;
      a.y += dy;
      b.x -= dx;
      b.y -= dy;
      inside(a, BOAR.r);
      inside(b, BOAR.r);
    }
  if (!s.end) stepPup(s, dt);
  s.boars = s.boars.filter((b) => b.mode !== 'fallen' || s.t < b.until);
}

/** 봇: 달려오면 비키고, 헐떡이거나 어지러우면 친다. slow: 알아채는 데 걸리는 시간(ms) */
export function createBoastBot(slow: number) {
  return (s: Boast): BoastInput => {
    const { me } = s;
    const out: BoastInput = { x: 0, y: 0, run: false, roll: false, hit: false, aim: null };
    const near = (b: Boar) => far(b, me);
    const run = s.boars.find((b) => b.mode === 'dash' && s.t - (b.until - 1500) > slow);
    if (run && near(run) < 190) {
      const side = Math.sin(Math.atan2(me.y - run.y, me.x - run.x) - run.dir) >= 0 ? 1 : -1;
      out.x = Math.cos(run.dir + (side * Math.PI) / 2);
      out.y = Math.sin(run.dir + (side * Math.PI) / 2);
      out.roll = near(run) < 110;
      return out;
    }
    const soft = s.boars
      .filter((b) => b.mode === 'pant' || b.mode === 'dizzy')
      .sort((a, b) => near(a) - near(b))[0];
    if (!soft) return out;
    const d = near(soft);
    if (d < HIT[s.tool].reach + BOAR.r - 4) out.hit = true;
    else {
      out.x = (soft.x - me.x) / d;
      out.y = (soft.y - me.y) / d;
    }
    return out;
  };
}
