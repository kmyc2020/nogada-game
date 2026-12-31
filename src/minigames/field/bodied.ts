/**
 * 바뀐 몸으로 숲을 걷기(M9-107): 얼음은 물 위를, 꿀은 비탈과 바위와 나무를 걷고, 뻥튀기는 떠서 무엇이든,
 * 방귀는 물을 날아 넘는다. 구르다 적에게 닿으면 먼저 친 것이 된다.
 * 몸의 규칙은 core/body.ts, 그림과 소리는 eat/bodyShow.ts. 여기서는 숲의 땅과 적을 그 세계로 바꿔 준다.
 */
import {
  BOOM,
  gaitOf,
  ICE,
  onIce,
  settle,
  startMove,
  stepMove,
  stepTrails,
  type BodyId,
  type BodyMove,
  type BodyWorld,
  type Gait,
  type Trail,
} from '../../core/body';
import type { SoulBody } from '../../core/souls';
import { canStand, groundAt, type Point } from '../../world/walk';
import { bodyHints } from '../../ui/bodyText';
import { textAt } from '../duel/draw';
import { drawBodied, drawFumes, drawTrails, showBody } from '../eat/bodyShow';
import { createFx } from '../horde/fx';
import { rideWalk, type FieldMap, type FieldWalk } from './map';

type Ctx = CanvasRenderingContext2D;
type Prop = FieldMap['props'][number];

/** 이번에 켠 뒤로 이미 알려 준 몸 */
const told = new Set<BodyId>();
const HINT_MS = 7000;

/** 몸이 막히는 데를 보는 반지름 */
const DIRS = 16;
/** 걷는 몸이 지나는 땅 */
export function gaitWalk(
  map: FieldMap,
  r: number,
  gait: Gait,
  broken: ReadonlySet<Prop> = new Set(),
): FieldWalk {
  const all = gait.over === 'all';
  const wet = all || gait.onWater || gait.over === 'low';
  const steep = all || gait.climb;
  return rideWalk(
    steep ? { ...map, props: [] } : map,
    r,
    [...(wet ? (['water'] as const) : []), ...(steep ? (['cliff'] as const) : [])],
    broken,
  );
}
/** 거기 서면 어느 쪽으로 밀리나. 설 수 있으면 null */
export function pushAt(land: FieldWalk, x: number, y: number, r: number): number | null {
  if (canStand(land.def, x, y, r)) return null;
  // 가까운 데부터 트인 쪽을 모두 더한다
  for (let far = 6; far <= 30; far += 8) {
    let [dx, dy] = [0, 0];
    for (let i = 0; i < DIRS; i++) {
      const a = (i / DIRS) * Math.PI * 2;
      if (!canStand(land.def, x + Math.cos(a) * far, y + Math.sin(a) * far, r)) continue;
      dx += Math.cos(a);
      dy += Math.sin(a);
    }
    if (Math.hypot(dx, dy) > 0.1) return Math.atan2(dy, dx);
  }
  return Math.atan2(land.def.height / 2 - y, land.def.width / 2 - x);
}

export interface Bug extends Point {
  id: number;
  r: number;
}
export interface BodiedHost {
  map: FieldMap;
  r: number;
  feet: number;
  me: Point & { dir: number; moving: boolean };
  bugs(): readonly Bug[];
  /** 구르다 부딪쳤다: 먼저 친 것이 된다 */
  bump(id: number): void;
  slip(id: number, ms: number): void;
  shoo(id: number, from: Point): void;
  /** 숲이 아닌 데(마을)의 땅과, 지금 벽을 타고 있는지 */
  ground?(gait: Gait): FieldWalk;
  wall?(): boolean;
}

export function createBodied(id: BodyId, host: BodiedHost) {
  const { me, r, feet } = host;
  const fx = createFx();
  const trails: Trail[] = [];
  const hit = new Set<number>();
  let now = 0;
  let move: BodyMove | null = null;
  let bounce = { at: -1e9, dir: 0 };
  let iceAt: Point = { x: -99, y: 0 };
  /** 못 내릴 데에 내려 되밀리는 동안의 시작 자리 */
  let back: (Point & { at: number }) | null = null;
  let map = host.map;
  let broken: ReadonlySet<Prop> = new Set();
  const lands = new Map<string, FieldWalk>();
  const landOf = (g: Gait, pad = 0) => {
    const key = `${g.over}${g.climb}${g.onWater}${pad}`;
    const was = lands.get(key);
    if (was) return was;
    const made = host.ground?.(g) ?? gaitWalk(map, r + pad, g, broken);
    lands.set(key, made);
    return made;
  };
  const walk = gaitOf(id);
  let hintAt = told.has(id) ? null : 0;

  /** 규칙은 발이 닿는 데를 본다 */
  const world: BodyWorld = {
    me: Object.defineProperties({ r } as BodyWorld['me'], {
      x: { get: () => me.x, set: (v: number) => void (me.x = v) },
      y: { get: () => me.y + feet, set: (v: number) => void (me.y = v - feet) },
    }),
    stuck: [],
    trails,
    bodies: () =>
      host.bugs().map((b): SoulBody => ({ ...b, y: b.y + feet, big: false, still: false })),
    block: (x, y, _r, gait) => pushAt(landOf(gait), x, y, r),
    hurt: (n) => void hit.add(n),
    grip: () => {},
    move: () => {},
    fling: () => {},
    stagger: (n, _kind, ms) => host.slip(n, ms),
    burn: () => {},
    shoo: (n, from) => host.shoo(n, from),
    tell: (e) => {
      if (e.type === 'bounce') bounce = { at: now, dir: e.dir };
      if (e.type === 'back') back = { x: e.at.x, y: e.at.y - feet, at: now };
      const at = { x: e.at.x, y: e.at.y - feet };
      showBody(fx, { ...e, at }, id);
    },
  };

  return {
    id,
    land: () => landOf(walk),
    paths: () => landOf(walk, 4),
    /** 부순 바위와 놓인 다리에 맞춰 다시 만든다 */
    regrow(next: FieldMap, gone: ReadonlySet<Prop>) {
      [map, broken] = [next, gone];
      lands.clear();
    },
    rolling: () => move !== null,
    pace: () => walk.pace * (id === 'ice' && onIce(trails, world.me) ? ICE.pace : 1),
    roll(dir: number) {
      hintAt = null;
      move = startMove(world, id, dir, now);
    },
    /** 구르기가 끊겼다(싸움이 붙거나 올라탔다). 설 수 없는 데면 가까운 땅으로 */
    stop() {
      if (!move) return;
      const { last } = move;
      move = null;
      settle(world, id, last);
    },
    /** 한 걸음. 구르기가 멎었으면 true */
    step(dtMs: number, at: number, input: { mx: number; my: number; tap: boolean }): boolean {
      now = at;
      if (!move) return false;
      stepMove(world, move, input, now, dtMs);
      me.dir = move.dir;
      if (move.done) move = null;
      const [first] = hit;
      hit.clear();
      if (first !== undefined) {
        this.stop();
        host.bump(first);
      }
      return move === null;
    },
    /** 바닥에 남는 것. flames: 타고 있는 모닥불 */
    floor(at: number, flames: readonly (Point & { r: number })[]) {
      now = at;
      const p = world.me;
      if (id === 'ice' && (Math.hypot(p.x - iceAt.x, p.y - iceAt.y) >= 10 || !onIce(trails, p))) {
        iceAt = { x: p.x, y: p.y };
        trails.push({
          ...iceAt,
          r: ICE.width / 2 + 3,
          kind: 'ice',
          at: now,
          until: now + ICE.stay,
        });
      }
      if (trails.length === 0) return;
      for (const q of stepTrails(world, flames, now))
        if (move?.body === 'toot' && Math.hypot(q.x - p.x, q.y - p.y) < BOOM.r + 60)
          move.far += BOOM.far;
    },
    under(g: Ctx) {
      // 자취의 높이는 발이라 그림의 기준(몸)보다 아래다
      g.save();
      g.translate(0, 7 - feet);
      drawTrails(g, trails, now, now);
      g.restore();
      fx.under(g);
    },
    over(g: Ctx, at: number) {
      drawFumes(g, trails, now, at);
      fx.tick(at);
      fx.over(g);
      if (hintAt === null) return;
      told.add(id);
      hintAt ||= at;
      if (at - hintAt > HINT_MS) hintAt = null;
      else textAt(g, bodyHints[id], me.x, me.y - 46, 15, '#fff3bf');
    },
    /** 바뀐 몸의 나 */
    wear(g: Ctx, figure: () => void, at: number) {
      let { x, y } = me;
      let lift = 0;
      const k = back ? Math.min(1, (now - back.at) / 260) : 1;
      if (back && k < 1) {
        x = back.x + (x - back.x) * k;
        y = back.y + (y - back.y) * k;
        lift = Math.sin(k * Math.PI) * 16;
      }
      const face = Math.cos(me.dir) < 0 ? -1 : 1;
      const steep =
        id === 'honey' && !move && (host.wall?.() ?? groundAt(map, x, y + feet) === 'hill');
      drawBodied(
        g,
        { x, y, dir: me.dir, moving: me.moving, body: id, move, t: now, now: at, lift, bounce },
        figure,
        () => {
          if (!steep) return;
          // 비탈에서는 옆으로 누워 걷는다
          g.translate(0, -12);
          g.rotate(Math.abs(Math.cos(me.dir)) > 0.5 ? -face * 0.35 : -Math.PI / 2 + 0.25);
          g.translate(0, 12);
        },
      );
    },
    slick: (p: Point) => onIce(trails, p),
    peek: () => ({ id, rolling: move !== null, trails: trails.length }),
  };
}
export type Bodied = ReturnType<typeof createBodied>;
