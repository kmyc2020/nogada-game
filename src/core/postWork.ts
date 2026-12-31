/**
 * 일터의 펫이 밤마다 하는 일 (LOOP §6.3, M8-08f). 정산 2단계에서 일꾼과 설비 다음에 한다.
 * 물건은 보통 품질로 그 일터가 있는 지역의 창고에 들어가고, 창고가 차면 거기서 멈춘다.
 */
import type { GameData, PetPost } from '../data';
import { picksValue, tierFor, dishFor, groupOf, type Ingredient } from './cooking';
import { applyCare, findOpens, hasGreenhouse, harvestYield, witherDay } from './farm';
import { addToInventory, removeFromInventory } from './inventory';
import { addSalePressure, quoteSale } from './market';
import { noteBrew } from './mealBody';
import { hasWork, isPlainLot, orderOf, postCrew, postPower } from './posts';
import { soarOf } from './pets';
import { isUnlocked } from './progression';
import { draftStockAt, stockAt } from './region';
import type { Rng } from './rng';
import type { GameState } from './state';
import { storageCapacity, storageFree } from './storage';
import { earn, type SettleStep } from './time';
import { craftNight, productsInSeason, roundRandom } from './workers';
import { recordCraftSale } from './workshop';

export interface PostReport {
  postId: string;
  made: { itemId: string; qty: number }[];
  /** 수레가 팔아 온 돈 */
  money: number;
  stopped: 'storage' | 'recipe' | 'input' | null;
  /** 내일 특이한 적이 나오는 필드(순찰) */
  field: string | null;
}

export interface PetsDayReport {
  posts: PostReport[];
}

interface Night {
  draft: GameState;
  data: GameData;
  post: PetPost;
  /** 힘 × 일터의 양 */
  effort: number;
  /** 그중 새끼 용이 보탠 몫(M8-06e) */
  dragon: number;
  day: number;
  rng: Rng;
  out: PostReport;
}

const volumeOf = (data: GameData, itemId: string) => data.itemById[itemId]?.volume ?? 1;

/** 창고에 들어가는 만큼 넣는다. 넣은 수를 돌려준다 */
function store({ draft, data, post, out }: Night, itemId: string, qty: number, quality = 0) {
  const free = Math.floor(storageFree(draft, data, post.region) / volumeOf(data, itemId));
  const n = Math.max(0, Math.min(qty, free));
  if (n < qty) out.stopped = 'storage';
  if (n === 0) return 0;
  addToInventory(draftStockAt(draft, post.region), itemId, n, 0, quality);
  const line = out.made.find((m) => m.itemId === itemId);
  if (line) line.qty += n;
  else out.made.push({ itemId, qty: n });
  return n;
}

function gather(night: Night): void {
  const { draft, data, post, day, rng, effort, dragon } = night;
  const site = post.worksite ? data.workSiteById[post.worksite] : undefined;
  const products =
    post.products ?? (site ? productsInSeason(data, site, day, hasGreenhouse(draft, data)) : []);
  if (products.length === 0) return;
  const pick = () => products[rng.weightedIndex(products.map((p) => p.weight))]!.item;
  for (let n = roundRandom(effort - dragon, rng); n > 0; n--)
    if (store(night, pick(), 1) === 0) break;
  if (dragon <= 0) return;
  // 용은 일터에서 뺄 수 없으니, 이튿날 일할 자리로 창고 절반은 비워 둔다
  const keep = storageCapacity(draft, data, post.region) / 2;
  for (let n = roundRandom(dragon, rng); n > 0; n--) {
    const item = pick();
    if (storageFree(draft, data, post.region) - volumeOf(data, item) < keep) break;
    store(night, item, 1);
  }
}

/** 정해 준 음식이 되는 가장 값싼 재료들. 모자라면 null */
export function cheapPicks(
  state: GameState,
  data: GameData,
  regionId: string,
  dishId: string,
): Ingredient[] | null {
  const { slots } = data.cooking;
  // 종류마다 값싼 것부터 slots개면 모든 짝을 볼 수 있다. 귀한 재료는 직접 쓸 때를 위해 남겨 둔다
  const lots = stockAt(state, regionId)
    .filter((l) => isPlainLot(data, l) && groupOf(data, l.itemId))
    .map((l) => ({ ...l, value: picksValue(data, [l]) }))
    .sort((a, b) => a.value - b.value);
  const units = data.cooking.groups.flatMap((g) =>
    lots
      .filter((l) => groupOf(data, l.itemId) === g)
      .flatMap((l) => Array.from({ length: Math.min(slots, l.qty) }, () => l))
      .slice(0, slots),
  );
  let best: { picks: typeof units; value: number } | null = null;
  const pick = (from: number, picks: typeof units, value: number) => {
    if (best && value >= best.value) return;
    if (picks.length < slots) {
      for (let i = from; i < units.length; i++)
        pick(i + 1, [...picks, units[i]!], value + units[i]!.value);
      return;
    }
    const made = dishFor(
      data,
      picks.map((p) => p.itemId),
    );
    if (made.item === dishId) best = { picks, value };
  };
  pick(0, [], 0);
  const found = best as { picks: typeof units } | null;
  return found && found.picks.map(({ itemId, age, quality }) => ({ itemId, age, quality }));
}

function cook(night: Night, dishId: string): void {
  const { draft, data, post, effort, rng, out } = night;
  for (let n = roundRandom(effort, rng); n > 0; n--) {
    const picks = cheapPicks(draft, data, post.region, dishId);
    if (!picks) {
      out.stopped = 'input';
      return;
    }
    const freed = picks.reduce((v, p) => v + volumeOf(data, p.itemId), 0);
    if (storageFree(draft, data, post.region) + freed < volumeOf(data, dishId)) {
      out.stopped = 'storage';
      return;
    }
    const tier = tierFor(data, picksValue(data, picks), data.cooking.fire.auto);
    const stock = draftStockAt(draft, post.region);
    for (const p of picks)
      removeFromInventory(stock, p.itemId, 1, (l) => l.age === p.age && l.quality === p.quality);
    noteBrew(
      draft,
      data,
      dishId,
      picks.map((p) => p.itemId),
    );
    store(night, dishId, 1, tier);
  }
}

/** 밭: 오늘 몫의 돌봄을 채우고, 오늘 밤 시들 것을 미리 거둔다(제때 거두는 재미는 남겨 둔다) */
function tend(night: Night): void {
  const { draft, data, day, effort } = night;
  applyCare(draft, data, day, effort);
  const kept = new Set<number>();
  for (const p of draft.farm.plantings.filter((x) => witherDay(data, x) <= day)) {
    // 귀한 것부터 넣는다. 제 손으로 거둔 것이 아니라 거둔 기록(harvested)에는 넣지 않는다
    if (findOpens(data, p)) store(night, p.find!, 1);
    const { itemId, qty, quality } = harvestYield(draft, data, p);
    if (store(night, itemId, qty, quality) > 0) kept.add(p.id);
  }
  draft.farm.plantings = draft.farm.plantings.filter((p) => !kept.has(p.id));
}

/** 수레: 정해 준 물건을 값을 가장 잘 쳐 주는 다른 마을에 판다 */
function haul(night: Night, itemId: string): void {
  const { draft, data, post, effort, rng, out } = night;
  const room = roundRandom(effort / volumeOf(data, itemId), rng);
  const stock = draftStockAt(draft, post.region);
  // 오래된 것부터 싣는다
  const lots = stock
    .filter((l) => l.itemId === itemId && isPlainLot(data, l))
    .map((l) => ({ ...l }))
    .sort((a, b) => b.age - a.age || a.quality - b.quality);
  if (lots.length === 0) {
    out.stopped = 'input';
    return;
  }
  const towns = data.regions.filter(
    (r) => !r.deprecated && r.id !== post.region && isUnlocked(draft, data, r.unlock),
  );
  let left = room;
  for (const lot of lots) {
    const qty = Math.min(left, lot.qty);
    if (qty <= 0) break;
    const price = (id: string) => quoteSale(draft, data, itemId, lot.age, qty, id, lot.quality).net;
    const [town] = [...towns].sort((a, b) => price(b.id) - price(a.id));
    if (!town) return;
    out.money += price(town.id);
    removeFromInventory(stock, itemId, qty, (l) => l.age === lot.age && l.quality === lot.quality);
    addSalePressure(draft, data, town.id, itemId, qty);
    recordCraftSale(draft, data, itemId, qty);
    left -= qty;
  }
  if (out.money > 0) {
    earn(draft, out.money);
    draft.stats['income.pets'] = (draft.stats['income.pets'] ?? 0) + out.money;
  }
}

/** 순찰: 가 본 숲의 귀한 재료를 주워 오고, 내일 특이한 적이 나올 자리를 알아 온다 */
function patrol(night: Night): void {
  const { draft, data, effort, day, rng, out } = night;
  const known = data.fields.fields.filter((f) => draft.fields.days[f.id]);
  if (known.length === 0) return;
  const pick = <T>(list: readonly T[]) => list[rng.int(0, list.length - 1)]!;
  for (let n = roundRandom(effort, rng); n > 0; n--)
    store(night, data.trailById[pick(known).site]!.rare, 1);
  const lairs = known.filter((f) =>
    data.trailById[f.site]!.rooms.some((r) => r.kind === 'fight' && r.odd && r.odd in f.foes.rooms),
  );
  if (lairs.length === 0 || !rng.chance(Math.min(1, effort))) return;
  out.field = pick(lairs).id;
  draft.pets.tip = { day: day + 1, field: out.field };
}

function work(night: Night): void {
  const { draft, data, post, effort, rng, out } = night;
  switch (post.kind) {
    case 'gather':
      return gather(night);
    case 'farm':
      return tend(night);
    case 'patrol':
      return patrol(night);
    case 'shop':
      return; // 가게 손님 수(core/shop)에서 셈한다
  }
  const order = orderOf(draft, data, post);
  if (!order) out.stopped = 'recipe';
  else if (post.kind === 'cart') haul(night, order);
  else if (post.kind === 'kitchen') cook(night, order);
  else {
    const goal = roundRandom(effort, rng);
    const recipe = data.recipeById[order]!;
    const { made, stopped } = craftNight(draft, data, post.region, recipe, goal);
    out.made = made;
    out.stopped = stopped;
  }
}

/** 정산 2.7단계: 일터의 펫 */
export const postStep: SettleStep = {
  order: 2.7,
  name: '펫 일터',
  run(draft, { data, day, report, rng }) {
    draft.pets.tip = null;
    const posts: PostReport[] = [];
    for (const post of data.pets.posts) {
      const effort = postPower(draft, data, post) * post.output;
      if (effort <= 0) continue;
      const alone = postCrew(draft, data, post.id).length === 0;
      // 펫을 두지도, 할 일을 정하지도 않은 곳은 용도 그냥 지나친다
      if (alone && !hasWork(draft, data, post)) continue;
      const dragon = alone ? effort : (soarOf(draft, data)?.soar.work ?? 0) * post.output;
      const out: PostReport = { postId: post.id, made: [], money: 0, stopped: null, field: null };
      if (hasWork(draft, data, post) || post.kind === 'craft' || post.kind === 'kitchen')
        work({ draft, data, post, effort, dragon, day, rng: rng('posts', post.id), out });
      else if (post.kind === 'cart') out.stopped = 'recipe';
      posts.push(out);
    }
    if (posts.length === 0) return;
    report.pets = { posts };
    const units = posts.reduce((n, p) => n + p.made.reduce((m, x) => m + x.qty, 0), 0);
    if (units > 0) draft.stats['pets.made'] = (draft.stats['pets.made'] ?? 0) + units;
  },
};
