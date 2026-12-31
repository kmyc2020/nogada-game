/**
 * 굴의 저마다 다른 방 여덟(M9-101 나, jobs/abyss.md §12). 다 쓰러뜨리는 것만이 답이 아니다.
 * 할 일을 다 하면 `den.done`이고, 남은 졸개는 장면이 흩어 버린다. 숫자는 손으로 정한 목표
 */
import type { DenId } from '../../core/abyssDens';
import type { Rng } from '../../core/rng';
import { carried } from '../../core/souls';
import type { Point } from '../../world/walk';
import {
  addMob,
  apart,
  clampX,
  clampY,
  EXIT,
  fell,
  gap,
  HOLES,
  KINDS,
  near,
  ROOM,
  scatter,
  smite,
  standing,
  toward,
  type Den,
  type Horde,
  type Kind,
  type Mob,
  type Rock,
} from './horde';

const kinds = (...lots: [Kind, number][]): Kind[] =>
  lots.flatMap(([k, n]) => Array.from({ length: Math.max(0, Math.round(n)) }, () => k));
function mix(rng: Rng, all: Kind[]): Kind[] {
  for (let i = all.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}
const alive = (m: Mob) => m.mode !== 'flat' && m.mode !== 'down';
const tell = (
  h: Horde,
  what: Extract<Horde['events'][number], { type: 'den' }>['what'],
  p: Point,
) => h.events.push({ type: 'den', what, x: p.x, y: p.y });

// ── 쏟아지는 방 ───────────────────────────────────────
export const ROCK = { r: 26, kick: 620, pull: 80, inset: 62, keep: 0.06, next: 900 } as const;
const ROCK_AT = [
  { x: 280, y: 130 },
  { x: 150, y: 150 },
  { x: 410, y: 150 },
  { x: 150, y: 400 },
  { x: 410, y: 400 },
] as const;
/** 쏟아지는 방의 구멍 셋: 오른쪽, 아래, 왼쪽 */
const MOUTHS = [HOLES[1]!, HOLES[2]!, HOLES[3]!];

// ── 외나무다리 ────────────────────────────────────────
export const BRIDGE = { half: 45, slow: 0.35 } as const;
export const PATH: readonly Point[] = [
  { x: 80, y: 440 },
  { x: 480, y: 440 },
  { x: 480, y: 275 },
  { x: 80, y: 275 },
  { x: 80, y: 110 },
  { x: 300, y: 110 },
];
/** 길의 가운데 줄에서 가장 가까운 점과 몇째 도막인가 */
function onPath(p: Point): { x: number; y: number; i: number; far: number } {
  let best = { x: p.x, y: p.y, i: 0, far: Infinity };
  for (let i = 0; i + 1 < PATH.length; i++) {
    const [a, b] = [PATH[i]!, PATH[i + 1]!];
    const x = Math.min(Math.max(a.x, b.x), Math.max(Math.min(a.x, b.x), p.x));
    const y = Math.min(Math.max(a.y, b.y), Math.max(Math.min(a.y, b.y), p.y));
    const far = Math.hypot(p.x - x, p.y - y);
    if (far < best.far) best = { x, y, i, far };
  }
  return best;
}
/** 길 처음에서 s만큼 간 자리 */
function along(s: number): Point {
  for (let i = 0; i + 1 < PATH.length; i++) {
    const [a, b] = [PATH[i]!, PATH[i + 1]!];
    const long = gap(a, b);
    if (s <= long) return { x: a.x + ((b.x - a.x) * s) / long, y: a.y + ((b.y - a.y) * s) / long };
    s -= long;
  }
  return PATH[PATH.length - 1]!;
}
/** 졸개가 그리로 가려면 다음에 디딜 곳. 외나무다리에서는 길을 따라 돈다 */
export function nextStep(h: Horde, m: Mob, to: Point): Point {
  return h.den?.id !== 'bridge' || m.kind === 'dart' ? to : alongPath(m, to);
}
/** 길을 따라가면 다음에 디딜 모퉁이. 같은 도막이면 바로 거기 */
export function alongPath(m: Point, to: Point): Point {
  const [from, goal] = [onPath(m), onPath(to)];
  let { i } = from;
  if (goal.i === i) return to;
  const way = goal.i > i ? 1 : -1;
  // 모퉁이에 닿았으면 다음 도막으로
  if (gap(m, PATH[way > 0 ? i + 1 : i]!) < 26) i += way;
  return i === goal.i ? to : PATH[way > 0 ? i + 1 : i]!;
}
/** 덤빌 만한 데에 있나: 다리 건너 옆줄의 것은 아직 아니다 */
export function inReach(h: Horde, m: Mob): boolean {
  if (h.den?.id !== 'bridge' || m.kind === 'dart' || m.kind === 'spit') return true;
  return Math.abs(onPath(m).i - onPath(h.me).i) <= 1;
}

// ── 무너지는 방 ───────────────────────────────────────
export const TILE = { w: 130, h: 120, life: 5, shake: 1400, most: 9, lean: 600 } as const;
const COLS = 4;
const tileAt = (d: Den, p: Point) =>
  d.tiles[
    Math.min(3, Math.max(0, Math.floor((p.y - ROOM.wall) / TILE.h))) * COLS +
      Math.min(3, Math.max(0, Math.floor((p.x - ROOM.wall) / TILE.w)))
  ]!;
/** 이 판이 꺼져도 남은 바닥이 이어져 있나. 구멍이 있는 두 판은 안 꺼진다 */
function mayFall(d: Den, i: number): boolean {
  if (i === 1 || i === 2 || d.tiles.filter((t) => t.gone || t.fallAt > 0).length >= TILE.most)
    return false;
  const left = new Set(d.tiles.flatMap((t, k) => (t.gone || t.fallAt > 0 || k === i ? [] : k)));
  const seen = new Set([1]);
  for (const k of seen)
    for (const n of [k - COLS, k + COLS, k % COLS ? k - 1 : -1, k % COLS < 3 ? k + 1 : -1])
      if (left.has(n)) seen.add(n);
  return seen.size === left.size;
}

/** 디딜 바닥이 있나. 없으면 가장 가까운 바닥도 알려 준다 */
function footing(d: Den, p: Point, r: number): Point | null {
  if (d.id === 'bridge') {
    const at = onPath(p);
    const half = BRIDGE.half - r;
    if (at.far <= half) return null;
    const k = half / at.far;
    return { x: at.x + (p.x - at.x) * k, y: at.y + (p.y - at.y) * k };
  }
  if (d.id !== 'crumble' || !tileAt(d, p).gone) return null;
  let [best, least]: [Point, number] = [p, Infinity];
  for (const t of d.tiles) {
    if (t.gone) continue;
    const x = Math.min(t.x + TILE.w - 3, Math.max(t.x + 3, p.x));
    const y = Math.min(t.y + TILE.h - 3, Math.max(t.y + 3, p.y));
    const far = Math.hypot(p.x - x, p.y - y);
    if (far < least) [best, least] = [{ x, y }, far];
  }
  return best;
}

// ── 캄캄한 방 · 북 · 버섯밭 · 금딱지 ────────────────────
export const LIGHT = {
  r: 120,
  touch: 38,
  ms: 9000,
  hurt: 3000,
  me: 80,
  torch: 135,
  need: 800,
} as const;
const TORCHES: readonly Point[] = [
  { x: 280, y: 330 },
  { x: 85, y: 95 },
  { x: 475, y: 95 },
  { x: 85, y: 440 },
  { x: 475, y: 440 },
  { x: 280, y: 180 },
];
const CORNERS: readonly Point[] = [
  { x: 80, y: 85 },
  { x: 480, y: 85 },
  { x: 80, y: 440 },
  { x: 480, y: 440 },
];
const BEATS = 4;
/** 세 무더기의 가운데. 무더기 안은 46px, 무더기끼리는 안 닿는다 */
const PATCHES: readonly Point[] = [
  { x: 125, y: 165 },
  { x: 435, y: 165 },
  { x: 280, y: 445 },
];
export const GOLD = { n: 8, dwell: 600, more: 3 } as const;

// ── 방을 연다 ─────────────────────────────────────────

export function startDen(h: Horde, id: DenId, floor: number, count: number, rng: Rng): Den {
  const d: Den = {
    id,
    left: 0,
    done: false,
    gates: HOLES,
    every: 250,
    most: 0,
    mouths: [],
    rocks: [],
    tiles: [],
    torches: [],
    flame: 0,
    homes: new Map(),
    got: new Set(),
    lean: 0,
    fell: false,
    falls: [],
  };
  h.den = d;
  const root = (kind: Kind, p: Point) => {
    const m = addMob(h, kind, p, rng);
    m.rooted = true;
    m.mode = 'held';
    m.dir = Math.PI / 2;
    d.homes.set(m.id, { x: p.x, y: p.y });
    return m;
  };
  if (id === 'pour') {
    d.mouths = MOUTHS.map((p) => ({ ...p, open: true }));
    addRock(h, d);
    d.gates = d.mouths;
    d.every = 800;
    d.most = Math.min(22, 10 + Math.floor(floor / 5));
    for (let i = 0; i < d.most; i++) {
      const m = d.mouths[i % 3]!;
      addMob(
        h,
        i % 6 === 5 ? 'shell' : 'wrig',
        { x: m.x + rng.range(-40, 40), y: m.y + rng.range(-40, 40) },
        rng,
      );
    }
  } else if (id === 'bridge') {
    [h.me.x, h.me.y, h.me.dir] = [80, 440, 0];
    const all = mix(rng, [
      ...kinds(['shell', count * 0.12], ['dart', 2], ['spit', count * 0.06]),
      ...kinds(['wrig', count * 0.75]),
    ]);
    const first = Math.ceil(all.length * 0.4);
    for (let i = 0; i < first; i++) {
      const p = along(230 + (i * 620) / first);
      addMob(h, all[i]!, { x: p.x + rng.range(-8, 8), y: p.y + rng.range(-24, 24) }, rng);
    }
    h.queue = all.slice(first);
    d.gates = [PATH[PATH.length - 1]!];
    d.every = 420;
  } else if (id === 'drums') {
    for (const p of CORNERS) root('drum', p).hp = BEATS;
    const n = Math.min(30, count);
    h.queue = mix(rng, kinds(['wrig', n * 0.75], ['shell', n * 0.13], ['dart', n * 0.12]));
  } else if (id === 'shrooms') {
    for (const p of PATCHES) {
      root('pop', p);
      for (let i = 0; i < 9; i++) {
        const [ring, turn] = i < 5 ? [44, i / 5] : [84, (i - 5) / 4 + 0.1];
        const a = turn * Math.PI * 2 + 0.4;
        // 무더기가 벽에 닿으면 납작하게 눌린다
        root('pop', {
          x: clampX(p.x + Math.cos(a) * ring, 16),
          y: clampY(p.y + Math.sin(a) * ring * 0.72, 16),
        });
      }
    }
    h.queue = kinds(['wrig', 8]);
  } else if (id === 'crumble') {
    d.tiles = Array.from({ length: 16 }, (_, i) => ({
      x: ROOM.wall + (i % COLS) * TILE.w,
      y: ROOM.wall + Math.floor(i / COLS) * TILE.h,
      cracks: 0,
      fallAt: 0,
      gone: false,
    }));
    const all = mix(
      rng,
      kinds(['wrig', count * 0.7], ['shell', count * 0.12], ['pop', count * 0.18]),
    );
    const first = Math.ceil(all.length * 0.6);
    h.queue = all.slice(0, first);
    h.waves = [{ when: 6, kinds: all.slice(first) }];
  } else if (id === 'dark') {
    d.torches = TORCHES.map((p, i) => ({ ...p, lit: i === 0, warm: 0 }));
    d.every = 700;
    d.most = Math.min(20, 9 + Math.floor(floor / 6));
    // 꺼진 횃불마다 셋씩 도사린다
    for (const p of TORCHES.slice(1))
      for (let i = 0; i < 3; i++)
        addMob(h, 'wrig', { x: p.x + rng.range(-50, 50), y: p.y + rng.range(-40, 40) }, rng);
  } else if (id === 'tops') {
    h.queue = kinds(['shell', 14]);
    h.waves = [{ when: 99, kinds: kinds(['shell', 10]) }];
    d.every = 180;
  } else {
    for (let i = 0; i < GOLD.n; i++) {
      const a = (i / GOLD.n) * Math.PI * 2 + 0.3;
      addMob(h, 'gold', { x: 280 + Math.cos(a) * 190, y: 260 + Math.sin(a) * 170 }, rng);
    }
    h.queue = mix(rng, kinds(['wrig', 15], ['shell', 3], ['spit', 2]));
  }
  tally(h, d);
  return d;
}

/** 남은 할 일 */
function tally(h: Horde, d: Den): void {
  const of = (kind: Kind, ok: (m: Mob) => boolean) =>
    h.mobs.filter((m) => m.kind === kind && ok(m)).length;
  const waiting = h.queue.length + h.waves.reduce((n, w) => n + w.kinds.length, 0);
  if (d.id === 'pour') d.left = d.mouths.filter((m) => m.open).length;
  else if (d.id === 'dark') d.left = d.torches.filter((t) => !t.lit).length;
  else if (d.id === 'drums') d.left = of('drum', (m) => m.hp > 0);
  else if (d.id === 'shrooms') d.left = of('pop', alive);
  else if (d.id === 'gold') d.left = GOLD.n - d.got.size;
  else if (d.id === 'tops')
    d.left = waiting + of('shell', (m) => alive(m) && m.mode !== 'spin' && m.mode !== 'fly');
  else d.left = waiting + h.mobs.filter(alive).length;
}

/** 때린 쪽에 바위가 있으면 굴러간다. 열린 구멍이 그쪽에 있으면 알아서 그리로 */
export function kick(
  h: Horde,
  at: Point,
  dir: number,
  reach: number,
  within: (p: Point) => boolean,
): void {
  for (const r of h.den?.rocks ?? []) {
    if (r.plug !== null || gap(r, at) > reach + ROCK.r) continue;
    // 큰 바위라 스치기만 해도 맞는다
    if (!within(r) && apart(toward(at, r), dir) > 0.9) continue;
    const mouth = h
      .den!.mouths.filter((m) => m.open)
      .sort((a, b) => apart(toward(r, a), dir) - apart(toward(r, b), dir))[0];
    const a = mouth && apart(toward(r, mouth), dir) < 0.7 ? toward(r, mouth) : dir;
    [r.vx, r.vy] = [Math.cos(a) * ROCK.kick, Math.sin(a) * ROCK.kick];
    tell(h, 'kick', r);
  }
}

/** 바위는 하나씩 떨어진다: 열린 구멍에서 가장 먼 데에 */
function addRock(h: Horde, d: Den): void {
  const open = d.mouths.filter((m) => m.open);
  const far = (p: Point) => Math.min(...open.map((m) => gap(m, p)));
  const [at] = [...ROCK_AT].sort((a, b) => far(b) - far(a));
  d.rocks.push({ ...at!, vx: 0, vy: 0, turned: 0, plug: null });
  h.events.push({ type: 'drop', x: at!.x, y: at!.y, r: ROCK.r * 2 });
}
function stepRock(h: Horde, d: Den, r: Rock, dt: number): void {
  if (r.plug !== null) return;
  const { me } = h;
  const least = ROCK.r + 13;
  const off = gap(me, r);
  if (off < least && off > 0.01) {
    r.x += ((r.x - me.x) / off) * (least - off);
    r.y += ((r.y - me.y) / off) * (least - off);
    r.turned += (least - off) / ROCK.r;
  }
  const mouth = d.mouths
    .filter((m) => m.open)
    .sort((a, b) => gap(a, r) - gap(b, r))
    .find((m) => gap(m, r) < ROCK.pull);
  if (mouth) {
    const a = toward(r, mouth);
    const v = Math.max(240, Math.hypot(r.vx, r.vy));
    [r.vx, r.vy] = [Math.cos(a) * v, Math.sin(a) * v];
  }
  r.x += (r.vx * dt) / 1000;
  r.y += (r.vy * dt) / 1000;
  const speed = Math.hypot(r.vx, r.vy);
  r.turned += (speed * dt) / 1000 / ROCK.r;
  const slow = Math.pow(ROCK.keep, dt / 1000);
  [r.vx, r.vy] = speed < 20 ? [0, 0] : [r.vx * slow, r.vy * slow];
  if (mouth && gap(r, mouth) < 22) {
    mouth.open = false;
    r.plug = d.mouths.indexOf(mouth);
    // 벽 안쪽에 반쯤 박힌다
    [r.x, r.y] = [clampX(mouth.x, 8), clampY(mouth.y, 8)];
    r.vx = r.vy = 0;
    d.gates = d.mouths.filter((m) => m.open);
    tell(h, 'plug', r);
    if (d.gates.length > 0) h.later.push({ at: h.t + ROCK.next, run: () => addRock(h, d) });
    return;
  }
  if (!mouth) {
    // 뒤로 돌아가 밀 틈은 늘 남긴다
    const [x, y] = [clampX(r.x, ROCK.inset - 20), clampY(r.y, ROCK.inset - 20)];
    if (x !== r.x) r.vx *= -0.7;
    if (y !== r.y) r.vy *= -0.7;
    [r.x, r.y] = [x, y];
  }
  if (speed < 130) return;
  const hit = near(h, r, ROCK.r + 6).filter((m) => standing(m) && h.t > m.trod);
  for (const m of hit) m.trod = h.t + 300;
  smite(
    h,
    hit.map((m) => m.id),
    2,
    { dir: (m) => toward(r, m), speed: 520 },
    { by: 'ball', from: r },
  );
}

/** 바닥이 없는 데로 밀려난 졸개는 떨어진다 */
function drop(h: Horde, d: Den, m: Mob): void {
  d.falls.push({ x: m.x, y: m.y, at: h.t, kind: m.kind });
  m.hp = 0;
  fell(h, m, 'flat', 0);
  tell(h, 'fall', m);
}
const LOOSE = new Set(['stun', 'down', 'spin', 'herd', 'fuse', 'amok']);
/** 넋의 짓에 붙들린 것은 들려 있고, 물길에 쓸리는 것은 떠밀려 떨어진다 */
const gripped = (h: Horde, m: Mob) =>
  m.mode === 'held' && !!h.soul?.deed && carried(h.soul.deed).includes(m.id);
const swept = (h: Horde, m: Mob) =>
  m.mode === 'held' && !m.rooted && !!h.soul?.streams.some((s) => s.wet.has(m.id));
function ground(h: Horde, d: Den, was: Point, dt: number): void {
  for (const m of h.mobs) {
    if (m.mode === 'flat' || m.mode === 'fly' || m.mode === 'tied' || m.aloft > h.t) continue;
    if (m.kind === 'dart' && m.mode !== 'stun' && m.mode !== 'down') continue;
    if (gripped(h, m)) continue;
    const at = footing(d, m, 0);
    if (!at) continue;
    if (LOOSE.has(m.mode) || swept(h, m) || Math.hypot(m.kx, m.ky) > 20) drop(h, d, m);
    else [m.x, m.y] = [at.x, at.y];
  }
  for (const p of h.pets) {
    const at = p.run ? null : footing(d, p, 6);
    if (at) [p.x, p.y] = [at.x, at.y];
  }
  const { me } = h;
  // 다리에서는 앞을 막아선 것을 밀며 간다
  if (d.id === 'bridge' && !me.dash && me.moving) {
    const dir = Math.atan2(me.y - was.y, me.x - was.x);
    const wall = near(h, me, 26).some(
      (m) => standing(m) && m.kind !== 'dart' && apart(toward(me, m), dir) < 1,
    );
    if (wall) {
      me.x = was.x + (me.x - was.x) * BRIDGE.slow;
      me.y = was.y + (me.y - was.y) * BRIDGE.slow;
    }
  }
  const [dx, dy] = [me.x - was.x, me.y - was.y];
  const step = Math.hypot(dx, dy);
  const at = footing(d, me, d.id === 'bridge' ? 7 : 0);
  if (at) [me.x, me.y] = [at.x, at.y];
  // 다 비웠으면 일부러 떨어지는 일도 없다
  if (d.id !== 'crumble' || d.done) return;
  // 가장자리에서 한 걸음 앞이 비었는데도 계속 민다
  const brink =
    me.moving &&
    !me.dash &&
    step > 0.2 &&
    tileAt(d, { x: me.x + (dx / step) * 9, y: me.y + (dy / step) * 9 }).gone;
  d.lean = brink ? d.lean + dt : 0;
  if (d.lean >= TILE.lean) d.fell = true;
}

function crumble(h: Horde, d: Den): void {
  for (const e of h.events) {
    const add =
      e.type === 'cut' && e.launched
        ? e.heavy
          ? 2
          : 1
        : e.type === 'fly'
          ? 0.6
          : e.type === 'pop'
            ? 4
            : 0;
    if (add === 0 || !('x' in e)) continue;
    const t = tileAt(d, e);
    const old = Math.floor(t.cracks / 2);
    t.cracks += add;
    if (Math.floor(t.cracks / 2) > old && !t.gone) tell(h, 'crack', { x: t.x + 65, y: t.y + 60 });
  }
  for (const [i, t] of d.tiles.entries()) {
    const mid = { x: t.x + TILE.w / 2, y: t.y + TILE.h / 2 };
    if (t.fallAt === 0 && !t.gone && t.cracks >= TILE.life) {
      if (!mayFall(d, i)) t.cracks = TILE.life - 0.01;
      else {
        t.fallAt = h.t + TILE.shake;
        tell(h, 'shake', mid);
      }
    }
    if (t.gone || t.fallAt === 0 || h.t < t.fallAt) continue;
    const on = h.mobs.filter(
      (m) => m.mode !== 'fly' && m.mode !== 'flat' && m.kind !== 'dart' && tileAt(d, m) === t,
    );
    const mine = tileAt(d, h.me) === t;
    t.gone = true;
    tell(h, 'gone', mid);
    for (const m of on) drop(h, d, m);
    if (mine) d.fell = true;
  }
}

function light(h: Horde, d: Den, dt: number): void {
  const { me } = h;
  if (h.events.some((e) => e.type === 'hurt') && d.flame > h.t) d.flame -= LIGHT.hurt;
  for (const t of d.torches) {
    if (gap(t, me) > LIGHT.touch) continue;
    // 곁에 잠깐 서 있어야 옮겨붙는다
    if (!t.lit && d.flame > h.t && (t.warm += dt) >= LIGHT.need) {
      t.lit = true;
      tell(h, 'light', t);
    }
    if (t.lit) d.flame = h.t + LIGHT.ms;
  }
  for (const m of h.mobs) {
    if (!standing(m) || m.mode === 'act' || m.mode === 'tied') continue;
    const t = d.torches.find((o) => o.lit && gap(o, m) < LIGHT.r);
    if (!t) continue;
    const a = toward(t, m);
    m.x = clampX(t.x + Math.cos(a) * LIGHT.r, KINDS[m.kind].r);
    m.y = clampY(t.y + Math.sin(a) * LIGHT.r, KINDS[m.kind].r);
    if (m.mode !== 'go' && m.mode !== 'wind') continue;
    h.turns.delete(m.id);
    m.mode = 'ring';
    m.rest = h.t + 900;
  }
}

function gold(h: Horde, d: Den, dt: number): void {
  for (const m of h.mobs) {
    if (m.kind !== 'gold' || m.hp > 0 || d.got.has(m.id)) continue;
    d.got.add(m.id);
    tell(h, 'gold', m);
    h.queue.push(...kinds(['wrig', GOLD.more]));
  }
  d.lean = gap(h.me, EXIT) < EXIT.r - 4 && !h.me.dash ? d.lean + dt : 0;
}

export function stepDen(h: Horde, d: Den, was: Point, rng: Rng, dt: number): void {
  for (const m of h.mobs) {
    const home = d.homes.get(m.id);
    if (!home || m.mode === 'flat') continue;
    // 무엇에 휩쓸려도 제자리다
    [m.x, m.y] = [home.x, home.y];
    m.kx = m.ky = m.aloft = 0;
    m.mode = m.fuse > 0 ? 'fuse' : 'held';
    m.until = Infinity;
  }
  for (const r of d.rocks) stepRock(h, d, r, dt);
  if (d.id === 'crumble' && !d.done) crumble(h, d);
  ground(h, d, was, dt);
  if (d.id === 'dark') light(h, d, dt);
  if (d.id === 'gold') gold(h, d, dt);
  d.falls = d.falls.filter((f) => h.t < f.at + 500);
  tally(h, d);
  if (d.done || h.over) return;
  // 끝없이 나오는 방은 늘 그만큼 채워 둔다
  if (d.most > 0 && h.queue.length === 0 && h.mobs.filter(alive).length < d.most)
    h.queue.push(rng.chance(0.14) ? 'shell' : 'wrig');
  if (d.id === 'bridge') d.done = gap(h.me, EXIT) < EXIT.r + 6;
  else if (d.id === 'gold') d.done = d.lean >= GOLD.dwell;
  else d.done = d.left === 0 || d.fell;
  // 흔들리던 판은 멎는다
  if (d.done) for (const t of d.tiles) if (!t.gone) t.fallAt = 0;
  if (!d.done || d.id !== 'drums') return;
  // 북이 다 멎었다: 버티던 것이 한꺼번에 날아간다
  tell(h, 'free', h.me);
  scatter(h, h.me, 600, 9);
}
