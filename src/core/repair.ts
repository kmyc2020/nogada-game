/**
 * 내구도와 수리 (M8-09a, LOOP §7): 무기는 싸우면, 갑옷은 맞으면 닳는다.
 *
 * - `gear.wear`는 닳은 만큼(1~100, 새것이면 적지 않는다). 100이면 망가져 고칠 때까지 못 쓴다.
 * - 싸우는 동안 힘이 달라지지 않게, 닳는 것은 마을에 닿을 때 한꺼번에 셈한다.
 * - 망가진 동안은 같은 갈래의 1단 장비로 버틴다(닳지 않고 늘 집에 있다).
 */
import type { GameData, ToolDef } from '../data';
import type { RejectReason } from './events';
import { compactInventory } from './inventory';
import type { GameState } from './state';
import { spend } from './time';
import type { Ingredient } from './gear';

const FULL = 100;

const isGearSlot = (data: GameData, slotId: string) => data.slotById[slotId]?.gear === true;

/** 닳는 장비인지. 1단은 닳지 않는다 */
export const wears = (data: GameData, tool: ToolDef): boolean =>
  isGearSlot(data, tool.slot) && tool.tier > 1;

/** 남은 내구도(0~100) */
export const durability = (state: GameState, toolId: string): number =>
  FULL - (state.gear.wear[toolId] ?? 0);

export const isBroken = (state: GameState, toolId: string): boolean =>
  durability(state, toolId) <= 0;

/** 남은 내구도의 구간(멀쩡·닳음·위태·망가짐) */
export const wearBand = (data: GameData, left: number) =>
  data.gear.repair.bands.find((b) => left >= b.min)!;

/** 장비 칸에서 지금 실제로 쓰는 것. 망가졌으면 같은 갈래의 1단 */
export function gearInUse(state: GameState, data: GameData, slotId: string): ToolDef | undefined {
  const tool = data.toolById[state.tools.equipped[slotId] ?? ''];
  if (!tool || !isBroken(state, tool.id)) return tool;
  return data.tools.find(
    (t) => t.slot === tool.slot && t.tier === 1 && t.style === tool.style && !t.deprecated,
  );
}

/** 닳거나 잘 벼려서 힘에 곱하는 배율 */
export function wearMul(state: GameState, data: GameData, toolId: string): number {
  const keen = (state.gear.keen[toolId] ?? 0) > 0 ? data.gear.repair.keen.mul : 1;
  return wearBand(data, durability(state, toolId)).mul * keen;
}

export interface RepairCost {
  money: number;
  items: Ingredient[];
}

/** 고치는 데 드는 것. 돈은 구간 안에서 고르게 늘고, 재료는 만들 때 든 것의 비율(내림). 닳지 않았으면 null */
export function repairCost(
  state: GameState,
  data: GameData,
  tool: ToolDef,
  byHand = false,
): RepairCost | null {
  const left = durability(state, tool.id);
  if (left >= FULL) return null;
  const { bands, hand } = data.gear.repair;
  const i = bands.findIndex((b) => left >= b.min);
  const band = bands[i]!;
  const top = i === 0 ? FULL : bands[i - 1]!.min - 1;
  const [low, high] = band.money;
  const worn = top > band.min ? (top - left) / (top - band.min) : 1;
  const ratio = (low + (high - low) * worn) * (byHand ? hand.moneyMul : 1);
  const items = (tool.made?.items ?? [])
    .map((m) => ({
      itemId: m.item,
      // 0.1 같은 비율의 소수점 찌꺼기로 하나가 줄지 않게
      qty: Math.floor(m.qty * (band.items[data.itemById[m.item]!.category] ?? 0) + 1e-9),
    }))
    .filter((m) => m.qty > 0);
  return { money: Math.max(1, Math.round(tool.price * ratio)), items };
}

/** 대장간에서 고칠 수 없는 사정. 어느 마을 대장간이든 모든 장비를 고친다 */
export function repairBlock(state: GameState, data: GameData, toolId: string): RejectReason | null {
  const tool = data.toolById[toolId];
  if (!tool || !isGearSlot(data, tool.slot)) return 'unknown-tool';
  if (!state.tools.owned.includes(toolId)) return 'tool-not-owned';
  if (state.jobs.active) return 'job-in-progress';
  if (!data.gear.smiths.some((s) => s.region === state.player.regionId)) return 'wrong-region';
  return payBlock(state, repairCost(state, data, tool));
}

function payBlock(state: GameState, cost: RepairCost | null): RejectReason | null {
  if (!cost) return 'not-worn';
  const have = (id: string) =>
    state.inventory.reduce((n, l) => n + (l.itemId === id ? l.qty : 0), 0);
  if (cost.items.some((i) => have(i.itemId) < i.qty)) return 'not-enough-items';
  return state.player.money < cost.money ? 'not-enough-money' : null;
}

// ── 직접 고치기: 자기 화덕에서 벼리기 판을 한다 ─────────────────

const MEND = 'mend.';

export const mendSite = (toolId: string): string => MEND + toolId;

/** 공방 판의 자리가 '직접 고치기'면 그 장비 */
export function mendTool(data: GameData, siteId: string): ToolDef | null {
  if (!siteId.startsWith(MEND)) return null;
  const tool = data.toolById[siteId.slice(MEND.length)];
  return tool && wears(data, tool) ? tool : null;
}

export function mendBlock(state: GameState, data: GameData, tool: ToolDef): RejectReason | null {
  if (!state.tools.owned.includes(tool.id)) return 'tool-not-owned';
  return payBlock(state, repairCost(state, data, tool, true));
}

/** 수리비를 낸다(초안을 바꾼다). 재료의 품질은 상관없으니 못한 것부터 쓴다. 쓴 돈은 장비 몫이다 */
export function payRepair(draft: GameState, cost: RepairCost): void {
  spend(draft, cost.money);
  for (const key of ['spent.gear', 'spent.repair'])
    draft.stats[key] = (draft.stats[key] ?? 0) + cost.money;
  for (const { itemId, qty } of cost.items) {
    let left = qty;
    const lots = draft.inventory
      .filter((l) => l.itemId === itemId)
      .sort((a, b) => a.quality - b.quality || b.age - a.age);
    for (const lot of lots) {
      const take = Math.min(left, lot.qty);
      lot.qty -= take;
      left -= take;
    }
  }
  compactInventory(draft.inventory);
}

/** 새것으로 되돌린다(초안을 바꾼다). keen이면 '잘 든 날' */
export function mendGear(draft: GameState, data: GameData, toolId: string, keen: boolean): void {
  delete draft.gear.wear[toolId];
  if (keen) draft.gear.keen[toolId] = data.gear.repair.keen.outings;
}

// ── 닳기 ──────────────────────────────────────────────────

export type FightKind = keyof GameData['gear']['repair']['wear'];

/**
 * 한 번 싸운 만큼 닳는다(초안을 바꾼다). 갑옷은 맞은 만큼만.
 * 나들이 도중에 힘이 달라지지 않게 `out.wear`에 모아 두고 마을에 닿을 때 셈한다.
 */
export function wearByFight(
  draft: GameState,
  data: GameData,
  fight: { kind: FightKind; lost: boolean; hurt: number },
): void {
  const { wear, lostExtra } = data.gear.repair;
  const out = draft.fields.out!;
  const extra = fight.lost ? lostExtra : 0;
  const hurt = Math.max(0, Math.min(1, fight.hurt * 2));
  for (const [slotId, toolId] of Object.entries(draft.tools.equipped)) {
    const tool = data.toolById[toolId];
    if (!tool || !wears(data, tool) || isBroken(draft, toolId)) continue;
    const share = slotId === data.jobs.explore.toolSlot ? 1 : hurt;
    const add = Math.ceil(wear[fight.kind] * share) + extra;
    if (add > 0) out.wear[toolId] = (out.wear[toolId] ?? 0) + add;
  }
}

/** 마을에 닿았다: 싸운 만큼 닳고, 다 닳은 것은 망가지고, 잘 든 날은 한 번씩 무뎌진다. 망가진 것들을 돌려준다 */
export function settleWear(draft: GameState, worn: Readonly<Record<string, number>>): string[] {
  for (const toolId of Object.values(draft.tools.equipped)) {
    const keen = draft.gear.keen[toolId] ?? 0;
    if (keen > 1) draft.gear.keen[toolId] = keen - 1;
    else delete draft.gear.keen[toolId];
  }
  const broke: string[] = [];
  for (const [toolId, add] of Object.entries(worn)) {
    if (isBroken(draft, toolId)) continue;
    draft.gear.wear[toolId] = Math.min(FULL, (draft.gear.wear[toolId] ?? 0) + add);
    if (isBroken(draft, toolId)) broke.push(toolId);
  }
  return broke;
}

/** 쓰고 있는 장비 가운데 손볼 것: 망가졌거나 위태롭거나, 이번 나들이에 망가질 수 있는 것 */
export const shakyGear = (state: GameState, data: GameData): ToolDef[] =>
  Object.values(state.tools.equipped)
    .map((id) => data.toolById[id])
    .filter(
      (t): t is ToolDef =>
        !!t && wears(data, t) && durability(state, t.id) <= data.gear.repair.warnAt,
    );
