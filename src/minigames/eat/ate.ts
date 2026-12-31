/** 굴의 무리 싸움에서 바뀐 몸이 듣는 자리(M9-107). 몸의 규칙은 core/body.ts, 여기서는 졸개들을 그 세계로 바꿔 준다 */
import {
  BOOM,
  gaitOf,
  ICE,
  onHurt,
  onIce,
  startMove,
  stepMove,
  stepTrails,
  third,
  type BodyId,
  type BodyMove,
  type BodyWorld,
  type Trail,
} from '../../core/body';
import type { SoulBody } from '../../core/souls';
import type { Point } from '../../world/walk';
import { fling, gap, KINDS, ROOM, smite, toward, type Horde, type Mob } from '../horde/horde';

export interface Ate {
  id: BodyId;
  move: BodyMove | null;
  trails: Trail[];
  /** 꿀에 붙은 것들 */
  stuck: number[];
  lights: number;
  iceAt: Point;
  /** 이때까지는 또 안 자빠진다 */
  slipped: Map<number, number>;
}
export const ate = (id: BodyId): Ate => ({
  id,
  move: null,
  trails: [],
  stuck: [],
  lights: 0,
  iceAt: { x: -99, y: 0 },
  slipped: new Map(),
});
/** 붙은 놈은 이만큼 지나면 제풀에 떨어진다 */
const STUCK_MS = 9000;

const loose = (h: Horde, m: Mob) =>
  m.mode !== 'flat' && m.mode !== 'fly' && m.mode !== 'tied' && m.aloft <= h.t;
const isBig = (m: Mob) => m.kind === 'boss' || m.kind === 'tote' || m.rooted;

function worldOf(h: Horde): BodyWorld {
  const s = h.ate!;
  const mob = (id: number) => h.mobs.find((m) => m.id === id);
  const idle = (m: Mob, ms: number): boolean => {
    if (isBig(m) || !loose(h, m) || m.mode === 'down' || (s.slipped.get(m.id) ?? 0) > h.t)
      return false;
    s.slipped.set(m.id, h.t + ms + 900);
    h.turns.delete(m.id);
    return true;
  };
  return {
    me: Object.defineProperties({ r: 13 } as BodyWorld['me'], {
      x: { get: () => h.me.x, set: (v: number) => void (h.me.x = v) },
      y: { get: () => h.me.y, set: (v: number) => void (h.me.y = v) },
    }),
    stuck: s.stuck,
    trails: s.trails,
    bodies: () =>
      h.mobs
        .filter((m) => loose(h, m) && !s.stuck.includes(m.id))
        .map((m): SoulBody => ({
          id: m.id,
          x: m.x,
          y: m.y,
          r: KINDS[m.kind].r,
          big: isBig(m),
          still: false,
        })),
    block: (x, y, r) =>
      x < ROOM.wall + r
        ? 0
        : x > ROOM.w - ROOM.wall - r
          ? Math.PI
          : y < ROOM.wall + r
            ? Math.PI / 2
            : y > ROOM.h - ROOM.wall - r
              ? -Math.PI / 2
              : null,
    hurt: (id, mul) => void smite(h, [id], mul, null, { by: 'me', from: h.me }),
    grip: (id) => {
      const m = mob(id);
      if (!m) return;
      h.turns.delete(id);
      Object.assign(m, { mode: 'held', until: h.t + STUCK_MS, kx: 0, ky: 0, ball: null });
    },
    move: (id, x, y) => {
      const m = mob(id);
      if (m) [m.x, m.y] = [x, y];
    },
    fling: (id, dir, speed) => {
      const m = mob(id);
      if (m && m.mode !== 'flat' && !isBig(m)) fling(h, m, dir, speed);
    },
    stagger: (id, _kind, ms) => {
      const m = mob(id);
      if (m && idle(m, ms)) Object.assign(m, { mode: 'held', until: h.t + ms });
    },
    burn: (id, ms) => {
      const m = mob(id);
      if (m) Object.assign(m, { fire: h.t + ms, fireTick: h.t + 500 });
    },
    shoo: (id, from) => {
      const m = mob(id);
      if (!m || !idle(m, 700)) return;
      const a = toward(from, m);
      Object.assign(m, {
        mode: 'stun',
        until: h.t + 700,
        kx: Math.cos(a) * 90,
        ky: Math.sin(a) * 90,
      });
    },
    tell: (e) => h.events.push({ type: 'body', e }),
  };
}

export function rollAte(h: Horde, dir: number): void {
  h.ate!.move = startMove(worldOf(h), h.ate!.id, dir, h.t);
}
/** 구르는 한 걸음. 멎었으면 true */
export function stepAte(
  h: Horde,
  input: { x: number; y: number; dash: boolean },
  dt: number,
): boolean {
  const s = h.ate!;
  const m = s.move!;
  stepMove(worldOf(h), m, { mx: input.x, my: input.y, tap: input.dash }, h.t, dt);
  h.me.dir = m.dir;
  if (!m.done) return false;
  s.move = null;
  return true;
}
/** 지나가는 것을 제가 다루는 몸: 여느 구르기의 밀치기가 안 듣는다 */
export const ownRoll = (s: Ate): boolean => s.id === 'dough' || s.id === 'puff' || s.id === 'ice';

export const atePace = (h: Horde): number =>
  gaitOf(h.ate!.id).pace * (h.ate!.id === 'ice' && onIce(h.ate!.trails, h.me) ? ICE.pace : 1);

/** 가볍게 셋째마다 */
export function ateLight(h: Horde, dir: number): void {
  const s = h.ate!;
  s.lights++;
  if (s.lights % 3 === 0) third(worldOf(h), s.id, dir);
}

/** 졸개들이 다 움직인 뒤: 문 놈이 붙고, 발밑이 얼고, 바닥에 남은 것이 듣는다 */
export function afterAte(h: Horde): void {
  const s = h.ate!;
  const { me } = h;
  const w = worldOf(h);
  if (s.id === 'honey') {
    for (const e of h.events) {
      if (e.type !== 'hurt') continue;
      const by = h.mobs.find((m) => m.id === e.by);
      if (!by || isBig(by) || by.kind === 'spit' || gap(by, me) > 60 || !loose(h, by)) continue;
      if (onHurt(w, s.id, by.id) === 'stick' && s.stuck.includes(by.id))
        h.events.push({ type: 'body', e: { type: 'stick', at: { x: me.x, y: me.y }, dir: 0 } });
    }
    for (let i = s.stuck.length - 1; i >= 0; i--)
      if (h.mobs.find((m) => m.id === s.stuck[i])?.mode !== 'held') s.stuck.splice(i, 1);
    for (const [i, id] of s.stuck.entries()) {
      const a = -Math.PI / 2 + (i - 1) * 1.9;
      w.move(id, me.x + Math.cos(a) * 15, me.y - 4 + Math.sin(a) * 13);
    }
  }
  if (s.id === 'ice' && (gap(me, s.iceAt) >= 10 || !onIce(s.trails, me))) {
    s.iceAt = { x: me.x, y: me.y };
    s.trails.push({
      ...s.iceAt,
      r: ICE.width / 2 + 3,
      kind: 'ice',
      at: h.t,
      until: h.t + ICE.stay,
    });
  }
  if (s.trails.length === 0) return;
  const flames = [
    ...h.pools.map((p) => ({ x: p.x, y: p.y, r: p.r })),
    ...h.mobs
      .filter((m) => m.fire > h.t && m.mode !== 'flat')
      .map((m) => ({ x: m.x, y: m.y, r: 14 })),
  ];
  for (const at of stepTrails(w, flames, h.t))
    if (s.move?.body === 'toot' && gap(at, me) < BOOM.r + 60) s.move.far += BOOM.far;
}
