/**
 * 진화한 나와 나를 닮은 그림자의 싸움(M9-87, docs/design/jobs/self.md §2.1·2.3·2.4).
 * `kit.evo`가 없는 싸움에서는 아무것도 부르지 않는다. 싸움터의 나와 적은 `EvoHands`로 빌려 쓴다.
 */
import type { DuelEvent, DuelState, Spot } from './duel';
import type { CombatMove } from '../data/schema';
import {
  HALO,
  haloR,
  MOON,
  stepHalo,
  stepMoon,
  throwHalo,
  throwMoon,
  type Box,
  type Halo,
  type Moon,
} from './moon';

export interface EvoKit {
  /** 0이면 아직 아니고(깨어남이 있는 싸움) 1이면 이미 진화했다 */
  level: 0 | 1;
  /** 적의 체력이 이 비율에 닿으면 깨어난다 */
  wakeAt?: number;
  /** 적이 이 비율의 체력으로 시작한다(다시 할 때) */
  from?: number;
  /** false면 힘만 세지고 초승달은 안 나간다(칼이 아닌 무기) */
  moon?: boolean;
  /** 아직 진화 전인데 힘이 샌다: 가볍게 몇 번에 한 번 */
  leak?: number;
  /** 진화한 모습을 감췄다 */
  plain?: true;
}
export interface FlyingMoon {
  m: Moon;
  mine: boolean;
  damage: number;
}
export interface Ripple {
  h: Halo;
  mine: boolean;
  damage: number;
}
type Volley = Extract<CombatMove, { kind: 'moons' }>;
type HaloMove = Extract<CombatMove, { kind: 'halo' }>;
type BehindMove = Extract<CombatMove, { kind: 'behind' }>;
export interface DuelEvo {
  level: 0 | 1;
  wakeAt: number;
  moon: boolean;
  leak: number;
  plain: boolean;
  /** 새는 것을 세는 가볍게의 수 */
  lights: number;
  moons: FlyingMoon[];
  halos: Ripple[];
  volley: { left: number; at: number; move: Volley } | null;
  /** 그림자가 물속에 있다 */
  under: boolean;
  /** 내가 모으면 따라 구른다 */
  mimic: { readyAt: number; side: 1 | -1; roll: { until: number; dx: number; dy: number } | null };
  /** 이때까지 놓은 세게는 두 배 */
  readUntil: number;
  /** last는 느리게 오는 그의 마지막 초승달 */
  wake: {
    phase: 'hush' | 'wait' | 'done';
    at: number;
    last: Spot | null;
    foe: [Spot, Spot];
  } | null;
}
export type EvoEvent =
  | { type: 'moon'; mine: boolean; leak?: true }
  | { type: 'moonBack' }
  | { type: 'moonHit'; x: number; y: number; both: boolean }
  | { type: 'halo'; x: number; y: number; mine: boolean }
  | { type: 'mimic'; x: number; y: number }
  | { type: 'read'; x: number; y: number }
  | { type: 'surface'; x: number; y: number }
  | { type: 'hush' }
  | { type: 'beat'; n: number }
  | { type: 'ready' }
  | { type: 'wake'; x: number; y: number };

/** 손으로 정한 목표 숫자들 */
export const EVO = {
  /** 초승달은 스칠 때마다 칼질 한 번만큼, 둥근 달은 모아치기의 한 배 반 */
  moon: 1,
  halo: 1.5,
  /** 깨어난 뒤 모든 피해. 기운이 아직 없는 무기(창·방망이·활)는 bare */
  power: 1.25,
  bare: 2.5,
  read: 2,
  mimic: { after: 300, ms: 240, far: 130, rest: 4000, window: 900 },
  foeOut: 200,
  lock: 250,
  back: 1000,
  behind: { gap: 34, warn: 300 },
  wake: {
    slide: 500,
    beats: [600, 1300],
    ready: 1600,
    near: 52,
    apart: 170,
    daze: 1800,
    first: 5,
  },
} as const;
const FOE = 1;
const ME = 2;

export const startEvo = (kit: EvoKit): DuelEvo => ({
  level: kit.level,
  wakeAt: kit.wakeAt ?? 0,
  moon: kit.moon ?? true,
  leak: kit.leak ?? 0,
  plain: kit.plain ?? false,
  lights: 0,
  moons: [],
  halos: [],
  volley: null,
  under: false,
  mimic: { readyAt: 0, side: 1, roll: null },
  readUntil: -1e9,
  wake: null,
});

export interface EvoHands {
  myR: number;
  foeR: number;
  box: Box;
  /** 가볍게의 피해 */
  light: number;
  /** 지금은 맞지 않는다(숨었거나 뛰어올랐다) */
  away: boolean;
  /** 그림자가 걸어 다니는 중이다 */
  idle: boolean;
  hurtMe(damage: number, from: Spot): void;
  wound(damage: number): void;
  /** 내 것이 지나간 자리의 졸개를 쓸어 낸다 */
  sweep(at: Spot, r: number): void;
}

const tell = (s: DuelState, e: DuelEvent) => s.events.push(e);
const clampIn = (p: Spot, r: number, b: Box): Spot => ({
  x: Math.min(b.right - r, Math.max(b.left + r, p.x)),
  y: Math.min(b.bottom - r, Math.max(b.top + r, p.y)),
});

/** 깨어나기 전에는 이 아래로 안 내려간다 */
export const wakeFloor = (s: DuelState): number =>
  s.evo && s.evo.level === 0 && s.evo.wakeAt > 0 ? Math.ceil(s.foe.maxHp * s.evo.wakeAt) : 0;
export const mightOf = (evo: { level: number; moon?: boolean } | null | undefined): number =>
  !evo || evo.level === 0 ? 1 : evo.moon === false ? EVO.bare : EVO.power;
export const evoPower = (s: DuelState): number => mightOf(s.evo);
/** 따라 구른 자리를 읽고 놓은 세게 */
export function readMul(s: DuelState, heavy: boolean): number {
  if (!s.evo || !heavy || s.t > s.evo.readUntil) return 1;
  s.evo.readUntil = -1e9;
  tell(s, { type: 'read', x: s.foe.x, y: s.foe.y });
  return EVO.read;
}
export const isWaking = (s: DuelState) => !!s.evo?.wake && s.evo.wake.phase !== 'done';

/** 새는 힘은 겨눈 데로 안 간다(±35도). 셀 때마다 고르게 흩어진다 */
export const strayOf = (n: number): number => (((n * 0.618) % 1) - 0.5) * ((70 * Math.PI) / 180);

/** 휘두른 뒤: 가볍게는 초승달, 세게는 둥근 달 */
export function evoSwing(s: DuelState, heavy: boolean, dir: number, damage: number) {
  const { evo, me } = s;
  if (!evo?.moon) return;
  if (evo.level === 0) {
    if (heavy || evo.leak === 0 || ++evo.lights % evo.leak !== 0) return;
    evo.moons.push({
      m: throwMoon(me, dir + strayOf(evo.lights), null),
      mine: true,
      damage: damage * EVO.moon,
    });
    tell(s, { type: 'moon', mine: true, leak: true });
    return;
  }
  if (heavy) {
    evo.halos.push({ h: throwHalo(me, HALO), mine: true, damage: damage * EVO.halo });
    tell(s, { type: 'halo', x: me.x, y: me.y, mine: true });
  } else {
    evo.moons.push({ m: throwMoon(me, dir, 'me'), mine: true, damage: damage * EVO.moon });
    tell(s, { type: 'moon', mine: true });
  }
}

// ── 그림자의 짓 ─────────────────────────────────────────────

export function startVolley(s: DuelState, move: Volley) {
  s.evo!.volley = { left: move.count, at: s.t, move };
}
export function startHalo(s: DuelState, move: HaloMove) {
  const { foe } = s;
  s.evo!.halos.push({
    h: throwHalo(foe, { from: move.from, to: move.radius, ms: move.spread, hollow: true }),
    mine: false,
    damage: move.damage,
  });
  tell(s, { type: 'halo', x: foe.x, y: foe.y, mine: false });
}
/** 물에서 솟는다. 내가 가던 쪽의 등 뒤로 */
export function riseBehind(s: DuelState, h: EvoHands) {
  const { me, foe, evo } = s;
  evo!.under = false;
  const back = Math.atan2(foe.y - me.y, foe.x - me.x) + Math.PI;
  const gap = Math.max(EVO.behind.gap, h.myR + h.foeR + 4);
  // 벽에 막히면 그 옆으로
  for (let k = 0; k < 8; k++) {
    const a = back + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 5);
    const at = { x: me.x + Math.cos(a) * gap, y: me.y + Math.sin(a) * gap };
    const kept = clampIn(at, h.foeR, h.box);
    if (k < 7 && Math.hypot(kept.x - at.x, kept.y - at.y) > 2) continue;
    Object.assign(foe, kept);
    break;
  }
  foe.dir = Math.atan2(me.y - foe.y, me.x - foe.x);
  tell(s, { type: 'surface', x: foe.x, y: foe.y });
}
export function strikeBehind(s: DuelState, move: BehindMove, h: EvoHands) {
  const { me, foe } = s;
  const off = Math.atan2(me.y - foe.y, me.x - foe.x) - foe.dir;
  const wide = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  if (Math.hypot(me.x - foe.x, me.y - foe.y) > move.radius + h.myR * 0.7) return;
  if (wide <= (move.arc * Math.PI) / 360) h.hurtMe(move.damage, foe);
}

/** 한 간격: 날아다니는 것과 따라 구르기. 끝에서 깨어날 때가 됐는지 본다 */
export function stepEvo(s: DuelState, h: EvoHands, dt: number) {
  const evo = s.evo!;
  const { me, foe } = s;
  stepMimic(s, evo, h, dt);
  const { volley } = evo;
  // 던지기 조금 전에 쪽이 굳는다. 그때 옆으로 비키면 안 맞는다
  if (volley && s.t < volley.at - EVO.lock) foe.dir = Math.atan2(me.y - foe.y, me.x - foe.x);
  if (volley && s.t >= volley.at) {
    evo.moons.push({
      m: throwMoon(foe, foe.dir, 'foe', EVO.foeOut),
      mine: false,
      damage: volley.move.damage,
    });
    tell(s, { type: 'moon', mine: false });
    volley.left -= 1;
    volley.at += volley.move.every;
    if (volley.left <= 0) evo.volley = null;
  }
  const foeBody = { id: FOE, x: foe.x, y: foe.y, r: h.foeR };
  const myBody = { id: ME, x: me.x, y: me.y, r: h.myR * 0.7 };
  evo.moons = evo.moons.filter((o) => {
    if (s.outcome !== 'playing') return true;
    const bodies = o.mine ? (h.away ? [] : [foeBody]) : [myBody];
    const home = o.m.home === null ? null : o.mine ? me : foe;
    const out = stepMoon(o.m, { home, bodies, box: h.box }, dt);
    if (o.mine) h.sweep(o.m, o.m.r);
    if (out.hits.length > 0) {
      if (o.mine) {
        h.wound(o.damage);
        tell(s, { type: 'moonHit', x: o.m.x, y: o.m.y, both: false });
      } else h.hurtMe(o.damage, o.m);
    }
    if (out.done && o.mine && o.m.home) tell(s, { type: 'moonBack' });
    return !out.done;
  });
  evo.halos = evo.halos.filter((o) => {
    if (s.outcome !== 'playing') return true;
    const bodies = o.mine ? (h.away ? [] : [foeBody]) : [{ ...myBody, r: 0 }];
    const out = stepHalo(o.h, bodies, dt);
    if (o.mine) h.sweep(o.h, haloR(o.h));
    if (out.hits.length > 0) {
      if (o.mine) h.wound(o.damage);
      else h.hurtMe(o.damage, o.h);
    }
    return !out.done;
  });
  if (s.outcome === 'playing' && evo.level === 0 && evo.wakeAt > 0 && foe.hp <= wakeFloor(s))
    startWake(s, h);
}

function stepMimic(s: DuelState, evo: DuelEvo, h: EvoHands, dt: number) {
  const { mimic } = evo;
  const { me, foe } = s;
  if (mimic.roll) {
    const { roll } = mimic;
    const step = (EVO.mimic.far * dt) / EVO.mimic.ms;
    Object.assign(
      foe,
      clampIn({ x: foe.x + roll.dx * step, y: foe.y + roll.dy * step }, h.foeR, h.box),
    );
    if (s.t >= roll.until) mimic.roll = null;
    return;
  }
  if (evo.wakeAt === 0 || !h.idle || s.t < mimic.readyAt) return;
  if (me.chargeAt === null || s.t - me.chargeAt < EVO.mimic.after) return;
  const to = Math.atan2(me.y - foe.y, me.x - foe.x) + (mimic.side * Math.PI) / 2;
  mimic.roll = { until: s.t + EVO.mimic.ms, dx: Math.cos(to), dy: Math.sin(to) };
  mimic.readyAt = s.t + EVO.mimic.rest;
  mimic.side = mimic.side > 0 ? -1 : 1;
  evo.readUntil = s.t + EVO.mimic.ms + EVO.mimic.window;
  // 구르고 바로 다음 짓으로 넘어가면 읽을 틈이 없다
  foe.until = Math.max(foe.until, evo.readUntil);
  tell(s, { type: 'mimic', x: foe.x, y: foe.y });
}

// ── 깨어남 (§2.4) ───────────────────────────────────────────

function startWake(s: DuelState, h: EvoHands) {
  const evo = s.evo!;
  const { me, foe } = s;
  foe.hp = wakeFloor(s);
  evo.moons = [];
  evo.halos = [];
  evo.volley = null;
  evo.under = false;
  evo.mimic.roll = null;
  s.shots = [];
  s.rocks = [];
  s.hazards = [];
  me.swing = me.chargeAt = me.dash = me.echo = me.again = null;
  me.kx = me.ky = 0;
  // 물러나며 마지막 초승달을 날릴 자리. 벽에 막히지 않는 쪽
  const away = Math.atan2(foe.y - me.y, foe.x - me.x);
  let best: Spot = { x: foe.x, y: foe.y };
  let far = -1;
  for (let k = 0; k < 16; k++) {
    const a = away + (k * Math.PI) / 8;
    const at = clampIn(
      { x: me.x + Math.cos(a) * EVO.wake.apart, y: me.y + Math.sin(a) * EVO.wake.apart },
      h.foeR,
      h.box,
    );
    const turn = Math.min(k, 16 - k);
    const score = Math.hypot(at.x - me.x, at.y - me.y) - turn * 6;
    if (score > far) [far, best] = [score, at];
  }
  evo.wake = { phase: 'hush', at: 0, last: null, foe: [{ x: foe.x, y: foe.y }, best] };
  tell(s, { type: 'hush' });
}

/** 깨어나는 동안에는 이것만 흐른다. `at`은 실제 시간이고 판의 시각은 멈춰 있다 */
export function stepWake(s: DuelState, h: EvoHands, pressed: boolean, dt: number) {
  const evo = s.evo!;
  const wake = evo.wake!;
  const { me, foe } = s;
  const was = wake.at;
  wake.at += dt;
  const { slide, beats, ready, near, daze } = EVO.wake;
  const [from, to] = wake.foe;
  const k = Math.min(1, wake.at / slide);
  const ease = 1 - (1 - k) ** 3;
  foe.x = from.x + (to.x - from.x) * ease;
  foe.y = from.y + (to.y - from.y) * ease;
  foe.dir = Math.atan2(me.y - foe.y, me.x - foe.x);
  me.dir = foe.dir + Math.PI;
  beats.forEach((at, n) => {
    if (was < at && wake.at >= at) tell(s, { type: 'beat', n });
  });
  if (wake.at >= slide) {
    const p = Math.min(1, (wake.at - slide) / (ready - slide));
    const span = Math.max(0, Math.hypot(me.x - foe.x, me.y - foe.y) - near);
    wake.last = {
      x: foe.x + Math.cos(foe.dir) * span * p,
      y: foe.y + Math.sin(foe.dir) * span * p,
    };
  }
  if (wake.phase === 'hush') {
    if (wake.at < ready) return;
    wake.phase = 'wait';
    tell(s, { type: 'ready' });
    return;
  }
  if (!pressed) return;
  const at = wake.last ?? me;
  wake.phase = 'done';
  evo.level = 1;
  tell(s, { type: 'wake', x: at.x, y: at.y });
  me.swing = { heavy: false, at: s.t, dir: me.dir, done: true };
  me.safeUntil = Math.max(me.safeUntil, s.t + 1000);
  evo.moons.push({
    m: throwMoon(me, me.dir, 'me', Math.max(MOON.mine.out, h.foeR + EVO.wake.apart)),
    mine: true,
    // 깨어나며 처음 놓는 초승달은 다섯 배로 아프다
    damage: h.light * EVO.moon * EVO.wake.first,
  });
  foe.phase = 'stunned';
  foe.from = s.t;
  foe.until = s.t + daze;
}
