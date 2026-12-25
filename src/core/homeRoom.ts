/**
 * 걸어 다니는 우리 집의 칸(M9-40b): 벽과 바닥, 붙박이 살림, 놓을 수 있는 자리.
 * 한 장의 모눈에 방(1~5줄) → 마루(6~8) → 마당(9~12)이 아래로 이어지고, 다락(14~17)은 사다리로 오른다.
 */
import type { GameData } from '../data';
import type { RejectReason } from './events';
import type { HomeState } from './home';
import { roomPieces } from './fair';
import { heartsOf, talkedTo } from './neighbors';
import { createRng } from './rng';
import type { GameState } from './state';

export type Cell = readonly [number, number];
export const HOME_COLS = 8;
/** 벽 줄: 방과 다락 */
export const WALL_ROW = 0;
export const LOFT_WALL = 14;
/** 사다리의 아래위 */
export const LADDER: { low: Cell; high: Cell } = { low: [7, 3], high: [7, 15] };

export type FixtureKind = 'bed' | 'chest' | 'stove' | 'mirror' | 'ladder';
/** 붙박이. 옮기거나 치울 수 없다 */
const FIXED: { kind: FixtureKind; cells: Cell[] }[] = [
  {
    kind: 'bed',
    cells: [
      [0, 1],
      [1, 1],
      [0, 2],
      [1, 2],
    ],
  },
  { kind: 'chest', cells: [[3, 1]] },
  { kind: 'stove', cells: [[5, 1]] },
  { kind: 'mirror', cells: [[7, 1]] },
];

export const hasLoft = (wide: number): boolean => wide >= 3;
export const fixtures = (wide: number) =>
  hasLoft(wide) ? [...FIXED, { kind: 'ladder' as const, cells: [LADDER.low, LADDER.high] }] : FIXED;

/** 방에서 이어진 바닥의 마지막 줄. 그 가운데가 드나드는 문이다 */
export const lastRow = (wide: number): number => (wide >= 2 ? 12 : wide >= 1 ? 8 : 5);
export const doorCell = (wide: number): Cell => [3, lastRow(wide)];

const inCols = (c: number) => Number.isInteger(c) && c >= 0 && c < HOME_COLS;
export const isWallCell = (wide: number, [c, r]: Cell): boolean =>
  inCols(c) && (r === WALL_ROW || (hasLoft(wide) && r === LOFT_WALL));
export const isFloorCell = (wide: number, [c, r]: Cell): boolean =>
  inCols(c) &&
  Number.isInteger(r) &&
  ((r >= 1 && r <= lastRow(wide)) || (hasLoft(wide) && r > LOFT_WALL && r <= 17));

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const keyOf = ([c, r]: Cell) => r * HOME_COLS + c;

export const pieceAt = (state: GameState, cell: Cell): string | null =>
  Object.keys(state.home.put).find((id) => same(state.home.put[id]!, cell)) ?? null;

/** 드나들 때 비워 두는 칸: 문 앞과 붙박이가 놓인 칸 */
const isKept = (wide: number, cell: Cell) =>
  same(doorCell(wide), cell) || fixtures(wide).some((f) => f.cells.some((x) => same(x, cell)));

/** 문에서 걸어 닿지 못하는 빈 바닥의 수. 이불은 밟고 지나간다 */
function cutOff(wide: number, put: HomeState['put']): number {
  const shut = new Set(Object.values(put).map(keyOf));
  for (const f of fixtures(wide)) if (f.kind !== 'bed') for (const x of f.cells) shut.add(keyOf(x));
  const open = new Set<number>();
  for (let r = 1; r <= 17; r++)
    for (let c = 0; c < HOME_COLS; c++)
      if (isFloorCell(wide, [c, r]) && !shut.has(keyOf([c, r]))) open.add(keyOf([c, r]));
  // 다락은 사다리 바로 옆 칸으로 올라선다
  const starts: Cell[] = [doorCell(wide), ...(hasLoft(wide) ? [[6, 15] as const] : [])];
  const queue = starts.filter((s) => open.delete(keyOf(s)));
  for (const [c, r] of queue)
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const next: Cell = [c + dc, r + dr];
      if (inCols(next[0]) && open.delete(keyOf(next))) queue.push(next);
    }
  return open.size;
}

/** 여기에 놓을 수 있는지. 자리만 본다 */
export function cellBlock(state: GameState, piece: string, at: Cell): RejectReason | null {
  const { wide, put } = state.home;
  const wall = isWallCell(wide, at);
  if (!wall && !isFloorCell(wide, at)) return 'no-spot';
  const there = pieceAt(state, at);
  if ((there && there !== piece) || isKept(wide, at)) return 'no-spot';
  // 사다리 옆이 막히면 다락에 오르내리지 못한다
  if (hasLoft(wide) && (same(at, [6, 15]) || same(at, [6, 3]))) return 'no-spot';
  if (wall) return null;
  const { [piece]: _, ...rest } = put;
  return cutOff(wide, { ...rest, [piece]: [at[0], at[1]] }) > cutOff(wide, rest) ? 'no-spot' : null;
}

export function putBlock(
  state: GameState,
  data: GameData,
  piece: string,
  at: Cell | null,
): RejectReason | null {
  if (!at) return null;
  if (!roomPieces(state, data).some((p) => p.id === piece && p.owned)) return 'locked';
  return cellBlock(state, piece, at);
}

/** 고르지 않고 놓을 때의 자리: 바닥을 위에서부터, 없으면 벽 */
export function freeCell(state: GameState, piece: string): Cell | null {
  for (const rows of [Array.from({ length: 17 }, (_, i) => i + 1), [WALL_ROW, LOFT_WALL]])
    for (const r of rows)
      for (let c = 0; c < HOME_COLS; c++) if (!cellBlock(state, piece, [c, r])) return [c, r];
  return null;
}

/** 다음에 넓힐 곳. 다 넓혔으면 null */
export const nextWiden = (state: GameState, data: GameData) =>
  data.fair.home[state.home.wide] ?? null;

/** 놀러 온 이웃. 친한(하트 둘) 이웃 가운데 하나가 사흘에 한 번쯤 온다. 주고받는 것은 없다 */
export function homeGuest(state: GameState, data: GameData) {
  const friends = data.neighbors.people.filter(
    (n) =>
      n.region === state.player.regionId &&
      talkedTo(state, n.id) &&
      heartsOf(state, data, n.id) >= 2,
  );
  const rng = createRng(state.meta.seed, 'home-guest', state.clock.day);
  return rng.int(1, 3) === 1 && friends.length > 0 ? rng.pick(friends)! : null;
}
