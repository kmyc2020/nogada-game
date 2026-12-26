/**
 * 뒷마당과 빈터(M9-104, docs/design/jobs/soul.md §2.4). 무리 싸움의 판에 넋의 짓을 얹는다.
 * 넋의 규칙은 core/souls.ts. 여기는 졸개 판의 `SoulWorld`와 짚단·바위·꽂힌 무기를 맡는다. 그림은 모른다.
 */
import type { Rng } from '../../core/rng';
import {
  flow,
  HANDS,
  isFree,
  onStream,
  paceOf,
  pour,
  rideOn,
  startDeed,
  stepDeed,
  wayOf,
  type Deed,
  type HandId,
  type SoulBody,
  type SoulId,
  type SoulWorld,
  type Stream,
} from '../../core/souls';
import type { Point } from '../../world/walk';
import { ARMS } from '../horde/arms';
import {
  addMob,
  clampX,
  clampY,
  emptyHorde,
  fell,
  fling,
  FLAT_MS,
  gap,
  KINDS,
  smite,
  toward,
  type Horde,
  type Kind,
  type Mob,
} from '../horde/horde';
import type { HordeInput } from '../horde/me';

export type YardRoom = 0 | 1;
export interface Block extends Point {
  id: number;
  r: number;
  /** 바위는 엄니 두 번에 깨진다. 통나무는 안 깨진다 */
  hp: number;
  kind: 'rock' | 'log';
}
export interface Bale extends Point {
  id: number;
  /** 남은 짚. 한 아름에 하나 */
  left: number;
  gripped: boolean;
  /** 떨어져 구르는 빠르기 */
  vx: number;
  vy: number;
}
export interface Rack extends Point {
  soul: SoulId;
  hand: HandId;
}
export interface SoulYard {
  room: YardRoom;
  id: SoulId;
  hand: HandId;
  deed: Deed | null;
  streams: Stream[];
  ride: { s: Stream; hit: Set<number> } | null;
  /** 물길이 이번에 휘는 쪽 */
  bends: number;
  blocks: Block[];
  bales: Bale[];
  racks: Rack[];
  /** 꽂힌 무기 앞에 서기 시작한 때 */
  near: { i: number; at: number } | null;
  /** 짚을 안은 너구리 */
  loaded: Set<number>;
  stolen: number;
  /** 6초 뒤에 다시 나올 수 */
  owed: number;
  /** 끝났나. 빈터는 단추를 누를 때까지 */
  over: boolean;
  /** 저마다 들고 있던 시간 */
  held: Record<SoulId, number>;
  uses: Record<SoulId, number>;
}

export const YARD = { ms: 30_000, grab: 26, crumbs: 3 } as const;
/** 빈터에서 이만큼 놀면 멧돼지를 부르는 단추가 빛난다 */
export const LEA = { ms: 120_000, back: 6000, crowd: 16, swapR: 26, swapMs: 200 } as const;
export const RACKS: readonly Rack[] = [
  { x: 196, y: 452, soul: 'tusk', hand: 'sword' },
  { x: 280, y: 452, soul: 'tongue', hand: 'spear' },
  { x: 364, y: 452, soul: 'scale', hand: 'club' },
];
/** 다치지는 않고 밀린다 */
const SHOVE = 40;

const many = (kind: Kind, n: number): Kind[] => Array.from({ length: n }, () => kind);

export function startYard(room: YardRoom, cap: number, pick: SoulId = 'tusk'): Horde {
  const h = emptyHorde();
  h.room = room;
  h.cap = cap;
  h.hurt = 0;
  const rack = RACKS.find((r) => r.soul === pick)!;
  h.soul = {
    room,
    id: rack.soul,
    hand: rack.hand,
    deed: null,
    streams: [],
    ride: null,
    bends: 1,
    blocks: [],
    bales: [],
    racks: [],
    near: null,
    loaded: new Set(),
    stolen: 0,
    owed: 0,
    over: false,
    held: { tusk: 0, tongue: 0, scale: 0 },
    uses: { tusk: 0, tongue: 0, scale: 0 },
  };
  h.arm = ARMS[rack.hand];
  if (room === 0) {
    Object.assign(h.me, { x: 280, y: 380 });
    h.soul.bales = [
      { x: 160, y: 230 },
      { x: 280, y: 205 },
      { x: 400, y: 230 },
    ].map((p, i) => ({ ...p, id: -1 - i, left: YARD.crumbs, gripped: false, vx: 0, vy: 0 }));
    h.tame = true;
    h.queue = many('coon', 6);
    return h;
  }
  Object.assign(h.me, { x: 280, y: 400 });
  h.seats = { near: 2, far: 0 };
  h.soul.racks = [...RACKS];
  h.soul.blocks = [
    { id: -11, x: 160, y: 165, r: 27, hp: 2, kind: 'rock' },
    { id: -12, x: 415, y: 320, r: 27, hp: 2, kind: 'rock' },
    // 통나무는 둥근 것 셋을 이어 놓은 것
    ...[-32, 0, 32].map((dx, i) => ({
      id: -21 - i,
      x: 310 + dx,
      y: 205,
      r: 15,
      hp: Infinity,
      kind: 'log' as const,
    })),
  ];
  h.queue = [...many('wrig', 6), 'shell', ...many('wrig', 6), 'shell', 'shell', 'shell'];
  return h;
}

/** 졸개 판을 넋이 아는 꼴로 */
export function worldOf(h: Horde): SoulWorld {
  const s = h.soul!;
  const mob = (id: number): Mob | undefined => h.mobs.find((m) => m.id === id);
  const bale = (id: number) => s.bales.find((b) => b.id === id);
  return {
    me: Object.defineProperties({ r: 13 } as Point & { r: number }, {
      x: { get: () => h.me.x, set: (v: number) => void (h.me.x = v) },
      y: { get: () => h.me.y, set: (v: number) => void (h.me.y = v) },
    }),
    bodies: () => {
      const out: SoulBody[] = [];
      for (const m of h.mobs)
        if (m.mode !== 'flat' && m.mode !== 'fly')
          out.push({
            id: m.id,
            x: m.x,
            y: m.y,
            r: KINDS[m.kind].r,
            big: m.kind === 'boss',
            still: false,
          });
      for (const b of s.bales)
        out.push({ id: b.id, x: b.x, y: b.y, r: 20, big: false, still: false });
      for (const b of s.blocks)
        out.push({ id: b.id, x: b.x, y: b.y, r: b.r, big: false, still: true });
      return out;
    },
    open: (x, y, r) => x === clampX(x, r) && y === clampY(y, r),
    hurt: (id, mul) => {
      const m = mob(id);
      if (!m) return;
      if (m.kind === 'boss' || m.mode !== 'held') {
        smite(h, [id], mul, null, { by: 'me', from: h.me });
        return;
      }
      m.hp -= Math.max(1, Math.round(mul)) * h.might;
      m.hitAt = h.t;
      h.events.push({ type: 'hit', x: m.x, y: m.y, dir: toward(h.me, m) });
    },
    grip: (id) => {
      const b = bale(id);
      if (b) b.gripped = true;
      const m = mob(id);
      if (!m) return;
      h.turns.delete(id);
      Object.assign(m, { mode: 'held', until: 1e9, kx: 0, ky: 0, ball: null });
    },
    move: (id, x, y) => {
      const o = mob(id) ?? bale(id);
      if (!o) return;
      const r = id < 0 ? 12 : KINDS[(o as Mob).kind].r;
      [o.x, o.y] = [clampX(x, r), clampY(y, r)];
    },
    fling: (id, dir, speed, late = 0) => {
      const run = () => {
        const b = bale(id);
        if (b) {
          Object.assign(b, {
            gripped: false,
            vx: Math.cos(dir) * speed,
            vy: Math.sin(dir) * speed,
          });
          return;
        }
        const m = mob(id);
        if (m && m.mode !== 'flat') fling(h, m, dir, speed);
      };
      if (late > 0) h.later.push({ at: h.t + late, run });
      else run();
    },
    stagger: (id, _kind, ms) => {
      const m = mob(id);
      if (!m || m.kind === 'boss' || m.mode === 'flat' || m.mode === 'fly') return;
      if (m.mode === 'held' && m.until > h.t + ms) return;
      h.turns.delete(id);
      m.mode = 'held';
      m.until = h.t + ms;
    },
    tell: (e) => {
      h.events.push({ type: 'soul', e });
      if (e.type !== 'slam') return;
      // 짚단은 터져 날리고, 바위는 두 번에 깨진다
      if (e.still !== null) hitBlock(h, e.still);
    },
  };
}
function hitBlock(h: Horde, id: number): void {
  const s = h.soul!;
  const b = s.blocks.find((o) => o.id === id);
  if (!b || --b.hp > 0) return;
  s.blocks = s.blocks.filter((o) => o !== b);
  h.events.push({ type: 'break', x: b.x, y: b.y });
}

/** 꾹 눌렀다 뗐다: 넋의 짓을 시작한다 */
export function letGo(h: Horde, input: HordeInput): void {
  const s = h.soul!;
  const w = worldOf(h);
  const dir = wayOf(w, input, input.aim, h.me.dir);
  h.me.dir = dir;
  h.me.ready = h.t + 260;
  h.me.combo = 0;
  s.uses[s.id]++;
  s.deed = startDeed(w, s.id, s.hand, dir, h.t);
  if (s.id !== 'scale') return;
  s.bends = -s.bends;
  s.streams.push(pour(w, s.hand, dir, s.bends, h.t));
  if (s.streams.length > 3) s.streams.shift();
}
/** 모으는 시간 */
export const chargeMs = (h: Horde): number => HANDS[h.soul!.hand].chargeMs;
/** 걸음의 배율: 물길 위에서는 1.6배, 혀에 물었으면 0.8배 */
export const soulPace = (h: Horde): number =>
  paceOf(h.soul!.deed) * (h.soul!.streams.some((s) => onStream(s, h.me) !== null) ? 1.6 : 1);

/** 넋이 나를 움직이는 동안이면 참. 그동안은 걷지도 치지도 않는다 */
export function stepSoul(h: Horde, input: HordeInput, dt: number): boolean {
  const s = h.soul!;
  const { me } = h;
  const w = worldOf(h);
  s.held[s.id] += dt;
  s.streams = flow(w, s.streams, h.t, dt);
  if (s.ride) {
    me.safe = h.t + 1;
    if (h.t < s.ride.s.until && rideOn(w, s.ride.s, s.ride.hit, dt)) return true;
    s.ride = null;
    me.dashReady = h.t + 250;
  }
  const d = s.deed;
  if (d) {
    const used = stepDeed(
      w,
      d,
      { tap: input.attack, dash: input.dash, mx: input.x, my: input.y, aim: input.aim },
      h.t,
      dt,
    );
    if (d.safe) me.safe = h.t + 1;
    if (d.stage === 'hold') me.dir = d.dir;
    if (d.stage === 'done') s.deed = null;
    if (!isFree(d)) {
      me.moving = false;
      me.charge = null;
      return true;
    }
    if (used) [input.attack, me.wants, me.charge] = [false, -1e9, null];
    // 물고 있는 동안은 칠 수 없다: 누르면 뱉는다
    if (d.stage === 'flop') me.charge = null;
  }
  if (input.dash) {
    const on = s.streams.find((q) => {
      const i = onStream(q, me);
      return i !== null && i < q.path.length - 6;
    });
    if (on) {
      s.ride = { s: on, hit: new Set() };
      input.dash = false;
      h.events.push({ type: 'soul', e: { type: 'ride', at: { x: me.x, y: me.y }, dir: me.dir } });
      return true;
    }
  }
  return false;
}

/** 졸개가 다 움직인 뒤: 바위에 막히고, 짚을 훔치고, 무기를 집는다 */
export function stepYard(h: Horde, rng: Rng, dt: number): void {
  const s = h.soul!;
  const { me } = h;
  for (const b of s.blocks) {
    keepOut(me, 13, b);
    for (const m of h.mobs) {
      if (m.mode === 'flat' || m.mode === 'held') continue;
      const { r } = KINDS[m.kind];
      if (m.mode !== 'fly' || !m.ball) keepOut(m, r * 0.8, b);
      else if (gap(m, b) < b.r + r * 0.6) crash(h, m, b);
    }
  }
  // 맞으면 다치지 않고 밀린다
  for (const e of h.events)
    if (e.type === 'hurt') {
      const by = h.mobs.find((m) => m.id === e.by);
      const a = by ? toward(by, me) : me.dir + Math.PI;
      me.x = clampX(me.x + Math.cos(a) * SHOVE, 13);
      me.y = clampY(me.y + Math.sin(a) * SHOVE, 13);
    }
  if (s.room === 0) {
    stepBales(h, dt);
    for (const m of h.mobs) if (m.kind === 'coon') steal(h, m, dt);
    const left = h.queue.length + h.mobs.filter((m) => m.mode !== 'flat').length;
    if (left === 0 || h.t > YARD.ms) s.over = true;
    return;
  }
  stepRacks(h);
  // 쓰러진 만큼 6초 뒤에 벽 틈에서 다시 나온다
  const alive = h.mobs.filter((m) => m.mode !== 'flat').length + h.queue.length;
  for (let i = alive + s.owed; i < LEA.crowd && h.t > 6000; i++) {
    const shells = h.mobs.filter((m) => m.kind === 'shell').length;
    const kind: Kind = shells < 3 && rng.chance(0.4) ? 'shell' : 'wrig';
    s.owed++;
    h.later.push({ at: h.t + LEA.back, run: () => void (s.owed--, h.queue.push(kind)) });
  }
}
function keepOut(p: Point, r: number, b: Block): void {
  const d = gap(p, b);
  const least = b.r + r;
  if (d >= least || d < 0.01) return;
  p.x = clampX(b.x + ((p.x - b.x) / d) * least, r);
  p.y = clampY(b.y + ((p.y - b.y) / d) * least, r);
}
/** 날아가다 바위에 부딪힌다: 벽과 같다 */
function crash(h: Horde, m: Mob, b: Block): void {
  const dir = toward(b, m);
  h.events.push({ type: 'wall', x: b.x + Math.cos(dir) * b.r, y: b.y + Math.sin(dir) * b.r, dir });
  m.hp -= h.might;
  m.ball = null;
  keepOut(m, KINDS[m.kind].r, b);
  if (m.hp <= 0) return fell(h, m, 'flat', FLAT_MS);
  m.mode = 'stun';
  m.until = h.t + 520;
}
function stepBales(h: Horde, dt: number): void {
  const s = h.soul!;
  for (const b of s.bales) {
    if (b.gripped || (!b.vx && !b.vy)) continue;
    // 벽에서 떨어지면 터져 짚만 날린다
    h.events.push({ type: 'straw', x: b.x, y: b.y });
    b.left = Math.max(0, b.left - 1);
    b.x = clampX(b.x + (b.vx * dt) / 60, 18);
    b.y = clampY(b.y + (b.vy * dt) / 60, 18);
    b.vx = b.vy = 0;
  }
  s.bales = s.bales.filter((b) => b.left > 0);
}
/** 너구리: 짚단으로 → 한 아름 안고 → 위로 달아난다 */
function steal(h: Horde, m: Mob, dt: number): void {
  const s = h.soul!;
  if (m.mode === 'come' || m.mode === 'ring') m.mode = 'herd';
  if (m.mode !== 'herd') return void s.loaded.delete(m.id);
  const has = s.loaded.has(m.id);
  const mark = has
    ? { x: m.x + (280 - m.x) * 0.3, y: 0 }
    : s.bales.filter((b) => !b.gripped).sort((a, b) => cost(m, a) - cost(m, b))[0];
  // 가져갈 것이 없으면 빈손으로 간다
  const to = mark ?? { x: m.x, y: 0 };
  m.dir = toward(m, to);
  m.moving = true;
  const go = (KINDS.coon.speed * (has ? 1 : 1.1) * dt) / 1000;
  m.x = clampX(m.x + Math.cos(m.dir) * go, 13);
  m.y += Math.sin(m.dir) * go;
  if (m.y < 36 && (has || !mark)) {
    if (has) {
      s.stolen++;
      h.events.push({ type: 'stolen', x: m.x, y: m.y });
    }
    m.mode = 'flat';
    m.until = h.t;
    return;
  }
  if (has || !mark || gap(m, mark) > YARD.grab) return;
  s.loaded.add(m.id);
  (mark as Bale).left--;
  h.events.push({ type: 'straw', x: m.x, y: m.y });
}
/** 셋이 저마다 다른 짚단으로 가게 번호로 조금 흩는다 */
const cost = (m: Mob, b: Bale) => gap(m, b) + (((m.id + b.id + 9) % 3) as number) * 70;

function stepRacks(h: Horde): void {
  const s = h.soul!;
  const i = s.racks.findIndex((r) => r.soul !== s.id && gap(r, h.me) < LEA.swapR);
  if (i < 0 || (s.deed && !isFree(s.deed))) return void (s.near = null);
  if (s.near?.i !== i) s.near = { i, at: h.t };
  if (h.t - s.near.at < LEA.swapMs) return;
  const r = s.racks[i]!;
  s.near = null;
  Object.assign(s, { id: r.soul, hand: r.hand });
  h.arm = ARMS[r.hand];
  h.me.charge = null;
  h.events.push({ type: 'swap', x: r.x, y: r.y });
}
/** 뒷마당의 너구리는 위에서 둘씩 내려온다 */
export function feed(h: Horde, rng: Rng): void {
  if (h.queue.length === 0 || h.t < h.spawnAt) return;
  const i = 6 - h.queue.length;
  h.spawnAt = h.t + (i % 2 ? 2600 : 350);
  addMob(h, h.queue.shift()!, { x: [170, 280, 390, 220, 340, 280][i]!, y: 28 }, rng);
}
