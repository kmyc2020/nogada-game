/** 나의 짓(M9-97 §2.1)과 고르는 힘 여섯(§2.6), 바뀐 몸(§2.7) */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import {
  apart,
  clampX,
  clampY,
  gap,
  KINDS,
  myR,
  near,
  smite,
  standing,
  toward,
  type Horde,
  type Mob,
} from './horde';

export const SWORD = {
  reach: 46,
  grown: 64,
  arc: 110,
  gap: 280,
  rest: 400,
  charge: 550,
  round: 60,
  fly: 520,
  flyGrown: 700,
  flyHeavy: 620,
  push: 24,
} as const;
export const DASH = { far: 130, ms: 240, rest: 500, push: 60 } as const;
const WALK = 140;
const RUN = 1.6;
const COMBO_MS = 750;
/** 쉬는 동안 누른 것도 이만큼은 기억한다 */
const WANT_MS = 260;
const STONE = { speed: 460, rest: 4000, skips: 3 } as const;
export const ECHO = { after: 250, r: 170 } as const;
export const TWIN = { late: 300, side: 40 } as const;
const FLAME = { arc: 60, long: 150 } as const;
const TREAD = { r: 24, every: 400 } as const;

export interface HordeInput {
  x: number;
  y: number;
  run: boolean;
  /** 마우스로 겨눈 쪽. 없으면 알아서 */
  aim: number | null;
  attack: boolean;
  held: boolean;
  dash: boolean;
  stone: boolean;
  /** 이번에 부른 펫들 */
  tricks: readonly number[];
}
export const IDLE: HordeInput = {
  x: 0,
  y: 0,
  run: false,
  aim: null,
  attack: false,
  held: false,
  dash: false,
  stone: false,
  tricks: [],
};

const RAD = Math.PI / 180;
export const reachOf = (h: Horde) =>
  (h.me.grown ? SWORD.grown : SWORD.reach) * (h.me.body === 'big' ? 1.35 : 1);
export const roundOf = (h: Horde) => SWORD.round + reachOf(h) - SWORD.reach;

/** 겨누지 않았으면 부채꼴에 가장 많이 드는 쪽. 닿는 것이 없으면 가까운 쪽 */
export function bestDir(h: Horde): number {
  const { me } = h;
  const reach = reachOf(h);
  const marks: (Point & { solid?: boolean })[] = [
    ...near(h, me, reach + 60).filter((m) => m.mode !== 'flat'),
    ...h.props.map((p) => ({ x: p.x, y: p.y, solid: true })),
  ];
  if (h.clump) marks.push(h.clump);
  const close = marks.filter((m) => gap(m, me) < reach + 16);
  if (close.length === 0) {
    const next = marks.sort((a, b) => gap(a, me) - gap(b, me))[0];
    return next && gap(next, me) < reach + 60 ? toward(me, next) : me.dir;
  }
  let [best, most] = [me.dir, 0];
  for (const c of close) {
    const a = toward(me, c);
    const n = close.reduce(
      (sum, o) => sum + (apart(toward(me, o), a) < (SWORD.arc / 2) * RAD ? 1 : 0),
      0,
    );
    // 같은 수면 보던 쪽에 가까운 것
    const score = n - apart(a, me.dir) * 0.2;
    if (score > most) [best, most] = [a, score];
  }
  return best;
}

/** 휘두른다. n: 몇째 가볍게(세게는 0) */
export function cut(h: Horde, at: Point, dir: number, n: number, twin = false): void {
  const { me } = h;
  const heavy = n === 0;
  const reach = heavy ? roundOf(h) : reachOf(h);
  h.events.push({ type: 'swing', n, x: at.x, y: at.y, dir, reach, twin });
  const within = (p: Point) =>
    heavy || gap(p, at) < 20 || apart(toward(at, p), dir) <= (SWORD.arc / 2) * RAD;
  const hit = near(h, at, reach).filter((m) => m.mode !== 'flat' && m.mode !== 'tied' && within(m));
  const flies = heavy || n === 3;
  const fast = heavy ? SWORD.flyHeavy : me.grown ? SWORD.flyGrown : SWORD.fly;
  const count = smite(
    h,
    hit.map((m) => m.id),
    heavy ? 2 : 1,
    flies
      ? {
          // 부채처럼 퍼지며 난다. 세게는 사방으로
          dir: (m) => {
            const out = toward(at, m);
            if (heavy) return out;
            return dir + Math.atan2(Math.sin(out - dir), Math.cos(out - dir)) * 0.75;
          },
          speed: fast,
        }
      : null,
    { by: 'me', from: at, light: !heavy },
  );
  // 누운 것은 덜 민다: 셋째에 함께 날릴 수 있게 곁에 남는다
  if (!flies) for (const m of hit) push(m, toward(at, m), m.mode === 'down' ? 5 : SWORD.push);
  if (count > 0) h.events.push({ type: 'cut', n: count, x: at.x, y: at.y, launched: flies, heavy });
  if (h.clump && gap(h.clump, at) < reach + 34 && within(h.clump) && h.clump.rolling <= h.t) {
    Object.assign(h.clump, {
      vx: Math.cos(dir) * 700,
      vy: Math.sin(dir) * 700,
      rolling: h.t + 1000,
    });
    h.events.push({ type: 'cut', n: 1, x: at.x, y: at.y, launched: true, heavy });
  }
  if (h.powers.has('bolt') && count > 0) bolt(h, hit);
  if (heavy && h.powers.has('echo')) {
    const from = { x: at.x, y: at.y };
    h.later.push({
      at: h.t + ECHO.after,
      run: () => {
        h.events.push({ type: 'echo' });
        const ids = near(h, from, ECHO.r).map((m) => m.id);
        smite(h, ids, 1, { dir: (m) => toward(from, m), speed: SWORD.fly }, { by: 'me', from });
      },
    });
  }
  if (n === 3 && me.body === 'fire') flame(h, at, dir);
  if (twin) return;
  const prop = h.props
    .filter((p) => gap(p, at) < reach + p.r && within(p))
    .sort((a, b) => gap(a, at) - gap(b, at))[0];
  if (prop) h.events.push({ type: 'prop', id: prop.id });
}

/** 가볍게 맞으면 그만큼 밀린다 */
export function push(m: Mob, dir: number, far: number): void {
  if (m.kind === 'boss' || m.mode === 'fly' || m.mode === 'spin' || m.mode === 'flat') return;
  // 빠르기가 줄어드는 만큼을 더하면 꼭 far가 된다
  const v = far * -Math.log(0.0003);
  m.kx = Math.cos(dir) * v;
  m.ky = Math.sin(dir) * v;
}

/** 번지는 번개: 옆의 셋에게 뛴다 */
function bolt(h: Horde, hit: readonly Mob[]): void {
  const done = new Set(hit.map((m) => m.id));
  let from: Point = hit[0]!;
  for (let i = 0; i < 3; i++) {
    const next = near(h, from, 80)
      .filter((m) => !done.has(m.id) && standing(m))
      .sort((a, b) => gap(a, from) - gap(b, from))[0];
    if (!next) return;
    done.add(next.id);
    h.events.push({
      type: 'bolt',
      from: { x: from.x, y: from.y },
      to: { x: next.x, y: next.y },
    });
    smite(h, [next.id], 1, null, { by: 'me', from });
    from = next;
  }
}

/** 불을 뿜는 몸: 셋째 가볍게마다 불트림 */
function flame(h: Horde, at: Point, dir: number): void {
  h.events.push({ type: 'flame', x: at.x, y: at.y, dir });
  const hit = near(h, at, FLAME.long).filter(
    (m) => standing(m) && apart(toward(at, m), dir) < (FLAME.arc / 2) * RAD,
  );
  smite(
    h,
    hit.map((m) => m.id),
    1,
    null,
    { by: 'fire', from: at },
  );
  for (const m of hit) [m.fire, m.fireTick] = [h.t + 3000, h.t + 500];
}

/** 스치는 어깨: 지나온 줄이 0.25초 뒤 한꺼번에 날아간다 */
function shoulder(h: Horde, ids: readonly number[], dir: number): void {
  if (ids.length === 0) return;
  h.later.push({
    at: h.t + 250,
    run: () => {
      let side = 1;
      smite(
        h,
        ids,
        1,
        { dir: () => dir + (side = -side) * 0.9, speed: SWORD.fly },
        { by: 'me', from: h.me },
      );
      h.events.push({
        type: 'cut',
        n: ids.length,
        x: h.me.x,
        y: h.me.y,
        launched: true,
        heavy: false,
      });
    },
  });
}

/** 엉성한 나는 0.3초 늦게 40px 옆에 있다 */
export function twinAt(h: Horde): { x: number; y: number; dir: number; moving: boolean } {
  const then = h.trail.find((p) => p.t >= h.t - TWIN.late) ?? { ...h.me, t: 0 };
  return {
    x: clampX(then.x + TWIN.side, 13),
    y: clampY(then.y + 6, 13),
    dir: then.dir,
    moving: then.moving,
  };
}

export function stepMe(h: Horde, input: HordeInput, rng: Rng, dt: number): void {
  const { me } = h;
  if (h.over === 'lost') return;
  const wide = Math.hypot(input.x, input.y);
  me.moving = wide > 0.15 && !me.dash;
  me.running = me.moving && input.run;
  if (input.attack) {
    me.wants = h.t;
    me.charge = null;
  }
  if (input.dash) me.dashWants = h.t;

  if (!me.dash && h.t - me.dashWants < WANT_MS && h.t >= me.dashReady) {
    const dir = wide > 0.15 ? Math.atan2(input.y, input.x) : me.dir;
    me.dash = { at: h.t, dir, hit: new Set() };
    me.dashReady = h.t + DASH.ms + DASH.rest;
    me.dashWants = -1e9;
    me.charge = null;
    h.events.push({ type: 'dash' });
  }
  if (me.dash) {
    const d = me.dash;
    const v = (DASH.far / DASH.ms) * dt;
    me.x += Math.cos(d.dir) * v;
    me.y += Math.sin(d.dir) * v;
    for (const m of near(h, me, myR(h) + 8)) {
      if (d.hit.has(m.id) || !standing(m)) continue;
      d.hit.add(m.id);
      if (h.powers.has('shoulder')) smite(h, [m.id], 1, null, { by: 'me', from: me });
      else push(m, toward(me, m), DASH.push);
    }
    if (h.t - d.at >= DASH.ms) {
      if (h.powers.has('shoulder')) shoulder(h, [...d.hit], d.dir);
      me.dash = null;
    }
  } else if (me.moving) {
    const slow = me.swing && h.t - me.swing.at < 160 ? 0.55 : 1;
    const v = (WALK * (me.running ? RUN : 1) * slow * Math.min(1, wide) * dt) / 1000 / wide;
    me.x += input.x * v;
    me.y += input.y * v;
    if (!me.swing || h.t - me.swing.at > 200) me.dir = Math.atan2(input.y, input.x);
  }
  // 보스의 몸은 못 지나간다
  for (const m of h.mobs) {
    if (m.kind !== 'boss' || m.act === 'spin' || h.over) continue;
    const least = KINDS.boss.r + myR(h) - 2;
    const d = gap(me, m);
    if (d < least && d > 0.01) {
      me.x = m.x + ((me.x - m.x) / d) * least;
      me.y = m.y + ((me.y - m.y) / d) * least;
    }
  }
  me.x = clampX(me.x, myR(h));
  me.y = clampY(me.y, myR(h));

  const swing = (n: number) => {
    me.dir = input.aim ?? bestDir(h);
    me.swing = { at: h.t, dir: me.dir, n, reach: n === 0 ? roundOf(h) : reachOf(h) };
    me.ready = h.t + (n === 1 || n === 2 ? SWORD.gap : SWORD.rest);
    me.wants = -1e9;
    cut(h, me, me.dir, n);
    if (me.body !== 'twin') return;
    const dir = rng.chance(1 / 3) ? me.dir + rng.range(1.6, 4.6) : me.dir;
    h.later.push({ at: h.t + TWIN.late, run: () => cut(h, twinAt(h), dir, n, true) });
  };
  if (!me.dash && h.t - me.wants < WANT_MS && h.t >= me.ready) {
    me.combo = h.t < me.comboUntil ? (me.combo % 3) + 1 : 1;
    me.comboUntil = h.t + COMBO_MS;
    swing(me.combo);
    me.charge = h.t;
  }
  if (!input.held && me.charge !== null) {
    if (h.t - me.charge >= SWORD.charge && !me.dash) {
      swing(0);
      me.combo = 0;
    }
    me.charge = null;
  }

  if (me.stones === 0 && h.t >= me.stonesAt) me.stones = 3;
  if (input.stone && me.stones > 0) {
    me.stones--;
    if (me.stones === 0) me.stonesAt = h.t + STONE.rest;
    const mark = h.mobs
      .filter((m) => m.mode !== 'flat' && m.mode !== 'down')
      .sort(
        (a, b) =>
          gap(a, me) - (a.kind === 'dart' ? 90 : 0) - gap(b, me) + (b.kind === 'dart' ? 90 : 0),
      )[0];
    const dir = input.aim ?? (mark ? toward(me, mark) : me.dir);
    h.shots.push({
      kind: 'stone',
      x: me.x,
      y: me.y,
      vx: Math.cos(dir) * STONE.speed,
      vy: Math.sin(dir) * STONE.speed,
      until: h.t + 900,
      skips: h.powers.has('sling') ? STONE.skips : 0,
      hit: new Set(),
      by: 0,
    });
    h.events.push({ type: 'stone' });
  }

  if (me.body === 'big' && me.moving)
    for (const m of near(h, me, TREAD.r)) {
      if (!standing(m) || h.t < m.trod || m.kind === 'boss') continue;
      m.trod = h.t + TREAD.every;
      smite(h, [m.id], 1, null, { by: 'me', from: me });
    }
  h.trail.push({ t: h.t, x: me.x, y: me.y, dir: me.dir, moving: me.moving });
  while (h.trail.length > 40) h.trail.shift();
}
