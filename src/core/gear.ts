/**
 * 장비 (PLAN §4.9, M5-03): 무기·갑옷의 벼리기와 강화.
 *
 * - 장비도 도구다(tools.json의 `gear` 칸). 1~2단계는 돈만, 3단계부터는 돈과 재료를 가져가 벼린다.
 * - 벼린 쇠의 품질 평균이 장비 품질이 되고, 품질과 강화만큼 능력치가 비율로 오른다.
 * - 강화는 늘 성공하고 부서지지 않는다. 난수를 쓰지 않는다.
 */
import type { Effect, GameData, ToolDef, TraitDef, AlloyDef } from '../data';
import { priced, statValue } from './progression';
import { wearMul } from './repair';
import { STAT } from './statIds';
import type { RejectReason } from './events';
import { hasTrick } from './fame';
import { activeGems } from './gems';
import type { GameState, Lot } from './state';

export const isGear = (data: GameData, tool: ToolDef) => data.slotById[tool.slot]?.gear === true;

export const gearPlus = (state: GameState, toolId: string) => state.gear.plus[toolId] ?? 0;
export const gearQuality = (state: GameState, toolId: string) => state.gear.quality[toolId] ?? 0;
export const maxPlus = (data: GameData) => data.gear.upgrade.moneyRatio.length;

/** 강화·품질로 능력치에 더 곱하는 배율 */
export function gearMul(data: GameData, slotId: string, plus: number, quality: number): number {
  const rate = data.gear.upgrade.rate[slotId] ?? 0;
  return (1 + rate * plus) * (1 + data.gear.qualityRate * quality);
}

// ── 깨우기 (M8-06d) ──────────────────────────────────────────

export const isAwake = (state: GameState, toolId: string): boolean =>
  state.gear.awake.includes(toolId);

/** 화면에 보일 이름: 깨어났으면 깨어난 이름 */
export const toolName = (state: GameState, tool: ToolDef): string =>
  tool.awake && isAwake(state, tool.id) ? tool.awake.name : tool.name;

/** 도구에 적힌 힘. 깨어났으면 더하는 힘과 곱하는 힘이 함께 커진다. 합친 전설이 있으면 그 특별한 힘이 붙는다 */
export function ownEffects(state: GameState, data: GameData, tool: ToolDef): Effect[] {
  const guest = data.toolById[state.gear.fused[tool.id] ?? ''];
  return [...awakeEffects(state, data, tool), ...(guest ? specialEffects(state, data, guest) : [])];
}

/** 전설 무기만의 힘: 곱하는 공격력 말고 더하는 것 */
export const specialEffects = (state: GameState, data: GameData, tool: ToolDef): Effect[] =>
  awakeEffects(state, data, tool).filter((e) => 'add' in e);

function awakeEffects(state: GameState, data: GameData, tool: ToolDef): Effect[] {
  if (!isAwake(state, tool.id)) return tool.effects;
  const { add, mul } = data.gear.awake;
  return tool.effects.map((e) =>
    'add' in e ? { ...e, add: e.add * add } : { ...e, mul: e.mul * mul },
  );
}

// ── 전설 합치기(M9-20b) ─────────────────────────────────────

/** 힘을 내주어 따로 들 수 없는 무기인지 */
export const isLent = (state: GameState, toolId: string): boolean =>
  Object.values(state.gear.fused).includes(toolId);

export const canFuse = (data: GameData, tool: ToolDef): boolean =>
  tool.slot === data.gear.fuse.slot && tool.tier === data.gear.fuse.tier;

export const meldCost = (state: GameState, data: GameData, tool: ToolDef): number =>
  Math.round(toolPrice(state, data, tool) * data.gear.fuse.moneyRatio);

/** hostId가 guestId의 힘을 받을 수 없는 까닭. guestId가 null이면 도로 나누기 */
export function meldBlock(
  state: GameState,
  data: GameData,
  hostId: string,
  guestId: string | null,
): RejectReason | null {
  const host = data.toolById[hostId];
  if (!host || !canFuse(data, host)) return 'unknown-tool';
  if (!state.tools.owned.includes(hostId)) return 'tool-not-owned';
  if (state.jobs.active || state.fields.out) return 'job-in-progress';
  const now = state.gear.fused[hostId];
  if (guestId === null) return now ? null : 'unknown-tool';
  const guest = data.toolById[guestId];
  if (!guest || !canFuse(data, guest) || guestId === hostId) return 'unknown-tool';
  if (!state.tools.owned.includes(guestId)) return 'tool-not-owned';
  if (now === guestId) return 'already-done';
  if (isLent(state, hostId) || isLent(state, guestId) || state.gear.fused[guestId])
    return 'tool-lent';
  if (smithTier(state, data) < host.tier) return 'wrong-region';
  if (state.player.money < meldCost(state, data, host)) return 'not-enough-money';
  return null;
}

/** 전설 장비를 깨우는 재료: 초전설이면 무엇이든 하나 */
export const awakenItems = (data: GameData) =>
  data.items.filter((x) => x.rarity === 'mythic' && x.wild && !x.deprecated);

export function awakenBlock(
  state: GameState,
  data: GameData,
  toolId: string,
  itemId: string,
): RejectReason | null {
  const tool = data.toolById[toolId];
  if (!tool?.awake) return 'unknown-tool';
  if (!state.tools.owned.includes(toolId)) return 'tool-not-owned';
  if (isAwake(state, toolId)) return 'already-done';
  if (state.jobs.active) return 'job-in-progress';
  if (isGear(data, tool) ? smithTier(state, data) < tool.tier : smithTier(state, data) < 1)
    return 'wrong-region';
  if (!awakenItems(data).some((x) => x.id === itemId)) return 'unknown-item';
  if (!hasIngredients(state, [{ itemId, qty: 1 }])) return 'not-enough-items';
  return null;
}

/** 이 장비가 주는 효과(강화·품질 포함). 장비가 아니면 도구 효과 그대로 */
export function toolEffects(state: GameState, data: GameData, tool: ToolDef): Effect[] {
  const gems = [...activeGems(state, data, tool), ...alloyEffects(state, data, tool)];
  const own = ownEffects(state, data, tool);
  if (!isGear(data, tool)) return [...own, ...gems];
  const mul =
    gearMul(data, tool.slot, gearPlus(state, tool.id), gearQuality(state, tool.id)) *
    wearMul(state, data, tool.id);
  if (mul === 1) return [...own, ...gems];
  const stats = new Set(own.map((e) => e.stat));
  return [...own, ...[...stats].map((stat) => ({ stat, mul })), ...gems];
}

/** 지금 있는 지역의 대장장이가 다룰 수 있는 장비 단계(없으면 0) */
export function smithTier(state: GameState, data: GameData): number {
  return data.gear.smiths.find((s) => s.region === state.player.regionId)?.maxTier ?? 0;
}

export interface Ingredient {
  itemId: string;
  qty: number;
}

export const madeItems = (tool: ToolDef): Ingredient[] =>
  (tool.made?.items ?? []).map((m) => ({ itemId: m.item, qty: m.qty }));

export interface UpgradeCost {
  /** 올라갈 단계 */
  plus: number;
  money: number;
  items: Ingredient[];
  /** 끝까지 두드린 뒤 해 조각으로 더 올리는 것(M8-11a) */
  past?: true;
}

/** 도구·장비를 살 때 내는 돈(단골 값 포함) */
export const toolPrice = (state: GameState, data: GameData, tool: ToolDef): number =>
  priced(state, data, isGear(data, tool) ? STAT.priceGear : STAT.priceTools, tool.price);

/** 다음 강화에 드는 것 */
export function upgradeCost(
  state: GameState,
  data: GameData,
  tool: ToolDef,
  plus: number,
): UpgradeCost {
  const { moneyRatio, materials } = data.gear.upgrade;
  const ratio = moneyRatio[plus];
  if (ratio === undefined) {
    const { item, qty } = data.gear.upgrade.past;
    return { plus: plus + 1, money: 0, items: [{ itemId: item, qty }], past: true };
  }
  const items = (materials[tool.slot]?.[tool.tier - 1] ?? [])
    .map((m) => ({ itemId: m.item, qty: m.qty[plus] ?? 0 }))
    .filter((m) => m.qty > 0);
  return { plus: plus + 1, money: Math.round(toolPrice(state, data, tool) * ratio), items };
}

const have = (state: GameState, itemId: string) =>
  state.inventory.reduce((n, l) => n + (l.itemId === itemId ? l.qty : 0), 0);

export const hasIngredients = (state: GameState, items: readonly Ingredient[]) =>
  items.every((i) => have(state, i.itemId) >= i.qty);

/** 전설 장비(M8-06b): 그 문의 보스를 한 번 이겨야 만들 수 있다 */
export const bossBeaten = (state: GameState, tool: ToolDef): boolean =>
  !tool.made?.door || (state.fields.doors[tool.made.door] ?? 0) > 0;

/** 장비를 지금 살(벼릴) 수 없는 사정. 돈과 해금은 따로 본다 */
export function makeBlock(state: GameState, data: GameData, tool: ToolDef): RejectReason | null {
  // 전리품으로 만드는 작업 도구는 적힌 마을의 대장간에서만(M8-09a)
  const away = isGear(data, tool)
    ? smithTier(state, data) < tool.tier
    : !!tool.made && tool.made.region !== state.player.regionId;
  if (away) return 'wrong-region';
  if (!bossBeaten(state, tool)) return 'boss-first';
  if (!hasIngredients(state, madeItems(tool))) return 'not-enough-items';
  return null;
}

export function upgradeBlock(
  state: GameState,
  data: GameData,
  toolId: string,
): RejectReason | null {
  const tool = data.toolById[toolId];
  if (!tool || !isGear(data, tool)) return 'unknown-tool';
  if (!state.tools.owned.includes(toolId)) return 'tool-not-owned';
  if (state.jobs.active) return 'job-in-progress';
  const cost = upgradeCost(state, data, tool, gearPlus(state, toolId));
  if (cost.past && !hasIngredients(state, cost.items)) return 'max-plus';
  if (smithTier(state, data) < tool.tier) return 'wrong-region';
  if (!hasIngredients(state, cost.items)) return 'not-enough-items';
  if (state.player.money < cost.money) return 'not-enough-money';
  return null;
}

// ── 버릇 새기기 (M8-01) ──────────────────────────────────────

/** 이웃 모루에게 배워 버릇을 새길 수 있는지 */
export const canEngrave = (state: GameState, data: GameData) =>
  statValue(state, data, STAT.gearEngrave) > 0;

/** 그 무기에 새긴 버릇 */
export const traitOf = (state: GameState, data: GameData, toolId: string): TraitDef | null =>
  data.gear.engrave.traits.find((t) => t.id === state.gear.trait[toolId]) ?? null;

/** 새기는 데 드는 것. 에픽 버릇은 제 재료가 더 든다 */
export function engraveCost(state: GameState, data: GameData, tool: ToolDef, traitId: string) {
  const { moneyRatio, items, traits } = data.gear.engrave;
  const more = traits.find((t) => t.id === traitId)?.from?.items ?? [];
  return {
    money: Math.round(toolPrice(state, data, tool) * moneyRatio),
    items: [...items, ...more].map((i): Ingredient => ({ itemId: i.item, qty: i.qty })),
  };
}

/** 배운 버릇인지: 에픽 버릇은 그 문의 보스를 한 번 이겨야 안다 */
export const knowsTrait = (state: GameState, trait: TraitDef): boolean =>
  !trait.from || (state.fields[trait.from.fury ? 'furies' : 'doors'][trait.from.door] ?? 0) > 0;

export function engraveBlock(
  state: GameState,
  data: GameData,
  toolId: string,
  traitId: string,
): RejectReason | null {
  const { slot, traits } = data.gear.engrave;
  const tool = data.toolById[toolId];
  if (!tool || tool.slot !== slot) return 'unknown-tool';
  const trait = traits.find((t) => t.id === traitId);
  if (!trait) return 'unknown-trait';
  if (!canEngrave(state, data) || !knowsTrait(state, trait)) return 'locked';
  if (!state.tools.owned.includes(toolId)) return 'tool-not-owned';
  if (state.jobs.active) return 'job-in-progress';
  if (state.gear.trait[toolId] === traitId) return 'already-done';
  if (smithTier(state, data) < 1) return 'wrong-region';
  const cost = engraveCost(state, data, tool, traitId);
  if (!hasIngredients(state, cost.items)) return 'not-enough-items';
  if (state.player.money < cost.money) return 'not-enough-money';
  return null;
}

// ── 쇠 섞기 (M8-09b) ─────────────────────────────────────────

/** 입힌 쇠 */
export const alloyOf = (state: GameState, data: GameData, toolId: string): AlloyDef | null =>
  data.gear.alloys.list.find((x) => x.id === state.gear.alloy[toolId]) ?? null;

/** 그 쇠를 이 장비에 입히면 붙는 힘 */
export const alloyFor = (data: GameData, tool: ToolDef, alloy: AlloyDef): Effect[] =>
  tool.slot === data.gear.engrave.slot ? alloy.weapon : alloy.armor;

function alloyEffects(state: GameState, data: GameData, tool: ToolDef): Effect[] {
  const alloy = alloyOf(state, data, tool.id);
  return alloy ? alloyFor(data, tool, alloy) : [];
}

export const alloyCost = (state: GameState, data: GameData, tool: ToolDef, alloy: AlloyDef) => ({
  money: Math.round(toolPrice(state, data, tool) * data.gear.alloys.moneyRatio),
  items: alloy.items.map((i): Ingredient => ({ itemId: i.item, qty: i.qty })),
});

/** 쇠를 섞을 수 있는 장인인지(비법 2단) */
export const canAlloy = (state: GameState, data: GameData): boolean =>
  hasTrick(state, data, data.jobs.workshop.id, 2);

export function alloyBlock(
  state: GameState,
  data: GameData,
  toolId: string,
  alloyId: string,
): RejectReason | null {
  const tool = data.toolById[toolId];
  const alloy = data.gear.alloys.list.find((x) => x.id === alloyId);
  if (!tool || !isGear(data, tool)) return 'unknown-tool';
  if (!alloy) return 'unknown-trait';
  if (!canAlloy(state, data)) return 'locked';
  if (!state.tools.owned.includes(toolId)) return 'tool-not-owned';
  if (state.jobs.active) return 'job-in-progress';
  if (state.gear.alloy[toolId] === alloyId) return 'already-done';
  if (smithTier(state, data) < 1) return 'wrong-region';
  const cost = alloyCost(state, data, tool, alloy);
  if (!hasIngredients(state, cost.items)) return 'not-enough-items';
  if (state.player.money < cost.money) return 'not-enough-money';
  return null;
}

/**
 * 재료를 쓰고, 품질이 있는 재료(벼린 쇠)의 평균 품질을 돌려준다.
 * 새로 벼릴 때만 품질이 결과에 남으므로 좋은 것부터 넣고, 나머지는 못한 것부터 쓴다
 */
export function useIngredients(
  draft: GameState,
  data: GameData,
  items: readonly Ingredient[],
  best = false,
): number {
  let graded = 0;
  let sum = 0;
  for (const { itemId, qty } of items) {
    const crafted = data.jobs.workshop.recipes.some((r) => r.output.item === itemId);
    let left = qty;
    const lots: Lot[] = draft.inventory
      .filter((l) => l.itemId === itemId)
      .sort((a, b) => (best ? b.quality - a.quality : a.quality - b.quality) || b.age - a.age);
    for (const lot of lots) {
      const take = Math.min(left, lot.qty);
      lot.qty -= take;
      left -= take;
      if (crafted) {
        graded += take;
        sum += take * lot.quality;
      }
      if (left === 0) break;
    }
    if (left > 0) throw new Error(`재료가 모자랍니다: ${itemId}`);
  }
  draft.inventory = draft.inventory.filter((l) => l.qty > 0);
  return graded > 0 ? Math.floor(sum / graded) : 0;
}
