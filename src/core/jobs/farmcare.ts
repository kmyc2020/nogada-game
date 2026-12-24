/**
 * 밭 돌보기 (PLAN §4.3 ⑤, M3-03): 시간 제한 없는 턴제 퍼즐.
 *
 * 밭(size × size)에 마른 흙·잡초 싹·벌레가 (시드, 날짜, 시각, 밭)으로 정해진 대로 놓인다.
 * 칸을 누를 때마다 손 하나를 써서 그 칸의 일을 한다: 벌레 잡기 > 잡초 뽑기(큰 잡초는 여러 번) > 물 주기.
 * 손을 한 번 쓰면 시간이 한 차례 흐른다(tick): 벌레가 화살표 방향으로 한 칸 가서 그 칸을 갉고
 * (가장자리에서는 되돌아옴), 잡초는 차례 수가 0이 되면 싹 → 큰 잡초, 큰 잡초 → 옆 칸에 싹.
 * 판이 끝나면(손을 다 쓰거나 그만하기) 남은 차례는 손을 놓은 채 흘려 계산한다 — 일찍 그만둬도 이득이 없다.
 *
 * 성과는 누른 칸 순서뿐이고, 코어가 계획 위에서 다시 눌러 보고(재생) 돌봄 점수를 낸다.
 * 돌봄 점수 = 1 − (끝난 밭의 피해 ÷ 아무것도 하지 않았을 때의 피해), 0~1.
 */
import type { FarmcareConfig, GameData } from '../../data';
import { deriveRng } from '../rng';
import { statValue } from '../progression';
import type { GameState } from '../state';
import { palsFor, palUses, type Pal } from './pal';
import { STAT } from '../statIds';

/** 벌레가 가는 방향: 0 위, 1 오른쪽, 2 아래, 3 왼쪽 */
export type BugDir = 0 | 1 | 2 | 3;

export interface FarmcareBug {
  cell: number;
  dir: BugDir;
}

export interface FarmcareCell {
  dry: boolean;
  /** 0 없음, 1 싹, 2 큰 잡초 */
  weed: 0 | 1 | 2;
  /** 잡초가 다음에 자라기(번지기)까지 남은 차례 */
  weedTimer: number;
  /** 큰 잡초를 이미 당긴 횟수 */
  weedTugs: number;
  /** 벌레가 갉은 횟수 */
  bites: number;
}

export interface FarmcareBoard {
  cells: FarmcareCell[];
  bugs: FarmcareBug[];
  /** 흐른 차례 수 */
  turn: number;
}

export interface FarmcarePlan {
  jobId: string;
  fieldId: string;
  size: number;
  actions: number;
  weedGrowTurns: number;
  bigWeedTaps: number;
  penalty: FarmcareConfig['params']['penalty'];
  start: FarmcareBoard;
  /** 펫이 거들기 전의 밭. 돌봄 점수는 이것과 견준다(M8-08e) */
  wild: FarmcareBoard;
  pals: Pal[];
  /** 염소가 잡초를, 금두꺼비가 벌레를 먹어 치운 칸 */
  grazed: number[];
  gulped: number[];
  /** 누른 칸의 오른쪽으로 함께 돌보는 칸 수(사슴뿔 호미, M8-09a) */
  reach: number;
}

/** 미니게임 성과: 누른 칸 순서(손 하나에 하나) */
export interface FarmcareResult {
  taps: number[];
}

/** 누른 칸에서 일어난 일 */
export type TapKind = 'bug' | 'pull' | 'tug' | 'water';

const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;

/** 진행 중인 판(state.jobs.active)의 계획. 진행 중인 밭 돌보기 판이 없으면 null */
export function farmcarePlanFor(state: GameState, data: GameData): FarmcarePlan | null {
  const active = state.jobs.active;
  if (!active || active.jobId !== data.jobs.farmcare.id) return null;
  return makeFarmcarePlan(state, data, active.zoneId, active.day, active.hour);
}

export function makeFarmcarePlan(
  state: GameState,
  data: GameData,
  fieldId: string,
  day: number,
  hour: number,
): FarmcarePlan {
  const config = data.jobs.farmcare;
  const p = config.params;
  const rng = deriveRng(state.meta.seed, config.id, day, hour, fieldId);
  const total = p.size * p.size;
  const cells: FarmcareCell[] = Array.from({ length: total }, () => ({
    dry: false,
    weed: 0,
    weedTimer: 0,
    weedTugs: 0,
    bites: 0,
  }));
  // 칸을 섞어 앞에서부터 나눠 준다(서로 겹치지 않게)
  const order = Array.from({ length: total }, (_, i) => i);
  for (let i = total - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const dry =
    rng.int(p.dry[0], p.dry[1]) + Math.round(statValue(state, data, STAT.farmcareExtraDry));
  const weeds = rng.int(p.weeds[0], p.weeds[1]);
  const bugCount = rng.int(p.bugs[0], p.bugs[1]);
  for (let k = 0; k < dry; k++) cells[order.pop()!]!.dry = true;
  for (let k = 0; k < weeds; k++) {
    const cell = cells[order.pop()!]!;
    cell.weed = 1;
    // 처음 싹들은 자라는 때가 서로 다르다(1 ~ weedGrowTurns 차례 뒤)
    cell.weedTimer = rng.int(1, p.weedGrowTurns);
  }
  const bugs: FarmcareBug[] = [];
  for (let k = 0; k < bugCount; k++) {
    bugs.push({ cell: order.pop()!, dir: rng.int(0, 3) as BugDir });
  }
  const wild: FarmcareBoard = { cells, bugs, turn: 0 };
  const start = cloneBoard(wild);
  const pals = palsFor(state, data, config.id);
  // 금두꺼비는 가까운 벌레부터 삼킨다
  const gulped = start.bugs.splice(0, palUses({ pals }, 'gulp'));
  // 염소는 가장 먼저 크게 자랄 잡초부터 먹는다
  const grazed = cells
    .flatMap((c, i) => (c.weed > 0 ? [i] : []))
    .sort((a, b) => cells[a]!.weedTimer - cells[b]!.weedTimer || a - b)
    .slice(0, palUses({ pals }, 'graze'));
  for (const i of grazed) Object.assign(start.cells[i]!, { weed: 0, weedTimer: 0 });
  return {
    jobId: config.id,
    fieldId,
    size: p.size,
    actions: p.actions,
    weedGrowTurns: p.weedGrowTurns,
    bigWeedTaps: statValue(state, data, STAT.farmcarePull) > 0 ? 1 : p.bigWeedTaps,
    penalty: p.penalty,
    start,
    wild,
    grazed,
    gulped: gulped.map((b) => b.cell),
    pals,
    reach: Math.max(0, Math.round(statValue(state, data, STAT.farmcareReach))),
  };
}

export function cloneBoard(board: FarmcareBoard): FarmcareBoard {
  return {
    cells: board.cells.map((c) => ({ ...c })),
    bugs: board.bugs.map((b) => ({ ...b })),
    turn: board.turn,
  };
}

/** 벌레가 다음 차례에 갈 칸과 방향(가장자리면 돌아선다) */
export function bugNext(size: number, bug: FarmcareBug): FarmcareBug {
  const x = bug.cell % size;
  const y = Math.floor(bug.cell / size);
  let dir = bug.dir;
  let nx = x + DX[dir];
  let ny = y + DY[dir];
  if (nx < 0 || ny < 0 || nx >= size || ny >= size) {
    dir = ((dir + 2) % 4) as BugDir;
    nx = x + DX[dir];
    ny = y + DY[dir];
  }
  return { cell: ny * size + nx, dir };
}

/** 이 칸을 누르면 할 일(할 일이 없으면 null — 손을 쓰지 않는다) */
export function tapKind(plan: FarmcarePlan, board: FarmcareBoard, index: number): TapKind | null {
  const cell = board.cells[index];
  if (!cell) return null;
  if (board.bugs.some((b) => b.cell === index)) return 'bug';
  if (cell.weed === 2) return cell.weedTugs + 1 >= plan.bigWeedTaps ? 'pull' : 'tug';
  if (cell.weed === 1) return 'pull';
  if (cell.dry) return 'water';
  return null;
}

/** 이 칸을 누르면 함께 돌보는 칸들(누른 칸부터) */
export const reachOf = (plan: FarmcarePlan, index: number): number[] =>
  Array.from({ length: plan.reach + 1 }, (_, k) => index + k).filter(
    (i) => Math.floor(i / plan.size) === Math.floor(index / plan.size),
  );

/** 칸 하나를 눌러 일을 하고 한 차례 흘린다. 할 일이 없는 칸이면 null */
export function applyTap(
  plan: FarmcarePlan,
  board: FarmcareBoard,
  index: number,
): { board: FarmcareBoard; kind: TapKind } | null {
  const kind = tapKind(plan, board, index);
  if (!kind) return null;
  const next = cloneBoard(board);
  for (const i of reachOf(plan, index)) {
    const cell = next.cells[i]!;
    const work = tapKind(plan, board, i);
    if (work === 'bug') next.bugs = next.bugs.filter((b) => b.cell !== i);
    else if (work === 'tug') cell.weedTugs += 1;
    else if (work === 'pull') {
      cell.weed = 0;
      cell.weedTimer = 0;
      cell.weedTugs = 0;
    } else if (work === 'water') cell.dry = false;
  }
  return { board: tick(plan, next), kind };
}

/** 시간이 한 차례 흐른다(새 판을 돌려준다) */
export function tick(plan: FarmcarePlan, board: FarmcareBoard): FarmcareBoard {
  const next = cloneBoard(board);
  next.bugs = next.bugs.map((b) => {
    const moved = bugNext(plan.size, b);
    next.cells[moved.cell]!.bites += 1;
    return moved;
  });
  // 번지는 싹은 이번 차례가 끝난 뒤 놓는다(새 싹이 같은 차례에 자라지 않게)
  const spreads: number[] = [];
  next.cells.forEach((cell, i) => {
    if (cell.weed === 0) return;
    cell.weedTimer -= 1;
    if (cell.weedTimer > 0) return;
    cell.weedTimer = plan.weedGrowTurns;
    if (cell.weed === 1) {
      cell.weed = 2;
      cell.weedTugs = 0;
    } else {
      const x = i % plan.size;
      const y = Math.floor(i / plan.size);
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d]!;
        const ny = y + DY[d]!;
        if (nx < 0 || ny < 0 || nx >= plan.size || ny >= plan.size) continue;
        const n = ny * plan.size + nx;
        if (next.cells[n]!.weed === 0 && !spreads.includes(n)) {
          spreads.push(n);
          break;
        }
      }
    }
  });
  for (const n of spreads) {
    const cell = next.cells[n]!;
    cell.weed = 1;
    cell.weedTimer = plan.weedGrowTurns;
    cell.weedTugs = 0;
  }
  next.turn += 1;
  return next;
}

/** 칸마다의 피해(최대 1)의 합 */
export function boardDamage(plan: FarmcarePlan, board: FarmcareBoard): number {
  const pen = plan.penalty;
  return board.cells.reduce((sum, cell, i) => {
    let d = cell.bites * pen.bite;
    if (cell.dry) d += pen.dry;
    if (cell.weed === 1) d += pen.sprout;
    if (cell.weed === 2) d += pen.bigWeed;
    d += board.bugs.filter((b) => b.cell === i).length * pen.bug;
    return sum + Math.min(1, d);
  }, 0);
}

/** 남은 차례를 손을 놓은 채 흘린 마지막 밭 */
export function settleBoard(plan: FarmcarePlan, board: FarmcareBoard): FarmcareBoard {
  let b = board;
  while (b.turn < plan.actions) b = tick(plan, b);
  return b;
}

export interface FarmcareReplay {
  /** 손을 쓴 뒤(남은 차례를 흘리기 전) 밭 */
  board: FarmcareBoard;
  /** 남은 차례까지 흘린 마지막 밭 */
  final: FarmcareBoard;
  kinds: TapKind[];
  /** 돌봄 점수 0~1(소수 둘째 자리) */
  care: number;
}

/** 누른 순서를 계획 위에서 다시 해 본다. 할 일 없는 칸·판 밖·손보다 많은 누름이면 실패 */
export function replayFarmcare(
  plan: FarmcarePlan,
  result: unknown,
): { ok: true; replay: FarmcareReplay } | { ok: false; reason: string } {
  if (typeof result !== 'object' || result === null) return { ok: false, reason: 'shape' };
  const taps = (result as { taps?: unknown }).taps;
  if (!Array.isArray(taps)) return { ok: false, reason: 'shape' };
  if (taps.length > plan.actions) return { ok: false, reason: 'too-many' };
  let board = plan.start;
  const kinds: TapKind[] = [];
  for (const tap of taps) {
    if (!Number.isInteger(tap)) return { ok: false, reason: 'shape' };
    const step = applyTap(plan, board, tap as number);
    if (!step) return { ok: false, reason: 'idle-tap' };
    board = step.board;
    kinds.push(step.kind);
  }
  const final = settleBoard(plan, board);
  return { ok: true, replay: { board, final, kinds, care: careScore(plan, final) } };
}

/** 아무것도 하지 않았을 때의 피해(점수의 기준) */
export function idleDamage(plan: FarmcarePlan): number {
  return boardDamage(plan, settleBoard(plan, plan.wild));
}

export function careScore(plan: FarmcarePlan, final: FarmcareBoard): number {
  const base = idleDamage(plan);
  if (base <= 0) return 1;
  const raw = 1 - boardDamage(plan, final) / base;
  return Math.round(Math.max(0, Math.min(1, raw)) * 100) / 100;
}
