/**
 * 짧은 일의 놀이판 열한 가지(M9-30g, M9-40a)의 규칙. 모두 생각해서 푸는 판이고 늘 풀 수 있게 만든다.
 * 질 일이 없다: 틀려도 다시 하면 되고, 그만두면 그날 다시 와서 할 수 있다.
 */
import type { Rng } from './rng';

export function shuffled<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export type Cell = readonly [number, number];

// ── 조각 메우기 ─────────────────────────────────────────────

export interface FitSetup {
  w: number;
  h: number;
  /** 조각마다의 칸(왼쪽 위 칸이 0,0에 가깝게). 돌리지 않는다 */
  pieces: Cell[][];
}

/** 네모를 3~5칸짜리 조각으로 나눈다 */
export function makeFit(rng: Rng, hard: boolean): FitSetup {
  const w = hard ? 6 : 5;
  const h = 5;
  for (;;) {
    const owner = new Array<number>(w * h).fill(-1);
    const parts: number[][] = [];
    const near = (i: number) =>
      [i % w > 0 ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w].filter(
        (j) => j >= 0 && j < w * h,
      );
    while (owner.includes(-1)) {
      const free = owner.flatMap((o, i) => (o < 0 ? [i] : []));
      // 막다른 칸부터 채워야 한 칸짜리가 덜 남는다
      const open = (i: number) => near(i).filter((j) => owner[j]! < 0).length;
      const from = free.sort((a, b) => open(a) - open(b))[0]!;
      const part = [from];
      owner[from] = parts.length;
      const size = rng.int(3, 5);
      while (part.length < size) {
        const next = rng.pick(
          [...new Set(part.flatMap(near))].filter((j) => owner[j]! < 0).sort((a, b) => a - b),
        );
        if (next === undefined) break;
        owner[next] = parts.length;
        part.push(next);
      }
      parts.push(part);
    }
    if (parts.some((p) => p.length < 3)) continue;
    const pieces = parts.map((p) => {
      const cells = p.map((i): Cell => [i % w, Math.floor(i / w)]);
      const x0 = Math.min(...cells.map((c) => c[0]));
      const y0 = Math.min(...cells.map((c) => c[1]));
      return cells
        .map((c): Cell => [c[0] - x0, c[1] - y0])
        .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    });
    return { w, h, pieces: shuffled(pieces, rng) };
  }
}

/** `at` 칸을 덮으며 놓을 수 있는 자리. 되도록 조각의 첫 칸이 그 칸에 온다 */
export function fitAt(
  { w, h }: FitSetup,
  piece: readonly Cell[],
  at: Cell,
  taken: (x: number, y: number) => boolean,
): Cell | null {
  for (const [dx, dy] of piece) {
    const [ox, oy] = [at[0] - dx, at[1] - dy];
    const ok = piece.every(([x, y]) => {
      const [cx, cy] = [ox + x, oy + y];
      return cx >= 0 && cy >= 0 && cx < w && cy < h && !taken(cx, cy);
    });
    if (ok) return [ox, oy];
  }
  return null;
}

// ── 소리로 찾기 ─────────────────────────────────────────────

export interface HookSetup {
  size: number;
  at: Cell;
}
export const makeHook = (rng: Rng, hard: boolean): HookSetup => {
  const size = hard ? 7 : 6;
  return { size, at: [rng.int(0, size - 1), rng.int(0, size - 1)] };
};
/** 0 찾음, 1 바로 곁(두 칸 안), 2 가까움(네 칸 안), 3 멂 */
export function hear({ at }: HookSetup, x: number, y: number): 0 | 1 | 2 | 3 {
  const d = Math.abs(x - at[0]) + Math.abs(y - at[1]);
  return d === 0 ? 0 : d <= 2 ? 1 : d <= 4 ? 2 : 3;
}

// ── 줄타기 ─────────────────────────────────────────────────

/** 이보다 더 기울면 떨어진다 */
export const LEAN_MAX = 2;
export interface RopeSetup {
  /** 걸음마다 부는 바람(왼쪽 -) */
  gusts: number[];
  /** 한 번씩 쓰는 부채. 크기만큼 기운다 */
  cards: number[];
}
export function makeRope(rng: Rng, hard: boolean): RopeSetup {
  const steps = hard ? 7 : 6;
  const gusts: number[] = [];
  const cards: number[] = [];
  let lean = 0;
  for (let i = 0; i < steps; i++) {
    const gust = rng.int(1, 3) * (rng.int(0, 1) ? 1 : -1);
    const to = rng.int(-LEAN_MAX, LEAN_MAX);
    gusts.push(gust);
    cards.push(to - lean - gust);
    lean = to;
  }
  return { gusts, cards: cards.sort((a, b) => a - b) };
}

// ── 짝 찾기 ─────────────────────────────────────────────────

export interface PairSetup {
  /** 자리마다의 그림 번호 */
  cards: number[];
}
export const makePair = (rng: Rng, hard: boolean): PairSetup => {
  const n = hard ? 8 : 6;
  return { cards: shuffled([...Array(n * 2).keys()], rng).map((i) => i % n) };
};

// ── 물길 잇기 ───────────────────────────────────────────────

/** 트인 쪽: 위 1, 오른쪽 2, 아래 4, 왼쪽 8 */
export const turn = (mask: number): number => ((mask << 1) | (mask >> 3)) & 15;
const DIRS: readonly (readonly [number, number, number, number])[] = [
  [0, -1, 1, 4],
  [1, 0, 2, 8],
  [0, 1, 4, 1],
  [-1, 0, 8, 2],
];
export interface PipeSetup {
  size: number;
  /** 칸마다 트인 쪽. 물은 첫 칸의 왼쪽에서 들어와 마지막 칸의 오른쪽으로 나간다 */
  tiles: number[];
}
export function wetTiles({ size, tiles }: PipeSetup): { wet: Set<number>; done: boolean } {
  const wet = new Set<number>();
  if (!(tiles[0]! & 8)) return { wet, done: false };
  const queue = [0];
  wet.add(0);
  while (queue.length > 0) {
    const i = queue.shift()!;
    for (const [dx, dy, out, into] of DIRS) {
      const [x, y] = [(i % size) + dx, Math.floor(i / size) + dy];
      const j = y * size + x;
      if (x < 0 || y < 0 || x >= size || y >= size || wet.has(j)) continue;
      if (tiles[i]! & out && tiles[j]! & into) {
        wet.add(j);
        queue.push(j);
      }
    }
  }
  const last = size * size - 1;
  return { wet, done: wet.has(last) && !!(tiles[last]! & 2) };
}
export function makePipe(rng: Rng, hard: boolean): PipeSetup {
  const size = hard ? 6 : 5;
  for (;;) {
    // 구불구불한 길을 하나 낸다
    const path = [0];
    const seen = new Set(path);
    while (path.at(-1) !== size * size - 1) {
      const i = path.at(-1)!;
      const open = DIRS.flatMap(([dx, dy]) => {
        const [x, y] = [(i % size) + dx, Math.floor(i / size) + dy];
        const j = y * size + x;
        return x >= 0 && y >= 0 && x < size && y < size && !seen.has(j) ? [j] : [];
      });
      const next = rng.pick(open);
      if (next === undefined) break;
      path.push(next);
      seen.add(next);
    }
    if (path.at(-1) !== size * size - 1 || path.length < size * 2 + 1) continue;
    const tiles = Array.from({ length: size * size }, () => rng.pick([5, 3, 3, 7])!);
    path.forEach((i, k) => {
      const mask = (from: number | undefined, edge: number) => {
        if (from === undefined) return edge;
        return DIRS.find(([dx, dy]) => i + dx + dy * size === from)![2];
      };
      tiles[i] = mask(path[k - 1], 8) | mask(path[k + 1], 2);
    });
    const solved = [...tiles];
    for (let i = 0; i < tiles.length; i++)
      for (let n = rng.int(0, 3); n > 0; n--) tiles[i] = turn(tiles[i]!);
    if (!wetTiles({ size, tiles }).done && wetTiles({ size, tiles: solved }).done)
      return { size, tiles };
  }
}

// ── 장단 외우기 ─────────────────────────────────────────────

export interface BeatSetup {
  /** 두드리는 곳의 차례. 앞에서부터 `rounds`만큼씩 늘어난다 */
  beats: number[];
  rounds: number[];
}
export const makeBeat = (rng: Rng, hard: boolean): BeatSetup => {
  const rounds = hard ? [4, 5, 7] : [3, 4, 6];
  const beats: number[] = [];
  while (beats.length < rounds.at(-1)!) {
    const next = rng.int(0, 3);
    // 같은 곳이 세 번 잇달으면 세기만 어렵다
    if (beats.length < 2 || beats.at(-1) !== next || beats.at(-2) !== next) beats.push(next);
  }
  return { beats, rounds };
};

// ── 저울 ───────────────────────────────────────────────────

export interface WeighSetup {
  n: number;
  light: number;
  /** 저울을 쓸 수 있는 횟수 */
  tries: number;
}
export const makeWeigh = (rng: Rng, hard: boolean): WeighSetup => {
  const n = 9;
  return { n, light: rng.int(0, n - 1), tries: hard ? 2 : 3 };
};
/** 저울질 뒤에도 가벼운 것일 수 있는 것들. up = 가벼워 올라간 쪽 */
export function suspects(
  before: readonly number[],
  left: readonly number[],
  right: readonly number[],
  up: 'left' | 'right' | null,
): number[] {
  return before.filter((i) =>
    up === 'left'
      ? left.includes(i)
      : up === 'right'
        ? right.includes(i)
        : !left.includes(i) && !right.includes(i),
  );
}

// ── 똑같이 나누기 ───────────────────────────────────────────

export interface CutSetup {
  /** 가운데가 (0,0)인 볼록한 덩어리 */
  shape: [number, number][];
  /** 양쪽에 같은 수가 가야 하는 것 */
  nuts: [number, number][];
}
export interface CutLine {
  /** 15도씩 */
  turn: number;
  /** 가운데에서 비킨 거리(4씩) */
  off: number;
}
export const CUT_TURN = Math.PI / 12;
export const CUT_STEP = 4;
/** 이만큼까지는 똑같은 것으로 친다 */
export const CUT_SLACK = 0.03;
/** 선의 어느 쪽인지(+면 한쪽) */
export const sideOf = ({ turn: k, off }: CutLine, [x, y]: readonly [number, number]): number =>
  x * Math.cos(k * CUT_TURN) + y * Math.sin(k * CUT_TURN) - off * CUT_STEP;

const areaOf = (p: readonly (readonly [number, number])[]): number =>
  Math.abs(
    p.reduce((n, [x, y], i) => {
      const [a, b] = p[(i + 1) % p.length]!;
      return n + x * b - a * y;
    }, 0) / 2,
  );
/** + 쪽의 몫(0~1) */
export function shareOf(shape: CutSetup['shape'], line: CutLine): number {
  const out: [number, number][] = [];
  shape.forEach((p, i) => {
    const q = shape[(i + 1) % shape.length]!;
    const a = sideOf(line, p);
    const b = sideOf(line, q);
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return areaOf(out) / areaOf(shape);
}
export const cutFair = (s: CutSetup, line: CutLine): boolean =>
  Math.abs(shareOf(s.shape, line) - 0.5) <= CUT_SLACK &&
  s.nuts.filter((n) => sideOf(line, n) > 0).length * 2 === s.nuts.length;

export function makeCut(rng: Rng, hard: boolean): CutSetup {
  for (;;) {
    const n = 11;
    const [ax, ay] = [rng.int(95, 135), rng.int(75, 105)];
    const skew = rng.next() * 0.5 - 0.25;
    const shape = Array.from({ length: n }, (_, i): [number, number] => {
      const a = (i / n) * Math.PI * 2;
      const r = 0.82 + rng.next() * 0.18;
      const y = Math.sin(a) * ay * r;
      return [Math.cos(a) * ax * r + y * skew + 14, y];
    });
    // 답이 되는 선을 먼저 정하고, 그 양쪽에 똑같이 올린다
    const turnTo = rng.int(1, 11);
    const offs = Array.from({ length: 41 }, (_, i) => i - 20);
    const off = offs.sort(
      (a, b) =>
        Math.abs(shareOf(shape, { turn: turnTo, off: a }) - 0.5) -
        Math.abs(shareOf(shape, { turn: turnTo, off: b }) - 0.5),
    )[0]!;
    const line = { turn: turnTo, off };
    const nuts: [number, number][] = [];
    const want = hard ? 3 : 2;
    for (let tries = 0; tries < 400 && nuts.length < want * 2; tries++) {
      const p: [number, number] = [rng.int(-100, 120), rng.int(-80, 80)];
      const side = sideOf(line, p);
      const mine = nuts.filter((q) => sideOf(line, q) > 0 === side > 0).length;
      const inside = shape.every(([x, y], i) => {
        const [a, b] = shape[(i + 1) % n]!;
        const len = Math.hypot(a - x, b - y);
        return ((a - x) * (p[1] - y) - (b - y) * (p[0] - x)) / len > 16;
      });
      if (!inside || Math.abs(side) < 16 || mine >= want) continue;
      if (nuts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 30)) continue;
      nuts.push(p);
    }
    const setup = { shape, nuts };
    // 처음 놓인 선으로 바로 되면 재미없다
    if (nuts.length === want * 2 && cutFair(setup, line) && !cutFair(setup, { turn: 0, off: 0 }))
      return setup;
  }
}

// ── 엉킨 줄 풀기 ────────────────────────────────────────────

export interface KnotSetup {
  n: number;
  /** 매듭끼리 이은 줄 */
  lines: [number, number][];
  /** 자리마다 있는 매듭. 자리는 둥글게 놓인다 */
  spots: number[];
}
/** 서로 겹치는 줄의 쌍 수 */
export function crossings({ lines }: Pick<KnotSetup, 'lines'>, spots: readonly number[]): number {
  const at = lines.map(([a, b]) => {
    const [p, q] = [spots.indexOf(a), spots.indexOf(b)];
    return [Math.min(p, q), Math.max(p, q)] as const;
  });
  let n = 0;
  at.forEach(([a, b], i) => {
    for (const [c, d] of at.slice(i + 1))
      if ((a < c && c < b && b < d) || (c < a && a < d && d < b)) n++;
  });
  return n;
}
export function makeKnot(rng: Rng, hard: boolean): KnotSetup {
  const n = hard ? 8 : 7;
  const order = [...Array(n).keys()];
  const lines: [number, number][] = order.map((i) => [i, (i + 1) % n]);
  const chords = shuffled(
    order.flatMap((a) =>
      order
        .filter((b) => b > a + 1 && !(a === 0 && b === n - 1))
        .map((b): [number, number] => [a, b]),
    ),
    rng,
  );
  for (const c of chords)
    if (lines.length < n + 3 && crossings({ lines: [...lines, c] }, order) === 0) lines.push(c);
  // 바깥 줄 하나는 빼서 답이 둥근 차례 하나로만 정해지지 않게 한다
  lines.splice(rng.int(0, n - 1), 1);
  for (;;) {
    const spots = shuffled(order, rng);
    if (crossings({ lines }, spots) >= 4) return { n, lines, spots };
  }
}

// ── 됫박 재기 ───────────────────────────────────────────────

export interface JugSetup {
  sizes: [number, number];
  goal: number;
  /** 가장 빨리 하면 몇 번 */
  best: number;
}
export type JugMove = 'fill0' | 'fill1' | 'pour0' | 'pour1' | 'move0' | 'move1';
export const JUG_MOVES: readonly JugMove[] = ['fill0', 'fill1', 'pour0', 'pour1', 'move0', 'move1'];
export function jugStep(
  sizes: readonly [number, number],
  [a, b]: readonly [number, number],
  move: JugMove,
): [number, number] {
  if (move === 'fill0') return [sizes[0], b];
  if (move === 'fill1') return [a, sizes[1]];
  if (move === 'pour0') return [0, b];
  if (move === 'pour1') return [a, 0];
  if (move === 'move0') {
    const n = Math.min(a, sizes[1] - b);
    return [a - n, b + n];
  }
  const n = Math.min(b, sizes[0] - a);
  return [a + n, b - n];
}
/** 물을 `goal`만큼 담는 가장 짧은 길. 없으면 Infinity */
export function jugBest(sizes: readonly [number, number], goal: number): number {
  const seen = new Map<string, number>([['0,0', 0]]);
  const queue: [number, number][] = [[0, 0]];
  while (queue.length > 0) {
    const now = queue.shift()!;
    const d = seen.get(now.join())!;
    if (now.includes(goal)) return d;
    for (const m of JUG_MOVES) {
      const next = jugStep(sizes, now, m);
      if (seen.has(next.join())) continue;
      seen.set(next.join(), d + 1);
      queue.push(next);
    }
  }
  return Infinity;
}
export function makeJug(rng: Rng, hard: boolean): JugSetup {
  const all: JugSetup[] = [];
  for (let a = 4; a <= 9; a++)
    for (let b = 3; b < a; b++)
      for (let goal = 1; goal < a; goal++) {
        const best = jugBest([a, b], goal);
        if (best >= (hard ? 6 : 4) && best <= (hard ? 8 : 6))
          all.push({ sizes: [a, b], goal, best });
      }
  return rng.pick(all)!;
}

// ── 거짓말 가리기(M9-40a) ───────────────────────────────────

/** 한마디. is·not·either는 누가 그랬는지, true·lie는 남의 말을 두고 하는 말 */
export type Claim =
  | { kind: 'is' | 'not' | 'true' | 'lie'; who: number }
  | { kind: 'either'; who: number; or: number };
export interface TruthCase {
  claims: Claim[];
  /** 그런 사람과 참말을 한 사람. 이 한 쌍만 말이 된다 */
  culprit: number;
  honest: number;
}
export interface TruthSetup {
  /** 맞혀야 하는 수 */
  need: number;
  cases: TruthCase[];
}

/** culprit이 그랬고 honest만 참말을 했다고 치면 그 말이 맞나 */
const holds = (c: Claim, culprit: number, honest: number): boolean => {
  switch (c.kind) {
    case 'is':
      return c.who === culprit;
    case 'not':
      return c.who !== culprit;
    case 'either':
      return c.who === culprit || c.or === culprit;
    case 'true':
      return c.who === honest;
    case 'lie':
      return c.who !== honest;
  }
};

/** 참말이 딱 하나가 되는 (그런 사람, 참말한 사람) 모두 */
export function truths(claims: readonly Claim[]): { culprit: number; honest: number }[] {
  const all = claims.map((_, i) => i);
  return all.flatMap((culprit) =>
    all
      .filter((honest) => claims.every((c, i) => holds(c, culprit, honest) === (i === honest)))
      .map((honest) => ({ culprit, honest })),
  );
}

export function makeTruth(rng: Rng, hard: boolean): TruthSetup {
  const n = hard ? 4 : 3;
  const need = hard ? 3 : 2;
  const cases: TruthCase[] = [];
  // 틀리면 다음 이야기로 넘어가므로 넉넉히 만들어 둔다
  while (cases.length < 12) {
    const claims = Array.from({ length: n }, (_, i): Claim => {
      const others = shuffled(
        [...Array(n).keys()].filter((k) => k !== i),
        rng,
      );
      const roll = rng.int(0, 9);
      // 남의 말을 두고 하는 말은 첫 이야기에는 나오지 않는다
      if (roll >= 7 && cases.length > 0)
        return { kind: roll === 7 ? 'true' : 'lie', who: others[0]! };
      if (roll >= 5 && n > 3) return { kind: 'either', who: others[0]!, or: others[1]! };
      return { kind: roll % 2 ? 'is' : 'not', who: roll < 2 ? i : others[0]! };
    });
    const found = truths(claims);
    const same = new Set(claims.map((c) => JSON.stringify(c))).size < n;
    if (found.length === 1 && !same) cases.push({ claims, ...found[0]! });
  }
  return { need, cases };
}
