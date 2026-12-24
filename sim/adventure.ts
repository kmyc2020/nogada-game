/**
 * 경제 시뮬의 탐험(M5-08): 번 돈의 일부를 장비·강화·준비물·동료에 쓰고, 하루 끝에 산길을 다녀온다.
 * 탐험형 봇은 늘 하고, 다른 투자 봇은 다음 등급이 우두머리를 요구할 때만 한다. 싸움은 실시간 규칙 그대로 봇이 싸운다.
 */
import type { Action } from '../src/core/actions';
import type { GameEvent } from '../src/core/events';
import { repairCost, shakyGear } from '../src/core/repair';
import { bossTired, trailRecord } from '../src/core/explore';
import {
  gearPlus,
  hasIngredients,
  madeItems,
  makeBlock,
  maxPlus,
  upgradeCost,
  type Ingredient,
  canEngrave,
  engraveCost,
  traitOf,
} from '../src/core/gear';
import { isBuyable, quoteBuy } from '../src/core/market';
import { currentFavor, isFavorHeard } from '../src/core/neighbors';
import { doorOpensOn } from '../src/core/field';
import {
  bestTeam,
  companions,
  feedLimit,
  hasPet,
  nextYard,
  petFoods,
  petLevel,
  petSlots,
  petsOf,
  petOf,
  type Pet,
} from '../src/core/pets';
import { lastLevel, promoteBlock, promoteItems, promotesTo } from '../src/core/petUp';
import { essenceOf, fuseBlock, raiseBlock } from '../src/core/essence';
import { postAt } from '../src/core/posts';
import { isUnlocked, nextGrade } from '../src/core/progression';
import { hoursLeft, itemCount } from '../src/core/selectors';
import type { GameState } from '../src/core/state';
import { STAT } from '../src/core/statIds';
import { canStore, storageFree } from '../src/core/storage';
import type { CargoLot } from '../src/core/region';
import type { Condition, ExploreSite, GameData, ToolDef } from '../src/data';
import { DUEL_SKILLS } from './duelBot';
import { doorTripMinutes, playOuting } from './fieldBot';

export interface AdventureRecord {
  /** 장비·강화·준비물·동료에 쓴 돈 */
  spent: number;
  trips: number;
  /** 얻은 전리품의 기준가 합과 들인 게임 시간 */
  lootValue: number;
  hours: number;
  /** 탐험지 → 처음 이기기까지 우두머리에게 도전한 횟수, 처음 이긴 날 */
  tries: Record<string, number>;
  wonDay: Record<string, number>;
  /** 처음 이긴 때의 장비 단계 */
  wonTier: Record<string, number>;
}

export const newAdventureRecord = (): AdventureRecord => ({
  spent: 0,
  trips: 0,
  lootValue: 0,
  hours: 0,
  tries: {},
  wonDay: {},
  wonTier: {},
});

/** 조건에 들어 있는 우두머리 탐험지 */
export function bossesIn(c: Condition | undefined): string[] {
  if (!c) return [];
  if ('boss' in c) return [c.boss];
  if ('all' in c) return c.all.flatMap(bossesIn);
  return [];
}

/** 번 돈 가운데 탐험 주머니로 옮기는 몫 */
const SHARE = 0.4;
/** 하루 벌이 가운데 동료 먹이로 쓰는 몫 */
const FEED_SHARE = 0.08;
/** 우두머리에게 지면 장비를 고치기 전에는 이만큼 쉰다(일) */
const REST_DAYS = 2;
/** 흔한 전리품은 이만큼만 남기고 판다 */
const KEEP_LOOT = 40;

export interface AdventureHost {
  data: GameData;
  get: () => GameState;
  act: (action: Action) => GameEvent[];
  rec: AdventureRecord;
  profileId: string;
  seed: string;
  always: boolean;
  /** 마을 사업에 필요한 전리품이 있으면 그것이 나는 곳에 다닌다 */
  loot?: () => readonly string[];
  /** 살 수 없는 장비 재료(강철 따위)를 공방에서 만든다 */
  obtain?: (itemId: string, qty: number) => void;
  /** 노가다마다 이제까지 번 값. 가장 많이 버는 일을 돕는 펫을 데리고 다닌다(M8-08e) */
  worked?: () => Record<string, number>;
  /** 이 봇이 탐험을 하는가 */
  enabled: boolean;
  /** 판의 실제 시간을 더한다 */
  addSeconds: (sec: number) => void;
  onRewards: (items: readonly { itemId: string; qty: number }[]) => void;
}

/** 필드에서 이만큼(분) 보내면 돌아온다 */
const OUTING_MIN = 180;

const STYLES = ['sword', 'spear', 'club'] as const;

export function createAdventurer(host: AdventureHost) {
  const { data, get, act, rec } = host;
  const job = data.jobs.explore;
  const skill = DUEL_SKILLS[host.profileId as 'novice' | 'normal' | 'expert'] ?? DUEL_SKILLS.normal;
  const style = STYLES[[...host.seed].reduce((n, c) => n + c.charCodeAt(0), 0) % 3]!;
  let purse = 0;
  let lastTripDay = -99;
  /** 탐험지 → 진 날과 그때 장비 값(더 좋아지면 바로 다시 간다) */
  const lost = new Map<string, { day: number; power: number; times: number }>();

  /** 다음 등급이 요구하는데 아직 못 이긴 우두머리 */
  const needed = () =>
    bossesIn(nextGrade(get(), data)?.requires).filter((id) => trailRecord(get(), id).wins === 0);
  const active = () =>
    host.enabled && (host.always || needed().length > 0 || (host.loot?.() ?? []).length > 0);

  const money = () => get().player.money + get().bank.deposit;
  /** 쓴 돈을 주머니에서 뺀다 */
  const paying = <T>(run: () => T): T => {
    const before = money();
    const out = run();
    const paid = before - money();
    purse -= paid;
    rec.spent += paid;
    return out;
  };
  const withdrawFor = (cost: number) => {
    const short = cost - get().player.money;
    if (short > 0 && get().bank.deposit >= short) act({ type: 'bank/withdraw', amount: short });
    return get().player.money >= cost;
  };

  /** 모자란 재료를 사서 채운다. 살 수 없는 것이 모자라면 false */
  const gather = (items: readonly Ingredient[], buy: boolean): boolean => {
    // 전리품이 다 있는데 강철 같은 세간만 모자라면 먼저 만든다
    const has = (i: Ingredient) => itemCount(get(), i.itemId) >= i.qty;
    if (items.every((i) => has(i) || data.itemById[i.itemId]!.category !== 'loot'))
      for (const i of items)
        if (!has(i) && data.itemById[i.itemId]!.category === 'ware') host.obtain?.(i.itemId, i.qty);
    let cost = 0;
    const list: { item: string; qty: number; shop: boolean }[] = [];
    for (const i of items) {
      const short = i.qty - itemCount(get(), i.itemId);
      if (short <= 0) continue;
      const supply = data.supplyByItem[i.itemId];
      const shop = !!supply && isUnlocked(get(), data, supply.unlock);
      if (!shop && !isBuyable(get(), data, i.itemId)) return false;
      cost += shop ? supply.price * short : quoteBuy(get(), data, i.itemId, short).cost;
      list.push({ item: i.itemId, qty: short, shop });
    }
    if (cost > purse || !withdrawFor(cost)) return false;
    if (!buy) return true;
    for (const { item, qty, shop } of list) {
      if (!canStore(get(), data, item, qty)) return false;
      act(
        shop
          ? { type: 'supply/buy', itemId: item, qty }
          : { type: 'market/buy', itemId: item, qty },
      );
    }
    return hasIngredients(get(), items);
  };

  const worn = (slot: string): ToolDef | undefined =>
    data.toolById[get().tools.equipped[slot] ?? ''];
  const power = () =>
    ['slot.weapon', 'slot.armor'].reduce((n, slot) => {
      const t = worn(slot);
      return n + (t ? t.tier * 6 + gearPlus(get(), t.id) : 0);
    }, 0);
  const nextTool = (slot: string): ToolDef | undefined => {
    const tier = (worn(slot)?.tier ?? 0) + 1;
    return data.tools.find(
      (t) =>
        t.slot === slot && t.tier === tier && (slot === 'slot.armor' || t.id.includes(`.${style}`)),
    );
  };

  /** 버릇 새기기를 가르쳐 줄 이웃과, 들은 부탁에 드는 물건(M8-01). 사람처럼 일부러 모은다 */
  const teacher = data.neighbors.people.find((n) =>
    n.reward.effects.some((e) => e.stat === STAT.gearEngrave),
  );
  const favorItems = (): Ingredient[] => {
    if (!teacher || !isFavorHeard(get(), teacher)) return [];
    const favor = currentFavor(get(), teacher);
    return (favor?.needs ?? []).map((n) => ({ itemId: n.items[0]!, qty: n.qty }));
  };
  const helpTeacher = () => {
    const items = favorItems();
    if (!teacher || items.length === 0 || get().player.regionId !== teacher.region) return;
    if (gather(items, false) && gather(items, true)) act({ type: 'neighbor/help', id: teacher.id });
  };

  /** 다음 단계 장비와 다음 강화에 모자란 전리품(그것이 나는 곳에 가야 한다) */
  const missing = (): string[] => {
    const out: string[] = [];
    for (const slot of ['slot.weapon', 'slot.armor']) {
      const now = worn(slot);
      const tool = nextTool(slot);
      const lists: readonly Ingredient[][] = [
        tool && isUnlocked(get(), data, tool.unlock) ? [...madeItems(tool)] : [],
        now ? [...(upgradeCost(get(), data, now, gearPlus(get(), now.id))?.items ?? [])] : [],
      ];
      for (const { itemId, qty } of lists.flat())
        if (data.itemById[itemId]!.category === 'loot' && itemCount(get(), itemId) < qty)
          out.push(itemId);
    }
    for (const { itemId, qty } of favorItems())
      if (data.itemById[itemId]!.category === 'loot' && itemCount(get(), itemId) < qty)
        out.push(itemId);
    return out;
  };
  // 가끔 나오는 특이한 적의 것은 노리고 갈 수 없다
  const yields = (s: ExploreSite, id: string) => {
    const usual = s.rooms.filter((r) => r.kind !== 'fight' || !r.odd);
    return s.rare === id || JSON.stringify([usual, s.boss]).includes(`"${id}"`);
  };

  /** 대장간에서: 다음 단계 장비를 사고, 아니면 강화한다 */
  const smith = () => {
    if (!active()) return;
    paying(() => {
      repair();
      helpTeacher();
      for (let n = 0; n < 20; n++) {
        const slots = ['slot.weapon', 'slot.armor'].sort(
          (a, b) => (worn(a)?.tier ?? 0) - (worn(b)?.tier ?? 0),
        );
        let did = false;
        for (const slot of slots) {
          const tool = nextTool(slot);
          // 첫 무기는 주머니가 모자라도 산다
          if (tool && isUnlocked(get(), data, tool.unlock)) {
            const first = !worn(slot) && slot === 'slot.weapon';
            const home = data.gear.smiths.some(
              (s) => s.region === get().player.regionId && s.maxTier >= tool.tier,
            );
            if (home && (purse >= tool.price || (first && money() > tool.price * 1.5))) {
              if (!withdrawFor(tool.price)) continue;
              if (!gather(madeItems(tool), true)) continue;
              if (!withdrawFor(tool.price) || makeBlock(get(), data, tool) !== null) continue;
              const done = act({ type: 'tool/buy', toolId: tool.id, equip: true });
              if (!done.some((e) => e.type === 'action/rejected')) {
                did = true;
                break;
              }
            }
          }
          const now = worn(slot);
          if (!now) continue;
          const plus = gearPlus(get(), now.id);
          const cost = plus < maxPlus(data) ? upgradeCost(get(), data, now, plus) : null;
          // 다음 단계를 살 수 있는 등급이면 강화에는 주머니의 일부만 쓴다
          const better = tool && isUnlocked(get(), data, tool.unlock);
          if (!cost || cost.money > purse * (better ? 0.35 : 1)) continue;
          if (!gather(cost.items, false) || !gather(cost.items, true)) continue;
          if (!withdrawFor(cost.money)) continue;
          if (
            act({ type: 'gear/upgrade', toolId: now.id }).some((e) => e.type === 'gear/upgraded')
          ) {
            did = true;
            break;
          }
        }
        if (!did) {
          engrave();
          return;
        }
      }
    });
  };

  /** 위태롭거나 망가진 장비를 고친다. 재료를 못 구하면 다음에 */
  const repair = () => {
    for (const { id } of shakyGear(get(), data)) {
      const cost = repairCost(get(), data, data.toolById[id]!)!;
      if (money() < cost.money || !gather(cost.items, false) || !gather(cost.items, true)) continue;
      if (withdrawFor(cost.money)) act({ type: 'gear/repair', toolId: id });
    }
  };

  /** 이웃 모루에게 배웠으면 무기에 버릇을 새긴다(M8-01): 모아치기를 쓰는 솜씨면 묵직한 날, 아니면 돌팔매 끈 */
  const engrave = () => {
    const weapon = worn(data.gear.engrave.slot);
    const traitId = skill.heavy ? 'trait.heavy' : 'trait.sling';
    if (!weapon || !canEngrave(get(), data) || traitOf(get(), data, weapon.id)?.id === traitId)
      return;
    const cost = engraveCost(get(), data, weapon, traitId);
    if (cost.money > purse || !gather(cost.items, false) || !gather(cost.items, true)) return;
    if (withdrawFor(cost.money)) act({ type: 'gear/engrave', toolId: weapon.id, traitId });
  };

  /** 동료: 동료 집을 짓고, 남는 먹이를 먹이고, 가장 자란 동료를 데리고 다닌다 */
  const tendPets = () => {
    if (!active() || !host.always) return;
    paying(() => {
      const yard = nextYard(get(), data);
      if (yard && get().pets.owned.length > 0 && purse >= yard.price * 1.5)
        if (withdrawFor(yard.price)) act({ type: 'pet/build' });
    });
    const worked = host.worked?.() ?? {};
    const fits = (p: Pet) =>
      p.def.rarity ? 1 + p.def.help.jobs.reduce((n, id) => n + (worked[id] ?? 0), 0) : 0;
    const mine = petsOf(get(), data).sort(
      (a, b) => fits(b) - fits(a) || petLevel(data, b) - petLevel(data, a),
    );
    // 가장 도움이 되는 둘을 데리고, 더 나은 쪽을 앞에 세운다
    const pair = mine.slice(0, data.pets.company).map((p) => p.own.no);
    if (get().pets.with.slice(0, 2).join() !== pair.join())
      for (const pet of [...pair].reverse()) act({ type: 'pet/take', pet });
    // 남은 자리는 알아서 채운다(M8-10e). 돈이 넉넉하면 동무 물약도 마신다
    const { tonic } = data.pets.extra;
    const bottle = data.supplies.find((x) => x.item === tonic.item)!;
    if (
      mine.length > petSlots(get(), data) &&
      purse >= bottle.price * 40 &&
      (get().pets.extra.tonic?.until ?? 0) < get().clock.day &&
      isUnlocked(get(), data, bottle.unlock) &&
      withdrawFor(bottle.price)
    ) {
      act({ type: 'supply/buy', itemId: tonic.item, qty: 1 });
      act({ type: 'pet/tonic' });
    }
    // 자리가 남으면 일터의 펫도 불러 다시 고른다
    if (get().pets.with.length < petSlots(get(), data))
      for (const p of mine)
        if (postAt(get(), p.own.no)) act({ type: 'pet/post', pet: p.own.no, post: null });
    if (bestTeam(get(), data).join() !== get().pets.with.join()) act({ type: 'pet/team' });
    // 남은 펫은 일터로 보낸다(M8-08f). 만들 것은 일꾼에게 시키던 그대로다
    for (const post of data.pets.posts) {
      const order = post.worksite && get().workers.recipes[post.worksite];
      if (post.kind === 'craft' && order && get().pets.orders[post.id] !== order)
        act({ type: 'pet/order', post: post.id, order });
    }
    if (mine.length > get().pets.with.length) act({ type: 'pet/arrange' });
    // 같은 종류로 남는 펫은 정수로 바꿔 데리고 다니는 펫의 상한을 올린다(M8-08f)
    const kept = new Set<string>(pair.map((no) => petOf(get(), data, no)!.def.id));
    const spare = mine
      .filter((p) => !get().pets.with.includes(p.own.no) && postAt(get(), p.own.no) === null)
      .filter((p) => kept.has(p.def.id) || !kept.add(p.def.id))
      .map((p) => p.own.no);
    for (const pet of spare) act({ type: 'pet/lock', pet, on: false });
    if (spare.length > 0)
      act({ type: 'pet/send', pets: spare, to: 'essence', heir: pair[0] ?? null });
    for (const pet of pair)
      while (raiseBlock(get(), data, pet) === null) act({ type: 'pet/raise', pet });
    // 끝까지 자란 펫은 가진 재료로 승급시킨다(M8-10b)
    for (const pet of pair) {
      const to = promotesTo(data, petOf(get(), data, pet)!);
      const item = to && promoteItems(get(), data, to)[0];
      const ranks = ['common', 'rare', 'epic', 'legend', 'mythic'] as const;
      const below = item && ranks[ranks.indexOf(to) - 1];
      // 정수가 모자라면 아랫등급 셋을 합친다
      while (
        below &&
        essenceOf(get(), to) < data.pets.promote.essence &&
        fuseBlock(get(), data, below) === null
      )
        act({ type: 'pet/fuse', grade: below });
      if (item && promoteBlock(get(), data, pet, item.itemId) === null)
        act({ type: 'pet/promote', pet, itemId: item.itemId });
    }
    // 많이 버는 날에는 더 먹인다(M8-02c). 다 자란 동료라야 별식을 먹는다
    let budget = Math.max(250, (get().lastReport?.earned ?? 0) * FEED_SHARE);
    for (const pet of mine.filter((p) => !spare.includes(p.own.no)))
      for (const food of petFoods(get(), data, pet.def)) {
        const qty = Math.min(
          feedLimit(get(), data, petOf(get(), data, pet.own.no)!, food.itemId),
          Math.floor(budget / food.value),
        );
        if (qty <= 0) continue;
        act({ type: 'pet/feed', pet: pet.own.no, itemId: food.itemId, qty });
        budget -= qty * food.value;
        rec.spent += qty * food.value;
      }
  };

  const openSites = (region: string): ExploreSite[] =>
    job.sites.filter((s) => s.region === region && isUnlocked(get(), data, s.unlock));
  /** 오늘 갈 곳: 못 이긴 우두머리가 먼저, 다 이겼으면 재료를 주우러 하루 걸러 */
  const target = (region: string): ExploreSite | null => {
    if (!active() || !worn('slot.weapon')) return null;
    const day = get().clock.day;
    const sites = openSites(region);
    const need = needed();
    const fresh = sites.filter((s) => trailRecord(get(), s.id).wins === 0);
    for (const s of fresh) {
      if (!host.always && !need.includes(s.id)) continue;
      const l = lost.get(s.id);
      // 우두머리가 더 지칠 수 있으면 곧 다시 간다. 다 지쳤는데도 세 번 졌으면 더 벼린 뒤에(또는 열흘 뒤에)
      const spent = bossTired(get(), data, s.id) >= job.params.tireMax;
      const rest = spent && (l?.times ?? 0) >= 3 ? 10 : REST_DAYS;
      if (!l || day - l.day > rest || power() > l.power) return s;
    }
    // 졌으면 모자란 장비 재료가 나는 곳부터 다닌다
    if (need.some((id) => lost.has(id)) && purse >= 100) {
      const short = missing();
      const site = sites.find((s) => short.some((id) => yields(s, id)));
      if (site) return site;
    }
    const want = host.loot?.() ?? [];
    if (want.length > 0 && purse >= 300) {
      const site = sites.find(
        (s) => trailRecord(get(), s.id).wins > 0 && want.some((id) => yields(s, id)),
      );
      if (site) return site;
    }
    if (day - lastTripDay < 2 || sites.length === 0 || purse < 300) return null;
    // 다른 봇은 강화 재료가 나는 뒷산만 가끔 다닌다
    const stuck = need.some((id) => (lost.get(id)?.times ?? 0) >= 2);
    return sites[host.always || stuck ? day % sites.length : 0]!;
  };

  interface Gone {
    outcome: 'won' | 'lost' | 'home';
    /** 우두머리와 싸웠는지 */
    fought: boolean;
    items: readonly { itemId: string; qty: number }[];
    hours: number;
    seconds: number;
  }
  const packed = (food: string) =>
    Array.from({ length: Math.min(job.params.packFood, itemCount(get(), food)) }, () => food);

  /**
   * 우두머리를 이긴 산길에서는 아직 없는 펫을 주는 정예의 문을 두드린다(M8-08e).
   * 펫을 얻고도 정예만 계속 잡으면 전리품이 노가다 한 시간의 0.7배쯤이다(BALANCE에 적음)
   */
  const eliteAt = (site: ExploreSite): string | undefined => {
    if (!host.always) return undefined;
    const open = data.fieldsBySite[site.id]!.flatMap((f) => f.doors).filter(
      (d) =>
        d.guard?.rank === 'elite' &&
        doorOpensOn(get(), data, d) === null &&
        data.pets.pets.some((p) => p.from?.foes.includes(d.guard!.foe) && !hasPet(get(), p.id)),
    );
    return open[get().clock.day % Math.max(1, open.length)]?.id;
  };

  /** 못 이긴 우두머리가 있으면 문까지 가고, 아니면 둘러보며 줍고 싸운다 */
  const outing = (site: ExploreSite, food: string, bombs: number, wins: number): Gone | null => {
    const log = playOuting({
      data,
      get,
      act,
      siteId: site.id,
      skill,
      foods: packed(food),
      bombs: Math.min(bombs, itemCount(get(), job.params.bombItem)),
      boss: true,
      ...(wins > 0 && { door: eliteAt(site) }),
      straight: wins === 0 && !lost.has(site.id),
      seek: wins > 0 && host.loot?.().includes(site.rare),
      feed: host.always,
      budget: OUTING_MIN,
    });
    return (
      log && {
        outcome: log.outcome,
        fought: log.fought,
        items: log.items,
        hours: log.minutes / 60,
        seconds: log.ms / 1000,
      }
    );
  };

  const trip = (site: ExploreSite): boolean => {
    const record = trailRecord(get(), site.id);
    const food = purse > 1500 ? 'supply.herbtea' : 'supply.riceball';
    const bombs = record.wins === 0 && purse > 3000 ? job.params.packBombs : 0;
    paying(() => {
      const want: [string, number][] = [
        [food, job.params.packFood],
        [job.params.bombItem, bombs],
      ];
      for (const [itemId, qty] of want) {
        const short = qty - itemCount(get(), itemId);
        const price = (data.supplyByItem[itemId]?.price ?? 0) * short;
        // 짐을 사고도 창고에 한 칸은 남아야 길을 나설 수 있다
        if (short > 0 && canStore(get(), data, itemId, short + 1) && withdrawFor(price))
          act({ type: 'supply/buy', itemId, qty: short });
      }
    });
    if (storageFree(get(), data) <= 0) return false;
    const day = get().clock.day;
    const gone = outing(site, food, bombs, record.wins);
    if (!gone) return false;
    const { outcome, fought } = gone;
    lastTripDay = day;
    rec.trips += 1;
    rec.hours += gone.hours;
    // 초전설 재료는 하늘의 날에만 나와 탐험을 더 한다고 늘지 않는다. 시간당 값에서는 뺀다(BALANCE §5)
    rec.lootValue += gone.items.reduce((n, i) => {
      const item = data.itemById[i.itemId];
      return item && item.rarity !== 'mythic' ? n + i.qty * item.basePrice : n;
    }, 0);
    host.onRewards(gone.items);
    host.addSeconds(gone.seconds);
    if (record.wins === 0 && fought) rec.tries[site.id] = (rec.tries[site.id] ?? 0) + 1;
    if (outcome === 'lost') {
      const before = lost.get(site.id);
      const now = power();
      lost.set(site.id, {
        day,
        power: now,
        times: before && before.power >= now ? before.times + 1 : 1,
      });
    }
    if (outcome === 'won' && record.wins === 0) {
      rec.wonDay[site.id] = day;
      rec.wonTier[site.id] = worn('slot.weapon')?.tier ?? 0;
    }
    return true;
  };

  return {
    active,
    needed,
    smith,
    tendPets,
    save: (income: number) => {
      if (active()) purse += Math.max(0, income) * SHARE;
    },
    /** 이 지역에서 지금 탐험을 떠난다(남은 시간이 back시간 넘게 남을 때만) */
    explore: (back = 0): boolean => {
      const left = hoursLeft(get(), data) - back;
      const site = left >= job.round.hours && target(get().player.regionId);
      if (!site) return false;
      // 처음 만나는 우두머리는 문까지 다녀올 시간이 남은 날에 간다
      const fresh = trailRecord(get(), site.id).wins === 0;
      if (fresh && left * 60 < doorTripMinutes(data, site.id)) return false;
      return trip(site);
    },
    /** 다른 지역에 갈 까닭: 그곳 우두머리나, 그곳에서만 벼리는 장비 */
    wantsAway: (region: string): boolean => {
      if (!active()) return false;
      if (target(region)) return true;
      const tool = nextTool('slot.weapon');
      const armor = nextTool('slot.armor');
      const here = data.gear.smiths.find((s) => s.region === get().player.regionId)?.maxTier ?? 0;
      const smithTier = data.gear.smiths.find((s) => s.region === region)?.maxTier ?? 0;
      return [tool, armor].some(
        (t) =>
          t &&
          t.tier > here &&
          t.tier <= smithTier &&
          isUnlocked(get(), data, t.unlock) &&
          purse >= t.price * 1.15,
      );
    },
    /** 다른 지역으로 갈 때 함께 싣는 장비 재료 */
    lootCargo: (limit: number): CargoLot[] => {
      if (!active()) return [];
      const out: CargoLot[] = [];
      let room = limit;
      const load = (l: (typeof lots)[number], most: number) => {
        const volume = data.itemById[l.itemId]!.volume ?? 1;
        const qty = Math.min(l.qty, most, Math.floor(room / volume));
        if (qty <= 0) return 0;
        out.push({ itemId: l.itemId, qty, age: l.age, quality: l.quality });
        room -= qty * volume;
        return qty;
      };
      const lots = get().inventory.filter((l) => data.itemById[l.itemId]!.category === 'loot');
      // 다음 장비에 드는 만큼부터 싣고, 남는 자리에 다른 것을 싣는다(흔한 것이 자리를 다 차지하지 않게)
      const need = new Map<string, number>();
      for (const slot of ['slot.weapon', 'slot.armor']) {
        const tool = nextTool(slot);
        for (const { itemId, qty } of tool ? madeItems(tool) : [])
          need.set(itemId, (need.get(itemId) ?? 0) + qty);
      }
      for (const l of lots) {
        const want = need.get(l.itemId) ?? 0;
        if (want > 0) need.set(l.itemId, want - load(l, want));
      }
      const loaded = new Set(out.map((l) => l.itemId));
      for (const l of lots) if (!loaded.has(l.itemId)) load(l, Infinity);
      return out;
    },
    /** 팔지 않고 남길 전리품·준비물 수 */
    keeps: (itemId: string): number => {
      if (!active()) return 0;
      const item = data.itemById[itemId]!;
      if (item.category === 'supply') return Infinity;
      if (item.category === 'loot') return KEEP_LOOT;
      // 끝까지 자란 펫이 있으면 승급에 쓸 재료를 남긴다(M8-10b)
      const promoting =
        host.always &&
        companions(get(), data).some(
          (p) => petLevel(data, p) >= lastLevel(data, p) && item.rarity === promotesTo(data, p),
        );
      return Math.max(promoting ? 1 : 0, favorItems().find((i) => i.itemId === itemId)?.qty ?? 0);
    },
  };
}
