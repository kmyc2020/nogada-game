/** M8-07d: 분야 명성, 이름 보고 온 의뢰, 귀한 손님, 비법 행위 1단 */
import { describe, expect, it } from 'vitest';
import { getGameData, type GameData } from '../data';
import type { GameEvent } from './events';
import { fameOf, fameTier, fameTierFor, fameTitle, gainFame } from './fame';
import { harvestYield, seedBlock } from './farm';
import { carryPay, makeCarryPlan } from './jobs/carry';
import { makeExplorePlan } from './jobs/explore';
import {
  biteFor,
  castAt,
  checkFishingResult,
  fishingPlanFor,
  makeFishingPlan,
} from './jobs/fishing';
import { applyHaggleMove, isGouge, makeHagglePlan, startHaggle } from './jobs/haggle';
import { listenHit, makeMiningPlan, replayMining, rowSound } from './jobs/mining';
import { makeWorkshopPlan, replayWorkshop, workshopGoods } from './jobs/workshop';
import { questBoard } from './quests';
import { reduce } from './reducer';
import { createInitialState, type GameState, type Planting } from './state';

const data = getGameData();
const { fame } = data;
const [FIRST] = fame.tiers;
const fresh = (seed = 'fame', known: string[] = []): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g4';
  s.player.money = 100_000;
  s.stats['money.earned'] = 100_000;
  for (const id of known) s.fame.points[id] = FIRST!.min;
  return s;
};
const give = (s: GameState, itemId: string, qty: number, quality = 0) =>
  s.inventory.push({ itemId, qty, age: 0, quality });
const found = (jobId: string, itemId: string, grade: 'rare' | 'epic'): GameEvent => ({
  type: 'job/completed',
  jobId,
  zoneId: 'x',
  items: [],
  hours: 1,
  finds: [{ itemId, grade }],
});

describe('명성이 오르는 길', () => {
  it('처음 얻은 귀한 것은 크게, 또 얻은 것은 하루 한도까지만 오른다', () => {
    const s = fresh();
    const gold = found('job.fishing', 'fish.gold_rockfish', 'rare');
    expect(gainFame(s, data, [gold], null)).toEqual([
      { field: 'fame.fisher', points: fame.points.first.rare },
    ]);
    for (let i = 0; i < 20; i++) gainFame(s, data, [gold], null);
    expect(fameOf(s, 'fame.fisher')).toBe(fame.points.first.rare + fame.repeatPerDay);
    const before = fameOf(s, 'fame.fisher');
    gainFame(s, data, [found('job.dive', 'sea.star_urchin', 'epic')], null);
    expect(fameOf(s, 'fame.fisher')).toBe(before + fame.points.first.epic);
    expect(fameOf(s, 'fame.miner')).toBe(0);
  });

  it('보통 판을 되풀이하는 것으로는 오르지 않는다', () => {
    const s = fresh();
    const plain = { ...found('job.mining', 'ore.coal', 'rare') } as Extract<
      GameEvent,
      { type: 'job/completed' }
    >;
    delete plain.finds;
    for (let i = 0; i < 50; i++) gainFame(s, data, [plain], null);
    expect(s.fame.points).toEqual({});
  });

  it('좋은 품질, 우두머리, 그 분야 의뢰, 귀한 음식도 자랑거리다', () => {
    const s = fresh();
    const base = { ...found('job.workshop', 'x', 'rare') } as Extract<
      GameEvent,
      { type: 'job/completed' }
    >;
    delete base.finds;
    gainFame(s, data, [{ ...base, quality: fame.fineQuality }], null);
    expect(fameOf(s, 'fame.maker')).toBe(fame.points.fine);
    const trip = { siteId: 'trail.backhill', won: true, lost: false, rare: false, firstWin: true };
    gainFame(s, data, [{ ...base, jobId: 'job.explore', trip }], null);
    expect(fameOf(s, 'fame.hunter')).toBe(fame.points.boss);
    gainFame(s, data, [], 'ore.iron');
    expect(fameOf(s, 'fame.miner')).toBe(fame.points.quest);
    const tier = data.cooking.tiers.findIndex((t) => t.rarity === 'rare');
    const meal = { type: 'cook/made', itemId: 'meal.hotpot', tier, score: 1, fresh: true } as const;
    gainFame(s, data, [meal], null);
    expect(fameOf(s, 'fame.cook')).toBe(fame.points.first.rare);
  });

  it('점수가 차면 이름이 붙고 알림이 난다', () => {
    const s = fresh('raise');
    s.fame.points['fame.miner'] = FIRST!.min - 1;
    s.quests.active = [
      {
        id: 1,
        templateId: 'quest.iron',
        clientId: 'client.smithy',
        itemId: 'ore.iron',
        qty: 1,
        reward: 10,
        acceptedDay: 1,
        dueDay: 5,
        minTier: 0,
      },
    ];
    give(s, 'ore.iron', 1);
    const r = reduce(s, { type: 'quest/deliver', questId: 1 }, data);
    expect(r.events).toContainEqual({ type: 'fame/raised', field: 'fame.miner', tier: 1 });
    expect(fameTier(r.state, data, 'fame.miner')).toBe(1);
    expect(fameTitle(data, data.fameById['fame.miner']!, 1)).toBe('소문난 광부');
    expect(fameTitle(data, data.fameById['fame.miner']!, 0)).toBeNull();
    expect(fameTierFor(data, 1e6)).toBe(fame.tiers.length);
  });
});

describe('이름 보고 온 의뢰', () => {
  const named = (s: GameState) => questBoard(s, data).filter((o) => o.field);

  it('이름이 없으면 오지 않고, 나면 그 분야의 일이 보통 의뢰에 더해 붙는다', () => {
    let came = 0;
    for (let i = 0; i < 40; i++) {
      expect(named(fresh(`n${i}`))).toEqual([]);
      const s = fresh(`n${i}`, ['fame.miner']);
      const plain = questBoard(fresh(`n${i}`), data);
      const offers = named(s);
      expect(questBoard(s, data).filter((o) => !o.field)).toEqual(plain);
      for (const o of offers) {
        came += 1;
        expect(data.itemById[o.itemId]!.category).toMatch(/^(ore|gem)$/);
        expect(plain.some((p) => p.templateId === o.templateId)).toBe(false);
      }
    }
    expect(came).toBeGreaterThan(10);
    expect(came).toBeLessThan(31);
  });

  it('요리사에게는 상차림 부탁이 오고, 바란 등급 이상의 음식만 받는다', () => {
    const s = Array.from({ length: 40 }, (_, i) => fresh(`c${i}`, ['fame.cook'])).find(
      (x) => named(x).length > 0,
    )!;
    const offer = named(s)[0]!;
    expect(offer.minTier).toBeGreaterThan(0);
    expect(offer.reward).toBeGreaterThan(data.cooking.tiers[offer.minTier]!.min * offer.qty);
    const taken = reduce(s, { type: 'quest/accept', key: offer.key }, data).state;
    const poor = structuredClone(taken);
    give(poor, offer.itemId, offer.qty, offer.minTier - 1);
    const deliver = { type: 'quest/deliver', questId: taken.quests.active[0]!.id } as const;
    expect(reduce(poor, deliver, data).events[0]).toMatchObject({ reason: 'not-enough-items' });
    const good = structuredClone(taken);
    give(good, offer.itemId, offer.qty, offer.minTier);
    const r = reduce(good, deliver, data);
    expect(r.events[0]!.type).toBe('quest/delivered');
    expect(fameOf(r.state, 'fame.cook')).toBe(FIRST!.min + fame.points.quest);
  });
});

describe('귀한 손님', () => {
  const always = (n: number): GameData => ({
    ...data,
    jobs: {
      ...data.jobs,
      carry: {
        ...data.jobs.carry,
        params: {
          ...data.jobs.carry.params,
          treasure: { ...data.jobs.carry.params.treasure, chance: [n, n] },
        },
      },
      haggle: {
        ...data.jobs.haggle,
        params: {
          ...data.jobs.haggle.params,
          collector: { ...data.jobs.haggle.params.collector, chance: [n, n] },
        },
      },
    },
  });

  it('보물 짐은 하나도 떨어뜨리지 않아야 덤을 받는다', () => {
    const s = fresh();
    const errand = 'errand.fish_crates';
    const plan = makeCarryPlan(s, always(1), errand, 1, 8);
    const plain = makeCarryPlan(s, always(0), errand, 1, 8);
    expect(plain.treasure).toBeUndefined();
    const all = { delivered: plan.boxes, drops: [] };
    const one = { delivered: plan.boxes - 1, drops: [1000] };
    expect(carryPay(plan, all)).toBe(carryPay(plain, all) + plan.treasure!);
    expect(carryPay(plan, one)).toBe(carryPay(plain, one));
  });

  it('귀한 것 모으는 이는 레어 이상을 가졌을 때만 오고, 그것만 비싸게 사며 바가지가 아니다', () => {
    const s = fresh();
    give(s, 'fish.goby', 5);
    const stall = 'stall.ferry_market';
    const none = makeHagglePlan(s, always(1), stall, 1, 8);
    expect(none.customers.some((c) => c.rareOnly)).toBe(false);
    give(s, 'fish.gold_rockfish', 1);
    const plan = makeHagglePlan(s, always(1), stall, 1, 8);
    expect(plan.customers.at(-1)!.rareOnly).toBe(true);
    const start = startHaggle(plan, plan.lots);
    if (!start.ok) throw new Error(start.problem);
    const { session } = start;
    while (session.current < plan.customers.length - 1) applyHaggleMove(session, { kind: 'pass' });
    const visit = session.visits[session.current]!;
    expect(plan.lots[session.display[visit.slot]!]!.itemId).toBe('fish.gold_rockfish');
    expect(visit.wtp).toBeGreaterThan(visit.marketPrice * 1.8);
    applyHaggleMove(session, { kind: 'offer', price: visit.wtp });
    expect(visit.status).toBe('sold');
    expect(isGouge(plan, visit)).toBe(false);
  });
});

describe('비법 행위 1단', () => {
  const FISH = data.jobs.fishing.id;

  it('밑밥 뿌리기: 배운 뒤에만, 다음 던질 때 그림자 셋이 모인다', () => {
    expect(makeFishingPlan(fresh(), data, 'zone.dock', 1, 8).casts[1]!.chum).toBeUndefined();
    const s = fresh('chum', ['fame.fisher']);
    s.jobs.active = { jobId: FISH, zoneId: 'zone.dock', day: 1, hour: 8 };
    const plan = fishingPlanFor(s, data)!;
    const at = castAt(plan, 1, [0]);
    const extra = at.shadows!.filter((x) => x.itemId !== plan.find?.itemId);
    expect(extra).toHaveLength(3);
    const target = extra[0]!;
    const bite = biteFor(plan, at, target.distance);
    const result = {
      casts: 2,
      missed: 0,
      broke: 0,
      escaped: 0,
      chums: [0],
      catches: [{ castIndex: 1, distance: target.distance, itemId: bite.itemId }],
    };
    expect(checkFishingResult(plan, result)).toEqual({ ok: true });
    const bad = (more: object) => checkFishingResult(plan, { ...result, ...more }).ok;
    expect(bad({ chums: [0, 1] })).toBe(false);
    expect(bad({ chums: [1] })).toBe(false);
    expect(bad({ casts: 1, chums: [0], catches: [{ ...result.catches[0], castIndex: 0 }] })).toBe(
      false,
    );
    expect(bad({ casts: 5, chums: [4] })).toBe(false);
    const plain = makeFishingPlan(fresh('chum'), data, 'zone.dock', 1, 8);
    expect(checkFishingResult(plain, { ...result, catches: [] }).ok).toBe(false);
  });

  it('돌 소리 듣기: 곡괭이질 하나로 그 줄의 광석을 안다', () => {
    const s = fresh('listen', ['fame.miner']);
    const plan = makeMiningPlan(s, data, 'mine.backhill', 1, 8);
    const row = Math.floor(plan.cells.findIndex((c) => c.ore) / plan.size);
    const r = replayMining(plan, [listenHit(row)]);
    if (!r.ok) throw new Error(r.problem);
    expect(r.replay.strokesUsed).toBe(1);
    expect(r.replay.heard).toEqual([row]);
    const cells = plan.cells.slice(row * plan.size, (row + 1) * plan.size);
    const sound = rowSound(plan, r.replay.dug, row);
    expect(sound.count).toBe(cells.filter((c) => c.ore).length);
    expect(sound.best).not.toBeNull();
    expect(replayMining(plan, [listenHit(row), listenHit(row)]).ok).toBe(false);
    expect(replayMining(plan, [listenHit(plan.size)]).ok).toBe(false);
    const plain = makeMiningPlan(fresh('listen'), data, 'mine.backhill', 1, 8);
    expect(replayMining(plain, [listenHit(0)]).ok).toBe(false);
  });

  it('씨 받기: 잘 자란 한 칸을 내고, 다음에 심으면 더 열린다. 가진 씨로 키운 것에서만 더 좋아진다', () => {
    const s = fresh('seed', ['fame.farmer']);
    const crop = data.cropById['crop.radish']!;
    const plot = (id: number, care: number, strain = 0): Planting => ({
      id,
      cropId: crop.id,
      sownDay: 1,
      care: Array.from({ length: crop.growthDays }, () => care),
      find: null,
      strain,
    });
    s.clock.day = 1 + crop.growthDays;
    s.farm.plantings = [plot(1, 1), plot(2, 0), plot(3, 1)];
    const seed = (state: GameState, plantingId: number) =>
      reduce(state, { type: 'farm/seed', plantingId }, data);
    expect(seed(s, 2).events[0]).toMatchObject({ reason: 'poor-care' });
    const one = seed(s, 1);
    expect(one.events[0]).toEqual({ type: 'farm/seeded', cropId: crop.id, strain: 1 });
    expect(one.state.farm.plantings).toHaveLength(2);
    // 장터 씨로 키운 것에서는 더 나아지지 않는다
    expect(seed(one.state, 3).events[0]).toMatchObject({ reason: 'no-better-seed' });
    expect(seedBlock(one.state, data, plot(9, 1, 1))).toBeNull();
    expect(seedBlock(fresh('seed'), data, plot(9, 1))).toBe('locked');
    const qty = (strain: number) =>
      Array.from(
        { length: 40 },
        (_, i) => harvestYield(s, data, plot(100 + i, 1, strain)).qty,
      ).reduce((a, b) => a + b);
    expect(qty(5) / qty(0)).toBeGreaterThan(1.2);
    const sown = reduce(
      {
        ...one.state,
        clock: { day: 1, hour: 8, minute: 0 },
        farm: { ...one.state.farm, plantings: [] },
      },
      { type: 'farm/sow', cropId: crop.id, plots: 1 },
      data,
    );
    expect(sown.state.farm.plantings[0]!.strain).toBe(1);
  });

  it('한 번 더 벼리기: 재료 한 벌이 더 들고, 가장 못한 차례만 나아진다', () => {
    const recipe = data.recipeById['recipe.dried_mackerel']!;
    const ready = (known: string[], sets: number) => {
      const s = fresh('extra', known);
      s.tools.owned.push('tool.rack_basic');
      const rack = data.tools.find((t) => t.slot === 'slot.rack')!;
      s.tools.equipped['slot.rack'] = rack.id;
      for (const i of recipe.inputs) give(s, i.item, i.qty * sets);
      return s;
    };
    const rich = ready(['fame.maker'], 99);
    const plan = makeWorkshopPlan(rich, data, recipe, 1, 8);
    expect(plan.extra).toBeDefined();
    expect(makeWorkshopPlan(ready([], 99), data, recipe, 1, 8).extra).toBeUndefined();
    expect(
      makeWorkshopPlan(ready(['fame.maker'], plan.batches), data, recipe, 1, 8).extra,
    ).toBeUndefined();
    const score = (choices: number[], extra?: number) => {
      const r = replayWorkshop(plan, extra === undefined ? { choices } : { choices, extra });
      return r.ok ? r.replay.score : null;
    };
    const poor = plan.bands.map(() => 0);
    const base = score(poor)!;
    const again = [0, 1, 2].map((c) => score(poor, c)!);
    expect(Math.min(...again)).toBeGreaterThanOrEqual(base);
    expect(score(poor.slice(1), 1)).toBeNull();
    const use = (extra: boolean) =>
      workshopGoods(rich, data, plan, extra).inputs.get(recipe.inputs[0]!.item)!;
    expect(use(true) - use(false)).toBe(recipe.inputs[0]!.qty);
  });

  it('바꿔 넣기: 재료 하나를 다른 종류로 쳐서 끓인다', () => {
    const cook = (known: string[]) => {
      const s = fresh('swap', known);
      give(s, 'fish.goby', 3);
      const pick = { itemId: 'fish.goby', age: 0, quality: 0 };
      s.kitchen.known['meal.spicy_stew'] = 0;
      return reduce(
        s,
        {
          type: 'cook/make',
          picks: [pick, pick, pick],
          result: null,
          swap: { at: 2, group: 'veg' },
        },
        data,
      ).events[0];
    };
    expect(cook([])).toMatchObject({ reason: 'locked' });
    expect(cook(['fame.cook'])).toMatchObject({ type: 'cook/made', itemId: 'meal.spicy_stew' });
  });

  it('발자국 읽기: 이름난 사냥꾼에게만 자취가 보인다', () => {
    const plan = (known: string[]) => {
      const s = fresh('track', known);
      const weapon = data.tools.find((t) => t.style)!;
      s.tools.equipped[data.jobs.explore.toolSlot] = weapon.id;
      return makeExplorePlan(s, data, 'trail.backhill', 1, 8)!;
    };
    expect(plan([]).tracks).toBeUndefined();
    expect(plan(['fame.hunter']).tracks).toBe(true);
  });
});
