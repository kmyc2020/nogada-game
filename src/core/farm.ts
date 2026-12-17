/**
 * 밭과 작물 (M3-02, PLAN §⑤).
 * 심을 때 씨앗값 + 밭세(칸 × 자라는 날 수)를 한꺼번에 낸다 → 나중에 밀린 밭세가 생기지 않는다.
 * 자라는 것은 날짜의 순수 함수(심은 날 + 자라는 날 수 = 익는 날)라 정산 때 상태를 바꾸지 않는다.
 * 익은 뒤 keepDays가 지나면 그날 밤 정산에서 시든다(리포트에 남김).
 * 돌봄(M3-03 밭 돌보기)은 날마다 0~1 점수로 쌓이고, 평균이 수확량·품질을 올린다. 돌보지 않아도 기본 수확은 나온다.
 */
import type { CropDef, GameData } from '../data';
import { seasonOf } from './calendar';
import { storageFree } from './storage';
import { isUnlocked, statValue } from './progression';
import { deriveRng } from './rng';
import type { GameState, Planting } from './state';
import { STAT } from './statIds';
import type { SettleStep } from './time';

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

/** 칸 수만큼 심는 값: 씨앗값 + 밭세(자라는 날 수만큼) */
export function sowCost(data: GameData, crop: CropDef, plots: number): number {
  return plots * (crop.seedPrice + data.farm.rentPerPlotDay * crop.growthDays);
}

/** 익는 날(이날 아침부터 거둘 수 있다) */
export function ripeDay(data: GameData, planting: Planting): number {
  const crop = data.cropById[planting.cropId];
  return planting.sownDay + (crop?.growthDays ?? 0);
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
  return Math.min(1, sum / crop.growthDays);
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
    qty: Math.round(base * (1 + data.farm.careYieldBonus * care)),
    quality: qualityFor(data, care),
  };
}

/** 오늘 거둘 수 있는 칸들 */
export function ripePlantings(state: GameState, data: GameData): Planting[] {
  return state.farm.plantings.filter((p) => isRipe(data, p, state.clock.day));
}

/** 거둘 것을 모두 창고에 넣을 수 있는지(부피 합) */
export function canStoreHarvest(state: GameState, data: GameData, yields: HarvestYield[]): boolean {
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
