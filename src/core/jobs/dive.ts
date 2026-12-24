/**
 * 섬 물질 (PLAN §4.3, M6-04): 숨과 욕심을 저울질하는 잠수. 시간 제한이 없다.
 *
 * 바다(cols × rows)의 맨 윗줄(0)은 물 위다. 한 칸 움직일 때마다 숨을 1 쓴다.
 * - 보이는 것(미역·소라…)은 그 칸에 들어가면 저절로 망사리에 담긴다.
 * - 돌무더기는 그 칸에서 '캐기'를 해야(숨 digCost) 무엇이 나오는지 안다. 깊을수록 좋은 것이 나온다.
 * - 해파리 칸은 숨을 더 뺏고, 공기 방울은 한 번 숨을 채워 준다. 바위는 지나갈 수 없다.
 * - 망사리에 heavyFrom개 넘게 담으면 위로 올라갈 때 숨이 1 더 든다.
 * 물 위로 나오면 담은 것이 내 것이 되고 숨이 가득 찬다. 물속에서 숨이 다하면 담은 것의 절반을 놓치고 떠오른다.
 * 한 판에 dives번 들어간다. 성과는 움직임 순서뿐이고 코어가 같은 규칙으로 다시 해 본다(재생).
 */
import type { DiveSite, GameData } from '../../data';
import { hasTrick } from '../fame';
import { legendSight, omenFor, rollLegend, type LegendOmen } from '../legends';
import { statValue } from '../progression';
import { palsFor, palUses, type Pal } from './pal';
import { rollFind, type Find } from '../rarity';
import { deriveRng, type Rng } from '../rng';
import type { GameState } from '../state';
import { STAT } from '../statIds';

export type DiveCell =
  | { kind: 'water' }
  | { kind: 'rock' }
  | { kind: 'item'; item: string }
  | { kind: 'pile'; item: string }
  | { kind: 'jelly' }
  | { kind: 'bubble' }
  /** 용궁 문(M8-07f): 숨이 need보다 많이 남았을 때 들어가면 열린다 */
  | { kind: 'gate'; item: string; need: number };

export interface DivePlan {
  jobId: string;
  siteId: string;
  cols: number;
  /** 물 위 줄까지 센 줄 수 */
  rows: number;
  dives: number;
  breath: number;
  /** 숨을 나눠 주는 펫(M8-08e) */
  pals: Pal[];
  digCost: number;
  jellyCost: number;
  /** 해파리에 쏘이지 않는다(허물 물옷, M8-09a) */
  stingproof?: true;
  /** 숨이 닳지 않는다(하늘 고래, M8-06d) */
  gill?: true;
  /** 돌무더기 속이 보인다(용 구슬 물옷, M8-06b) */
  pearl?: true;
  bubbleGain: number;
  heavyFrom: number;
  /** 처음 들어가는 줄(열) */
  start: number;
  cells: DiveCell[];
  /** 빛나는 것(M8-07a): at번 칸. 에픽은 깊은 곳 돌무더기 속에 있다 */
  find?: Find & { at: number };
  /** 물길 타기(M8-07f 비법 행위): 숨 하나로 가는 칸 수. 모르면 0 */
  glide: number;
  /** 전설의 징조: 깊은 데서 종소리가 들린다 */
  omen?: LegendOmen;
}

/** 위·아래·왼쪽·오른쪽으로 한 칸, P = 캐기, 소문자 = 물길 타기 */
type Dir = 'U' | 'D' | 'L' | 'R';
export type DiveMove = Dir | 'P' | Lowercase<Dir>;
export interface DiveResult {
  moves: string;
}

export interface DiveState {
  col: number;
  row: number;
  breath: number;
  /** 남은 물질 횟수(지금 하는 것까지) */
  divesLeft: number;
  /** 망사리(아직 물 위로 못 가져온 것) */
  bag: string[];
  /** 물 위로 가져온 것 */
  kept: string[];
  cells: DiveCell[];
  /** 이번 물질에서 물길을 탔는지 */
  glided: boolean;
  /** 숨이 모자라 용궁 문이 안 열린 적이 있는지 */
  shut: boolean;
  over: boolean;
}

/** 방금 한 움직임에서 생긴 일(그림·소식용) */
export interface DiveStep {
  state: DiveState;
  got: string | null;
  stung: boolean;
  aired: boolean;
  /** 물 위로 나와 담은 것을 챙김 */
  surfaced: boolean;
  /** 숨이 다해 놓친 것 */
  dropped: string[] | null;
  /** 용궁 문: 열림 / 안 열림 */
  gate?: 'open' | 'shut';
}

const DELTA: Record<Dir, readonly [number, number]> = {
  U: [0, -1],
  D: [0, 1],
  L: [-1, 0],
  R: [1, 0],
};

export function divePlanFor(state: GameState, data: GameData): DivePlan | null {
  const active = state.jobs.active;
  if (!active || active.jobId !== data.jobs.dive.id) return null;
  return makeDivePlan(state, data, active.zoneId, active.day, active.hour);
}

const roll = (rng: Rng, table: DiveSite['bands'][number]['items']): string => {
  const total = table.reduce((n, e) => n + e.weight, 0);
  let x = rng.next() * total;
  for (const e of table) {
    x -= e.weight;
    if (x < 0) return e.item;
  }
  return table[table.length - 1]!.item;
};

export function makeDivePlan(
  state: GameState,
  data: GameData,
  siteId: string,
  day: number,
  hour: number,
): DivePlan {
  const config = data.jobs.dive;
  const p = config.params;
  const { bands } = data.reefById[siteId]!;
  const rng = deriveRng(state.meta.seed, config.id, day, hour, siteId);
  const { cols, rows } = p;
  const start = Math.floor(cols / 2);
  const cells: DiveCell[] = Array.from({ length: cols * rows }, () => ({ kind: 'water' }));
  for (let row = 1; row < rows; row++) {
    const band = bands.find((b) => row >= b.depth[0] && row <= b.depth[1])!;
    for (let col = 0; col < cols; col++) {
      // 들어가는 자리 바로 아래는 비워 둔다
      if (row === 1 && col === start) continue;
      const x = rng.next();
      const c = band.chance;
      let cell: DiveCell = { kind: 'water' };
      if (x < c.item) cell = { kind: 'item', item: roll(rng, band.items) };
      else if (x < c.item + c.pile) cell = { kind: 'pile', item: roll(rng, band.piles) };
      else if (x < c.item + c.pile + c.jelly) cell = { kind: 'jelly' };
      else if (x < c.item + c.pile + c.jelly + c.bubble) cell = { kind: 'bubble' };
      else if (x < c.item + c.pile + c.jelly + c.bubble + c.rock) cell = { kind: 'rock' };
      cells[row * cols + col] = cell;
    }
    // 바위가 한 줄을 다 막지 않게 들어간 줄은 늘 틔운다
    const gate = row * cols + rng.int(0, cols - 1);
    if (cells[gate]!.kind === 'rock') cells[gate] = { kind: 'water' };
    const under = row * cols + start;
    if (cells[under]!.kind === 'rock') cells[under] = { kind: 'water' };
  }
  const pals = palsFor(state, data, config.id);
  const safe = statValue(state, data, STAT.diveStingproof) > 0;
  const breath = Math.floor(statValue(state, data, STAT.diveBreath)) + palUses({ pals }, 'breath');
  const sight = legendSight(state, data, config.id, siteId, day, hour);
  const legend =
    sight &&
    'breath' in sight.def.how &&
    sight.match.site &&
    sight.match.when &&
    sight.match.how !== false
      ? rollLegend(state, data, sight.def, day, hour)
      : null;
  const omen = sight ? omenFor(state, data, sight) : null;
  const found = rollFind(state, data, config.id, siteId, { key: [day, hour] });
  let find: DivePlan['find'];
  if (legend && sight && 'breath' in sight.def.how) {
    const { how } = sight.def;
    const hide = deriveRng(state.meta.seed, 'legend.dive', day, hour, siteId);
    const col = Math.max(0, Math.min(cols - 1, start + hide.int(-1, 1)));
    const at = how.row * cols + col;
    cells[at] = { kind: 'gate', item: legend.itemId, need: breath * how.breath };
    // 문까지 가는 길을 틔운다
    for (let row = 1; row < how.row; row++)
      if (cells[row * cols + col]!.kind === 'rock') cells[row * cols + col] = { kind: 'water' };
    find = { ...legend, at };
  } else if (found) {
    const hide = deriveRng(state.meta.seed, 'find.dive', day, hour, siteId);
    const top = data.rarity.dive.minRow[found.grade === 'epic' ? 'epic' : 'rare'];
    const spots = cells
      .map((c, i) => ({ c, i }))
      .filter(({ c, i }) => {
        return i >= top * cols && c.kind !== 'rock' && c.kind !== 'bubble';
      });
    const { i } = spots[hide.int(0, spots.length - 1)]!;
    cells[i] = { kind: found.grade === 'epic' ? 'pile' : 'item', item: found.itemId };
    find = { ...found, at: i };
  }
  return {
    jobId: config.id,
    siteId,
    cols,
    rows,
    dives: p.dives + Math.round(statValue(state, data, STAT.diveExtraDive)),
    breath,
    pals,
    digCost: p.digCost,
    jellyCost: safe ? 0 : p.jellyCost,
    ...(safe && { stingproof: true }),
    ...(palUses({ pals }, 'gill') > 0 && { gill: true as const }),
    ...(statValue(state, data, STAT.divePearl) > 0 && { pearl: true }),
    bubbleGain: p.bubbleGain,
    heavyFrom: p.heavyFrom,
    start,
    cells,
    ...(find && { find }),
    glide: hasTrick(state, data, config.id, 2) ? p.glide : 0,
    ...(omen && { omen }),
  };
}

export const startDive = (plan: DivePlan): DiveState => ({
  col: plan.start,
  row: 0,
  breath: plan.breath,
  divesLeft: plan.dives,
  bag: [],
  kept: [],
  cells: plan.cells,
  glided: false,
  shut: false,
  over: false,
});

export const cellAt = (plan: DivePlan, s: DiveState, col: number, row: number): DiveCell | null =>
  col < 0 || row < 0 || col >= plan.cols || row >= plan.rows
    ? null
    : s.cells[row * plan.cols + col]!;

/** 이 움직임에 드는 숨. 할 수 없는 움직임이면 null(숨을 쓰지 않는다) */
export function moveCost(plan: DivePlan, s: DiveState, move: DiveMove): number | null {
  const cost = breathFor(plan, s, move);
  // 하늘 고래와 함께면 숨이 닳지 않는다(M8-06d)
  return cost !== null && plan.gill ? 0 : cost;
}

function breathFor(plan: DivePlan, s: DiveState, move: DiveMove): number | null {
  if (s.over) return null;
  if (move === 'P') return cellAt(plan, s, s.col, s.row)?.kind === 'pile' ? plan.digCost : null;
  if (isGlide(move)) return glidePath(plan, s, move).length > 0 ? 1 : null;
  const [dx, dy] = DELTA[move];
  const to = cellAt(plan, s, s.col + dx, s.row + dy);
  if (!to || to.kind === 'rock') return null;
  // 물 위에서 옆으로 가는 것은 숨이 들지 않는다
  if (s.row === 0 && move !== 'D') return 0;
  const heavy = move === 'U' && s.bag.length >= plan.heavyFrom ? 1 : 0;
  return 1 + heavy + (to.kind === 'jelly' ? plan.jellyCost : 0);
}

export const isGlide = (move: DiveMove): move is Lowercase<Dir> => 'udlr'.includes(move);

/** 물길을 타고 지나는 칸들. 바위나 끝에서 멈추고, 물 위로 나오면 거기서 끝난다. 탈 수 없으면 빈 목록 */
export function glidePath(plan: DivePlan, s: DiveState, move: Lowercase<Dir>): number[] {
  if (s.glided || (s.row === 0 && move !== 'd')) return [];
  const [dx, dy] = DELTA[move.toUpperCase() as Dir];
  const out: number[] = [];
  for (let k = 1; k <= plan.glide; k++) {
    const row = s.row + dy * k;
    const to = cellAt(plan, s, s.col + dx * k, row);
    if (!to || to.kind === 'rock') break;
    out.push(row * plan.cols + s.col + dx * k);
    if (row === 0) break;
  }
  return out;
}

export function stepDive(plan: DivePlan, s: DiveState, move: DiveMove): DiveStep | null {
  const cost = moveCost(plan, s, move);
  if (cost === null) return null;
  const next: DiveState = { ...s, bag: [...s.bag], kept: [...s.kept], cells: [...s.cells] };
  const out: DiveStep = {
    state: next,
    got: null,
    stung: false,
    aired: false,
    surfaced: false,
    dropped: null,
  };
  next.breath -= cost;
  if (isGlide(move)) {
    const path = glidePath(plan, s, move);
    const end = path.pop()!;
    // 지나는 길에 있는 것도 담는다. 해파리는 빠르게 지나쳐 쏘이지 않는다
    for (const i of path) {
      const c = next.cells[i]!;
      if (c.kind !== 'item') continue;
      out.got = c.item;
      next.bag.push(c.item);
      next.cells[i] = { kind: 'water' };
    }
    next.glided = true;
    next.col = end % plan.cols;
    next.row = Math.floor(end / plan.cols);
  } else if (move !== 'P') {
    const [dx, dy] = DELTA[move];
    next.col += dx;
    next.row += dy;
  }
  const at = next.row * plan.cols + next.col;
  const cell = next.cells[at]!;
  if (next.row === 0) {
    if (s.row === 0) return out;
    out.surfaced = true;
    surface(plan, next);
    return out;
  }
  if (cell.kind === 'item' || (cell.kind === 'pile' && move === 'P')) {
    out.got = cell.item;
    next.bag.push(cell.item);
    next.cells[at] = { kind: 'water' };
  } else if (cell.kind === 'bubble') {
    out.aired = true;
    next.breath = Math.min(plan.breath, next.breath + plan.bubbleGain);
    next.cells[at] = { kind: 'water' };
  } else if (cell.kind === 'gate') {
    if (next.breath > cell.need) {
      out.gate = 'open';
      out.got = cell.item;
      next.bag.push(cell.item);
      next.cells[at] = { kind: 'water' };
    } else {
      out.gate = 'shut';
      next.shut = true;
    }
  } else if (cell.kind === 'jelly' && !isGlide(move) && !plan.stingproof) out.stung = true;
  if (next.breath <= 0) {
    // 먼저 담은 것부터 절반만 쥐고 떠오른다
    const hold = Math.floor(next.bag.length / 2);
    out.dropped = next.bag.slice(hold);
    next.bag = next.bag.slice(0, hold);
    next.row = 0;
    surface(plan, next);
  }
  return out;
}

function surface(plan: DivePlan, s: DiveState): void {
  s.kept.push(...s.bag);
  s.bag = [];
  s.breath = plan.breath;
  s.glided = false;
  s.divesLeft -= 1;
  if (s.divesLeft <= 0) s.over = true;
}

/** 움직임 순서를 다시 해 본다. 할 수 없는 움직임이 섞였거나 너무 길면 null */
export function replayDive(plan: DivePlan, result: unknown): DiveState | null {
  const moves = (result as { moves?: unknown } | null)?.moves;
  // 물 위에서 옆으로 도는 것까지 넉넉히
  if (typeof moves !== 'string' || moves.length > 2000) return null;
  let s = startDive(plan);
  for (const m of moves) {
    if (!'UDLRPudlr'.includes(m)) return null;
    const step = stepDive(plan, s, m as DiveMove);
    if (!step) return null;
    s = step.state;
  }
  return s;
}

/** 물 위로 가져온 물건(물속에서 그만두면 망사리에 든 것은 놓친다) */
export function diveHaul(s: DiveState): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of s.kept) out.set(id, (out.get(id) ?? 0) + 1);
  return out;
}
