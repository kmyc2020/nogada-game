/**
 * 지금 챙길 일(MV-02): 마을의 할 일 표시와 '다음 할 일' 단추가 쓴다. 규칙은 바꾸지 않고 상태만 읽는다.
 */
import type { GameData, PlaceWindow } from '../data';
import { canEvolve } from './evolve';
import { contestOn, fairBlock } from './fair';
import { cookableLots, dishOf, todaysMeal } from './cooking';
import { isFarmUnlocked, ripePlantings } from './farm';
import { isGear, makeBlock } from './gear';
import { nightBoatWaits } from './jobs/fishing';
import { freshnessMultiplier, isSpoiled } from './market';
import { trailRecord } from './explore';
import { gatesOf } from './field';
import { fieldOfSecret, harvestLater, legendsToday } from './legends';
import { pointsLeft } from './growth';
import { favorCounts, neighborRecord } from './neighbors';
import { isUnlocked, promotionBlock } from './progression';
import { isBroken } from './repair';
import { canDeliver, deliverableQuests } from './quests';
import { allStocks } from './region';
import type { GameState } from './state';
import { STAT } from './statIds';
import { hoursLeftOf } from './time';
import { endingWaits, worksStat } from './works';

/** 오늘 밤을 지난 뒤의 나이(얼음 창고가 있으면 며칠에 한 번만 는다) */
export function ageTomorrow(state: GameState, data: GameData, age: number): number {
  const pace = Math.max(1, Math.floor(worksStat(state, data, STAT.storageAgePace)));
  return state.clock.day % pace === 0 ? age + 1 : age;
}

/** 오늘 팔지 않으면 다음 정산에서 상하는 물건 수(모든 지역 창고) */
export function spoilingTomorrow(state: GameState, data: GameData): number {
  let n = 0;
  for (const lot of allStocks(state).flatMap((x) => (x.away ? [] : x.lots))) {
    if (data.itemById[lot.itemId]?.perish === undefined) continue;
    if (freshnessMultiplier(data, lot.itemId, ageTomorrow(state, data, lot.age)) === 0)
      n += lot.qty;
  }
  return n;
}

/** 오늘 남은 시간으로 아무 노가다도 한 판 할 수 없는지 */
export function noRoundLeft(state: GameState, data: GameData): boolean {
  const shortest = Math.min(...data.jobList.map((j) => j.hours));
  return hoursLeftOf(state, data) < shortest;
}

export type TodoKind =
  | 'ending'
  | 'legend'
  | 'evolve'
  | 'spoil'
  | 'quest-ready'
  | 'promote'
  | 'night-boat'
  | 'fair'
  | 'day-over'
  | 'ripe'
  | 'quest-due'
  | 'loan-due'
  | 'sell'
  | 'first-favor'
  | 'first-job'
  | 'weapon'
  | 'repair'
  | 'explore'
  | 'second-job'
  | 'first-tool'
  | 'first-bank'
  | 'first-farm'
  | 'first-craft'
  | 'first-cook'
  | 'meal'
  | 'fresh'
  | 'points'
  | 'more';

export interface Todo {
  kind: TodoKind;
  /** 어느 창으로 가야 하는지 */
  at: PlaceWindow['type'];
  /** 같은 창이 여러 곳이면 어느 자리인지 */
  site?: string;
  count: number;
  /** 무엇을 만나러 가는지(전설) */
  item?: string;
}

const LEGEND_AT = {
  fishing: 'fishing',
  mining: 'mining',
  dive: 'dive',
  farmcare: 'farm',
  explore: 'field',
} as const;

/** 급한 것부터 */
export function todos(state: GameState, data: GameData): Todo[] {
  const out: Todo[] = [];
  const add = (kind: TodoKind, at: Todo['at'], count: number, site?: string) => {
    if (count > 0) out.push({ kind, at, count, ...(site && { site }) });
  };
  const finale = data.works.projects.find((p) => p.finale);
  if (finale && endingWaits(state, data))
    out.push({ kind: 'ending', at: 'works', site: finale.id, count: 1 });
  for (const def of legendsToday(state, data))
    out.push({
      kind: 'legend',
      at:
        def.site && fieldOfSecret(data, def.site)
          ? 'field'
          : LEGEND_AT[def.job.replace('job.', '') as keyof typeof LEGEND_AT],
      // 숨은 곳의 전설은 그 필드로 나가는 문이 자리다
      ...(def.site && { site: fieldOfSecret(data, def.site)?.id ?? def.site }),
      count: 1,
      item: def.item,
    });
  const day = state.clock.day;
  const sellable = state.inventory
    .filter(
      (l) =>
        !isSpoiled(data, l.itemId, l.age) &&
        !data.supplyByItem[l.itemId] &&
        !data.itemById[l.itemId]?.keep &&
        data.itemById[l.itemId]?.category !== 'loot',
    )
    .reduce((n, l) => n + l.qty, 0);
  const spoil = spoilingTomorrow(state, data);
  add('spoil', 'market', spoil);
  add('quest-ready', 'board', deliverableQuests(state, data).length);
  add('promote', 'hall', promotionBlock(state, data) === null ? 1 : 0);
  add('ripe', 'farm', harvestLater(state, data) ? 0 : ripePlantings(state, data).length);
  add(
    'quest-due',
    'board',
    state.quests.active.filter((q) => q.dueDay <= day && !canDeliver(state, data, q)).length,
  );
  const loan = state.bank.loan;
  add('loan-due', 'bank', loan && loan.dueDay - day <= 1 ? 1 : 0);
  add('evolve', 'home', canEvolve(state, data) ? 1 : 0);
  add('fair', 'fair', fairBlock(state, data, contestOn(data, day).id) === null ? 1 : 0);
  add('night-boat', 'fishing', nightBoatWaits(state, data, data.jobs.fishing.id) ? 1 : 0);
  add('day-over', 'home', noRoundLeft(state, data) ? 1 : 0);
  // 새로 열린 곳(M8-02a): 한 번 해 볼 때까지 알린다
  const here = state.player.regionId;
  if (here === data.farm.region && !noRoundLeft(state, data)) {
    const canFarm = isFarmUnlocked(state, data) && !state.stats['spent.farm'];
    add('first-farm', 'farm', canFarm ? 1 : 0);
    const { workshop } = data.jobs;
    const canCraft =
      isUnlocked(state, data, workshop.unlock) && !state.stats[`rounds.${workshop.id}`];
    add('first-craft', 'workshop', canCraft ? 1 : 0);
  }
  const canCook = isUnlocked(state, data, data.cooking.unlock) && !noRoundLeft(state, data);
  const lots = cookableLots(state, data);
  if (canCook && lots.reduce((n, l) => n + l.qty, 0) >= data.cooking.slots)
    add('first-cook', 'kitchen', Object.keys(state.kitchen.known).length === 0 ? 1 : 0);
  // 만들어 둔 음식이 있는데 아직 안 먹었다
  if (canCook && !todaysMeal(state))
    add('meal', 'kitchen', state.inventory.filter((l) => dishOf(data, l.itemId)).length);
  add('first-favor', 'fishing', firstFavorLeft(state, data));
  if (spoil === 0) add('sell', 'market', sellable);
  const started = Object.keys(state.stats).some((k) => k.startsWith('rounds.'));
  add('first-job', 'fishing', started ? 0 : 1);
  add('points', 'home', state.jobs.active ? 0 : pointsLeft(state, data));
  // 아직 안 가 본 산길: 무기가 없으면 대장간부터
  const { sites, toolSlot } = data.jobs.explore;
  const fresh = sites.find(
    (s) =>
      s.region === state.player.regionId &&
      trailRecord(state, s.id).trips === 0 &&
      isUnlocked(state, data, s.unlock),
  );
  const armed = !!state.tools.equipped[toolSlot];
  add('weapon', 'smith', fresh && !armed ? 1 : 0);
  add(
    'repair',
    'smith',
    Object.values(state.tools.equipped).filter((id) => isBroken(state, id)).length,
  );
  const gate = fresh && gatesOf(data, fresh.region).find((f) => f.site === fresh.id);
  add('explore', 'field', gate && armed ? 1 : 0, gate?.id);
  return out;
}

/** 첫날 달래가 시킨 고기(M9-72)가 몇 마리 남았는지. 낚은 것을 먼저 팔라고 이끌지 않게 한다 */
function firstFavorLeft(state: GameState, data: GameData): number {
  const def = data.neighborById['neighbor.dallae']!;
  if (!state.stats['first.met'] || !isNewcomer(state, data)) return 0;
  if (neighborRecord(state, def.id).step > 0) return 0;
  const favor = def.favors[0]!;
  const have = favorCounts(state, data, favor);
  return favor.needs.reduce((n, need, i) => n + Math.max(0, need.qty - have[i]!), 0);
}

/** 처음 며칠(날씨·사건이 잔잔한 동안)인지: 이동안 마을이 다음에 할 일을 이끌어 준다(M7-02) */
export function isNewcomer(state: GameState, data: GameData): boolean {
  return state.clock.day <= data.world.calm.days;
}

/** 급한 일이 없을 때 처음 온 사람에게 권하는 다음 걸음. 한 번 해 보면 사라진다 */
export function firstSteps(state: GameState, data: GameData): Todo[] {
  if (!isNewcomer(state, data) || noRoundLeft(state, data)) return [];
  const out: Todo[] = [];
  const { fishing, mining } = data.jobs;
  const played = (id: string) => (state.stats[`rounds.${id}`] ?? 0) > 0;
  if (!played(fishing.id)) return out;
  const layer = mining.layers.find((l) => isUnlocked(state, data, l.unlock));
  if (layer && !played(mining.id))
    out.push({ kind: 'second-job', at: 'mining', site: layer.id, count: 1 });
  // 모은 돈으로 바로 살 수 있는 일 도구
  const { money } = state.player;
  const canBuy = data.tools.some(
    (t) =>
      t.price > 0 &&
      t.price <= money &&
      !t.deprecated &&
      !isGear(data, t) &&
      !state.tools.owned.includes(t.id) &&
      isUnlocked(state, data, t.unlock) &&
      makeBlock(state, data, t) === null,
  );
  if (canBuy && !state.stats['spent.tools'])
    out.push({ kind: 'first-tool', at: 'tools', count: 1 });
  const { deposit, terms } = state.bank;
  const saved = deposit > 0 || terms.length > 0 || (state.stats['income.interest'] ?? 0) > 0;
  if (!saved && money >= data.game.start.money * 2)
    out.push({ kind: 'first-bank', at: 'bank', count: 1 });
  out.push({ kind: 'more', at: 'fishing', count: 1 });
  return out;
}
