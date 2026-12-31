/**
 * 보스 싸움에서 바뀐 몸이 듣는 자리(M9-107). 몸의 규칙은 `body.ts` 그대로이고 여기서는 싸움터의 나와
 * 적 하나를 그 세계로 바꿔 줄 뿐이다. 여느 몸이면 부르지 않는다. 숫자는 손으로 정한 목표다.
 */
import {
  BOOM,
  gaitOf,
  ICE,
  onHurt,
  onIce,
  ROLL,
  DOUGH,
  PUFF,
  startMove,
  stepMove,
  stepTrails,
  third,
  TOOT,
  type BodyEvent,
  type BodyId,
  type BodyMove,
  type BodyWorld,
  type Trail,
} from './body';
import { gap, type Point } from './souls';

export interface DuelBody {
  id: BodyId;
  move: BodyMove | null;
  trails: Trail[];
  /** 가볍게 휘두른 수. 셋째마다 불을 뿜는다 */
  lights: number;
  iceAt: Point;
  /** 구르는 동안만 안 맞는다. 구르기 전부터 안 맞던 때 */
  wasSafe: number;
  /** 이때부터 또 미끄러지거나 들러붙는다. 잇달아 못 움직이게 되지는 않는다 */
  slipReady: number;
  stickReady: number;
}
export type DuelBodyEvent =
  | BodyEvent
  | { type: 'stick' | 'stretch'; at: Point; dir: number }
  | { type: 'slip'; at: Point; dir: number };

const SLIP = { ms: 900, rest: 5000 } as const;
const SHOO = { ms: 600, rest: 5000 } as const;
const STICK = { ms: 700, rest: 5000, near: 46 } as const;
const FOE = 1;

export const startBody = (id: BodyId, at: Point): DuelBody => ({
  id,
  move: null,
  trails: [],
  lights: 0,
  iceAt: { x: at.x, y: at.y },
  wasSafe: 0,
  slipReady: 0,
  stickReady: 0,
});

/** 싸움이 빌려주는 것 */
export interface BodyHands {
  t: number;
  me: Point & { safeUntil: number; rollSafeUntil: number; dir: number };
  myR: number;
  foe: Point;
  foeR: number;
  /** 뛰어올랐거나 숨어서 닿지 않는다 */
  away: boolean;
  room: { left: number; right: number; top: number; bottom: number };
  /** 이미 타고 있는 불(방귀 구름이 터지는 데) */
  flames: readonly (Point & { r: number })[];
  wound(mul: number): void;
  stun(ms: number): void;
  burn(ms: number): void;
  tell(e: DuelBodyEvent): void;
}

function worldOf(b: DuelBody, h: BodyHands): BodyWorld {
  const { me, foe, room } = h;
  const slow = (ms: number, rest: number) => {
    if (h.t < b.slipReady) return;
    b.slipReady = h.t + rest;
    h.stun(ms);
    h.tell({ type: 'slip', at: { x: foe.x, y: foe.y }, dir: 0 });
  };
  return {
    me: Object.defineProperties({ r: h.myR } as BodyWorld['me'], {
      x: { get: () => me.x, set: (v: number) => void (me.x = v) },
      y: { get: () => me.y, set: (v: number) => void (me.y = v) },
    }),
    bodies: () =>
      h.away ? [] : [{ id: FOE, x: foe.x, y: foe.y, r: h.foeR, big: true, still: false }],
    block: (x, y, r) =>
      x < room.left + r
        ? 0
        : x > room.right - r
          ? Math.PI
          : y < room.top + r
            ? Math.PI / 2
            : y > room.bottom - r
              ? -Math.PI / 2
              : null,
    hurt: (_id, mul) => h.wound(mul),
    grip: () => {},
    move: () => {},
    fling: () => {},
    stagger: () => slow(SLIP.ms, SLIP.rest),
    shoo: () => slow(SHOO.ms, SHOO.rest),
    burn: (_id, ms) => h.burn(ms),
    stuck: [],
    trails: b.trails,
    tell: h.tell,
  };
}

/** 구르기 시작 */
export function rollBody(b: DuelBody, h: BodyHands, dir: number): void {
  b.wasSafe = h.me.safeUntil;
  b.move = startMove(worldOf(b, h), b.id, dir, h.t);
  const ms =
    b.id === 'dough'
      ? DOUGH.ms
      : b.id === 'puff'
        ? PUFF.ms
        : b.id === 'ice'
          ? ICE.ms
          : b.id === 'toot'
            ? TOOT.ms
            : ROLL.ms;
  h.me.rollSafeUntil = Math.max(h.me.rollSafeUntil, h.t + ms);
  h.me.safeUntil = Math.max(h.me.safeUntil, h.me.rollSafeUntil);
}

/** 구르는 한 걸음. 멎었으면 true */
export function stepRoll(
  b: DuelBody,
  h: BodyHands,
  input: { mx: number; my: number; tap: boolean },
  dt: number,
): boolean {
  const m = b.move!;
  stepMove(worldOf(b, h), m, input, h.t, dt);
  freeze(b, h);
  if (!m.done) {
    // 불 붙은 구름에 떠밀리면 더 오래 난다. 나는 동안은 안 맞는다
    h.me.safeUntil = Math.max(h.me.safeUntil, h.t + 40);
    return false;
  }
  b.move = null;
  // 일찍 내려앉았으면 거기까지만 안 맞는다
  h.me.safeUntil = Math.max(b.wasSafe, Math.min(h.me.safeUntil, h.t + 120));
  return true;
}

/** 걸을 때마다: 발밑이 얼고, 바닥에 남은 것이 듣는다 */
export function stepGround(b: DuelBody, h: BodyHands): void {
  freeze(b, h);
  if (b.trails.length === 0) return;
  for (const at of stepTrails(worldOf(b, h), h.flames, h.t))
    if (b.move?.body === 'toot' && gap(at, h.me) < BOOM.r + 60) b.move.far += BOOM.far;
}
function freeze(b: DuelBody, h: BodyHands): void {
  const { me } = h;
  if (b.id !== 'ice' || (gap(me, b.iceAt) < 10 && onIce(b.trails, me))) return;
  b.iceAt = { x: me.x, y: me.y };
  b.trails.push({ ...b.iceAt, r: ICE.width / 2 + 3, kind: 'ice', at: h.t, until: h.t + ICE.stay });
}

export const paceIn = (b: DuelBody, me: Point): number =>
  gaitOf(b.id).pace * (b.id === 'ice' && onIce(b.trails, me) ? ICE.pace : 1);

/** 가볍게 한 번 휘둘렀다 */
export function lightOf(b: DuelBody, h: BodyHands, dir: number): void {
  b.lights++;
  if (b.lights % 3 === 0) third(worldOf(b, h), b.id, dir);
}

/** 맞았다. 밀리면 true. 꿀이면 가까이서 때린 보스가 잠깐 들러붙는다 */
export function hitBody(b: DuelBody, h: BodyHands, from: Point): boolean {
  const how = onHurt(worldOf(b, h), b.id, FOE);
  const at = { x: h.me.x, y: h.me.y };
  const dir = Math.atan2(from.y - at.y, from.x - at.x);
  if (how === 'none') h.tell({ type: 'stretch', at, dir });
  if (how !== 'stick') return how === 'push';
  if (h.t < b.stickReady || h.away || gap(at, h.foe) > h.myR + h.foeR + STICK.near) return true;
  b.stickReady = h.t + STICK.rest;
  h.stun(STICK.ms);
  h.tell({ type: 'stick', at, dir });
  return false;
}
