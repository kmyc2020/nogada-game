/**
 * 밭과 작물 (M3-02, PLAN §⑤).
 * 심을 때 씨앗값 + 밭세(칸 × 자라는 날 수)를 한꺼번에 낸다 → 나중에 밀린 밭세가 생기지 않는다.
 * 자라는 것은 날짜의 순수 함수(심은 날 + 자라는 날 수 = 익는 날)라 정산 때 상태를 바꾸지 않는다.
 * 익은 뒤 keepDays가 지나면 그날 밤 정산에서 시든다(리포트에 남김).
 * 돌봄(M3-03 밭 돌보기)은 날마다 0~1 점수로 쌓이고, 평균이 수확량·품질을 올린다. 돌보지 않아도 기본 수확은 나온다.
 */
import type { CropDef, FarmConfig, GameData } from '../data';
import { seasonOf } from './calendar';
import type { RejectReason } from './events';
import { hasTrick } from './fame';
import { storageFree } from './storage';
import { isUnlocked, priced, statValue } from './progression';
import { rarityOf, rollFind } from './rarity';
import { deriveRng } from './rng';
import type { GameState, Planting } from './state';
import { STAT } from './statIds';
import type { SettleStep } from './time';
import { worksStat } from './works';

type FarmPair = FarmConfig['pairs'][number];

export function isFarmUnlocked(state: GameState, data: GameData): boolean {
  return isUnlocked(state, data, data.farm.unlock);
}

/** 한꺼번에 심을 수 있는 밭 칸 수 */
export function farmPlots(state: GameState, data: GameData): number {
  return Math.max(0, Math.floor(statValue(state, data, STAT.farmPlots)));
}

export function freePlots(state: GameState, data: GameData): number {
  return Math.max(0, farmPlots(state, data) - state.farm.plantings.length);
}

/** 이 작물을 오늘 심을 수 있는 계절인지 */
export function isCropInSeason(data: GameData, crop: CropDef, day: number): boolean {
  return crop.seasons.includes(seasonOf(data, day).id);
}

/** 오늘 심을 수 있는지: 제철이거나 온실이 있다(M6-01) */
export const canGrow = (state: GameState, data: GameData, crop: CropDef): boolean =>
  isCropInSeason(data, crop, state.clock.day) || hasGreenhouse(state, data);

export const hasGreenhouse = (state: GameState, data: GameData) =>
  worksStat(state, data, STAT.farmAllSeason) >= 1;

/** 칸 수만큼 심는 값: 씨앗값 + 밭세(자라는 날 수만큼) */
export function sowCost(state: GameState, data: GameData, crop: CropDef, plots: number): number {
  const each = crop.seedPrice + data.farm.rentPerPlotDay * crop.growthDays;
  return plots * priced(state, data, STAT.priceSeeds, each);
}

/** 두 작물을 섞어 심었을 때 서로 돕는 것(M8-07f). 짝이 아니면 undefined */
export const pairFor = (data: GameData, a: string, b: string): FarmPair | undefined =>
  data.farm.pairs.find((p) => p.crops.includes(a) && p.crops.includes(b) && a !== b);

const pairOf = (data: GameData, p: Planting) => (p.mate ? pairFor(data, p.cropId, p.mate) : null);

/** 이 칸이 자라는 날 수 */
export const growDays = (data: GameData, p: Planting): number =>
  (data.cropById[p.cropId]?.growthDays ?? 0) - (pairOf(data, p)?.days ?? 0) - (p.pollen ? 1 : 0);

/** 익는 날(이날 아침부터 거둘 수 있다) */
export function ripeDay(data: GameData, planting: Planting): number {
  return planting.sownDay + growDays(data, planting);
}

/** 시드는 날(이날 밤 정산에서 시든다) */
export function witherDay(data: GameData, planting: Planting): number {
  return ripeDay(data, planting) + data.farm.keepDays;
}

export function isRipe(data: GameData, planting: Planting, day: number): boolean {
  return day >= ripeDay(data, planting);
}

/** 돌봄 평균(0~1): 자라는 날마다의 점수 합 ÷ 자라는 날 수. 돌보지 않은 날은 0 */
export function careAverage(data: GameData, planting: Planting): number {
  const crop = data.cropById[planting.cropId];
  if (!crop) return 0;
  const sum = planting.care.reduce((n, x) => n + Math.max(0, Math.min(1, x)), 0);
  return Math.min(1, sum / growDays(data, planting) + (pairOf(data, planting)?.care ?? 0));
}

/** 돌봄 평균에 따른 품질 단계(0 = 보통) */
export function qualityFor(data: GameData, care: number): number {
  let q = 0;
  data.farm.qualityThresholds.forEach((t, i) => {
    if (care >= t) q = i + 1;
  });
  return q;
}

export interface HarvestYield {
  plantingId: number;
  cropId: string;
  itemId: string;
  qty: number;
  quality: number;
}

/** 한 칸의 수확(시드와 심은 칸 번호로 정해진다): 기본 수확량 × (1 + 보너스 × 돌봄 평균), 반올림 */
export function harvestYield(state: GameState, data: GameData, planting: Planting): HarvestYield {
  const crop = data.cropById[planting.cropId]!;
  const rng = deriveRng(state.meta.seed, 'farm.yield', planting.sownDay, planting.id);
  const base = rng.int(crop.yield[0], crop.yield[1]);
  const care = careAverage(data, planting);
  return {
    plantingId: planting.id,
    cropId: crop.id,
    itemId: crop.item,
    qty: Math.round(
      base *
        (1 +
          data.farm.careYieldBonus * care +
          data.farm.seeds.yieldPer * planting.strain +
          (planting.moss ? data.farm.moss.yield : 0) +
          (pairOf(data, planting)?.yield ?? 0)),
    ),
    quality: qualityFor(data, care),
  };
}

/**
 * 심을 때 반짝이는 싹이 섞였는지(M8-07a). 에픽이면 옆 칸까지 두 칸이 함께 반짝인다.
 * 칸마다 물건 ID나 null. 열리려면 돌봄 평균이 minCare는 되어야 한다
 */
export function sproutFinds(
  state: GameState,
  data: GameData,
  crop: CropDef,
  plots: number,
  /** 확률에 곱하는 것: 이끼 거름, 섞어 심은 짝 */
  mul = 1,
  first = state.farm.nextId,
): (string | null)[] {
  const jobId = data.jobs.farmcare.id;
  const out: (string | null)[] = Array.from({ length: plots }, () => null);
  for (let i = 0; i < plots; i++) {
    if (out[i]) continue;
    const find = rollFind(state, data, jobId, crop.id, {
      key: [state.clock.day, first + i],
      share:
        mul * data.rarity.farm.plotShare * (1 + data.farm.seeds.luckPer * strainOf(state, crop.id)),
    });
    if (!find) continue;
    out[i] = find.itemId;
    if (find.grade === 'epic' && i + 1 < plots) out[i + 1] = find.itemId;
  }
  return out;
}

/** 받아 둔 씨의 단계(0 = 장터에서 산 씨) */
export const strainOf = (state: GameState, cropId: string): number =>
  state.farm.strains[cropId] ?? 0;

/** 이 칸에서 더 좋은 씨를 받을 수 있는지. 못 받으면 까닭 (M8-07d 비법 행위 '씨 받기') */
export function seedBlock(state: GameState, data: GameData, p: Planting): RejectReason | null {
  const { minCare, max } = data.farm.seeds;
  if (!hasTrick(state, data, data.jobs.farmcare.id)) return 'locked';
  if (!isRipe(data, p, state.clock.day)) return 'nothing-to-harvest';
  if (careAverage(data, p) < minCare) return 'poor-care';
  const have = strainOf(state, p.cropId);
  // 더 좋은 씨는 지금 가진 씨로 키운 것에서만 나온다
  return have >= max || p.strain < have ? 'no-better-seed' : null;
}

/** 섞어 심기를 할 수 있는지(농부 2단) */
export const canMix = (state: GameState, data: GameData): boolean =>
  hasTrick(state, data, data.jobs.farmcare.id, 2);

// ── 접붙이기 (농부 3단, M8-07f) ──────────────────────────────

export const graftChance = (state: GameState, data: GameData): number =>
  Math.min(1, data.farm.graft.base + data.farm.graft.perMiss * state.farm.graftMisses);

/** 이 작물에서 날 수 있는 에픽 */
const epicOf = (data: GameData, cropId: string): string | undefined =>
  data.findsBySite[cropId]?.find((f) => rarityOf(data, f.item) === 'epic')?.item;

/** 접붙일 밑그루가 될 수 있는 칸: 자라는 중이고 에픽이 날 수 있으며 아직 에픽 싹이 아니다 */
export const canTakeGraft = (state: GameState, data: GameData, p: Planting): boolean => {
  const epic = epicOf(data, p.cropId);
  return !isRipe(data, p, state.clock.day) && !!epic && p.find !== epic;
};

export function graftBlock(
  state: GameState,
  data: GameData,
  stock: Planting | undefined,
  scion: Planting | undefined,
): RejectReason | null {
  if (!hasTrick(state, data, data.jobs.farmcare.id, 3)) return 'locked';
  if (state.today.graft) return 'already-done';
  if (!stock || !scion || stock.cropId === scion.cropId) return 'nothing-to-tend';
  if (isRipe(data, scion, state.clock.day) || !canTakeGraft(state, data, stock))
    return 'nothing-to-tend';
  return null;
}

/** 접붙인 싹이 에픽이 되는지. 되면 그 물건 */
export function rollGraft(state: GameState, data: GameData, stock: Planting): string | null {
  const rng = deriveRng(state.meta.seed, 'graft', state.clock.day, stock.id);
  return rng.next() < graftChance(state, data) ? (epicOf(data, stock.cropId) ?? null) : null;
}

/** 반짝이는 싹이 열릴 만큼 돌봤는지 */
export const findOpens = (data: GameData, p: Planting): boolean =>
  !!p.find && careAverage(data, p) >= data.rarity.farm.minCare;

/** 이날 아직 자라는 칸들(밭 돌보기가 돌보는 칸) */
export function growingPlantings(state: GameState, data: GameData, day: number): Planting[] {
  return state.farm.plantings.filter((p) => p.sownDay <= day && !isRipe(data, p, day));
}

/**
 * 돌봄 점수를 준다(초안 상태를 바꾼다): 자라는 칸마다 그날 몫(심은 날부터 센 칸)에
 * 지금까지보다 높으면 넣는다. 하루에 여러 판 하면 가장 좋은 점수만 남는다.
 */
export function applyCare(draft: GameState, data: GameData, day: number, care: number): number {
  const growing = growingPlantings(draft, data, day);
  for (const p of growing) {
    const index = day - p.sownDay;
    while (p.care.length <= index) p.care.push(0);
    p.care[index] = Math.max(p.care[index] ?? 0, Math.max(0, Math.min(1, care)));
  }
  return growing.length;
}

/** 꿀벌(M8-08e): 다 자라려면 가장 많이 남은 칸부터 n칸을 하루 앞당긴다. 한 번 심은 것에 한 번.
 * 앞당긴 칸 수를 돌려준다 */
export function pollinate(draft: GameState, data: GameData, day: number, n: number): number {
  const left = (p: Planting) => p.sownDay + growDays(data, p) - day;
  const picked = growingPlantings(draft, data, day)
    .filter((p) => !p.pollen && left(p) > 1)
    .sort((a, b) => left(b) - left(a) || a.id - b.id)
    .slice(0, n);
  for (const p of picked) p.pollen = true;
  return picked.length;
}

/**
 * 달 토끼(M8-06d): 자라던 칸이 모두 이튿날 익는다. 건너뛴 날은 오늘만큼 돌본 것으로 친다. 앞당긴 칸 수를 돌려준다.
 * 심은 날을 그만큼 앞으로 옮기므로 저장에 새로 적는 것이 없다
 */
export function moonGrow(draft: GameState, data: GameData, day: number): number {
  let n = 0;
  for (const p of growingPlantings(draft, data, day)) {
    const skip = ripeDay(data, p) - (day + 1);
    if (skip <= 0) continue;
    const care = p.care[day - p.sownDay] ?? 0;
    p.care.push(...Array.from({ length: skip }, () => care));
    p.sownDay -= skip;
    n += 1;
  }
  return n;
}

/** 자라던 칸을 그 자리에서 모두 익힌다(달 토끼의 부탁, M9-05). 남은 날은 정성껏 돌본 것으로 친다 */
export function ripenNow(draft: GameState, data: GameData, day: number): number {
  const growing = growingPlantings(draft, data, day);
  for (const p of growing) {
    const skip = ripeDay(data, p) - day;
    while (p.care.length < day - p.sownDay) p.care.push(0);
    p.care.push(...Array.from({ length: skip }, () => 1));
    p.sownDay -= skip;
  }
  return growing.length;
}

/** 오늘 돌본 점수(자라는 칸 가운데 가장 낮은 것, 아직 안 돌봤으면 0) */
export function careToday(state: GameState, data: GameData, day: number): number | null {
  const growing = growingPlantings(state, data, day);
  if (growing.length === 0) return null;
  return Math.min(...growing.map((p) => p.care[day - p.sownDay] ?? 0));
}

/** 오늘 거둘 수 있는 칸들 */
export function ripePlantings(state: GameState, data: GameData): Planting[] {
  return state.farm.plantings.filter((p) => isRipe(data, p, state.clock.day));
}

/** 거둘 것을 모두 창고에 넣을 수 있는지(부피 합) */
export function canStoreHarvest(
  state: GameState,
  data: GameData,
  yields: readonly { itemId: string; qty: number }[],
): boolean {
  const volume = yields.reduce((n, y) => n + y.qty * (data.itemById[y.itemId]?.volume ?? 1), 0);
  return volume <= storageFree(state, data);
}

/** 정산 3단계: 익은 뒤 오래 둔 작물이 시든다 */
export const cropStep: SettleStep = {
  order: 3,
  name: '작물',
  run(draft, { data, report }) {
    const withered = draft.farm.plantings.filter((p) => witherDay(data, p) <= report.day);
    if (withered.length === 0) return;
    const byCrop = new Map<string, number>();
    for (const p of withered) byCrop.set(p.cropId, (byCrop.get(p.cropId) ?? 0) + 1);
    for (const [cropId, plots] of byCrop) report.cropsWithered.push({ cropId, plots });
    const gone = new Set(withered.map((p) => p.id));
    draft.farm.plantings = draft.farm.plantings.filter((p) => !gone.has(p.id));
    draft.stats['farm.withered'] = (draft.stats['farm.withered'] ?? 0) + withered.length;
  },
};
