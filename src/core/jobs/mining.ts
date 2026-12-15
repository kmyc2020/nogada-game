/**
 * 광맥 캐기: 판 계획(바위판) · 성과 재생 검증 · 보상 (PLAN §4.3 ③, M1 기본판)
 *
 * 바위판은 (시드, 날짜, 시각, 층)으로 정해진다(다시 시작해도 같은 판).
 * 미니게임의 성과는 '어느 칸을 몇 번째로 쳤는가'(곡괭이질 순서)뿐이고,
 * 코어가 그 순서를 계획 위에서 그대로 다시 쳐 보고(재생) 캔 것과 낙석을 계산한다.
 * 그래서 불가능한 성과는 만들 수 없고, 화면과 코어의 결과가 어긋나지 않는다.
 */
import type { GameData } from '../../data';
import { deriveRng, type Rng } from '../rng';
import type { GameState } from '../state';

export interface MiningCell {
  /** 광석이면 물건 ID */
  ore: string | null;
  /** 단단한 바위(여러 번 쳐야 깨진다) */
  hard: boolean;
  /** 금 간 칸: 건드리면 낙석 */
  cracked: boolean;
}

export interface MiningOreOption {
  itemId: string;
  name: string;
  emoji: string;
}

export interface MiningPlan {
  jobId: string;
  layerId: string;
  size: number;
  strokes: number;
  hardHits: number;
  rockfallKeepRatio: number;
  /** 칸(행 우선: index = y × size + x) */
  cells: MiningCell[];
  /** 시작할 때 이미 파 놓은 칸(안전한 빈 칸) */
  revealed: number[];
  ores: MiningOreOption[];
}

/** 미니게임 성과: 곡괭이질한 칸 순서(한 번 칠 때마다 하나) */
export interface MiningResult {
  hits: number[];
}

export const EMPTY_MINING_RESULT: MiningResult = { hits: [] };

/** 진행 중인 판(state.jobs.active)의 계획. 진행 중인 광맥 판이 없으면 null */
export function miningPlanFor(state: GameState, data: GameData): MiningPlan | null {
  const active = state.jobs.active;
  if (!active || active.jobId !== data.jobs.mining.id) return null;
  return makeMiningPlan(state, data, active.zoneId, active.day, active.hour);
}

export function makeMiningPlan(
  state: GameState,
  data: GameData,
  layerId: string,
  day: number,
  hour: number,
): MiningPlan {
  const config = data.jobs.mining;
  const layer = data.layerById[layerId];
  if (!layer) throw new Error(`알 수 없는 광맥 층: ${layerId}`);
  const { size, strokes, hardHits, rockfallKeepRatio, startRevealed } = config.params;
  const rng = deriveRng(state.meta.seed, config.id, day, hour, layerId);
  const total = size * size;
  const cells: MiningCell[] = Array.from({ length: total }, () => ({
    ore: null,
    hard: false,
    cracked: false,
  }));
  const free = shuffled(rng, total);

  const crackCount = rng.int(layer.crackCount[0], layer.crackCount[1]);
  for (let k = 0; k < crackCount; k++) cells[free.pop()!]!.cracked = true;

  const weightTotal = layer.ores.reduce((a, o) => a + o.weight, 0);
  const oreCount = rng.int(layer.oreCount[0], layer.oreCount[1]);
  for (let k = 0; k < oreCount; k++) {
    let r = rng.next() * weightTotal;
    let pick = layer.ores[layer.ores.length - 1]!.item;
    for (const o of layer.ores) {
      r -= o.weight;
      if (r < 0) {
        pick = o.item;
        break;
      }
    }
    cells[free.pop()!]!.ore = pick;
  }
  for (const cell of cells) if (!cell.cracked) cell.hard = rng.next() < layer.hardRatio;

  // 미리 판 칸: 광석·금 간 칸이 아닌 곳 중, 단서가 있는(숫자 > 0) 칸을 먼저 고른다
  const revealed: number[] = [];
  const candidates = free.filter((i) => !cells[i]!.ore && !cells[i]!.cracked);
  const withClue = candidates.filter((i) => oreAround(size, cells, i) > 0);
  const pool = [...withClue, ...candidates.filter((i) => !withClue.includes(i))];
  for (let k = 0; k < startRevealed && k < pool.length; k++) revealed.push(pool[k]!);
  revealed.sort((a, b) => a - b);

  return {
    jobId: config.id,
    layerId,
    size,
    strokes,
    hardHits,
    rockfallKeepRatio,
    cells,
    revealed,
    ores: layer.ores.map((o) => {
      const item = data.itemById[o.item];
      return { itemId: o.item, name: item?.name ?? o.item, emoji: item?.emoji ?? '' };
    }),
  };
}

/** 이웃 8칸의 index */
export function neighbors(size: number, index: number): number[] {
  const x = index % size;
  const y = Math.floor(index / size);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < size && ny < size) out.push(ny * size + nx);
    }
  }
  return out;
}

/** 판 칸의 숫자 단서: 이웃 8칸의 광석 수 */
export function oreAround(size: number, cells: readonly MiningCell[], index: number): number {
  return neighbors(size, index).filter((n) => cells[n]!.ore !== null).length;
}

/**
 * 가는 금 무늬: 이 칸 자신이나 이웃 8칸에 금 간 칸이 있으면 보인다.
 * 그래서 무늬가 없는 칸은 반드시 안전하다(금 간 칸 자신도 무늬를 띤다).
 */
export function crackNearby(size: number, cells: readonly MiningCell[], index: number): boolean {
  return cells[index]!.cracked || neighbors(size, index).some((n) => cells[n]!.cracked);
}

/** 곡괭이질 순서를 계획 위에서 다시 친 결과 */
export interface MiningReplay {
  /** 칸마다 친 횟수 */
  hitsOn: number[];
  /** 다 판 칸(미리 판 칸 포함) */
  dug: boolean[];
  /** 캔 광석(캔 순서) */
  collected: string[];
  /** 낙석이 난 칸(없으면 null) */
  rockfallAt: number | null;
  /** 낙석 뒤에도 남는 것(캔 순서 앞에서부터) */
  kept: string[];
  strokesUsed: number;
  strokesLeft: number;
  /** 판이 끝났는지(낙석·곡괭이 힘 소진·광석을 다 캠) */
  over: boolean;
}

export type MiningReplayResult =
  { ok: true; replay: MiningReplay } | { ok: false; problem: string };

/** 칸 한 번을 쳤을 때 깨지는 데 필요한 횟수 */
export function hitsNeeded(plan: MiningPlan, index: number): number {
  return plan.cells[index]!.hard ? plan.hardHits : 1;
}

export function replayMining(plan: MiningPlan, hits: unknown): MiningReplayResult {
  const bad = (problem: string): MiningReplayResult => ({ ok: false, problem });
  if (!Array.isArray(hits)) return bad('hits가 배열이 아님');
  const total = plan.size * plan.size;
  const r: MiningReplay = {
    hitsOn: Array.from({ length: total }, () => 0),
    dug: Array.from({ length: total }, () => false),
    collected: [],
    rockfallAt: null,
    kept: [],
    strokesUsed: 0,
    strokesLeft: plan.strokes,
    over: false,
  };
  for (const i of plan.revealed) r.dug[i] = true;
  const oreTotal = plan.cells.filter((c) => c.ore !== null).length;
  for (const raw of hits as unknown[]) {
    if (r.over) return bad('판이 끝난 뒤에 쳤음');
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw >= total)
      return bad('칸 번호가 올바르지 않음');
    if (r.dug[raw]) return bad('이미 판 칸을 쳤음');
    const cell = plan.cells[raw]!;
    r.strokesUsed += 1;
    r.strokesLeft -= 1;
    r.hitsOn[raw]! += 1;
    if (cell.cracked) {
      r.rockfallAt = raw;
      r.over = true;
      break;
    }
    if (r.hitsOn[raw]! >= hitsNeeded(plan, raw)) {
      r.dug[raw] = true;
      if (cell.ore) r.collected.push(cell.ore);
    }
    if (r.strokesLeft <= 0 || r.collected.length >= oreTotal) r.over = true;
  }
  const keep =
    r.rockfallAt === null
      ? r.collected.length
      : Math.ceil(r.collected.length * plan.rockfallKeepRatio);
  r.kept = r.collected.slice(0, keep);
  return { ok: true, replay: r };
}

export type MiningResultCheck = { ok: true } | { ok: false; problem: string };

export function checkMiningResult(plan: MiningPlan, result: unknown): MiningResultCheck {
  if (typeof result !== 'object' || result === null)
    return { ok: false, problem: '성과가 객체가 아님' };
  const replay = replayMining(plan, (result as { hits?: unknown }).hits);
  return replay.ok ? { ok: true } : replay;
}

/** 성과 → 얻는 물건(물건 ID → 개수, 층의 광석 순서). 검증을 통과한 성과만 넘긴다 */
export function miningRewards(plan: MiningPlan, result: MiningResult): Map<string, number> {
  const replay = replayMining(plan, result.hits);
  if (!replay.ok) throw new Error(replay.problem);
  const out = new Map<string, number>();
  for (const option of plan.ores) {
    const qty = replay.replay.kept.filter((id) => id === option.itemId).length;
    if (qty > 0) out.set(option.itemId, qty);
  }
  return out;
}

function shuffled(rng: Rng, n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
