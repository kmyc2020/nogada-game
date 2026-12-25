/**
 * 일꾼과 자원량 (M4-04·M4-05, PLAN §4.4 일꾼, §5.3 (6)).
 * - 일터마다 일꾼을 고용한다(고용비 한 번 + 매일 일당). 인원 한도는 능력치 `workers.max`(등급 효과).
 * - 정산 2단계: 일터가 있는 지역의 창고로 생산물이 들어온다(보통 품질, 흔한 물건만). 창고가 차면 거기서 멈춘다.
 *     1인 생산 = 기본 생산 y0 × 숙련 배율 × (R/K)^α,  R(다음 날) = R + g·R·(1 − R/K) − 채취량
 *   → 사람을 늘릴수록 자원이 줄어 1인당 생산이 떨어지고, 쉬게 하면 회복한다.
 *   직접 하는 노가다는 자원량과 상관없다(일꾼을 쓴다고 내 판이 나빠지지 않는다).
 * - 공방 일손(craft)은 자원 대신 그 지역 창고의 재료로 정해 준 레시피를 만든다(설비가 있어야 함).
 * - 정산 6단계: 일당을 현금 → 예금 순으로 낸다. 모자라면 늦게 온 일꾼부터 그만둔다(빚을 만들지 않음).
 */
import type { GameData, RecipeDef, WorkSite } from '../data';
import type { CrewPerson, CrewQuirk } from '../data/schema';
import { hasGreenhouse, isCropInSeason } from './farm';
import { villageChanges } from './hunts';
import { addToInventory, removeFromInventory } from './inventory';
import { isUnlocked, statValue } from './progression';
import { draftStockAt, stockAt } from './region';
import { deriveRng, type Rng } from './rng';
import { headWorkers } from './trade';
import type { GameState, Worker, WorkerDayReport, WorkerSiteReport } from './state';
import { STAT } from './statIds';
import { storageFree } from './storage';
import { spend, type SettleStep } from './time';
import { boostedSite } from './works';
import { craftInputs, craftOutput, facilityBatch, usableLot } from './workshop';

export function isWorkersUnlocked(state: GameState, data: GameData): boolean {
  return isUnlocked(state, data, data.workers.unlock);
}

/** 모두 합쳐 둘 수 있는 일꾼 수 */
export function maxWorkers(state: GameState, data: GameData): number {
  return Math.max(0, Math.floor(statValue(state, data, STAT.workersMax)));
}

export function crewAt(state: GameState, siteId: string): readonly Worker[] {
  return state.workers.crew.filter((w) => w.siteId === siteId);
}

// ── 이름과 버릇 (M9-30f) ───────────────────────────────────

/** 셈에 쓰는 일꾼. who가 없으면 버릇 없는 보통 사람으로 친다 */
export type Hand = Pick<Worker, 'days'> & Partial<Pick<Worker, 'who' | 'heard'>>;

export const personOf = (data: GameData, who: string | undefined): CrewPerson | undefined =>
  data.workers.people.find((p) => p.id === who);
export const quirkOfHand = (data: GameData, w: Hand): CrewQuirk | undefined => {
  const quirk = personOf(data, w.who)?.quirk;
  return data.workers.quirks.find((q) => q.id === quirk);
};

/** 오늘 이 일터에 일을 찾아온 사람들. 이미 일하는 사람은 빠진다 */
export function candidates(state: GameState, data: GameData, siteId: string): CrewPerson[] {
  const busy = new Set([...state.workers.crew, ...headWorkers(state)].map((w) => w.who));
  const pool = data.workers.people.filter((p) => !busy.has(p.id));
  const rng = deriveRng(state.meta.seed, 'workers.pick', state.clock.day, 0, siteId);
  const out: CrewPerson[] = [];
  while (out.length < data.workers.pick && pool.length > 0)
    out.push(...pool.splice(rng.int(0, pool.length - 1), 1));
  return out;
}

/** 지금 들려줄 사연이 있는지 */
export const hasStory = (data: GameData, w: Worker): boolean =>
  w.days >= (data.workers.story.days[w.heard] ?? Infinity);
export const isBonded = (data: GameData, w: Hand): boolean =>
  (w.heard ?? 0) >= data.workers.story.days.length;

/** 이 일터에서 이 사람이 보통 새내기의 몇 배를 하는지 */
export function handPower(data: GameData, siteId: string, crew: readonly Hand[], w: Hand): number {
  const quirk = quirkOfHand(data, w);
  const songs = crew.reduce((n, x) => n + (quirkOfHand(data, x)?.mates ?? 0), 0);
  const more =
    (personOf(data, w.who)?.knack === siteId ? data.workers.knack : 0) +
    (quirk?.output ?? 0) +
    ((crew.length > 1 ? quirk?.pair : quirk?.alone) ?? 0) +
    (isBonded(data, w) ? data.workers.story.bond : 0) +
    songs;
  return workerLevel(data, w).output * (1 + more);
}

/** 숙련 단계(일한 날 수로 오른다) */
export function workerLevel(data: GameData, worker: Hand) {
  const { levels } = data.workers;
  const days = worker.days * (quirkOfHand(data, worker)?.learn ?? 1);
  return levels.filter((l) => days >= l.days).at(-1) ?? levels[0]!;
}

/** 하루 일당(냥) */
export function workerWage(data: GameData, worker: Worker): number {
  const site = data.workSiteById[worker.siteId];
  const quirk = quirkOfHand(data, worker)?.wage ?? 0;
  return site ? Math.round(site.wage * workerLevel(data, worker).wage * (1 + quirk)) : 0;
}

export function totalWage(state: GameState, data: GameData): number {
  return state.workers.crew.reduce((n, w) => n + workerWage(data, w), 0);
}

// ── 자원량 (M4-05) ─────────────────────────────────────────

/** 지금 자원량. 아직 손대지 않은 곳은 가득 차 있다 */
export function resourceLeft(state: GameState, site: WorkSite): number {
  if (site.kind !== 'gather') return 0;
  return Math.min(site.resource.capacity, state.resources[site.id] ?? site.resource.capacity);
}

/** 하루 뒤 자원량: 저절로 늘어난 만큼 더하고 채취한 만큼 뺀다 */
export function nextResource(
  resource: { capacity: number; growth: number },
  left: number,
  harvest: number,
): number {
  const { capacity, growth } = resource;
  // 바닥까지 캐도 씨가 마르지는 않는다(쉬면 돌아온다)
  const floor = capacity * 0.02;
  const grown = left + growth * left * (1 - left / capacity) - harvest;
  return Math.round(Math.min(capacity, Math.max(floor, grown)) * 100) / 100;
}

/** 그 일터의 하루 기대 생산량(gather: 개수, craft: 묶음 수). left를 주면 자원량이 그만큼일 때 */
export function siteOutput(
  data: GameData,
  site: WorkSite,
  crew: readonly Hand[],
  left: number,
): number {
  const hands = crew.reduce((n, w) => n + handPower(data, site.id, crew, w), 0);
  if (site.kind === 'craft') return site.output * hands;
  const ratio = left / site.resource.capacity;
  return Math.min(left, site.output * hands * Math.pow(ratio, data.workers.yieldPower));
}

/** 이 인원으로 오래 일하면 자리 잡는 자원량 비율과 하루 생산량 */
export function steadyState(
  data: GameData,
  site: WorkSite,
  crew: readonly Hand[],
): { ratio: number; output: number } {
  if (site.kind === 'craft') return { ratio: 1, output: siteOutput(data, site, crew, 0) };
  let left = site.resource.capacity;
  for (let i = 0; i < 400; i++)
    left = nextResource(site.resource, left, siteOutput(data, site, crew, left));
  return { ratio: left / site.resource.capacity, output: siteOutput(data, site, crew, left) };
}

/** 오늘 철에 나오는 생산물(밭 작물은 심는 철에만) */
export function productsInSeason(data: GameData, site: WorkSite, day: number, allSeason = false) {
  if (site.kind !== 'gather') return [];
  return site.products.filter((p) => {
    const crop = data.farm.crops.find((c) => c.item === p.item);
    return !crop || allSeason || isCropInSeason(data, crop, day);
  });
}

// ── 공방 일손 ──────────────────────────────────────────────

/** 공방 일손에게 시킬 수 있는 레시피(그 지역, 열림, 설비 있음) */
export function apprenticeRecipes(state: GameState, data: GameData, site: WorkSite): RecipeDef[] {
  if (site.kind !== 'craft') return [];
  return data.jobs.workshop.recipes.filter(
    (r) =>
      !r.deprecated &&
      r.region === site.region &&
      isUnlocked(state, data, r.unlock) &&
      facilityBatch(state, data, r.facility) > 0,
  );
}

export function assignedRecipe(state: GameState, data: GameData, site: WorkSite) {
  const id = state.workers.recipes[site.id];
  return apprenticeRecipes(state, data, site).find((r) => r.id === id) ?? null;
}

// ── 정산 ───────────────────────────────────────────────────

/** 기대값 x를 정수로: 소수 부분은 확률로 올린다 */
export const roundRandom = (x: number, rng: Rng) => {
  const base = Math.floor(x + 1e-9);
  return base + (rng.chance(Math.max(0, x - base)) ? 1 : 0);
};

function gather(
  draft: GameState,
  data: GameData,
  site: Extract<WorkSite, { kind: 'gather' }>,
  crew: readonly Worker[],
  day: number,
  rng: Rng,
): WorkerSiteReport {
  const left = resourceLeft(draft, site);
  const made = new Map<string, number>();
  let stopped: WorkerSiteReport['stopped'] = null;
  let harvest = 0;
  if (crew.length > 0) {
    const products = productsInSeason(data, site, day, hasGreenhouse(draft, data));
    const goal = roundRandom(siteOutput(data, site, crew, left), rng);
    const stock = draftStockAt(draft, site.region);
    let free = storageFree(draft, data, site.region);
    while (harvest < goal && products.length > 0) {
      const item = products[rng.weightedIndex(products.map((p) => p.weight))]!.item;
      const volume = data.itemById[item]?.volume ?? 1;
      if (volume > free) {
        stopped = 'storage';
        break;
      }
      free -= volume;
      harvest += 1;
      made.set(item, (made.get(item) ?? 0) + 1);
    }
    // 환해진 굴에서는 일꾼마다 가끔 귀한 것을 하나 더 캔다(M8-06b)
    for (const { dig } of villageChanges(draft, data)) {
      if (dig?.site !== site.id || harvest === 0) continue;
      for (let i = 0; i < crew.length; i++) {
        if (!rng.chance(dig.chance)) continue;
        const item = rng.pick(dig.items)!;
        const volume = data.itemById[item]?.volume ?? 1;
        if (volume > free) break;
        free -= volume;
        made.set(item, (made.get(item) ?? 0) + 1);
      }
    }
    for (const [itemId, qty] of made) addToInventory(stock, itemId, qty);
  }
  draft.resources[site.id] = nextResource(site.resource, left, harvest);
  return {
    siteId: site.id,
    workers: crew.length,
    made: [...made].map(([itemId, qty]) => ({ itemId, qty })),
    used: [],
    stopped,
  };
}

/** 그 지역 창고의 재료로 레시피를 goal묶음까지 만든다(일손과 일터의 펫이 함께 쓴다) */
export function craftNight(
  draft: GameState,
  data: GameData,
  regionId: string,
  recipe: RecipeDef,
  goal: number,
): Pick<WorkerSiteReport, 'made' | 'used' | 'stopped'> {
  const out: ReturnType<typeof craftNight> = { made: [], used: [], stopped: null };
  const have = (itemId: string) =>
    stockAt(draft, regionId)
      .filter((l) => l.itemId === itemId && usableLot(data, l))
      .reduce((n, l) => n + l.qty, 0);
  const byInputs = Math.min(...recipe.inputs.map((i) => Math.floor(have(i.item) / i.qty)));
  const volumeOf = (itemId: string) => data.itemById[itemId]?.volume ?? 1;
  // 재료가 빠진 자리에 제품이 들어간다. 한 묶음이 자리를 더 차지할 때만 창고가 막는다
  const grow =
    recipe.output.qty * volumeOf(recipe.output.item) -
    recipe.inputs.reduce((n, i) => n + i.qty * volumeOf(i.item), 0);
  const byRoom =
    grow > 0
      ? Math.floor(Math.max(0, storageFree(draft, data, regionId)) / grow)
      : Number.POSITIVE_INFINITY;
  const batches = Math.max(0, Math.min(goal, byInputs, byRoom));
  if (batches < goal) out.stopped = byInputs <= byRoom ? 'input' : 'storage';
  if (batches === 0) return out;
  const stock = draftStockAt(draft, regionId);
  for (const [itemId, qty] of craftInputs(recipe, batches)) {
    removeFromInventory(stock, itemId, qty, (l) => usableLot(data, l));
    out.used.push({ itemId, qty });
  }
  const made = craftOutput(recipe, batches);
  addToInventory(stock, made.itemId, made.qty);
  out.made.push(made);
  return out;
}

function craft(
  draft: GameState,
  data: GameData,
  site: WorkSite,
  crew: readonly Worker[],
  rng: Rng,
): WorkerSiteReport {
  const line = { siteId: site.id, workers: crew.length };
  const recipe = assignedRecipe(draft, data, site);
  if (!recipe) return { ...line, made: [], used: [], stopped: 'recipe' };
  const goal = roundRandom(siteOutput(data, site, crew, 0), rng);
  return { ...line, ...craftNight(draft, data, site.region, recipe, goal) };
}

/** 정산 2단계: 생산과 자원량 변화. 일꾼이 없는 곳도 자원은 회복한다 */
export const workersStep: SettleStep = {
  order: 2,
  name: '일꾼 생산',
  run(draft, { data, day, report, rng }) {
    const lines: WorkerSiteReport[] = [];
    for (const base of data.workers.sites) {
      const site = boostedSite(draft, data, base);
      const crew = crewAt(draft, site.id);
      if (site.kind === 'gather') {
        if (crew.length === 0 && draft.resources[site.id] === undefined) continue;
        const line = gather(draft, data, site, crew, day, rng('workers', site.id));
        if (crew.length > 0) lines.push(line);
      } else if (crew.length > 0) {
        lines.push(craft(draft, data, site, crew, rng('workers', site.id)));
      }
    }
    if (draft.workers.crew.length === 0) return;
    const result: WorkerDayReport = { sites: lines, wage: 0, left: 0 };
    report.workers = result;
    const units = lines.reduce((n, l) => n + l.made.reduce((m, x) => m + x.qty, 0), 0);
    if (units > 0) draft.stats['workers.made'] = (draft.stats['workers.made'] ?? 0) + units;
  },
};

/** 정산 6단계: 일당. 현금 → 예금 순으로 내고, 모자라면 늦게 온 일꾼부터 그만둔다 */
export const workersWageStep: SettleStep = {
  order: 6,
  name: '일꾼 일당',
  run(draft, { data, report }) {
    if (!report.workers) return;
    const cash = Math.max(0, draft.player.money);
    let due = totalWage(draft, data);
    while (due > cash + draft.bank.deposit) {
      const gone = draft.workers.crew.pop();
      if (!gone) break;
      due -= workerWage(data, gone);
      report.workers.left += 1;
    }
    const fromDeposit = Math.max(0, due - cash);
    draft.bank.deposit -= fromDeposit;
    draft.player.money += fromDeposit;
    spend(draft, due);
    report.workers.wage = due;
    for (const w of draft.workers.crew) w.days += 1;
    if (due > 0) draft.stats['spent.workers'] = (draft.stats['spent.workers'] ?? 0) + due;
  },
};
