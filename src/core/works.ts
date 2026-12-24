/**
 * 설비와 마을 사업 (M6-01·M6-02, PLAN §4.4).
 * - 설비(asset): 구입비 한 번 + 밤마다 유지비. 쉬게 하면 유지비도 효과도 없다. 유지비를 못 내면 저절로 쉰다(빚 없음).
 * - 마을 사업(project): 돈과 물건을 나누어 낼 수 있다. 다 채우면 그날 공사를 시작하고, 정한 날이 지나면 완공된다.
 *   완공은 날짜의 순수 함수(시작한 날 + 공사 일수)라 정산 때 상태를 바꾸지 않는다. 완공 뒤에는 밤마다 배당이 들어온다.
 */
import type { AssetDef, Effect, GameData, ProjectDef, WorkSite } from '../data';
import { isSpoiled } from './market';
import { storageFree } from './storage';
import { addToInventory, removeFromInventory } from './inventory';
import { isUnlocked, priced, statValue } from './progression';
import { STAT } from './statIds';
import { draftStockAt, stockAt } from './region';
import type { RejectReason } from './events';
import type { GameState, Lot } from './state';
import { earn, spend, type SettleStep } from './time';

export interface ProjectRecord {
  /** 지금까지 낸 돈 */
  paid: number;
  /** 낸 물건(needs 번호 → 수) */
  items: Record<string, number>;
  /** 공사를 시작한 날(아직이면 null) */
  startedDay: number | null;
}

export interface WorksState {
  /** 산 설비 → 산 날, 쉬게 했는지 */
  assets: Record<string, { day: number; resting: boolean }>;
  projects: Record<string, ProjectRecord>;
}

/** 하루 정산의 설비·사업 몫 */
export interface WorksDayReport {
  upkeep: number;
  dividend: number;
  made: { itemId: string; qty: number }[];
  /** 유지비를 못 내 쉬게 된 설비 */
  stopped: string[];
  /** 이튿날 아침 완공되는 사업 */
  built: string[];
}

export const NEW_PROJECT: ProjectRecord = { paid: 0, items: {}, startedDay: null };

export const isWorksUnlocked = (state: GameState, data: GameData) =>
  isUnlocked(state, data, data.works.unlock);

// ── 설비 ───────────────────────────────────────────────────

export const hasAsset = (state: GameState, id: string) => state.works.assets[id] !== undefined;
export const assetRuns = (state: GameState, id: string) =>
  state.works.assets[id]?.resting === false;

export const runningAssets = (state: GameState, data: GameData) =>
  data.works.assets.filter((a) => assetRuns(state, a.id));

export const assetPrice = (state: GameState, data: GameData, asset: AssetDef): number =>
  priced(state, data, STAT.priceWorks, asset.price);

export function assetBlock(state: GameState, data: GameData, id: string): RejectReason | null {
  const asset = data.assetById[id];
  if (!asset) return 'unknown-work';
  if (!isWorksUnlocked(state, data) || !isUnlocked(state, data, asset.unlock)) return 'locked';
  if (hasAsset(state, id)) return 'already-owned';
  if (state.player.regionId !== data.works.region) return 'wrong-region';
  if (state.player.money < assetPrice(state, data, asset)) return 'not-enough-money';
  return null;
}

export const totalUpkeep = (state: GameState, data: GameData) =>
  runningAssets(state, data).reduce((n, a) => n + a.upkeep, 0);

/** 설비 장부가(냥, 내림) */
export const assetBookValue = (state: GameState, data: GameData) =>
  Math.floor(
    data.works.assets.reduce(
      (n, a) => n + (hasAsset(state, a.id) ? a.price * data.game.netWorth.toolBookValueRatio : 0),
      0,
    ),
  );

/** 설비를 더한 일터: 한 사람 생산과 자원량이 늘어난다 */
export function boostedSite(state: GameState, data: GameData, site: WorkSite): WorkSite {
  let out = site;
  for (const { site: boost } of runningAssets(state, data)) {
    if (!boost || boost.id !== site.id) continue;
    out =
      out.kind === 'gather'
        ? {
            ...out,
            output: out.output * boost.output,
            resource: { ...out.resource, capacity: out.resource.capacity * boost.capacity },
          }
        : { ...out, output: out.output * boost.output };
  }
  return out;
}

// ── 마을 사업 ──────────────────────────────────────────────

export const projectRecord = (state: GameState, id: string): ProjectRecord =>
  state.works.projects[id] ?? NEW_PROJECT;

/** 완공되는 날(공사 전이면 null) */
export function builtDay(state: GameState, project: ProjectDef): number | null {
  const { startedDay } = projectRecord(state, project.id);
  return startedDay === null ? null : startedDay + project.days;
}

export type ProjectStage = 'none' | 'funding' | 'building' | 'done';

export function projectStage(state: GameState, project: ProjectDef): ProjectStage {
  const day = builtDay(state, project);
  if (day !== null) return state.clock.day >= day ? 'done' : 'building';
  const { paid, items } = projectRecord(state, project.id);
  return paid > 0 || Object.keys(items).length > 0 ? 'funding' : 'none';
}

export const isBuilt = (state: GameState, data: GameData, id: string): boolean => {
  const project = data.projectById[id];
  return !!project && projectStage(state, project) === 'done';
};

/** 완공한 마을 사업 수. 하늘 나루는 따로 센다 */
export const builtCount = (state: GameState, data: GameData) =>
  data.works.projects.filter((p) => !p.sky && projectStage(state, p) === 'done').length;

/** 엔딩을 여는 마지막 사업이 완공된 날(아직이면 null) — M6-06 */
export function finaleDay(state: GameState, data: GameData): number | null {
  const finale = data.works.projects.find((p) => p.finale);
  return finale && projectStage(state, finale) === 'done' ? builtDay(state, finale) : null;
}

/** 엔딩 잔치를 보았다는 깃발(state.flags) */
export const ENDING_FLAG = 'ending.seen';
export const endingWaits = (state: GameState, data: GameData) =>
  !state.flags[ENDING_FLAG] && finaleDay(state, data) !== null;

/** 잔치처럼 며칠만 이어지는 효과가 지금 켜져 있는지 */
export function projectActive(state: GameState, project: ProjectDef): boolean {
  const day = builtDay(state, project);
  if (day === null || state.clock.day < day) return false;
  return project.lastDays === undefined || state.clock.day < day + project.lastDays;
}

export const projectMoneyLeft = (state: GameState, project: ProjectDef) =>
  Math.max(0, project.money - projectRecord(state, project.id).paid);
export const projectItemLeft = (state: GameState, project: ProjectDef, index: number) =>
  Math.max(
    0,
    (project.needs[index]?.qty ?? 0) - (projectRecord(state, project.id).items[index] ?? 0),
  );

/** 이 사업에 낼 수 있는 묶음인지(분류로 받는 것은 그 분류의 아무 물건, 품질 이상, 상하지 않은 것) */
export function fitsNeed(data: GameData, need: ProjectDef['needs'][number], lot: Lot): boolean {
  const item = data.itemById[lot.itemId];
  if (!item || lot.quality < need.quality || isSpoiled(data, lot.itemId, lot.age)) return false;
  return need.item ? lot.itemId === need.item : item.category === need.category;
}

/** 지금 창고에서 낼 수 있는 수 */
export function deliverable(
  state: GameState,
  data: GameData,
  project: ProjectDef,
  index: number,
): number {
  const need = project.needs[index];
  if (!need) return 0;
  const have = state.inventory.reduce((n, l) => n + (fitsNeed(data, need, l) ? l.qty : 0), 0);
  return Math.min(have, projectItemLeft(state, project, index));
}

export function projectBlock(state: GameState, data: GameData, id: string): RejectReason | null {
  const project = data.projectById[id];
  if (!project) return 'unknown-work';
  if (!isWorksUnlocked(state, data) || !isUnlocked(state, data, project.unlock)) return 'locked';
  if (projectRecord(state, id).startedDay !== null) return 'already-owned';
  if (state.player.regionId !== data.works.region) return 'wrong-region';
  return null;
}

/** 값싼 것부터 낸다 */
export function takeForNeed(
  draft: GameState,
  data: GameData,
  need: ProjectDef['needs'][number],
  qty: number,
): void {
  const lots = draft.inventory
    .filter((l) => fitsNeed(data, need, l))
    .map((l) => ({ ...l }))
    .sort(
      (a, b) =>
        a.quality - b.quality ||
        (data.itemById[a.itemId]?.basePrice ?? 0) - (data.itemById[b.itemId]?.basePrice ?? 0),
    );
  let left = qty;
  for (const lot of lots) {
    const n = Math.min(left, lot.qty);
    if (n <= 0) break;
    removeFromInventory(
      draft.inventory,
      lot.itemId,
      n,
      (l) => l.age === lot.age && l.quality === lot.quality,
    );
    left -= n;
  }
}

/** 다 모였으면 공사를 시작한다. 시작했으면 true */
export function tryStart(draft: GameState, project: ProjectDef): boolean {
  const record = draft.works.projects[project.id];
  if (!record || record.startedDay !== null) return false;
  if (projectMoneyLeft(draft, project) > 0) return false;
  if (project.needs.some((_, i) => projectItemLeft(draft, project, i) > 0)) return false;
  record.startedDay = draft.clock.day;
  return true;
}

// ── 효과 ───────────────────────────────────────────────────

/** 돌아가는 설비와 완공된 사업의 효과 */
export function worksEffects(state: GameState, data: GameData): Effect[] {
  return [
    ...runningAssets(state, data).flatMap((a) => a.effects),
    ...data.works.projects.flatMap((p) => (projectActive(state, p) ? p.effects : [])),
  ];
}

/** 설비·사업이 하나라도 있을 때만 능력치를 셈한다(시세 셈이 아주 잦아서) */
export function worksStat(state: GameState, data: GameData, statId: string): number {
  const { assets, projects } = state.works;
  for (const _ in assets) return statValue(state, data, statId);
  for (const _ in projects) return statValue(state, data, statId);
  return data.statById[statId]?.default ?? 0;
}

// ── 정산 ───────────────────────────────────────────────────

const reportOf = (ctx: Parameters<SettleStep['run']>[1]): WorksDayReport =>
  (ctx.report.works ??= { upkeep: 0, dividend: 0, made: [], stopped: [], built: [] });

/** 2(일꾼 생산) 바로 뒤: 어선·광구가 들여오고, 자동 건조장이 창고의 생선을 말린다. 일꾼 몫 다음에 남은 것으로 */
export const worksMakeStep: SettleStep = {
  order: 2.5,
  name: '설비 생산',
  run(draft, ctx) {
    const { data } = ctx;
    for (const { make } of runningAssets(draft, data))
      for (const { item, qty } of make?.items ?? []) {
        const free = Math.floor(
          storageFree(draft, data, make!.region) / (data.itemById[item]?.volume ?? 1),
        );
        const n = Math.max(0, Math.min(qty, free));
        if (n === 0) continue;
        addToInventory(draftStockAt(draft, make!.region), item, n);
        reportOf(ctx).made.push({ itemId: item, qty: n });
      }
    for (const { auto } of runningAssets(draft, data)) {
      if (!auto) continue;
      let left = auto.batches;
      for (const id of auto.recipes) {
        const recipe = data.recipeById[id]!;
        const fresh = (l: Lot) => !isSpoiled(data, l.itemId, l.age);
        const have = (itemId: string) =>
          stockAt(draft, recipe.region).reduce(
            (n, l) => n + (l.itemId === itemId && fresh(l) ? l.qty : 0),
            0,
          );
        const batches = Math.min(
          left,
          ...recipe.inputs.map((i) => Math.floor(have(i.item) / i.qty)),
        );
        if (batches <= 0) continue;
        const stock = draftStockAt(draft, recipe.region);
        for (const i of recipe.inputs) removeFromInventory(stock, i.item, i.qty * batches, fresh);
        const qty = recipe.output.qty * batches;
        addToInventory(stock, recipe.output.item, qty);
        reportOf(ctx).made.push({ itemId: recipe.output.item, qty });
        left -= batches;
      }
    }
  },
};

/** 6(임대료·임금)에서: 배당이 들어오고 유지비가 나간다. 못 내면 그 설비가 쉰다 */
export const worksMoneyStep: SettleStep = {
  order: 6,
  name: '설비 유지비·사업 배당',
  run(draft, ctx) {
    const { data, day } = ctx;
    let dividend = 0;
    for (const p of data.works.projects) {
      const at = builtDay(draft, p);
      if (at === null) continue;
      if (day >= at) dividend += p.dividend;
      else if (day + 1 === at) reportOf(ctx).built.push(p.id);
    }
    if (dividend > 0) {
      earn(draft, dividend);
      reportOf(ctx).dividend = dividend;
      draft.stats['income.dividend'] = (draft.stats['income.dividend'] ?? 0) + dividend;
    }
    for (const asset of runningAssets(draft, data)) {
      const cash = Math.max(0, draft.player.money);
      if (asset.upkeep > cash + draft.bank.deposit) {
        draft.works.assets[asset.id]!.resting = true;
        reportOf(ctx).stopped.push(asset.id);
        continue;
      }
      const fromDeposit = Math.max(0, asset.upkeep - cash);
      draft.bank.deposit -= fromDeposit;
      draft.player.money += fromDeposit;
      spend(draft, asset.upkeep);
      reportOf(ctx).upkeep += asset.upkeep;
      draft.stats['spent.upkeep'] = (draft.stats['spent.upkeep'] ?? 0) + asset.upkeep;
    }
  },
};
