/**
 * 우기는 잔치(M9-110 §2.4): 솔깃을 겪는 고갯길과, 수레를 쫓는 내리막.
 * 내리막은 화면 위쪽이 앞이다(앞으로 갈수록 at이 커진다)
 */
import type { Rng } from '../../core/rng';
import { bend, bent, has, type Bend, type Live } from './bend';

export const CLIMB = {
  /** 이만큼 끌면 솔깃이 온다 */
  alone: 210,
  top: 1000,
  slow: 46,
  pushed: 130,
  rocks: 3,
} as const;
export type ClimbPhase = 'pull' | 'pushed' | 'ask' | 'rock' | 'creak' | 'gone' | 'done';
export interface Climb {
  phase: ClimbPhase;
  /** 지금 대목이 시작되고 흐른 시간 */
  since: number;
  x: number;
  rocked: number;
  moving: boolean;
  events: ('come' | 'top' | 'baby' | 'rock' | 'creak' | 'throw' | 'done')[];
}
export const openClimb = (): Climb => ({
  phase: 'pull',
  since: 0,
  x: 0,
  rocked: 0,
  moving: false,
  events: [],
});
const enter = (c: Climb, phase: ClimbPhase) => {
  c.phase = phase;
  c.since = 0;
};
/** go: 앞(오른쪽)으로 끄는 세기 0~1, use: 둥개둥개 */
export function stepClimb(c: Climb, input: { go: number; use: boolean }, dt: number): void {
  c.since += dt;
  c.moving = false;
  if (c.phase === 'pull' || c.phase === 'pushed') {
    const v = c.phase === 'pull' ? CLIMB.slow : CLIMB.pushed;
    c.x += (Math.max(0, Math.min(1, input.go)) * v * dt) / 1000;
    c.moving = input.go > 0.1;
    if (c.phase === 'pull' && c.x >= CLIMB.alone) {
      enter(c, 'pushed');
      c.events.push('come');
    } else if (c.phase === 'pushed' && c.x >= CLIMB.top) {
      enter(c, 'ask');
      c.events.push('top');
    }
    return;
  }
  if (c.phase === 'ask' && c.since > 2600) {
    enter(c, 'rock');
    c.events.push('baby');
  } else if (c.phase === 'rock') {
    if (input.use && c.since > 250) {
      c.rocked++;
      c.since = 0;
      c.events.push('rock');
    }
    if (c.rocked >= CLIMB.rocks && c.since > 500) {
      enter(c, 'creak');
      c.events.push('creak');
    }
  } else if (c.phase === 'creak' && c.since > 1900) {
    enter(c, 'gone');
    c.events.push('throw');
  } else if (c.phase === 'gone' && c.since > 3600) {
    enter(c, 'done');
    c.events.push('done');
  }
}

export const ROAD = 100;
export const RUN = {
  me: 210,
  more: 12,
  less: 70,
  side: 190,
  her: 191,
  lead: 300,
  again: 300,
  need: 5,
  limit: 110000,
  arm: 600,
  every: 4000,
  slip: 800,
  touch: 26,
} as const;
/** 길이 굽은 만큼 */
export const curve = (at: number): number => Math.sin(at / 330) * 46 + Math.sin(at / 140) * 12;

export type ItemKind = 'fish' | 'radish' | 'jar';
export interface Item {
  id: number;
  kind: ItemKind;
  /** 길 가운데에서 옆으로, 앞으로 */
  x: number;
  at: number;
  vx: number;
  born: number;
  /** 땅에 닿는 때 */
  lands: number;
  spent: boolean;
}
export interface Runner {
  x: number;
  at: number;
  slipUntil: number;
  safeUntil: number;
}
export type RunEvent =
  | { type: 'arm' }
  | { type: 'throw'; kind: ItemKind }
  | { type: 'slip'; x: number; at: number }
  | { type: 'grab'; x: number; at: number; kind: ItemKind }
  | { type: 'bundle'; n: number; x: number; at: number }
  | { type: 'hay' }
  | { type: 'end'; won: boolean };
export interface Chase {
  t: number;
  me: Runner;
  her: { x: number; at: number; vx: number; stopUntil: number };
  items: Item[];
  bends: Live[];
  back: number;
  nextThrow: number;
  /** 팔을 들었다: 이때 던진다 */
  arm: number | null;
  kind: ItemKind;
  /** 길가에서 굴러 나오는 짚단이 닿는 때 */
  hay: number | null;
  ids: number;
  end: 'won' | 'lost' | null;
  events: RunEvent[];
}
export const openChase = (): Chase => ({
  t: 0,
  me: { x: 0, at: 0, slipUntil: 0, safeUntil: 0 },
  her: { x: 0, at: RUN.lead, vx: 40, stopUntil: 0 },
  items: [],
  bends: [],
  back: 0,
  nextThrow: 2200,
  arm: null,
  kind: 'fish',
  hay: null,
  ids: 0,
  end: null,
  events: [],
});
export function applyRun(c: Chase, bends: readonly Bend[]): void {
  for (const b of bends) {
    if (b.kind === 'freeze') c.her.stopUntil = c.t + (b.ms ?? 1200);
    c.bends.push(bend(b, c.t));
  }
}
/** 내 편이 된 구경꾼이 솔깃 앞에 짚단을 굴린다 */
export const rollHay = (c: Chase): void => {
  c.hay = c.t + 700;
};

function toss(c: Chase, rng: Rng) {
  const many = has(c.bends, 'cart', 'many', c.t);
  const kind = many ? 'fish' : c.kind;
  const n = many ? 3 : 1;
  const aim = c.me.x + rng.int(-26, 26);
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? aim : (i - 1) * 62 + rng.int(-8, 8);
    c.items.push({
      id: c.ids++,
      kind,
      x: Math.max(-ROAD + 14, Math.min(ROAD - 14, x)),
      at: c.her.at - 70 - i * 26,
      vx: kind === 'radish' ? (x > 0 ? -46 : 46) : 0,
      born: c.t,
      lands: c.t + 420,
      spent: false,
    });
  }
  c.events.push({ type: 'throw', kind });
}

export interface RunInput {
  x: number;
  y: number;
  use: boolean;
}
export function stepChase(c: Chase, input: RunInput, rng: Rng, dt: number): void {
  if (c.end) return;
  const s = dt / 1000;
  c.t += dt;
  c.bends = c.bends.filter((b) => c.t < b.until);
  const { me, her } = c;
  const body = bent(c.bends, 'me', c.t);
  const cart = bent(c.bends, 'cart', c.t);
  const slipping = c.t < me.slipUntil;
  const more = input.y < 0 ? -input.y * RUN.more : -input.y * RUN.less;
  const v = (RUN.me + more) * (slipping ? 0.35 : body.pace);
  me.at += v * s;
  const side = input.x * RUN.side * (slipping ? 0.2 : body.slip ? 0.6 : 1);
  me.x = Math.max(-ROAD + 10, Math.min(ROAD - 10, me.x + side * s));

  if (c.hay !== null && c.t >= c.hay) {
    her.stopUntil = Math.max(her.stopUntil, c.t + 600);
    c.hay = null;
    c.events.push({ type: 'hay' });
  }
  if (c.t >= her.stopUntil) her.at += RUN.her * cart.pace * s;
  her.x += her.vx * s;
  if (Math.abs(her.x) > ROAD - 34) her.vx = -Math.sign(her.x) * Math.abs(her.vx);

  if (c.arm === null && c.t >= c.nextThrow && c.t >= her.stopUntil) {
    c.arm = c.t + RUN.arm;
    c.kind = rng.pick(['fish', 'radish', 'jar'] as const)!;
    c.events.push({ type: 'arm' });
  }
  if (c.arm !== null && c.t >= c.arm) {
    c.arm = null;
    c.nextThrow = c.t + RUN.every - RUN.arm;
    toss(c, rng);
  }
  for (const p of c.items) {
    if (c.t < p.lands || p.spent) continue;
    p.x += p.vx * s;
    if (p.vx) p.at += 60 * s;
    if (Math.abs(p.x) > ROAD - 10) p.vx = -p.vx;
    const [dx, dy] = [Math.abs(p.x - me.x), p.at - me.at];
    if (input.use && dx < 40 && dy > -14 && dy < 74) {
      p.spent = true;
      c.events.push({ type: 'grab', x: p.x, at: p.at, kind: p.kind });
    } else if (dx < (p.kind === 'jar' ? 25 : 19) && Math.abs(dy) < 15 && c.t > me.safeUntil) {
      p.spent = true;
      me.slipUntil = c.t + RUN.slip;
      me.safeUntil = c.t + RUN.slip + 900;
      c.events.push({ type: 'slip', x: p.x, at: p.at });
    }
  }
  c.items = c.items.filter((p) => !p.spent && p.at > me.at - 260);

  if (her.at - me.at < RUN.touch) {
    c.back++;
    c.events.push({ type: 'bundle', n: c.back, x: her.x, at: her.at });
    her.at = me.at + RUN.again;
    her.stopUntil = 0;
    c.nextThrow = Math.max(c.nextThrow, c.t + 1200);
    if (c.back >= RUN.need) c.end = 'won';
  }
  if (!c.end && c.t >= RUN.limit) c.end = 'lost';
  if (c.end) c.events.push({ type: 'end', won: c.end === 'won' });
}
