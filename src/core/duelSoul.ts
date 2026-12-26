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
});

/** 싸움이 빌려주는 것 */
export interface SoulHands {
  t: number;
  me: Point & { safeUntil: number; dashReadyAt: number; dir: number };
  myR: number;
  foe: Point;
  foeR: number;
  /** 뛰어올랐거나 숨어서 닿지 않는다 */
  away: boolean;
  charging: boolean;
  open(x: number, y: number, r: number): boolean;
  wound(mul: number): void;
  stun(ms: number): void;
  tell(e: DuelSoulEvent): void;
}
export interface SoulInput {
  tap: boolean;
  dash: boolean;
  mx: number;
  my: number;
  aim: number | null;
}
export const soulChargeMs = (s: SoulKit): number => HANDS[s.hand].chargeMs;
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
    hurt: (_id, mul) => h.wound(mul),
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
    },
    tell: h.tell,
  };
}

/** 모은 것을 뗐다 */
export function letGo(s: DuelSoul, h: SoulHands, input: SoulInput): void {
  const w = worldOf(s, h);
  const dir = wayOf(w, { x: input.mx, y: input.my }, input.aim, h.me.dir);
  h.me.dir = dir;
  s.deed = startDeed(w, s.id, s.hand, dir, h.t);
  if (s.id !== 'scale') return;
  s.bends = -s.bends;
  s.streams.push(pour(w, s.hand, dir, s.bends, h.t));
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
      h.tell({ type: 'ride', at: { x: me.x, y: me.y }, dir: me.dir });
      return 'busy';
    }
  }
  return used ? 'tapped' : 'free';
}
