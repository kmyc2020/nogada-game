/** 나의 짓(M9-97 §2.1)과 고르는 힘 여섯(§2.6), 바뀐 몸(§2.7) */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import { covers } from './arms';
import { kick } from './dens';
import { ateLight, atePace, ownRoll, rollAte, stepAte } from '../eat/ate';
import { chargeMs, letGo, soulPace, stepSoul } from '../soul/wield';
import { heavyWay, helpless, isRooted, keep, leap, RIM, slam, snap, takeAim } from './ice';
import { hitsBlock, resound, strikeBlocks } from './cave';
import { ICE, onIce, stepRide } from './lands';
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
import { silverSwing } from './silver';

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
/** 꾹 모으는 데 걸리는 시간 */
export const chargeOf = (h: Horde) => (h.soul ? chargeMs(h) : SWORD.charge) * h.gifts.charge;
export const reachOf = (h: Horde) =>
  h.arm.reach *
  (h.me.grown && h.arm.id !== 'bow' ? SWORD.grown / SWORD.reach : 1) *
  (h.me.body === 'big' ? 1.35 : 1);
/** 꾹 쳤을 때 닿는 거리 */
export const roundOf = (h: Horde) => {
  const { heavy } = h.arm;
  return 'round' in heavy
    ? heavy.round + reachOf(h) - h.arm.reach
    : heavy.line * (h.arm.id === 'bow' ? 1 : reachOf(h) / h.arm.reach);
};
const flyOf = (h: Horde, heavy: boolean) =>
  heavy ? h.arm.flyHeavy : h.arm.fly * (h.me.grown ? SWORD.flyGrown / SWORD.fly : 1);

/** 겨누지 않았으면 부채꼴에 가장 많이 드는 쪽. 닿는 것이 없으면 가까운 쪽 */
export function bestDir(h: Horde): number {
  const { me } = h;
  const reach = reachOf(h);
  const marks: (Point & { solid?: boolean })[] = [
    ...near(h, me, reach + 60).filter((m) => m.mode !== 'flat'),
    ...h.props.map((p) => ({ x: p.x, y: p.y, solid: true })),
  ];
  if (h.clump) marks.push(h.clump);
  for (const r of h.den?.rocks ?? [])
    if (r.plug === null) marks.push({ x: r.x, y: r.y, solid: true });
  const close = marks.filter((m) => gap(m, me) < reach + 16);
  if (close.length === 0) {
    const next = marks.sort((a, b) => gap(a, me) - gap(b, me))[0];
    return next && gap(next, me) < reach + 60 ? toward(me, next) : me.dir;
  }
  let [best, most] = [me.dir, 0];
  for (const c of close) {
    const a = toward(me, c);
    const n = close.reduce((sum, o) => sum + (covers(h.arm, me, a, o, false, 8) ? 1 : 0), 0);
    // 같은 수면 보던 쪽에 가까운 것
    // 활은 많이 꿰는 것보다 코앞의 것이 먼저다
    const score = n - apart(a, me.dir) * 0.2 - (h.arm.id === 'bow' ? gap(c, me) / 60 : 0) + 6;
    if (score > most) [best, most] = [a, score];
  }
  return best;
}

/** 구른 뒤 첫 한 대, 아슬하게 피한 뒤의 한 대는 세고, 짝 힘이면 몇째든 날린다 */
export function primed(h: Horde, k: number, twin = false): { k: number; sure: boolean } {
  const { me, gifts } = h;
  let sure = false;
  if (twin) return { k, sure };
  if (me.fresh > h.t && gifts.fang > 0) {
    k *= (1 + gifts.fang) * (gifts.twin ? 2 : 1);
    sure ||= gifts.twin;
    me.fresh = 0;
  }
  if (me.ripe > h.t) {
    k *= 1 + gifts.counter;
    sure = true;
    me.ripe = 0;
  }
  return { k, sure };
}
/** 실에 묶인 공을 굴린다 */
export function launchClump(h: Horde, at: Point, dir: number, heavy: boolean): void {
  if (!h.clump || h.clump.rolling > h.t) return;
  Object.assign(h.clump, {
    vx: Math.cos(dir) * 700,
    vy: Math.sin(dir) * 700,
    rolling: h.t + 1000,
  });
  h.events.push({ type: 'cut', n: 1, x: at.x, y: at.y, launched: true, heavy });
}
/** 세게 친 자리의 둘레에서 덤비려던 것이 비틀거린다 */
export function halt(h: Horde, at: Point): void {
  if (h.gifts.stop <= 0) return;
  for (const m of near(h, at, 200)) {
    if (m.kind === 'boss' || (m.mode !== 'wind' && m.mode !== 'go')) continue;
    h.turns.delete(m.id);
    m.mode = 'stun';
    m.until = h.t + h.gifts.stop;
  }
}

/** 휘두른다. n: 몇째 가볍게(세게는 0) */
export function cut(h: Horde, at: Point, dir: number, n: number, twin = false): void {
  const heavy = n === 0;
  const reach = heavy ? roundOf(h) : reachOf(h);
  h.events.push({ type: 'swing', n, x: at.x, y: at.y, dir, reach, twin });
  const { me, gifts } = h;
  const { k, sure } = primed(h, heavy ? gifts.heavy : gifts.light, twin);
  if (h.arm.id === 'bow') loose(h, at, dir, n, k, sure);
  else {
    const hit = near(h, at, reach).filter(
      (m) => m.mode !== 'flat' && m.mode !== 'tied' && covers(h.arm, at, dir, m, heavy, 6),
    );
    strike(h, hit, { at, dir, n, k, sure });
  }
  const within = (p: Point) => covers(h.arm, at, dir, p, heavy);
  if (h.clump && gap(h.clump, at) < reach + 34 && within(h.clump)) launchClump(h, at, dir, heavy);
  if (!twin) kick(h, at, dir, reach, within);
  if (h.floe?.cave) {
    if (!twin) strikeBlocks(h, at, dir, heavy, (b) => hitsBlock(h, at, dir, reach, b, heavy));
    if (heavy && !twin) resound(h);
  } else if (heavy && h.floe && !twin) slam(h, dir);
  if (heavy) h.powers.has('echo') && echo(h, at);
  if (heavy) halt(h, at);
  if (n === 3 && me.body === 'fire') flame(h, at, dir);
  if (twin) return;
  const prop = h.props
    .filter((p) => gap(p, at) < reach + p.r && within(p))
    .sort((a, b) => gap(a, at) - gap(b, at))[0];
  if (prop) h.events.push({ type: 'prop', id: prop.id });
}

interface Swing {
  at: Point;
  dir: number;
  n: number;
  k: number;
  /** 몇째든 날린다 */
  sure: boolean;
}
/** 맞은 것을 때리고 날린다. 번개·이끼·터지는 불꽃이 여기 붙는다 */
export function strike(h: Horde, hit: readonly Mob[], { at, dir, n, k, sure }: Swing): void {
  const heavy = n === 0;
  const flies = heavy || n === 3 || sure;
  const round = 'round' in h.arm.heavy;
  // 터질 놈은 날아가기 전에 심지가 붙는다
  if (heavy && h.gifts.burst)
    for (const m of hit.filter((m) => m.kind !== 'boss' && m.fuse === 0).slice(0, 4)) {
      m.fuse = h.t + 400;
      m.mine = true;
    }
  const count = smite(
    h,
    hit.map((m) => m.id),
    heavy ? 2 : 1,
    flies
      ? {
          // 부채처럼 퍼지며 난다. 세게는 사방으로, 창과 활은 보는 쪽으로
          dir: (m) => {
            const out = toward(at, m);
            // 얼음에서는 사방이 아니라 겨눈 쪽으로 다 보낸다
            if (heavy && h.floe) return heavyWay(at, m, dir);
            if (heavy && round) return out;
            const side = Math.atan2(Math.sin(out - dir), Math.cos(out - dir));
            if (heavy && h.arm.id === 'bow') return dir + (side < 0 ? -0.8 : 0.8);
            return dir + side * (h.arm.arc > 0 ? 0.75 : 0.3);
          },
          speed: flyOf(h, heavy),
        }
      : null,
    { by: 'me', from: at, light: !heavy, k },
  );
  // 누운 것은 덜 민다: 셋째에 함께 날릴 수 있게 곁에 남는다
  if (!flies)
    for (const m of hit)
      if (m.hazeAt < h.t)
        push(
          m,
          toward(at, m),
          // 동굴은 덜 민다: 첫 톡에 꾹이 닿는 데서 벗어나지 않게
          m.mode === 'down' ? 5 : onIce(h, m) && !h.floe?.cave ? ICE.push : h.arm.push,
        );
  if (count === 0) return;
  h.events.push({ type: 'cut', n: count, x: at.x, y: at.y, launched: flies, heavy });
  h.me.hp = Math.min(100, h.me.hp + h.gifts.leech * Math.min(5, count));
  if (h.powers.has('bolt')) bolt(h, hit);
}

/** 화살을 놓는다. 셋째는 다 뚫고, 꾹 당긴 것은 굵다 */
function loose(h: Horde, at: Point, dir: number, n: number, k: number, sure: boolean): void {
  const { heavy } = h.arm;
  const fast = n === 0 ? 720 : 620;
  h.shots.push({
    kind: 'arrow',
    x: at.x,
    y: at.y,
    vx: Math.cos(dir) * fast,
    vy: Math.sin(dir) * fast,
    until: h.t + ((n === 0 ? roundOf(h) : reachOf(h)) / fast) * 1000,
    skips: n === 0 || n === 3 ? 99 : 1,
    hit: new Set(),
    by: 0,
    n: sure && n > 0 ? 3 : n,
    wide: n === 0 && 'wide' in heavy ? heavy.wide : h.arm.wide,
    hurt: k,
  });
}

/** 메아리: 0.25초 뒤 그 자리에서 한 번 더 크게 */
export function echo(h: Horde, at: Point): void {
  const from = { x: at.x, y: at.y };
  const { echo: blows, echoR } = h.gifts;
  h.later.push({
    at: h.t + ECHO.after,
    run: () => {
      h.events.push({ type: 'echo' });
      const ids = near(h, from, echoR).map((m) => m.id);
      smite(h, ids, blows, { dir: (m) => toward(from, m), speed: SWORD.fly }, { by: 'me', from });
    },
  });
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
export function bolt(h: Horde, hit: readonly Mob[]): void {
  const done = new Set(hit.map((m) => m.id));
  let from: Point = hit[0]!;
  for (let i = 0; i < h.gifts.links; i++) {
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
        h.gifts.shoulder,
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
  if (h.floe) {
    if (helpless(h, dt)) return;
    takeAim(h, input);
  }
  if (h.soul && stepSoul(h, input, dt)) return;
  const rooted = isRooted(h, input);
  const wide = Math.hypot(input.x, input.y);
  me.moving = wide > 0.15 && !me.dash && !rooted;
  me.running = me.moving && input.run;
  if (input.attack) {
    me.wants = h.t;
    me.charge = null;
  }
  // 떠 있는 동안의 누름은 엉덩방아다
  if (input.dash && !h.ate?.move) me.dashWants = h.t;

  if (stepRide(h, input.x, input.y, input.dash, dt)) return;
  const { gifts } = h;
  if (me.spare < gifts.dashes && h.t >= me.spareAt) {
    me.spare++;
    me.spareAt = h.t + 2200 * gifts.cooldown;
  }
  const spare = h.t < me.dashReady && me.spare > 0;
  if (!me.dash && h.t - me.dashWants < WANT_MS && (h.t >= me.dashReady || spare)) {
    if (spare) {
      me.spare--;
      me.spareAt = h.t + 2200 * gifts.cooldown;
    }
    const dir = wide > 0.15 ? Math.atan2(input.y, input.x) : me.dir;
    const hop = h.floe ? leap(h, dir) : { dir, far: onIce(h, me) ? ICE.dash : 1 };
    me.dash = { at: h.t, hit: new Set(), ...hop };
    me.dashReady = h.t + DASH.ms * me.dash.far + DASH.rest * gifts.cooldown;
    me.dashWants = -1e9;
    me.charge = null;
    if (h.ate) rollAte(h, dir);
    else h.events.push({ type: 'dash' });
  }
  // 업둥이에 오르거나 하여 구르기가 끊겼다
  if (h.ate && !me.dash) h.ate.move = null;
  if (me.dash) {
    const d = me.dash;
    const v = (DASH.far / DASH.ms) * dt;
    // 바뀐 몸은 제가 구르고 제때 멎는다
    const over = h.ate ? stepAte(h, input, dt) : false;
    if (!h.ate) {
      me.x += Math.cos(d.dir) * v;
      me.y += Math.sin(d.dir) * v;
    }
    const passed = h.ate && ownRoll(h.ate) ? [] : near(h, me, myR(h) + 8);
    for (const m of passed) {
      if (d.hit.has(m.id) || !standing(m)) continue;
      d.hit.add(m.id);
      if (h.powers.has('shoulder')) smite(h, [m.id], 1, null, { by: 'me', from: me });
      else push(m, toward(me, m), DASH.push);
    }
    if (h.ate ? over : h.t - d.at >= DASH.ms * d.far) {
      if (h.ate) me.dashReady = h.t + DASH.rest * gifts.cooldown;
      if (h.powers.has('shoulder')) shoulder(h, [...d.hit], d.dir);
      me.dash = null;
      me.fresh = h.t + 1200;
    }
  } else if (me.moving) {
    const slow = me.swing && h.t - me.swing.at < 160 ? 0.55 : 1;
    const v =
      (WALK *
        gifts.pace *
        (h.soul ? soulPace(h) : 1) *
        (h.ate ? atePace(h) : 1) *
        (me.running ? RUN : 1) *
        slow *
        Math.min(1, wide) *
        dt) /
      1000 /
      wide;
    me.x += input.x * v;
    me.y += input.y * v;
    if (!me.swing || h.t - me.swing.at > 200) me.dir = Math.atan2(input.y, input.x);
  }
  // 보스의 몸은 못 지나간다
  for (const m of h.mobs) {
    if (m.kind !== 'boss' || m.act === 'spin' || m.aloft > h.t || h.over) continue;
    const least = KINDS.boss.r + myR(h) - 2;
    const d = gap(me, m);
    if (d < least && d > 0.01) {
      me.x = m.x + ((me.x - m.x) / d) * least;
      me.y = m.y + ((me.y - m.y) / d) * least;
    }
  }
  me.x = clampX(me.x, myR(h));
  me.y = clampY(me.y, myR(h));
  if (h.floe && !me.dash) keep(h.floe, me, RIM + 2);

  const swing = (n: number) => {
    me.dir = n === 0 && h.floe?.aim ? snap(h, h.floe.aim.dir) : (input.aim ?? bestDir(h));
    me.swing = { at: h.t, dir: me.dir, n, reach: n === 0 ? roundOf(h) : reachOf(h) };
    me.ready = h.t + (n === 1 || n === 2 ? h.arm.gap : h.arm.rest);
    me.wants = -1e9;
    cut(h, me, me.dir, n);
    silverSwing(h, n === 0, me.dir);
    if (h.ate && n > 0) ateLight(h, me.dir);
    if (me.body !== 'twin') return;
    const dir = rng.chance(1 / 3) ? me.dir + rng.range(1.6, 4.6) : me.dir;
    h.later.push({ at: h.t + TWIN.late, run: () => cut(h, twinAt(h), dir, n, true) });
  };
  if (!me.dash && h.t - me.wants < WANT_MS && h.t >= me.ready) {
    const { combo } = h.arm;
    me.combo = h.t < me.comboUntil ? (me.combo % combo.length) + 1 : 1;
    me.comboUntil = h.t + COMBO_MS + h.arm.gap - SWORD.gap;
    swing(combo[me.combo - 1]!);
    me.charge = h.t;
  }
  if (!input.held && me.charge !== null) {
    if (h.t - me.charge >= chargeOf(h) && !me.dash) {
      if (h.soul) letGo(h, input);
      else swing(0);
      me.combo = 0;
    }
    me.charge = null;
  }

  if (me.stones === 0 && h.t >= me.stonesAt) me.stones = 3;
  if (input.stone && me.stones > 0) {
    me.stones--;
    if (me.stones === 0) me.stonesAt = h.t + STONE.rest * gifts.cooldown;
    const mark = h.mobs
      .filter((m) => m.mode !== 'flat' && m.mode !== 'down')
      .sort(
        (a, b) =>
          gap(a, me) - (a.kind === 'dart' ? 90 : 0) - gap(b, me) + (b.kind === 'dart' ? 90 : 0),
      )[0];
    const dir = input.aim ?? (mark ? toward(me, mark) : me.dir);
    for (let i = 0; i < gifts.stones; i++) {
      const a = dir + (i - (gifts.stones - 1) / 2) * 0.3;
      h.shots.push({
        kind: 'stone',
        x: me.x,
        y: me.y,
        vx: Math.cos(a) * STONE.speed,
        vy: Math.sin(a) * STONE.speed,
        until: h.t + 900,
        skips: h.powers.has('sling') ? STONE.skips : 0,
        hit: new Set(),
        by: 0,
      });
    }
    h.events.push({ type: 'stone' });
  }

  if (me.body === 'big' && me.moving)
    for (const m of near(h, me, TREAD.r)) {
      if (!standing(m) || h.t < m.trod || m.kind === 'boss') continue;
      m.trod = h.t + TREAD.every;
      smite(h, [m.id], 1, null, { by: 'me', from: me });
    }
  if (gifts.well > 0 && h.t >= me.wellAt) {
    me.wellAt = h.t + 3000;
    me.hp = Math.min(100, me.hp + gifts.well);
  }
  h.trail.push({ t: h.t, x: me.x, y: me.y, dir: me.dir, moving: me.moving });
  while (h.trail.length > 40) h.trail.shift();
}
