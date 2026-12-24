/**
 * 설비·마을 사업에 투자하는 봇 두뇌(M6-01·M6-02): 회수가 되는 설비를 사고, 다음 등급·큰장에 필요한 사업부터
 * 돈과 물건을 댄다. 다른 지역에서만 나는 재료는 보따리 장사 길에 사거나 만들어 온다.
 */
import type { Action } from '../src/core/actions';
import type { GameEvent } from '../src/core/events';
import { quoteBuy, isBuyable } from '../src/core/market';
import { isUnlocked, nextGrade } from '../src/core/progression';
import type { CargoLot } from '../src/core/region';
import { itemCount } from '../src/core/selectors';
import type { GameState } from '../src/core/state';
import { canStore } from '../src/core/storage';
import { crewAt, maxWorkers } from '../src/core/workers';
import {
  boostedSite,
  builtCount,
  deliverable,
  hasAsset,
  isWorksUnlocked,
  projectItemLeft,
  projectMoneyLeft,
  projectRecord,
  projectStage,
} from '../src/core/works';
import type { AssetDef, Condition, GameData, ProjectDef } from '../src/data';
import { gatherRevenue } from './tradeBot';

export interface WorksRecord {
  assets: Record<string, number>;
  /** 사업 → 완공된(공사를 시작한) 날 */
  projects: Record<string, number>;
  spent: number;
  dividend: number;
  upkeep: number;
}
export const newWorksRecord = (): WorksRecord => ({
  assets: {},
  projects: {},
  spent: 0,
  dividend: 0,
  upkeep: 0,
});

/** 설비는 이 날수 안에 본전을 찾으면 산다 */
const ASSET_PAYBACK_DAYS = 40;
/** 사업에 돈을 댈 때도 이만큼은 남긴다(장사 밑천) */
const KEEP_CASH = 8000;

const needsProjects = (c: Condition | undefined): number => {
  if (!c) return 0;
  if ('record' in c) return c.record === 'projects.done' ? c.min : 0;
  if ('all' in c) return Math.max(0, ...c.all.map(needsProjects));
  return 0;
};

export function createBuilder(host: {
  data: GameData;
  get: () => GameState;
  act: (action: Action) => GameEvent[];
  rec: WorksRecord;
  enabled: boolean;
  /** 한 번 만든다(재료는 갖춰 둠) */
  craft: (recipeId: string) => boolean;
  canCraft: (recipeId: string) => boolean;
}) {
  const { data, get, act, rec } = host;
  const wealth = () => get().player.money + get().bank.deposit;
  const active = () => host.enabled && isWorksUnlocked(get(), data);
  const cash = (cost: number) => {
    const short = cost - get().player.money;
    if (short > 0 && get().bank.deposit >= short) act({ type: 'bank/withdraw', amount: short });
    return get().player.money >= cost;
  };
  const materials = (p: ProjectDef) =>
    p.needs.reduce(
      (n, need) => n + need.qty * (need.item ? data.itemById[need.item]!.basePrice : 100),
      0,
    );

  /** 지금 매달릴 사업(하나씩): 마무리 사업 → 등급에 모자란 수만큼 싼 것부터 → 배당 좋은 것 */
  const target = (): ProjectDef | null => {
    if (!active()) return null;
    const open = data.works.projects.filter((p) => {
      // 하늘 나루는 엔딩 뒤에 넘치는 돈을 쓰는 곳이라 본편을 재는 봇은 짓지 않는다
      if (p.sky) return false;
      const stage = projectStage(get(), p);
      return (stage === 'none' || stage === 'funding') && isUnlocked(get(), data, p.unlock);
    });
    const finale = open.find((p) => p.finale);
    if (finale) return finale;
    const started = open.find((p) => projectRecord(get(), p.id).paid > 0);
    if (started) return started;
    const short =
      needsProjects(nextGrade(get(), data)?.requires) -
      builtCount(get(), data) -
      data.works.projects.filter((p) => projectStage(get(), p) === 'building').length;
    const total = (p: ProjectDef) => p.money + materials(p);
    const rows = open.sort((a, b) => total(a) - total(b));
    if (short > 0) return rows[0] ?? null;
    // 다 채웠으면 돈이 넉넉할 때만 더 짓는다
    return rows.find((p) => wealth() > total(p) * 2.5) ?? null;
  };

  const wanted = (): { item: string; qty: number }[] => {
    const p = target();
    if (!p) return [];
    return p.needs.flatMap((need, i) => {
      const qty = projectItemLeft(get(), p, i);
      return need.item && qty > 0 ? [{ item: need.item, qty }] : [];
    });
  };

  /** 품질을 보는 세간: 솔재에서 가장 싼 것(못)을 품질이 나올 때까지 만들어 온다 */
  const FINE_WARE = 'ware.nails';
  const fineNeed = (): { quality: number; qty: number } | null => {
    const p = target();
    const i = p?.needs.findIndex((n) => n.category === 'ware') ?? -1;
    if (!p || i < 0) return null;
    const { quality } = p.needs[i]!;
    const have = get().inventory.reduce(
      (n, l) => n + (l.itemId === FINE_WARE && l.quality >= quality ? l.qty : 0),
      0,
    );
    const qty = projectItemLeft(get(), p, i) - have;
    return qty > 0 ? { quality, qty } : null;
  };
  const fineRecipe = data.jobs.workshop.recipes.find((r) => r.output.item === FINE_WARE)!;

  const buy = (item: string, qty: number): boolean => {
    if (qty <= 0) return true;
    if (!isBuyable(get(), data, item) || !canStore(get(), data, item, qty)) return false;
    // 한꺼번에 사면 값이 오른다: 하루에 깊이의 절반까지만
    const { cost } = quoteBuy(get(), data, item, qty);
    if (cost > data.itemById[item]!.basePrice * qty * 2 || !cash(cost)) return false;
    return act({ type: 'market/buy', itemId: item, qty }).some((e) => e.type === 'market/bought');
  };
  /** 공방 설비가 없으면 가장 싼 것부터 들인다 */
  const facility = (slot: string): boolean => {
    if (get().tools.equipped[slot]) return true;
    const tool = data.tools
      .filter((t) => t.slot === slot && t.price > 0 && isUnlocked(get(), data, t.unlock))
      .sort((a, b) => a.price - b.price)[0];
    if (!tool || !cash(tool.price)) return false;
    act({ type: 'tool/buy', toolId: tool.id, equip: true });
    return !!get().tools.equipped[slot];
  };
  /** 이 물건을 qty개가 될 때까지 지금 있는 곳에서 사거나 만든다 */
  const obtain = (item: string, qty: number) => {
    const short = () => qty - itemCount(get(), item);
    if (short() <= 0) return;
    if (isBuyable(get(), data, item)) {
      for (let n = short(); n > 0 && !buy(item, n); n = Math.floor(n / 2));
      return;
    }
    const recipe = data.jobs.workshop.recipes.find(
      (r) => r.output.item === item && r.region === get().player.regionId,
    );
    if (!recipe || !isUnlocked(get(), data, recipe.unlock)) return;
    for (let round = 0; round < 3 && short() > 0; round++) {
      const batches = Math.min(10, Math.ceil(short() / recipe.output.qty));
      const ok = recipe.inputs.every((i) =>
        buy(i.item, i.qty * batches - itemCount(get(), i.item)),
      );
      if (!ok && !host.canCraft(recipe.id)) return;
      if (!facility(recipe.facility)) return;
      if (!host.craft(recipe.id)) return;
    }
  };
  /** 지금 있는 곳에서 재료를 사거나 만든다 */
  const gather = () => {
    if (get().player.regionId === fineRecipe.region)
      for (let round = 0; round < 3; round++) {
        const need = fineNeed();
        if (!need || !facility(fineRecipe.facility)) break;
        const batches = Math.min(10, Math.ceil(need.qty / fineRecipe.output.qty));
        const ok = fineRecipe.inputs.every((i) =>
          buy(i.item, i.qty * batches - itemCount(get(), i.item)),
        );
        if (!ok && !host.canCraft(fineRecipe.id)) break;
        if (!host.craft(fineRecipe.id)) break;
      }
    for (const { item, qty } of wanted()) obtain(item, qty);
  };

  /** 이 설비가 하루에 더 벌어 줄 돈(유지비를 뺌) */
  const assetGain = (a: AssetDef): number => {
    let gain = -a.upkeep;
    if (a.site) {
      const site = data.workSiteById[a.site.id]!;
      const n = crewAt(get(), site.id).length;
      if (site.kind === 'gather') {
        const owned: GameState = {
          ...get(),
          works: { ...get().works, assets: { [a.id]: { day: 1, resting: false } } },
        };
        const boosted = boostedSite(owned, data, site);
        const day = get().clock.day;
        const home = data.works.region;
        const room = maxWorkers(get(), data) - get().workers.crew.length;
        const base = gatherRevenue(data, site, n, home, day);
        // 설비를 사면 일꾼도 더 둘 만해진다: 가장 나은 수까지 더 뽑는다고 본다(고용비는 40일에 나눔)
        let best = 0;
        for (let k = 0; k <= Math.min(room, 4); k++)
          if (boosted.kind === 'gather' && n + k > 0)
            best = Math.max(
              best,
              gatherRevenue(data, boosted, n + k, home, day) -
                base -
                k * (site.wage + site.hireFee / ASSET_PAYBACK_DAYS),
            );
        gain += best;
      }
    }
    // 온실은 겨울에도 밭이 돈다: 덤으로 는 칸 값만 센다
    for (const e of a.effects) if (e.stat === 'farm.plots' && 'add' in e) gain += e.add * 45;
    if (a.make)
      for (const i of a.make.items) gain += i.qty * data.itemById[i.item]!.basePrice * 0.6;
    if (a.auto) {
      const crew =
        crewAt(get(), 'worksite.fishery').length + (hasAsset(get(), 'asset.boat') ? 2 : 0);
      const recipe = data.recipeById[a.auto.recipes[0]!]!;
      const margin =
        recipe.output.qty * data.itemById[recipe.output.item]!.basePrice -
        recipe.inputs.reduce((n, i) => n + i.qty * data.itemById[i.item]!.basePrice, 0);
      gain += Math.min(a.auto.batches, crew * 2.5) * margin * 0.7;
    }
    return gain;
  };

  /** 지금 가진 재료를 사업에 낸다 */
  const deliver = () => {
    const p = target();
    p?.needs.forEach((_, i) => {
      const qty = deliverable(get(), data, p, i);
      if (qty > 0) act({ type: 'project/deliver', projectId: p.id, need: i, qty });
    });
  };

  return {
    deliver,
    /** 사업에 낼 먹을거리(가공품)가 모자란 수 */
    craftNeed: (): number => {
      const p = target();
      const i = p?.needs.findIndex((n) => n.category === 'craft') ?? -1;
      return p && i >= 0 ? projectItemLeft(get(), p, i) - deliverable(get(), data, p, i) : 0;
    },
    /** 저녁(집): 재료를 내고, 넉넉하면 돈을 대고, 설비를 산다 */
    evening: () => {
      if (!active() || get().player.regionId !== data.works.region) return;
      gather();
      const p = target();
      if (p) {
        const before = get().stats['spent.works'] ?? 0;
        deliver();
        const left = projectMoneyLeft(get(), p);
        const amount = Math.min(left, wealth() - KEEP_CASH - (nextGrade(get(), data)?.fee ?? 0));
        // 한 푼씩 말고 목돈으로
        if (left > 0 && amount >= Math.min(left, 10_000) && cash(amount))
          act({ type: 'project/fund', projectId: p.id, amount });
        rec.spent += (get().stats['spent.works'] ?? 0) - before;
        if (projectRecord(get(), p.id).startedDay !== null) rec.projects[p.id] ??= get().clock.day;
      }
      for (const a of data.works.assets) {
        if (hasAsset(get(), a.id) || !isUnlocked(get(), data, a.unlock)) continue;
        const gain = assetGain(a);
        if (gain <= 0 || a.price / gain > ASSET_PAYBACK_DAYS) continue;
        if (wealth() - a.price < KEEP_CASH || !cash(a.price)) continue;
        if (act({ type: 'works/buy', assetId: a.id }).some((e) => e.type === 'works/bought')) {
          rec.assets[a.id] = get().clock.day;
          rec.spent += a.price;
        }
      }
    },
    gather,
    obtain,
    /** 다른 지역에서만 구할 재료가 있으면 그곳에 갈 까닭이 된다 */
    wantsAway: (region: string): boolean => {
      const special = data.regionById[region]?.specialties ?? [];
      if (region === fineRecipe.region && fineNeed()) return true;
      return wanted().some(({ item, qty }) => {
        if (itemCount(get(), item) >= qty || isBuyable(get(), data, item)) return false;
        return (
          special.includes(data.itemById[item]!.category) ||
          data.jobs.workshop.recipes.some((r) => r.output.item === item && r.region === region)
        );
      });
    },
    /** 집으로 실어 갈 재료 */
    cargo: (limit: number): CargoLot[] => {
      const out: CargoLot[] = [];
      let room = limit;
      const fine = target()?.needs.find((n) => n.category === 'ware');
      if (fine)
        for (const l of get().inventory) {
          if (l.itemId !== FINE_WARE || l.quality < fine.quality || room <= 0) continue;
          const qty = Math.min(l.qty, fine.qty, room);
          out.push({ itemId: l.itemId, qty, age: l.age, quality: l.quality });
          room -= qty;
        }
      for (const { item, qty } of wanted()) {
        const volume = data.itemById[item]!.volume ?? 1;
        let left = qty;
        for (const l of get().inventory) {
          if (l.itemId !== item) continue;
          const n = Math.min(left, l.qty, Math.floor(room / volume));
          if (n <= 0) continue;
          out.push({ itemId: item, qty: n, age: l.age, quality: l.quality });
          left -= n;
          room -= n * volume;
        }
      }
      return out;
    },
    keeps: (itemId: string): number =>
      itemId === FINE_WARE && target()?.needs.some((n) => n.category === 'ware')
        ? Infinity
        : (wanted().find((w) => w.item === itemId)?.qty ?? 0),
    /** 탐험에서만 나는 재료 */
    loot: (): string[] =>
      wanted()
        .filter(
          ({ item, qty }) =>
            ['loot', 'gem'].includes(data.itemById[item]!.category) && itemCount(get(), item) < qty,
        )
        .map((w) => w.item),
  };
}
