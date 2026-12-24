/**
 * 공방 (PLAN §4.3 ⑥, M3-04): 설비·레시피·묶음 수·재료와 제품.
 *
 * 설비는 도구점의 '설비' 칸 도구로 산다(건조대·부엌). 장착한 설비 도구의 능력치(batchStat)가
 * 한 판에 되풀이하는 레시피 묶음 수다(0이면 그 설비가 없다).
 * 한 판은 재료가 허락하는 만큼(최대 설비 묶음 수) 만들고, 품질은 공방 작업 미니게임(M3-05)이 정한다.
 * 상한 재료는 쓰지 않는다(상하지 않은 묶음만 센다).
 */
import type { GameData, RecipeDef } from '../data';
import type { RejectReason } from './events';
import { palsFor, palUses } from './jobs/pal';
import { isSpoiled } from './market';
import { isUnlocked, statValue } from './progression';
import type { GameState, Lot } from './state';
import { RECORD, STAT } from './statIds';

export function isWorkshopUnlocked(state: GameState, data: GameData): boolean {
  return isUnlocked(state, data, data.jobs.workshop.unlock);
}

/** 건조대 칸 */
export const RACK = 'slot.rack';

/** 이 설비(도구 칸)에서 한 판에 만들 수 있는 묶음 수(0 = 설비 없음) */
export function facilityBatch(state: GameState, data: GameData, slotId: string): number {
  const facility = data.jobs.workshop.facilities.find((f) => f.slot === slotId);
  if (!facility) return 0;
  const own = Math.max(0, Math.floor(statValue(state, data, facility.batchStat)));
  const pace = facility.mulStat ? statValue(state, data, facility.mulStat) : 1;
  // 꼬마 거미의 그물에 한 묶음 더 넌다(M8-06c)
  const web =
    slotId === RACK ? palUses({ pals: palsFor(state, data, data.jobs.workshop.id) }, 'rack') : 0;
  // 큰 손(M8-07b): 설비가 있을 때만
  return own > 0
    ? Math.floor(own * pace) + web + Math.floor(statValue(state, data, STAT.workshopExtraBatch))
    : 0;
}

/** 재료로 쓸 수 있는 묶음(상하지 않은 것) */
export function usableLot(data: GameData, lot: Lot): boolean {
  return !isSpoiled(data, lot.itemId, lot.age);
}

/** 재료로 쓸 수 있는 수량(상한 것 제외) */
export function usableQty(state: GameState, data: GameData, itemId: string): number {
  return state.inventory
    .filter((l) => l.itemId === itemId && usableLot(data, l))
    .reduce((n, l) => n + l.qty, 0);
}

/** 이번 판에 만들 묶음 수: 설비 묶음 수와 재료가 허락하는 수 중 작은 것 */
export function craftBatches(
  state: GameState,
  data: GameData,
  recipe: Pick<RecipeDef, 'inputs' | 'facility'>,
): number {
  const byInputs = Math.min(
    ...recipe.inputs.map((i) => Math.floor(usableQty(state, data, i.item) / i.qty)),
  );
  return Math.max(0, Math.min(facilityBatch(state, data, recipe.facility), byInputs));
}

/** 이 레시피로 지금 판을 시작할 수 없는 사정(없으면 null) */
export function craftBlock(
  state: GameState,
  data: GameData,
  recipeId: string,
): RejectReason | null {
  const recipe = data.recipeById[recipeId];
  if (!recipe || recipe.deprecated) return 'unknown-zone';
  if (facilityBatch(state, data, recipe.facility) <= 0) return 'no-facility';
  if (craftBatches(state, data, recipe) <= 0) return 'not-enough-items';
  return null;
}

/** 제작품(공방 레시피로 만드는 물건)인지 */
export function isCraftedItem(data: GameData, itemId: string): boolean {
  return data.jobs.workshop.recipes.some((r) => r.output.item === itemId);
}

/** 제작품을 팔았으면(장터·흥정·가게·의뢰 어디서든) 누적 기록에 더한다 — 승급 조건이 본다 */
export function recordCraftSale(
  draft: GameState,
  data: GameData,
  itemId: string,
  qty: number,
): void {
  if (qty <= 0 || !isCraftedItem(data, itemId)) return;
  draft.stats[RECORD.craftsSold] = (draft.stats[RECORD.craftsSold] ?? 0) + qty;
}

/** 묶음 수만큼 쓰는 재료 */
export function craftInputs(
  recipe: Pick<RecipeDef, 'inputs'>,
  batches: number,
): Map<string, number> {
  return new Map(recipe.inputs.map((i) => [i.item, i.qty * batches]));
}

/** 묶음 수만큼 나오는 제품 */
export function craftOutput(recipe: RecipeDef, batches: number): { itemId: string; qty: number } {
  return { itemId: recipe.output.item, qty: recipe.output.qty * batches };
}

/** 기준가로 본 부가가치 비율(제품 ÷ 재료, 보통 품질) — 데이터 점검·시뮬용 */
export function valueAddRatio(data: GameData, recipe: RecipeDef): number {
  const input = recipe.inputs.reduce(
    (n, i) => n + i.qty * (data.itemById[i.item]?.basePrice ?? 0),
    0,
  );
  const output = recipe.output.qty * (data.itemById[recipe.output.item]?.basePrice ?? 0);
  return input > 0 ? output / input : 0;
}
