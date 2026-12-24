/**
 * 물의 주인과 겨루기(M9-20a): 서로 다른 고비 셋을 차례로 넘긴다. 시간 제한이 없는 차례 놀이다.
 *
 * 1. 버티기: 주인은 정해진 차례대로 달아난다. 지나간 것을 보고 다음을 짚어 막는다
 * 2. 가두기: 주인이 바위 틈으로 한 칸씩 달아난다. 앞을 한 칸씩 막아 둘러싼다
 * 3. 감아올리기: 세게 감을수록 성이 난다. 솟구치기 전에 줄을 늦춘다
 *
 * 낚싯줄 하나로 셋을 다 넘겨야 한다. 줄이 다 닳으면 놓친다.
 */
import type { LordRules } from '../data/schema';
import { createRng, type Rng } from './rng';

/** 달아나는 쪽: 왼쪽 / 바닥 / 오른쪽 */
export type Way = 0 | 1 | 2;
export type LordAct =
  | { do: 'hold'; way: Way }
  | { do: 'watch' }
  | { do: 'block'; cell: number }
  | { do: 'reel' }
  | { do: 'ease' }
  | { do: 'slack' };

export const COLS = 7;
export const ROWS = 7;
const CELLS = COLS * ROWS;
export const START_CELL = 24;

/** 방금 일어난 일(그림) */
export type LordBeat =
  | { type: 'held'; way: Way; ok: boolean; hurt: number }
  | { type: 'watched'; way: Way }
  | { type: 'turned' }
  | { type: 'swam'; from: number; to: number }
  | { type: 'caged' }
  | { type: 'hid'; hurt: number }
  | { type: 'reeled'; by: number; rise: number }
  | { type: 'slacked' }
  | { type: 'leapt'; hurt: number }
  | { type: 'worn'; hurt: number }
  | { type: 'stage'; to: number };

export interface LordGame {
  rules: LordRules;
  seed: string;
  /** 0 버티기 · 1 가두기 · 2 감아올리기 · 3 끝 */
  stage: number;
  line: number;
  lost: boolean;
  turn: number;
  beats: LordBeat[];
  /** 버티기: 되풀이하는 차례, 지금까지 본 것, 막아 낸 횟수, 남은 지켜보기 */
  pattern: readonly Way[];
  step: number;
  seen: Way[];
  held: number;
  watch: number;
  /** 가두기: 막힌 칸들과 주인이 있는 칸 */
  blocks: number[];
  fish: number;
  boards: number;
  /** 감아올리기: 남은 거리, 성난 정도, 쓴 차례, 다음에 감으면 오를 만큼 */
  dist: number;
  rage: number;
  reels: number;
  rise: number;
}

const rngOf = (g: Pick<LordGame, 'seed'>, ...key: (string | number)[]): Rng =>
  createRng(g.seed, 'lord', ...key);

/** 되풀이하는 차례: 세 쪽이 다 나오고 한쪽만 이어지지 않는다 */
function makePattern(rng: Rng, length: number): Way[] {
  for (;;) {
    const list = Array.from({ length }, () => rng.int(0, 2) as Way);
    if (new Set(list).size < 3) continue;
    if (list.some((w, i) => w === list[(i + 1) % length] && w === list[(i + 2) % length])) continue;
    return list;
  }
}

/** 여섯 이웃 칸(홀수 줄이 반 칸 오른쪽) */
export function neighbors(cell: number): number[] {
  const r = Math.floor(cell / COLS);
  const c = cell % COLS;
  const odd = r % 2;
  const list: [number, number][] = [
    [r, c - 1],
    [r, c + 1],
    [r - 1, c - 1 + odd],
    [r - 1, c + odd],
    [r + 1, c - 1 + odd],
    [r + 1, c + odd],
  ];
  return list
    .filter(([y, x]) => y >= 0 && y < ROWS && x >= 0 && x < COLS)
    .map(([y, x]) => y * COLS + x);
}
/** 바위 틈이 있는 가장자리 */
export const isEdge = (cell: number): boolean => {
  const r = Math.floor(cell / COLS);
  const c = cell % COLS;
  return r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1;
};

/** 칸마다 가장 가까운 바위 틈까지의 걸음. 갈 수 없으면 Infinity */
export function toEdge(blocks: readonly number[]): number[] {
  const shut = new Set(blocks);
  const far = Array<number>(CELLS).fill(Infinity);
  const queue: number[] = [];
  for (let i = 0; i < CELLS; i++)
    if (isEdge(i) && !shut.has(i)) {
      far[i] = 0;
      queue.push(i);
    }
  for (let at = 0; at < queue.length; at++)
    for (const n of neighbors(queue[at]!))
      if (!shut.has(n) && far[n] === Infinity) {
        far[n] = far[queue[at]!]! + 1;
        queue.push(n);
      }
  return far;
}

/** 새 물길. 놓칠 때마다 막힌 칸이 셋씩 늘어 쉬워진다 */
function makeBoard(g: Pick<LordGame, 'seed' | 'rules' | 'boards'>): number[] {
  const rng = rngOf(g, 'board', g.boards);
  const blocks = new Set<number>();
  const want = g.rules.rocks + g.boards * 3;
  while (blocks.size < want) {
    const cell = rng.int(0, CELLS - 1);
    if (cell !== START_CELL) blocks.add(cell);
  }
  return [...blocks];
}

const riseAt = (g: Pick<LordGame, 'seed'>, reels: number): number =>
  rngOf(g, 'rise', reels).int(1, 4);

export function startLord(rules: LordRules, seed: string): LordGame {
  return {
    rules,
    seed,
    stage: 0,
    line: rules.line,
    lost: false,
    turn: 0,
    beats: [],
    pattern: makePattern(createRng(seed, 'lord', 'pattern'), rules.pattern),
    step: 0,
    seen: [],
    held: 0,
    watch: rules.watch,
    blocks: makeBoard({ seed, rules, boards: 0 }),
    fish: START_CELL,
    boards: 0,
    dist: rules.dist,
    rage: 0,
    reels: 0,
    rise: riseAt({ seed }, 0),
  };
}

/** 이번에 달아날 쪽 */
export const wayNow = (g: LordGame): Way => g.pattern[g.step % g.pattern.length]!;
export const RAGE_MAX = 10;
/** 숨이 거칠면 세게 감을 때 3~4, 고르면 1~2만큼 성이 난다 */
export const isRough = (g: Pick<LordGame, 'rise'>): boolean => g.rise > 2;

export function canDo(g: LordGame, act: LordAct): boolean {
  if (g.lost || g.stage > 2) return false;
  if (g.stage === 0) return act.do === 'hold' || (act.do === 'watch' && g.watch > 0);
  if (g.stage === 1)
    return act.do === 'block' && act.cell !== g.fish && !g.blocks.includes(act.cell);
  return act.do === 'reel' || act.do === 'ease' || (act.do === 'slack' && g.rage > 0);
}

export const lordWon = (g: LordGame): boolean | null =>
  g.lost ? false : g.stage > 2 ? true : null;

export function playLord(before: LordGame, act: LordAct): LordGame {
  if (!canDo(before, act)) return before;
  const g: LordGame = {
    ...before,
    turn: before.turn + 1,
    beats: [],
    seen: [...before.seen],
    blocks: [...before.blocks],
  };
  const hurt = (n: number) => {
    g.line = Math.max(0, g.line - n);
    if (g.line === 0) g.lost = true;
    return n;
  };
  const next = () => {
    g.stage++;
    if (!g.lost) g.beats.push({ type: 'stage', to: g.stage });
  };
  if (act.do === 'hold' || act.do === 'watch') {
    const way = wayNow(g);
    g.seen.push(way);
    g.step++;
    if (act.do === 'watch') {
      g.watch--;
      g.beats.push({ type: 'watched', way });
      return g;
    }
    const ok = act.way === way;
    g.beats.push({ type: 'held', way, ok, hurt: ok ? 0 : hurt(1) });
    if (!ok) return g;
    g.held++;
    if (g.held >= g.rules.holds) next();
    else if (g.held === g.rules.turnAt) {
      // 지치면 몸을 뒤집어 거꾸로 달아난다
      const at = (g.step - 1) % g.pattern.length;
      const back = [...g.pattern].reverse();
      const start = g.pattern.length - 1 - at;
      g.pattern = back.map((_, i) => back[(start + 1 + i) % back.length]!);
      g.step = 0;
      g.beats.push({ type: 'turned' });
    }
    return g;
  }
  if (act.do === 'block') {
    g.blocks.push(act.cell);
    const far = toEdge(g.blocks);
    if (far[g.fish] === Infinity) {
      g.beats.push({ type: 'caged' });
      next();
      return g;
    }
    const ways = neighbors(g.fish).filter((n) => !g.blocks.includes(n));
    const best = Math.min(...ways.map((n) => far[n]!));
    const to = rngOf(g, 'swim', g.turn).pick(ways.filter((n) => far[n] === best))!;
    g.beats.push({ type: 'swam', from: g.fish, to });
    g.fish = to;
    if (isEdge(to)) {
      g.beats.push({ type: 'hid', hurt: hurt(g.rules.hideHurt) });
      g.boards++;
      g.blocks = makeBoard(g);
      g.fish = START_CELL;
    }
    return g;
  }
  g.reels++;
  if (act.do === 'slack') {
    g.rage = Math.max(0, g.rage - 4);
    g.dist = Math.min(g.rules.dist, g.dist + 1);
    g.beats.push({ type: 'slacked' });
  } else {
    const by = act.do === 'reel' ? 3 : 1;
    const rise = act.do === 'reel' ? g.rise : Math.floor(g.rise / 2);
    g.rage += rise;
    g.dist = Math.max(0, g.dist - by);
    g.beats.push({ type: 'reeled', by, rise });
    if (g.dist === 0) {
      next();
      return g;
    }
    if (g.rage >= RAGE_MAX) {
      g.rage = 0;
      g.dist = Math.min(g.rules.dist, g.dist + 3);
      g.beats.push({ type: 'leapt', hurt: hurt(g.rules.leapHurt) });
    }
  }
  if (g.reels > g.rules.reels && !g.lost) g.beats.push({ type: 'worn', hurt: hurt(1) });
  g.rise = riseAt(g, g.reels);
  return g;
}
