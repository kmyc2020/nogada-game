/**
 * 도적 옷(M9-109)의 한 걸음: 옷 → 문 → 절하는 줄 → 어깨 인사 → 두목의 방 → 달아나기 → 달래.
 * 들키면 문밖으로 던져지고 하던 데부터다. 그림도 소리도 모른다
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import type { FieldWalk } from '../field/map';
import { openGreet, stepGreet, type Bump, type Greet, type GreetEvent } from './greet';
import {
  BOTTLES,
  BROS,
  CHIEF,
  CLOTHES,
  GATE,
  gap,
  GUARDS,
  HALL,
  HUSH_Y,
  IDLERS,
  LAND,
  NECK,
  ROW,
  START,
  walkOn,
  type Bar,
} from './land';
import { openRun, stepRun, type Run, type RunEvent } from './run';
import { openSnore, stepSnore, type Snore, type SnoreEvent } from './sneak';

export const WALK = { speed: 140, run: 1.6, toe: 55 } as const;
export const ROLL = { speed: 430, ms: 220, rest: 900 } as const;
export const BOW = { ms: 180, hold: 520, again: 1100, near: 24, deep: 950 } as const;
export const WEAR_MS = 600;
export const AIR_MS = 1200;
export const HUM_MS = 420;
const GRAB = 58;

export type Mode =
  | 'walk'
  | 'wear'
  | 'shove'
  | 'intro'
  | 'greet'
  | 'drink'
  | 'wake'
  | 'run'
  | 'caught'
  | 'air'
  | 'sit'
  | 'meet';
export interface Bower extends Point {
  id: number;
  kind: 'row' | 'idle' | 'guard' | 'bro';
  /** 마지막으로 절한 때와 깊은 절인가 */
  at: number;
  deep: boolean;
}
export type MaskEvent =
  | { type: 'bow'; n: number; id: number; deep: boolean }
  | { type: 'say'; who: Who; key: string; ms?: number }
  | { type: 'shove' | 'wear' | 'worn' | 'open' | 'hum' | 'roll' | 'stuck' | 'sip' | 'drunk' }
  | { type: 'greet'; e: GreetEvent }
  | { type: 'snore'; e: SnoreEvent }
  | { type: 'run'; e: RunEvent }
  | { type: 'bottle'; x: number; y: number }
  | { type: 'hush' | 'sneeze' | 'start' | 'throw' | 'land' | 'again' | 'toss' | 'catch' | 'end' }
  | { type: 'pup' };
export type Who =
  | 'guard0'
  | 'guard1'
  | 'kku'
  | 'sal'
  | 'deop'
  | 'chief'
  | 'dalle'
  | 'neck'
  | 'pup'
  | `row${number}`
  | `idle${number}`
  | `gang${number}`;

export interface Mask {
  t: number;
  mode: Mode;
  /** 지금 모드가 시작한 때 */
  since: number;
  me: Point & { dir: number; face: number; moving: boolean; running: boolean };
  roll: { until: number; dx: number; dy: number } | null;
  rollReady: number;
  pup: Point & { face: number; moving: boolean };
  worn: boolean;
  /** 옷이 놓인 데(강아지가 물고 오면 바뀐다) */
  clothes: Point;
  /** 강아지가 옷을 물고 오는 중 */
  fetch: number | null;
  shoves: number;
  gateOpen: number | null;
  greeted: boolean;
  /** 인사를 이어 갈 형제 */
  bro: 0 | 1 | 2;
  lid: boolean;
  greet: Greet | null;
  line: number;
  snore: Snore | null;
  bottles: (Point & { at: number; dir: number })[];
  bowers: Bower[];
  run: Run | null;
  humAt: number;
  hums: number;
  from: Point;
  bows: number;
  throws: number;
  /** 소리가 오르는 절의 수 */
  streak: number;
  streakAt: number;
  said: Set<string>;
  step: number;
  events: MaskEvent[];
}
export interface MaskInput {
  x: number;
  y: number;
  run: boolean;
  roll: boolean;
  /** 입기·에헴 */
  use: boolean;
  /** 집기를 쥐고 있나 */
  hold: boolean;
  lid: boolean;
  bump: Bump | null;
  /** 말을 넘긴다 */
  skip: boolean;
}
export const IDLE: MaskInput = {
  x: 0,
  y: 0,
  run: false,
  roll: false,
  use: false,
  hold: false,
  lid: false,
  bump: null,
  skip: false,
};
export const INTRO: readonly { who: Who; key: string; ms: number }[] = [
  { who: 'kku', key: 'kku.intro', ms: 3000 },
  { who: 'sal', key: 'sal.intro', ms: 2100 },
  { who: 'sal', key: 'sal.whisper', ms: 1500 },
  { who: 'deop', key: 'deop.intro', ms: 2300 },
];

export function openMask(from: 'start' | 'room' | 'run'): Mask {
  const bowers: Bower[] = [
    ...ROW.map((p) => ({ x: p.x, y: p.y, kind: 'row' as const })),
    ...IDLERS.map((p) => ({ x: p.x, y: p.y, kind: 'idle' as const })),
    ...GUARDS.map((p) => ({ ...p, kind: 'guard' as const })),
    ...BROS.map((p) => ({ ...p, kind: 'bro' as const })),
  ].map((b, id) => ({ ...b, id, at: -1e9, deep: false }));
  const s: Mask = {
    t: 0,
    mode: 'walk',
    since: 0,
    me: { ...START, dir: Math.PI, face: -1, moving: false, running: false },
    roll: null,
    rollReady: 0,
    pup: { x: START.x + 26, y: START.y + 8, face: -1, moving: false },
    worn: from !== 'start',
    clothes: { ...CLOTHES },
    fetch: null,
    shoves: 0,
    gateOpen: from === 'start' ? null : -1e4,
    greeted: from !== 'start',
    bro: 0,
    lid: false,
    greet: null,
    line: 0,
    snore: null,
    bottles: BOTTLES.map((b) => ({ ...b, at: -1e9, dir: 0 })),
    bowers,
    run: null,
    humAt: -1e9,
    hums: 0,
    from: { ...START },
    bows: 0,
    throws: 0,
    streak: 0,
    streakAt: -1e9,
    said: new Set(),
    step: 0,
    events: [],
  };
  if (from === 'room') {
    Object.assign(s.me, { x: 500, y: 432, dir: -Math.PI / 2, face: 1 });
    Object.assign(s.pup, { x: 476, y: 444 });
  }
  if (from === 'run') s.lid = true;
  return s;
}
const to = (s: Mask, mode: Mode) => Object.assign(s, { mode, since: s.t, step: 0 });
const emit = (s: Mask, ...e: MaskEvent[]) => s.events.push(...e);
const say = (s: Mask, who: Who, key: string, ms?: number) =>
  emit(s, { type: 'say', who, key, ...(ms && { ms }) });

function bow(s: Mask, b: Bower, deep: boolean) {
  if (s.t - s.streakAt > 1600) s.streak = 0;
  s.streak = Math.min(9, s.streak + 1);
  s.streakAt = s.t;
  b.at = s.t;
  b.deep = deep;
  s.bows++;
  emit(s, { type: 'bow', n: s.streak, id: b.id, deep });
}
export const openRoom = (s: Mask) => s.greeted;
const bars = (s: Mask): Bar[] => [
  ...(s.gateOpen === null ? [{ y: GATE.bar, left: GATE.left, right: GATE.right }] : []),
  ...(s.greeted ? [] : [{ y: 586, left: NECK.left, right: NECK.right }]),
];
/** 단추가 지금 뜻하는 것 */
export function useOf(s: Mask): 'wear' | 'grab' | 'hum' | null {
  if (s.mode === 'greet') return 'hum';
  if (s.mode !== 'walk') return null;
  if (!s.worn) return gap(s.me, s.clothes) < 48 ? 'wear' : null;
  if (s.snore && !s.lid && gap(s.me, CHIEF) < GRAB) return 'grab';
  return s.snore ? null : 'hum';
}
export const hushed = (s: Mask) => s.mode === 'walk' && !s.lid && s.me.y < HUSH_Y;

export function stepMask(s: Mask, walk: FieldWalk, input: MaskInput, rng: Rng, dt: number): void {
  s.t += dt;
  const age = s.t - s.since;
  switch (s.mode) {
    case 'walk':
      stroll(s, walk, input, rng, dt);
      break;
    case 'wear':
      if (age < WEAR_MS) break;
      s.worn = true;
      emit(s, { type: 'worn' });
      to(s, 'walk');
      break;
    case 'shove': {
      const v = 40 / 0.22;
      if (age < 220) Object.assign(s.me, walkOn(walk, s.me, 0, (v * dt) / 1000));
      if (age >= 480) to(s, 'walk');
      break;
    }
    case 'intro': {
      const l = INTRO[s.line]!;
      if (s.step === 0) {
        s.step = 1;
        s.since = s.t;
        say(s, l.who, l.key, l.ms);
      } else if (age >= l.ms || (input.skip && age > 250)) {
        s.line++;
        s.step = 0;
        if (s.line >= INTRO.length) {
          s.greet = openGreet(rng, s.t, s.bro);
          to(s, 'greet');
        }
      }
      break;
    }
    case 'greet':
      greeting(s, input, rng);
      break;
    case 'drink':
      if (s.step === 0 && age > 500) {
        s.step = 1;
        emit(s, { type: 'sip' });
      }
      if (s.step === 1 && age > 1250) {
        s.step = 2;
        for (const b of s.bowers) if (b.kind === 'bro') bow(s, b, true);
        emit(s, { type: 'drunk' });
      }
      if (age > 1900) {
        s.greeted = true;
        to(s, 'walk');
      }
      break;
    case 'wake':
      wake(s, walk, input, rng, dt, age);
      break;
    case 'run':
      flee(s, walk, input, rng, dt);
      break;
    case 'caught':
      if (age > 850) launch(s);
      break;
    case 'air': {
      const k = Math.min(1, age / AIR_MS);
      s.me.x = s.from.x + (LAND.x - s.from.x) * k;
      s.me.y = s.from.y + (LAND.y - s.from.y) * k;
      s.me.dir = Math.PI / 2;
      if (k < 1) break;
      Object.assign(s.pup, { x: LAND.x + 30, y: LAND.y + 6 });
      s.run = null;
      emit(s, { type: 'land' });
      to(s, 'sit');
      break;
    }
    case 'sit':
      if (s.step === 0 && age > 450) {
        s.step = 1;
        say(s, 'guard0', s.throws > 1 ? 'guard.again2' : 'guard.again', 2200);
      }
      if (age > 900) to(s, 'walk');
      break;
    case 'meet':
      if (s.step === 0 && age > 250) {
        s.step = 1;
        emit(s, { type: 'toss' });
      }
      if (s.step === 1 && age > 800) {
        s.step = 2;
        emit(s, { type: 'catch' });
        say(s, 'dalle', 'dalle.not', 1500);
      }
      if (s.step === 2 && age > 2400) {
        s.step = 3;
        say(s, 'dalle', 'dalle.joke', 1700);
      }
      if (s.step === 3 && age > 4100) {
        s.step = 4;
        emit(s, { type: 'end' });
      }
  }
  follow(s, walk, dt);
}

// ── 걷기 ─────────────────────────────────────────────

function stroll(s: Mask, walk: FieldWalk, input: MaskInput, rng: Rng, dt: number) {
  const { me } = s;
  const len = Math.hypot(input.x, input.y);
  const toe = hushed(s);
  const use = useOf(s);
  me.moving = len > 0.15 || s.roll !== null;
  me.running = input.run && !toe;
  if (len > 0.15) turn(me, Math.atan2(input.y, input.x));
  if (input.roll && !toe && s.t >= s.rollReady) {
    s.roll = { until: s.t + ROLL.ms, dx: Math.cos(me.dir), dy: Math.sin(me.dir) };
    s.rollReady = s.t + ROLL.ms + ROLL.rest;
    emit(s, { type: 'roll' });
  }
  if (s.roll && s.t >= s.roll.until) s.roll = null;
  const pace = toe ? WALK.toe : WALK.speed * (input.run ? WALK.run : 1);
  const v = s.roll ? ROLL.speed : pace * Math.min(1, len);
  const [dx, dy] = s.roll
    ? [s.roll.dx, s.roll.dy]
    : len > 0.15
      ? [input.x / len, input.y / len]
      : [0, 0];
  const before = { x: me.x, y: me.y };
  Object.assign(me, walkOn(walk, me, (dx * v * dt) / 1000, (dy * v * dt) / 1000, bars(s)));

  if (input.use && use === 'wear') {
    emit(s, { type: 'wear' });
    s.fetch = null;
    to(s, 'wear');
    return;
  }
  if (input.use && use === 'hum' && s.t - s.humAt >= HUM_MS) hum(s);

  gate(s);
  if (s.mode !== 'walk') return;
  bowing(s, before);
  if (!s.greeted) {
    if (me.y < 640 && Math.abs(me.x - NECK.x) < 100 && !s.said.has('neck')) {
      s.said.add('neck');
      say(s, 'neck', 'neck', 2200);
    }
    if (gap(me, HALL) < 66) {
      s.line = s.said.has('intro') ? INTRO.length - 1 : 0;
      s.said.add('intro');
      Object.assign(me, { face: 1, moving: false });
      s.roll = null;
      to(s, 'intro');
    }
    return;
  }
  room(s, gap(before, me), input.hold && use === 'grab', rng, dt);
}
function turn(me: Mask['me'], dir: number) {
  me.dir = dir;
  if (Math.abs(Math.cos(dir)) > 0.2) me.face = Math.cos(dir) > 0 ? 1 : -1;
}
function hum(s: Mask) {
  s.humAt = s.t;
  emit(s, { type: 'hum' });
  const near = s.bowers.filter((b) => gap(b, s.me) < 175 && (b.kind !== 'bro' || s.greeted));
  if (near.length === 0) return;
  s.hums++;
  for (const b of near) bow(s, b, true);
  if (s.hums === 5) emit(s, { type: 'stuck' });
}
/** 다섯 번째부터 허리를 못 펴는 하나(줄의 맨 끝) */
export const stuckId = (s: Mask) => (s.hums >= 5 ? ROW.length - 1 : -1);

function gate(s: Mask) {
  const { me } = s;
  if (s.gateOpen !== null || me.y < GATE.y || Math.abs(me.x - GATE.x) > 150) return;
  if (s.worn) {
    if (gap(me, GATE) > 112) return;
    s.gateOpen = s.t;
    emit(s, { type: 'open' });
    for (const b of s.bowers) if (b.kind === 'guard') bow(s, b, true);
    say(s, 'guard0', 'boss', 1100);
    say(s, 'guard1', 'boss', 1100);
    return;
  }
  if (gap(me, GATE) > 84) return;
  s.shoves++;
  s.roll = null;
  emit(s, { type: 'shove' });
  say(s, s.shoves % 2 ? 'guard0' : 'guard1', 'guard.who', 1200);
  if (s.shoves === 3) {
    s.fetch = s.t + 500;
    emit(s, { type: 'pup' });
  }
  to(s, 'shove');
}
/** 앞을 지나는 순서대로 차례차례 허리를 꺾는다 */
function bowing(s: Mask, before: Point) {
  const { me } = s;
  if (!s.worn) return;
  for (const b of s.bowers) {
    if (b.id === stuckId(s) || s.t - b.at < BOW.again) continue;
    const near =
      b.kind === 'row'
        ? Math.abs(b.y - me.y) < BOW.near && Math.abs(b.x - me.x) < 84
        : b.kind === 'idle'
          ? gap(b, me) < 118
          : b.kind === 'guard'
            ? s.gateOpen !== null && gap(b, me) < 70
            : s.greeted && gap(b, me) < 60;
    const passed = gap(before, me) > 0.1;
    if (near && passed) bow(s, b, false);
  }
}

// ── 어깨 인사 ─────────────────────────────────────────

function greeting(s: Mask, input: MaskInput, rng: Rng) {
  const g = s.greet!;
  // 막아선 앞으로 다가선다
  s.me.x += (HALL.x - s.me.x) * 0.12;
  s.me.y += (HALL.y - s.me.y) * 0.12;
  s.me.moving = false;
  if (input.use && g.phase === 'huh') s.humAt = s.t;
  for (const e of stepGreet(g, { bump: input.bump, hum: input.use }, rng, s.t)) {
    emit(s, { type: 'greet', e });
    if (e.type === 'excused') {
      emit(s, { type: 'hum' });
      say(s, 'sal', 'sal.cover', 1700);
    }
    if (e.type === 'next') s.bro = e.who;
    if (e.type === 'over') {
      s.greet = null;
      to(s, 'drink');
    }
    if (e.type === 'busted') {
      s.bro = g.who;
      say(s, g.who === 0 ? 'kku' : g.who === 1 ? 'sal' : 'deop', 'bust', 1000);
      to(s, 'caught');
    }
  }
}

// ── 두목의 방 ─────────────────────────────────────────

function room(s: Mask, moved: number, holding: boolean, rng: Rng, dt: number) {
  const { me } = s;
  if (s.lid) {
    // 던져진 뒤 다시 문을 지나면 쫓기던 데부터
    if (me.y < GATE.y - 14) restart(s, rng);
    return;
  }
  if (me.y > HUSH_Y + 30) {
    s.snore = null;
    return;
  }
  s.snore ??= openSnore(s.t);
  for (const b of s.bottles)
    if (s.t - b.at > 4000 && gap(b, me) < 17) {
      b.at = s.t;
      b.dir = b.x > me.x ? 1 : -1;
      s.snore.rollUntil = s.t + 900;
      emit(s, { type: 'bottle', x: b.x, y: b.y });
    }
  for (const e of stepSnore(s.snore, moved, holding, rng, s.t, dt)) {
    emit(s, { type: 'snore', e });
    if (e.type === 'wake') {
      say(s, 'chief', 'chief.who', 1100);
      s.snore = null;
      s.me.moving = false;
      to(s, 'caught');
      return;
    }
    if (e.type === 'lift') {
      s.lid = true;
      s.me.moving = false;
      emit(s, { type: 'hush' });
      to(s, 'wake');
      return;
    }
  }
}
function begin(s: Mask, rng: Rng) {
  s.snore = null;
  s.run = openRun(s.me, rng);
  s.run.me.dir = Math.PI / 2;
  emit(s, { type: 'start' });
  to(s, 'run');
}
export function restart(s: Mask, rng: Rng) {
  Object.assign(s.me, { x: CHIEF.x, y: CHIEF.y + 62, dir: Math.PI / 2, face: 1 });
  Object.assign(s.pup, { x: CHIEF.x + 24, y: CHIEF.y + 74 });
  s.roll = null;
  emit(s, { type: 'again' });
  begin(s, rng);
  say(s, 'chief', 'chief.lid2', 1200);
}
/** 1초 고요 → 에취 → "내 뚜껑." → "내 뚜껑!!" */
function wake(s: Mask, walk: FieldWalk, input: MaskInput, rng: Rng, dt: number, age: number) {
  if (s.step === 0 && age >= 1000) {
    s.step = 1;
    emit(s, { type: 'sneeze' });
  }
  if (s.step === 1 && age >= 1450) {
    s.step = 2;
    say(s, 'chief', 'chief.lid', 950);
  }
  if (s.step >= 2) {
    // 눈을 뜬 동안 벌써 뒷걸음칠 수 있다
    const len = Math.hypot(input.x, input.y);
    s.me.moving = len > 0.15;
    if (len > 0.15) {
      turn(s.me, Math.atan2(input.y, input.x));
      const v = (WALK.speed * dt) / 1000 / Math.max(1, len);
      Object.assign(s.me, walkOn(walk, s.me, input.x * v, input.y * v));
    }
  }
  if (age >= 2450) {
    begin(s, rng);
    say(s, 'chief', 'chief.lid2', 1300);
  }
}

// ── 달아나기 ─────────────────────────────────────────

function flee(s: Mask, walk: FieldWalk, input: MaskInput, rng: Rng, dt: number) {
  const r = s.run!;
  const before = { x: s.me.x, y: s.me.y };
  const out = stepRun(
    r,
    walk,
    { x: input.x, y: input.y, lid: input.lid, roll: input.roll },
    rng,
    dt,
  );
  Object.assign(s.me, { x: r.me.x, y: r.me.y, moving: r.me.moving, running: true });
  turn(s.me, r.me.dir);
  s.roll = r.roll;
  // 몸에 밴 절은 쫓는 중에도 나온다
  bowing(s, before);
  for (const e of out) {
    emit(s, { type: 'run', e });
    if (e.type === 'fell') to(s, 'caught');
    if (e.type === 'out') {
      Object.assign(s.me, { moving: false, face: 1 });
      s.roll = null;
      to(s, 'meet');
    }
  }
}
function launch(s: Mask) {
  s.from = { x: s.me.x, y: s.me.y };
  s.throws++;
  s.greet = null;
  s.roll = null;
  s.me.moving = false;
  emit(s, { type: 'throw' });
  to(s, 'air');
}

// ── 강아지 ─────────────────────────────────────────

function follow(s: Mask, walk: FieldWalk, dt: number) {
  const { pup, me } = s;
  if (s.fetch !== null && s.t >= s.fetch) {
    // 옷을 물고 뛰어온다
    pup.moving = true;
    const holding = gap(pup, s.clothes) < 14 || s.said.has('carry');
    const goal = holding ? { x: me.x + 26, y: me.y + 10 } : s.clothes;
    if (holding) s.said.add('carry');
    const d = Math.max(1, gap(pup, goal));
    const v = Math.min(d, (330 * dt) / 1000);
    pup.face = goal.x > pup.x ? 1 : -1;
    pup.x += ((goal.x - pup.x) / d) * v;
    pup.y += ((goal.y - pup.y) / d) * v;
    if (holding) s.clothes = { x: pup.x, y: pup.y };
    if (holding && d < 6) s.fetch = null;
    return;
  }
  if (s.mode === 'air' || s.mode === 'sit') return;
  const back = { x: me.x - me.face * 24, y: me.y + 8 };
  const d = gap(pup, back);
  pup.moving = d > 9;
  if (d > 9) {
    const v = Math.min(d, (Math.max(120, d * 4.5) * dt) / 1000);
    if (Math.abs(back.x - pup.x) > 2) pup.face = back.x > pup.x ? 1 : -1;
    const at = walkOn(walk, pup, ((back.x - pup.x) / d) * v, ((back.y - pup.y) / d) * v);
    // 벽 너머로 떨어지면 곧장 따라붙는다
    Object.assign(pup, d > 130 ? { x: me.x, y: me.y + 6 } : { x: at.x, y: at.y });
  }
}
