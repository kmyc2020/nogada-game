/**
 * 광맥 캐기: 판 계획(바위판) · 성과 재생 검증 · 보상 (PLAN §4.3 ③, M1 기본판 + M2-03 도구)
 *
 * 도구(M2-03)는 능력치로 작용한다: 곡괭이 = 곡괭이 힘·단단한 돌, 등불 = 미리 판 칸, 안전모 = 낙석 막기.
 * 화약은 재고의 소모품이다: 한 판에 maxBlasts개까지, 가진 만큼 쓸 수 있고 쓴 만큼 줄어든다.
 *
 * 바위판은 (시드, 날짜, 시각, 층)으로 정해진다(다시 시작해도 같은 판).
 * 미니게임의 성과는 '어느 칸을 몇 번째로 쳤는가'(곡괭이질 순서)뿐이고,
 * 코어가 그 순서를 계획 위에서 그대로 다시 쳐 보고(재생) 캔 것과 낙석을 계산한다.
 * 그래서 불가능한 성과는 만들 수 없고, 화면과 코어의 결과가 어긋나지 않는다.
 */
import type { GameData } from '../../data';
import { hasTrick } from '../fame';
import { twistFor } from '../happenings';
import { isFullMatch, legendSight, omenFor, rollLegend, type LegendOmen } from '../legends';
import { statValue } from '../progression';
import { itemCount } from '../selectors';
import { rollFind, type Find } from '../rarity';
import { deriveRng, type Rng } from '../rng';
import type { GameState } from '../state';
import { palsFor, palUses, type Pal } from './pal';
import { STAT } from '../statIds';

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
  /** 기준가(돌 소리로 가장 귀한 것을 가린다) */
  value: number;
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
  /** 낙석을 막아 주는 횟수(안전모) */
  helmets: number;
  /** 이 판에 쓸 수 있는 화약 수(가진 것과 한 판 한도 중 작은 것) */
  blasts: number;
  /** 화약이 무너뜨리는 반경(1 = 3×3) */
  blastRadius: number;
  /** 화약으로 쓰는 물건 */
  blastItem: string;
  /** helmets 가운데 받침대가 막는 몫. 안전모 다음에 쓰인다(M8-09a) */
  props: number;
  propItem: string;
  /** 단단한 돌을 깨면 바로 아래 단단한 돌도 깨진다(발톱 곡괭이) */
  cleave?: true;
  /** 귀한 원석이 있는 줄(구슬 등불) */
  glow: number[];
  /** 값진 것이 묻힌 칸들(불새가 비춘다, M8-06d) */
  gleam?: number[];
  /** 물 새는 굴(M8-01): 곡괭이질 이만큼마다 맨 아래부터 한 줄씩 잠긴다 */
  floodEvery?: number;
  /**
   * 귀한 원석(M8-07a): 에픽은 여러 칸에 걸쳐 있어 모두 파야 나온다.
   * glint = 반짝임이 비치는 둘레(이 안 어딘가에 있다)
   */
  find?: Find & { cells: number[]; glint: number[] };
  /** 돌 소리 듣기(M8-07d 비법 행위)를 할 수 있다 */
  listen?: true;
  /** 결 따라 캐기, 통째로 들어내기(M8-07f 비법 행위 2·3단)를 할 수 있다 */
  vein?: true;
  lift?: true;
  /** 들어내려면 둘레에서 이만큼 트여 있어야 한다 */
  liftSides: number;
  /** 전설의 징조: 돌 틈에서 별빛이 샌다 */
  omen?: LegendOmen;
  /** 칸을 파 주는 펫(M8-08e) */
  pals: Pal[];
  /** revealed 가운데 펫이 미리 파 둔 칸 */
  burrowed: number[];
}

/** 곡괭이로는 깨지지 않는 돌인지(전설 원석은 들어내야 한다) */
export const isUnbreakable = (plan: Pick<MiningPlan, 'find'>, index: number): boolean =>
  plan.find?.grade === 'legend' && plan.find.cells.includes(index);

/** 아직 못 판 광석 칸이 남았는지. 물에 잠긴 칸은 뺀다 */
export function oreLeft(plan: MiningPlan, dug: readonly boolean[], used: number): boolean {
  return plan.cells.some((c, i) => c.ore && !dug[i] && !isFlooded(plan, i, used));
}

/** 곡괭이질을 used번 했을 때 잠긴 줄 수 */
export function floodedRows(plan: MiningPlan, used: number): number {
  return plan.floodEvery ? Math.min(plan.size, Math.floor(used / plan.floodEvery)) : 0;
}

/** 그 칸이 물에 잠겼는지 */
export function isFlooded(plan: MiningPlan, index: number, used: number): boolean {
  return Math.floor(index / plan.size) >= plan.size - floodedRows(plan, used);
}

/** 이 단단한 칸과, 아직 못 판 단단한 칸을 가까운 차례로 */
function hardNear(plan: MiningPlan, r: MiningReplay, from: number): number[] {
  const far = (i: number) =>
    Math.hypot(
      (i % plan.size) - (from % plan.size),
      Math.floor(i / plan.size) - Math.floor(from / plan.size),
    );
  return plan.cells
    .flatMap((c, i) =>
      c.hard && !r.dug[i] && !isUnbreakable(plan, i) && !isFlooded(plan, i, r.strokesUsed)
        ? [i]
        : [],
    )
    .sort((a, b) => far(a) - far(b) || a - b);
}

/** 화약 한 번: 어느 칸을 중심으로, 곡괭이질 몇 번을 한 뒤에 터뜨렸는지 */
export interface MiningBlast {
  cell: number;
  after: number;
}

/** 돌 소리 듣기를 곡괭이질 순서에 적는 값: 줄 번호(0부터) → 음수 */
export const listenHit = (row: number) => -(row + 1);

/** 결 따라 캐기: 캐낸 광석 칸 → 그 칸에서 이어진 같은 광석을 모두 캔다 */
export const veinHit = (cell: number) => VEIN + cell;
/** 통째로 들어내기: 원석이 걸친 칸 하나 */
export const liftHit = (cell: number) => LIFT + cell;
const VEIN = 1000;
const LIFT = 2000;

/** 그 광석 칸에서 결을 따라 이어진, 아직 안 판 같은 광석 칸들(위아래·양옆) */
export function veinFrom(plan: MiningPlan, dug: readonly boolean[], cell: number): number[] {
  const { ore } = plan.cells[cell]!;
  const seen = new Set([cell]);
  for (const at of seen)
    for (const n of sidesOf(plan.size, at))
      if (ore && plan.cells[n]!.ore === ore && !plan.find?.cells.includes(n)) seen.add(n);
  return [...seen].filter((i) => !dug[i]);
}

/** 위아래·양옆 칸 */
export const sidesOf = (size: number, index: number): number[] =>
  neighbors(size, index).filter(
    (n) => n % size === index % size || Math.floor(n / size) === Math.floor(index / size),
  );

/** 원석 덩이의 둘레 가운데 트인 곳 수(판의 가장자리도 트인 것으로 친다) */
export function openSides(plan: MiningPlan, dug: readonly boolean[]): number {
  const block = plan.find?.cells ?? [];
  return block.reduce((n, i) => {
    const sides = sidesOf(plan.size, i);
    const out = sides.filter((s) => !block.includes(s));
    return n + (4 - sides.length) + out.filter((s) => dug[s]).length;
  }, 0);
}

/** 미니게임 성과: 곡괭이질한 칸 순서(한 번 칠 때마다 하나, 비법 행위는 listenHit·veinHit·liftHit)와 화약을 쓴 때·곳 */
export interface MiningResult {
  hits: number[];
  blasts?: MiningBlast[];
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
  const p = config.params;
  const size = layer.size ?? p.size;
  const pals = palsFor(state, data, config.id);
  const strokes =
    (layer.strokes ?? p.strokes) +
    Math.max(0, Math.round(statValue(state, data, STAT.miningExtraStrokes)));
  // 꼬마 불여우가 돌을 달구면 단단한 칸도 한 번이다
  const hardHits =
    palUses({ pals }, 'melt') > 0
      ? 1
      : Math.max(1, p.hardHits - Math.round(statValue(state, data, STAT.miningHardHitsCut)));
  const rockfallKeepRatio = p.rockfallKeepRatio;
  const startRevealed =
    p.startRevealed + Math.max(0, Math.round(statValue(state, data, STAT.miningLantern)));
  const props = Math.min(p.maxProps, itemCount(state, p.propItem));
  const helmets = Math.max(0, Math.round(statValue(state, data, STAT.miningHelmets))) + props;
  const owned = itemCount(state, p.blastItem);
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
  // 물 새는 굴: 아래 절반에 드러난 광석이 더 있다(다른 난수열이라 보통 판의 자리는 그대로)
  const leak = twistFor(state, data, 'leak', layerId);
  if (leak) {
    const seep = deriveRng(state.meta.seed, 'happening.leak', day, hour, layerId);
    const low = shuffled(seep, total).filter(
      (i) => i >= Math.floor(size / 2) * size && !cells[i]!.ore && !cells[i]!.cracked,
    );
    for (const i of low.slice(0, leak.extraOre)) {
      const at = seep.weightedIndex(layer.ores.map((o) => o.weight));
      cells[i]!.ore = layer.ores[at]!.item;
    }
  }

  const sight = legendSight(state, data, config.id, layerId, day, hour);
  const legend =
    sight && isFullMatch(sight.match) ? rollLegend(state, data, sight.def, day, hour) : null;
  const omen = sight && !legend ? omenFor(state, data, sight) : null;
  const found = legend ?? rollFind(state, data, config.id, layerId, { key: [day, hour] });
  const find = found && {
    ...found,
    ...buryFind(
      deriveRng(state.meta.seed, 'find.mine', day, hour, layerId),
      cells,
      size,
      found,
      data.rarity.mining.epicCells,
    ),
  };

  // 미리 판 칸: 광석·금 간 칸이 아닌 곳 중, 단서가 있는(숫자 > 0) 칸을 먼저 고른다
  const revealed: number[] = [];
  const candidates = free.filter((i) => !cells[i]!.ore && !cells[i]!.cracked);
  const withClue = candidates.filter((i) => oreAround(size, cells, i) > 0);
  const pool = [...withClue, ...candidates.filter((i) => !withClue.includes(i))];
  for (let k = 0; k < startRevealed && k < pool.length; k++) revealed.push(pool[k]!);
  // 두더지는 등불이 비춘 칸에 이어서 안전한 칸을 더 파 둔다
  const burrowed = pool.slice(revealed.length, revealed.length + palUses({ pals }, 'burrow'));
  revealed.push(...burrowed);
  revealed.sort((a, b) => a - b);

  // 불새는 값진 칸을 모두, 돌빛 보기(명장 시험)는 하나만 비춘다
  const shine =
    palUses({ pals }, 'gleam') > 0
      ? Infinity
      : Math.round(statValue(state, data, STAT.miningSense));

  return {
    jobId: config.id,
    layerId,
    size,
    strokes,
    hardHits,
    rockfallKeepRatio,
    cells,
    revealed,
    ores: [...layer.ores.map((o) => o.item), ...(find ? [find.itemId] : [])].map((itemId) => {
      const item = data.itemById[itemId];
      return {
        itemId,
        name: item?.name ?? itemId,
        emoji: item?.emoji ?? '',
        value: item?.basePrice ?? 0,
      };
    }),
    helmets,
    blasts: Math.min(p.maxBlasts, owned),
    blastRadius: p.blastRadius,
    blastItem: p.blastItem,
    props,
    propItem: p.propItem,
    ...(statValue(state, data, STAT.miningCleave) > 0 && { cleave: true }),
    glow:
      find && find.grade !== 'legend' && statValue(state, data, STAT.miningGlow) > 0
        ? [...new Set(find.cells.map((i) => Math.floor(i / size)))]
        : [],
    ...(shine > 0 && { gleam: preciousCells(data, layer.ores, cells, find).slice(0, shine) }),
    ...(leak ? { floodEvery: Math.max(2, Math.ceil(strokes / (size * leak.floodRows))) } : {}),
    ...(find && { find }),
    ...(hasTrick(state, data, config.id) && { listen: true }),
    ...(hasTrick(state, data, config.id, 2) && { vein: true }),
    ...(hasTrick(state, data, config.id, 3) && { lift: true }),
    liftSides: p.liftSides,
    ...(omen && { omen }),
    pals,
    burrowed,
  };
}

/** 불새가 비추는 칸: 귀한 원석과, 이 층에서 가장 값진 광석이 묻힌 곳(M8-06d) */
/** 값진 칸들. 귀한 원석이 앞에 온다 */
function preciousCells(
  data: GameData,
  ores: readonly { item: string }[],
  cells: readonly MiningCell[],
  find: { cells: number[] } | null,
): number[] {
  const worth = (id: string) => data.itemById[id]?.basePrice ?? 0;
  const here = ores.map((o) => o.item).filter((id) => cells.some((c) => c.ore === id));
  const best = Math.max(0, ...here.map(worth));
  const ore = cells.flatMap((c, i) =>
    !find?.cells.includes(i) && c.ore && here.includes(c.ore) && worth(c.ore) >= best ? [i] : [],
  );
  return [...(find?.cells ?? []), ...ore];
}

/** 귀한 원석을 묻는다: 레어는 한 칸, 에픽은 네모난 여러 칸(금 간 칸을 피해서) */
function buryFind(
  rng: Rng,
  cells: MiningCell[],
  size: number,
  find: Find,
  epicCells: number,
): { cells: number[]; glint: number[] } {
  const block = (at: number, side: number): number[] | null => {
    const x = at % size;
    const y = Math.floor(at / size);
    if (x + side > size || y + side > size) return null;
    return Array.from(
      { length: side * side },
      (_, k) => at + (k % side) + Math.floor(k / side) * size,
    );
  };
  const spots = shuffled(rng, cells.length);
  const pick = (side: number, ok: (c: MiningCell) => boolean) => {
    for (const at of spots) {
      const list = block(at, side);
      if (list?.every((i) => ok(cells[i]!))) return list;
    }
    return null;
  };
  const wide = find.grade !== 'rare' ? Math.round(Math.sqrt(epicCells)) : 1;
  const empty = (c: MiningCell) => !c.cracked && !c.ore;
  const safe = (c: MiningCell) => !c.cracked;
  const at = pick(wide, empty) ?? pick(wide, safe) ?? pick(1, safe) ?? [0];
  for (const i of at) {
    cells[i]!.ore = find.itemId;
    cells[i]!.cracked = false;
    if (at.length > 1) cells[i]!.hard = false;
  }
  // 전설은 반짝이지 않는다. 돌 소리로 찾는다
  if (find.grade === 'legend') return { cells: at, glint: [] };
  // 반짝임은 원석보다 넓게 비친다. 어느 쪽으로 넓은지는 모른다
  const side = Math.min(size, Math.round(Math.sqrt(at.length)) + 2);
  const left = Math.max(0, Math.min(size - side, (at[0]! % size) - rng.int(0, 2)));
  const top = Math.max(0, Math.min(size - side, Math.floor(at[0]! / size) - rng.int(0, 2)));
  return { cells: at, glint: block(top * size + left, side)! };
}

/** 그 줄을 두드렸을 때 들리는 것: 아직 안 판 광석 칸 수와 그 가운데 가장 귀한 것 */
export function rowSound(
  plan: MiningPlan,
  dug: readonly boolean[],
  row: number,
): { count: number; best: MiningOreOption | null } {
  let count = 0;
  let best: MiningOreOption | null = null;
  for (let i = row * plan.size; i < (row + 1) * plan.size; i++) {
    const { ore } = plan.cells[i]!;
    if (!ore || dug[i]) continue;
    count += 1;
    const option = plan.ores.find((o) => o.itemId === ore);
    if (option && option.value > (best?.value ?? -1)) best = option;
  }
  return { count, best };
}

/** 화약이 무너뜨리는 칸(중심 포함, 판 밖은 뺀다) */
export function blastArea(plan: MiningPlan, center: number): number[] {
  const { size, blastRadius: r } = plan;
  const cx = center % size;
  const cy = Math.floor(center / size);
  const out: number[] = [];
  for (let y = Math.max(0, cy - r); y <= Math.min(size - 1, cy + r); y++)
    for (let x = Math.max(0, cx - r); x <= Math.min(size - 1, cx + r); x++) out.push(y * size + x);
  return out;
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
  /** 판이 끝났는지(낙석·곡괭이 힘과 화약을 다 씀·광석을 다 캠) */
  over: boolean;
  helmetsLeft: number;
  /** 안전모가 낙석을 막은 금 간 칸(막은 순서) */
  helmetSaves: number[];
  blastsUsed: number;
  blastsLeft: number;
  /** 돌 소리를 들은 줄 */
  heard: number[];
  /** 곡괭이가 튕긴 칸(전설 원석이 여기 있다) */
  felt: number[];
  /** 들어내기를 해 본 칸과 됐는지 */
  lifts: { cell: number; ok: boolean }[];
  /** 펫이 곡괭이질 없이 파 준 단단한 칸 */
  helped: number[];
  /** 그 가운데 숯돼지가 녹인 칸의 수 */
  melted: number;
  /** 발톱 곡괭이가 함께 깬 칸 */
  cleaved: number[];
}

export type MiningReplayResult =
  { ok: true; replay: MiningReplay } | { ok: false; problem: string };

/** 칸 한 번을 쳤을 때 깨지는 데 필요한 횟수 */
export function hitsNeeded(plan: MiningPlan, index: number): number {
  return plan.cells[index]!.hard ? plan.hardHits : 1;
}

export function replayMining(
  plan: MiningPlan,
  hits: unknown,
  blasts: unknown = [],
): MiningReplayResult {
  const bad = (problem: string): MiningReplayResult => ({ ok: false, problem });
  if (!Array.isArray(hits)) return bad('hits가 배열이 아님');
  if (!Array.isArray(blasts)) return bad('blasts가 배열이 아님');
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
    helmetsLeft: plan.helmets,
    helmetSaves: [],
    blastsUsed: 0,
    blastsLeft: plan.blasts,
    heard: [],
    felt: [],
    lifts: [],
    helped: [],
    melted: 0,
    cleaved: [],
  };
  for (const i of plan.revealed) r.dug[i] = true;
  /** 칸을 다 팠을 때 나온 것. 여러 칸짜리 원석은 마지막 칸에서 통째로 나온다 */
  const collect = (i: number) => {
    const { ore } = plan.cells[i]!;
    if (!ore) return;
    if (plan.find?.cells.includes(i) && !plan.find.cells.every((k) => r.dug[k])) return;
    r.collected.push(ore);
  };
  const validCell = (raw: unknown): raw is number =>
    typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < total;

  /** 금 간 칸을 건드렸을 때: 안전모가 있으면 막고(칸은 무너진 빈 칸이 된다), 없으면 낙석 */
  const touchCrack = (i: number) => {
    if (r.helmetsLeft > 0) {
      r.helmetsLeft -= 1;
      r.helmetSaves.push(i);
      r.dug[i] = true;
      return;
    }
    r.rockfallAt = i;
    r.over = true;
  };
  /** 발톱 곡괭이: 깨진 단단한 돌 바로 아래의 단단한 돌도 깬다. 전설이 묻힌 칸은 깨지 못한다 */
  const cleaveBelow = (i: number) => {
    const below = i + plan.size;
    if (!plan.cleave || !plan.cells[i]!.hard || below >= total || r.dug[below]) return;
    const c = plan.cells[below]!;
    if (!c.hard || c.cracked || isUnbreakable(plan, below)) return;
    if (isFlooded(plan, below, r.strokesUsed)) return;
    r.dug[below] = true;
    r.cleaved.push(below);
    collect(below);
  };
  const checkOver = () => {
    const left = oreLeft(plan, r.dug, r.strokesUsed);
    if ((r.strokesLeft <= 0 && r.blastsLeft <= 0) || !left) r.over = true;
  };

  const blastList = blasts as unknown[];
  let nextBlast = 0;
  let lastAfter = 0;
  const applyBlastsAt = (k: number): string | null => {
    while (nextBlast < blastList.length) {
      const raw = blastList[nextBlast] as Partial<MiningBlast> | null;
      if (typeof raw !== 'object' || raw === null) return '화약 기록이 객체가 아님';
      const { cell, after } = raw;
      if (typeof after !== 'number' || !Number.isInteger(after) || after < lastAfter)
        return '화약 순서가 올바르지 않음';
      if (after > k) return null;
      if (after < k) return '화약 순서가 올바르지 않음';
      if (!validCell(cell)) return '화약 칸 번호가 올바르지 않음';
      if (r.over) return '판이 끝난 뒤에 화약을 썼음';
      if (r.blastsLeft <= 0) return '가진 화약보다 많이 썼음';
      lastAfter = after;
      nextBlast += 1;
      r.blastsLeft -= 1;
      r.blastsUsed += 1;
      const area = blastArea(plan, cell).filter((i) => !isFlooded(plan, i, r.strokesUsed));
      for (const i of area) {
        const c = plan.cells[i]!;
        if (r.dug[i] || c.cracked || isUnbreakable(plan, i)) continue;
        r.dug[i] = true;
        collect(i);
      }
      for (const i of area) {
        if (r.over) break;
        if (!r.dug[i] && plan.cells[i]!.cracked) touchCrack(i);
      }
      if (!r.over) checkOver();
    }
    return null;
  };

  const list = hits as unknown[];
  for (let k = 0; k <= list.length; k++) {
    const problem = applyBlastsAt(k);
    if (problem) return bad(problem);
    if (k === list.length) break;
    const raw = list[k];
    if (r.over) return bad('판이 끝난 뒤에 쳤음');
    if (typeof raw === 'number' && raw < 0) {
      const row = -raw - 1;
      if (!plan.listen) return bad('돌 소리를 들을 줄 모름');
      if (!Number.isInteger(row) || row >= plan.size) return bad('줄 번호가 올바르지 않음');
      if (r.heard.includes(row)) return bad('이미 들은 줄임');
      if (r.strokesLeft <= 0) return bad('곡괭이 힘을 다 쓴 뒤에 쳤음');
      r.heard.push(row);
      r.strokesUsed += 1;
      r.strokesLeft -= 1;
      checkOver();
      continue;
    }
    if (typeof raw === 'number' && raw >= VEIN) {
      const lift = raw >= LIFT;
      const cell = raw - (lift ? LIFT : VEIN);
      if (lift ? !plan.lift : !plan.vein) return bad('그 비법을 모름');
      if (!validCell(cell)) return bad('칸 번호가 올바르지 않음');
      if (r.strokesLeft <= 0) return bad('곡괭이 힘을 다 쓴 뒤에 쳤음');
      if (lift ? r.dug[cell] : !r.dug[cell] || !plan.cells[cell]!.ore)
        return bad('그 비법을 쓸 수 없는 칸');
      if (isFlooded(plan, cell, r.strokesUsed)) return bad('물에 잠긴 칸을 쳤음');
      const block = plan.find?.cells.includes(cell) ? plan.find.cells : null;
      const ok = !!block && openSides(plan, r.dug) >= plan.liftSides;
      const veins = lift ? [] : veinFrom(plan, r.dug, cell);
      const free = veins.filter((i) => !isFlooded(plan, i, r.strokesUsed));
      r.strokesUsed += 1;
      r.strokesLeft -= 1;
      if (lift) {
        r.lifts.push({ cell, ok });
        if (block && !ok && !r.felt.includes(cell)) r.felt.push(cell);
      }
      for (const i of ok ? block : free) {
        r.dug[i] = true;
        if (!ok) collect(i);
      }
      if (ok) r.collected.push(plan.find!.itemId);
      checkOver();
      continue;
    }
    if (!validCell(raw)) return bad('칸 번호가 올바르지 않음');
    if (r.dug[raw]) return bad('이미 판 칸을 쳤음');
    if (isFlooded(plan, raw, r.strokesUsed)) return bad('물에 잠긴 칸을 쳤음');
    if (r.strokesLeft <= 0) return bad('곡괭이 힘을 다 쓴 뒤에 쳤음');
    const cell = plan.cells[raw]!;
    // 숯돼지: 처음 친 단단한 칸과 가까운 것들을 곡괭이질 없이 한꺼번에 녹인다(M8-06c)
    const smelt = palUses(plan, 'smelt');
    if (smelt > 0 && r.melted === 0 && cell.hard && !isUnbreakable(plan, raw)) {
      for (const i of hardNear(plan, r, raw).slice(0, smelt)) {
        r.helped.push(i);
        r.melted += 1;
        r.dug[i] = true;
        collect(i);
      }
      checkOver();
      continue;
    }
    // 오소리: 단단한 칸을 처음 치면 곡괭이질 없이 단번에 파 준다(단단한 칸은 금 가지 않는다)
    const easy =
      cell.hard && !isUnbreakable(plan, raw) && r.helped.length - r.melted < palUses(plan, 'dig');
    if (easy) {
      r.helped.push(raw);
      r.dug[raw] = true;
      collect(raw);
      checkOver();
      continue;
    }
    r.strokesUsed += 1;
    r.strokesLeft -= 1;
    r.hitsOn[raw]! += 1;
    if (isUnbreakable(plan, raw)) {
      if (!r.felt.includes(raw)) r.felt.push(raw);
    } else if (cell.cracked) {
      touchCrack(raw);
      if (r.over) break;
    } else if (r.hitsOn[raw]! >= hitsNeeded(plan, raw)) {
      r.dug[raw] = true;
      collect(raw);
      cleaveBelow(raw);
    }
    checkOver();
  }
  if (r.rockfallAt !== null && nextBlast < blastList.length) {
    // 낙석으로 끝난 뒤의 화약 기록은 받아들이지 않는다
    return bad('판이 끝난 뒤에 화약을 썼음');
  }
  if (nextBlast < blastList.length) return bad('화약 순서가 올바르지 않음');
  const keep =
    r.rockfallAt === null
      ? r.collected.length
      : Math.ceil(r.collected.length * plan.rockfallKeepRatio);
  // 귀한 원석은 낙석에도 꼭 쥐고 나온다
  r.kept = r.collected.filter((id, i) => i < keep || id === plan.find?.itemId);
  return { ok: true, replay: r };
}

export type MiningResultCheck = { ok: true } | { ok: false; problem: string };

export function checkMiningResult(plan: MiningPlan, result: unknown): MiningResultCheck {
  if (typeof result !== 'object' || result === null)
    return { ok: false, problem: '성과가 객체가 아님' };
  const r = result as { hits?: unknown; blasts?: unknown };
  const replay = replayMining(plan, r.hits, r.blasts ?? []);
  return replay.ok ? { ok: true } : replay;
}

/** 성과 → 얻는 물건(물건 ID → 개수, 층의 광석 순서). 검증을 통과한 성과만 넘긴다 */
export function miningRewards(plan: MiningPlan, result: MiningResult): Map<string, number> {
  const replay = replayMining(plan, result.hits, result.blasts ?? []);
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
