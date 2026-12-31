/**
 * 보스 싸움에서 넋의 짓이 듣는 자리(M9-104 §4). 짓의 규칙은 `souls.ts` 그대로이고
 * 여기서는 싸움터의 나와 적 하나를 그 세계로 바꿔 줄 뿐이다. 넋이 없는 싸움에서는 부르지 않는다.
 */
import {
  flow,
  gap,
  HANDS,
  isFree,
  onStream,
  paceOf,
  pour,
  rideOn,
  SCALE,
  startDeed,
  TONGUE,
  TUSK,
  stepDeed,
  wayOf,
  type Deed,
  type HandId,
  type Point,
  type SoulEvent,
  type SoulId,
  type SoulWorld,
  type Stream,
} from './souls';

export interface SoulKit {
  id: SoulId;
  hand: HandId;
  /** 버릇·갈래·두드린 모양이 바꾼 닿는 거리와 모으는 시간의 배율(M9-105). 없으면 1 */
  far?: number;
  quick?: number;
}
export interface DuelSoul extends SoulKit {
  deed: Deed | null;
  streams: Stream[];
  bends: number;
  ride: { s: Stream; hit: Set<number> } | null;
  /** 엄니가 끝나고도 이때까지는 부딪힌 것으로 친다 */
  brave: number;
  /** 뒤집혀 두 배로 아픈 때까지 */
  flipUntil: number;
  slipReady: number;
  clashes: number;
  /** 한 번 뗀 짓에 무기의 힘은 한 번만 따라 나온다 / 여의주도 한 번만 깎인다 */
  rung: boolean;
  knocked: boolean;
}
/** 싸움에서만 나는 일이 하나 있다: 같은 짓끼리 쾅 */
export type DuelSoulEvent = SoulEvent | { type: 'clash'; at: Point; dir: number };

/** 손으로 정한 목표 숫자들 */
export const CLASH = { ms: 2500, back: 30, late: 150, near: 24, mul: 1, open: 2 } as const;
const SLIP = { ms: 900, rest: 5000 } as const;
const FOE = 1;

export const startSoul = (kit: SoulKit): DuelSoul => ({
  ...kit,
  deed: null,
  streams: [],
  bends: 1,
  ride: null,
  brave: -1e9,
  flipUntil: -1e9,
  slipReady: 0,
  clashes: 0,
  rung: false,
  knocked: false,
});

/** 싸움이 빌려주는 것 */
export interface SoulHands {
  t: number;
  me: Point & { safeUntil: number; dashReadyAt: number; dir: number };
  myR: number;
  foe: Point;
  foeR: number;
  /** 겨누지 않았을 때 보는 것: 적, 또는 더 가까운 가짜·등불·여의주 */
  mark: Point;
  /** 뛰어올랐거나 숨어서 닿지 않는다 */
  away: boolean;
  charging: boolean;
  open(x: number, y: number, r: number): boolean;
  wound(mul: number): void;
  stun(ms: number): void;
  /** 넋의 짓이 처음 맞은 자리에서 무기의 힘(메아리·불길·갈래)이 이어 나온다 */
  ring(): void;
  tell(e: DuelSoulEvent): void;
}
export interface SoulInput {
  tap: boolean;
  dash: boolean;
  mx: number;
  my: number;
  aim: number | null;
}
export const soulChargeMs = (s: SoulKit): number => HANDS[s.hand].chargeMs * (s.quick ?? 1);
export const soulPace = (s: DuelSoul): number => paceOf(s.deed);

function worldOf(s: DuelSoul, h: SoulHands): SoulWorld {
  const { me, foe } = h;
  return {
    me: Object.defineProperties({ r: h.myR } as Point & { r: number }, {
      x: { get: () => me.x, set: (v: number) => void (me.x = v) },
      y: { get: () => me.y, set: (v: number) => void (me.y = v) },
    }),
    bodies: () =>
      h.away ? [] : [{ id: FOE, x: foe.x, y: foe.y, r: h.foeR, big: true, still: false }],
    open: h.open,
    hurt: (_id, mul) => {
      h.wound(mul);
      ring(s, h);
    },
    grip: () => {},
    move: () => {},
    fling: () => {},
    stagger: (_id, kind) => {
      if (kind !== 'slip') return;
      // 달려오다 밟으면 벌렁 미끄러진다. 그냥 밟으면 잠깐 휘청일 뿐이고 잇달아서는 안 듣는다
      if (h.charging) h.stun(SCALE.slip);
      else if (h.t >= s.slipReady) h.stun(SLIP.ms);
      else return;
      s.slipReady = h.t + SLIP.rest;
      ring(s, h);
    },
    tell: h.tell,
  };
}

function ring(s: DuelSoul, h: SoulHands): void {
  if (s.rung) return;
  s.rung = true;
  h.ring();
}

/** 넋의 짓이 지금 쓸고 있는 자리인가. 크기 size인 것이 (x, y)에 있을 때. 쓸고 있지 않으면 null */
export function sweepOf(s: DuelSoul, me: Point, myR: number): ((size: number) => Reach) | null {
  const d = s.deed;
  const near = (path: readonly Point[], half: number) => (size: number) => (x: number, y: number) =>
    path.some((p) => gap(p, { x, y }) <= half + size);
  if (s.ride) return near([me], myR + 14);
  if (!d) return null;
  if (d.soul === 'scale')
    return d.stage === 'go' ? near(s.streams.at(-1)!.path, SCALE.width / 2) : null;
  if (d.stage === 'slash') return near([me], TUSK.slashR);
  if (d.stage !== 'go') return null;
  if (!d.line) return near([me], myR + TUSK.half * HANDS[d.hand].size);
  const { tip } = d.line;
  return near([me, { x: (me.x + tip.x) / 2, y: (me.y + tip.y) / 2 }, tip], TONGUE.half * 2);
}
type Reach = (x: number, y: number) => boolean;

/** 모은 것을 뗐다 */
export function letGo(s: DuelSoul, h: SoulHands, input: SoulInput): void {
  const w = worldOf(s, h);
  const at = Math.atan2(h.mark.y - h.me.y, h.mark.x - h.me.x);
  const still = Math.hypot(input.mx, input.my) <= 0.3;
  const dir = wayOf(w, { x: input.mx, y: input.my }, input.aim ?? (still ? at : null), h.me.dir);
  h.me.dir = dir;
  s.deed = startDeed(w, s.id, s.hand, dir, h.t, s.far);
  s.rung = s.knocked = false;
  if (s.id !== 'scale') return;
  s.bends = -s.bends;
  s.streams.push(pour(w, s.hand, dir, s.bends, h.t, s.far));
  if (s.streams.length > SCALE.streams) s.streams.shift();
}

/** 한 걸음. 'busy'면 내 움직임·구르기·치기를 건너뛰고, 'tapped'면 누름만 여기서 썼다 */
export function stepSoul(
  s: DuelSoul,
  h: SoulHands,
  input: SoulInput,
  dt: number,
): 'busy' | 'tapped' | 'free' {
  const { me } = h;
  const w = worldOf(s, h);
  s.streams = flow(w, s.streams, h.t, dt);
  const ramming = s.deed?.soul === 'tusk' && s.deed.stage === 'go';
  if (ramming) s.brave = h.t + CLASH.late;
  // 둘 다 들이받는 중에 닿으면 쾅. 멧돼지가 뒤집힌다
  if (h.t <= s.brave && h.charging && !h.away && gap(me, h.foe) < h.myR + h.foeR + CLASH.near) {
    const dir = Math.atan2(h.foe.y - me.y, h.foe.x - me.x);
    s.deed = null;
    s.brave = -1e9;
    s.clashes++;
    s.flipUntil = h.t + CLASH.ms;
    me.safeUntil = Math.max(me.safeUntil, h.t + 500);
    for (let i = 0; i < CLASH.back; i += 3) {
      const [x, y] = [me.x - Math.cos(dir) * 3, me.y - Math.sin(dir) * 3];
      if (!h.open(x, y, h.myR)) break;
      [me.x, me.y] = [x, y];
    }
    h.stun(CLASH.ms);
    h.tell({ type: 'clash', at: { x: (me.x + h.foe.x) / 2, y: (me.y + h.foe.y) / 2 }, dir });
    h.wound(CLASH.mul);
    return 'busy';
  }
  if (h.t <= s.brave) me.safeUntil = Math.max(me.safeUntil, s.brave);
  if (s.ride) {
    me.safeUntil = Math.max(me.safeUntil, h.t + 1);
    if (h.t < s.ride.s.until && rideOn(w, s.ride.s, s.ride.hit, dt)) return 'busy';
    s.ride = null;
    me.dashReadyAt = Math.max(me.dashReadyAt, h.t + 250);
  }
  const d = s.deed;
  let used = false;
  if (d) {
    used = stepDeed(w, d, input, h.t, dt);
    if (d.safe) me.safeUntil = Math.max(me.safeUntil, h.t + 1);
    if (d.stage === 'done') s.deed = null;
    if (!isFree(d)) return 'busy';
  }
  if (input.dash) {
    const on = s.streams.find((q) => {
      const i = onStream(q, me);
      return i !== null && i < q.path.length - 6;
    });
    if (on) {
      s.ride = { s: on, hit: new Set() };
      s.knocked = false;
      h.tell({ type: 'ride', at: { x: me.x, y: me.y }, dir: me.dir });
      return 'busy';
    }
  }
  return used ? 'tapped' : 'free';
}
