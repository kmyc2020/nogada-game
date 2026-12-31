/**
 * 뒷마당과 빈터(M9-104, docs/design/jobs/soul.md §2.4): 짚단·바위·꽂힌 무기를 맡는다.
 * 넋의 짓을 무리 싸움에서 쓰는 것은 wield.ts. 그림은 모른다.
 */
import type { Rng } from '../../core/rng';
import { isFree, type HandId, type SoulId } from '../../core/souls';
import type { Point } from '../../world/walk';
import { ARMS } from '../horde/arms';
import {
  addMob,
  clampX,
  clampY,
  emptyHorde,
  fell,
  FLAT_MS,
  gap,
  KINDS,
  toward,
  type Horde,
  type Kind,
  type Mob,
} from '../horde/horde';
import { wield } from './wield';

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

/** hand가 없으면 그 넋이 꽂혀 있던 무기 */
export function startYard(
  room: YardRoom,
  cap: number,
  pick: SoulId = 'tusk',
  hand?: HandId,
): Horde {
  const h = emptyHorde();
  h.room = room;
  h.cap = cap;
  h.hurt = 0;
  const rack = { ...RACKS.find((r) => r.soul === pick)!, ...(hand && { hand }) };
  h.soul = wield({ id: rack.soul, hand: rack.hand });
  h.yard = {
    room,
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
    h.yard.bales = [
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
  h.yard.racks = [...RACKS];
  h.yard.blocks = [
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

/** 졸개가 다 움직인 뒤: 바위에 막히고, 짚을 훔치고, 무기를 집는다 */
export function stepYard(h: Horde, rng: Rng, dt: number): void {
  const s = h.yard!;
  const { me } = h;
  s.held[h.soul!.id] += dt;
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
  const s = h.yard!;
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
  const s = h.yard!;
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
  const s = h.yard!;
  const arm = h.soul!;
  const i = s.racks.findIndex((r) => r.soul !== arm.id && gap(r, h.me) < LEA.swapR);
  if (i < 0 || (arm.deed && !isFree(arm.deed))) return void (s.near = null);
  if (s.near?.i !== i) s.near = { i, at: h.t };
  if (h.t - s.near.at < LEA.swapMs) return;
  const r = s.racks[i]!;
  s.near = null;
  Object.assign(arm, { id: r.soul, hand: r.hand });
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
