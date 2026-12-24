/** M8-07a: 등급과 판에 숨은 귀한 것 */
import { describe, expect, it } from 'vitest';
import { getGameData, type GameData, type Rarity } from '../data';
import { canGrow, freePlots } from './farm';
import { hasPet } from './pets';
import { makeDivePlan } from './jobs/dive';
import { daysOf } from './field.testkit';
import { biteFor, fishingPlanFor, makeFishingPlan } from './jobs/fishing';
import { isFlooded, makeMiningPlan, replayMining } from './jobs/mining';
import { questBoard } from './quests';
import {
  findChance,
  gradeRank,
  lotRarity,
  luckOf,
  rarityOf,
  recordFinds,
  rollFind,
  rollMasterwork,
} from './rarity';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
/** 레어·에픽이 늘(또는 전혀) 나오게 바꾼 데이터 */
const rig = (rare: number, epic: number, more: Partial<GameData['rarity']> = {}): GameData => ({
  ...data,
  rarity: {
    ...data.rarity,
    quickShare: 1,
    farm: { ...data.rarity.farm, plotShare: 1 },
    rare: { ...data.rarity.rare, base: rare, perLuck: 0, max: 1, firstBy: 1e9 },
    epic: { ...data.rarity.epic, base: epic, perLuck: 0, max: 1, perMiss: 0 },
    ...more,
  },
});
const ALWAYS_RARE = rig(1, 0);
const ALWAYS_EPIC = rig(0, 1);
const NEVER = rig(0, 0);
const fresh = (grade = 'grade.g1', seed = 'rarity'): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = grade;
  for (const job of Object.keys(data.rarity.luck)) s.today.jobs[job] = 1;
  return s;
};

describe('등급', () => {
  it('일반 < 레어 < 에픽 < 전설 < 초전설, 없으면 일반', () => {
    const ranks = [null, ...data.rarity.grades.slice(1).map((g) => g.id)].map((g) =>
      gradeRank(data, g as Rarity | null),
    );
    expect(ranks).toEqual([0, 1, 2, 3, 4]);
  });

  it('잘 만든 공방 물건은 품질의 등급을, 음식은 제 등급을 따른다', () => {
    const { rare, epic } = data.rarity.workshop.quality;
    expect(lotRarity(data, 'ware.nails')).toBeNull();
    expect(lotRarity(data, 'ware.nails', rare)).toBe('rare');
    expect(lotRarity(data, 'ware.nails', epic)).toBe('epic');
    expect(lotRarity(data, 'ware.pearl_crown', rare)).toBe('epic');
  });
});

describe('확률', () => {
  const FISHING = data.jobs.fishing.id;

  it('운이 오르면 오르고, 상한을 넘지 않는다', () => {
    const s = fresh();
    const base = findChance(s, data, FISHING, 'rare');
    expect(base).toBeCloseTo(
      data.rarity.rare.base + data.rarity.rare.perLuck * luckOf(s, data, FISHING),
    );
    expect(findChance(s, data, FISHING, 'rare', 5)).toBeGreaterThan(base);
    expect(findChance(s, data, FISHING, 'rare', 999)).toBe(data.rarity.rare.max);
  });

  it('첫 레어는 늦어도 정한 판 안에 나온다', () => {
    const s = fresh();
    s.stats[`rounds.${FISHING}`] = data.rarity.rare.firstBy - 1;
    expect(findChance(s, data, FISHING, 'rare')).toBe(1);
    s.stats['finds.rare'] = 1;
    expect(findChance(s, data, FISHING, 'rare')).toBeLessThan(0.5);
  });

  it('에픽은 큰 상인부터, 못 만난 판마다 조금씩 잘 나오고 얻으면 처음으로 돌아간다', () => {
    expect(findChance(fresh('grade.g2'), data, FISHING, 'epic')).toBe(0);
    const s = fresh('grade.g3');
    const base = findChance(s, data, FISHING, 'epic');
    expect(base).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) recordFinds(s, data, FISHING, ['rare']);
    expect(findChance(s, data, FISHING, 'epic')).toBeCloseTo(base + 30 * data.rarity.epic.perMiss);
    recordFinds(s, data, FISHING, ['epic']);
    expect(findChance(s, data, FISHING, 'epic')).toBeCloseTo(base);
    expect(s.stats).toMatchObject({ 'finds.rare': 30, 'finds.epic': 1 });
  });

  it('많이 재면 확률에 가깝고, 같은 판은 늘 같다', () => {
    const s = fresh('grade.g3');
    let rare = 0;
    let epic = 0;
    const n = 6000;
    for (let day = 1; day <= n; day++) {
      const roll = () => rollFind(s, data, FISHING, 'zone.dock', { key: [day, 8] });
      const find = roll();
      expect(roll()).toEqual(find);
      if (find?.grade === 'rare') rare += 1;
      if (find?.grade === 'epic') epic += 1;
    }
    const e = findChance(s, data, FISHING, 'epic');
    expect(epic / n).toBeCloseTo(e, 2);
    expect(rare / n).toBeCloseTo((1 - e) * findChance(s, data, FISHING, 'rare'), 1);
  });
});

describe('판에 숨는 자리', () => {
  it('낚시: 빛나는 그림자를 겨누면 귀한 고기가 문다. 낚싯대가 못 버티는 고기는 오지 않는다', () => {
    let seen = 0;
    for (let hour = 6; hour < 20; hour++) {
      const plan = makeFishingPlan(fresh('grade.g3'), ALWAYS_RARE, 'zone.dock', 3, hour);
      if (!plan.find) continue;
      seen += 1;
      expect(rarityOf(data, plan.find!.itemId)).toBe('rare');
      const cast = plan.casts[plan.find!.cast]!;
      const { distance } = cast.shadows![0]!;
      const fish = biteFor(plan, cast, distance);
      expect(fish.itemId).toBe(plan.find!.itemId);
      expect(fish.power).toBeLessThanOrEqual(plan.rod.maxPower);
      expect(plan.catches.filter((c) => c.itemId === fish.itemId)).toHaveLength(1);
      // 낚을 때까지 남은 미끼마다 다시 오고, 낚으면 더는 오지 않는다
      expect(plan.casts.slice(plan.find!.cast).every((c) => c.shadows!.length === 1)).toBe(true);
      expect(biteFor(plan, cast, distance, true).itemId).not.toBe(fish.itemId);
    }
    expect(seen).toBe(14);
    // 첫 낚싯대로는 에픽을 못 버틴다
    expect(makeFishingPlan(fresh('grade.g3'), ALWAYS_EPIC, 'zone.dock', 3, 8).find).toBeUndefined();
  });

  it('광맥: 레어는 한 칸, 에픽은 모두 파야 하나가 나오고 낙석에도 들고 나온다', () => {
    const rare = makeMiningPlan(fresh('grade.g3'), ALWAYS_RARE, 'mine.backhill', 2, 9);
    expect(rare.find!.cells).toHaveLength(1);
    expect(rare.find!.glint).toContain(rare.find!.cells[0]);
    for (let hour = 6; hour < 20; hour++) {
      const plan = makeMiningPlan(fresh('grade.g3'), ALWAYS_EPIC, 'mine.backhill', 2, hour);
      const { cells, glint, itemId } = plan.find!;
      expect(cells).toHaveLength(data.rarity.mining.epicCells);
      expect(cells.every((i) => glint.includes(i) && plan.cells[i]!.ore === itemId)).toBe(true);
      const part = replayMining(plan, cells.slice(0, 3), []);
      const full = replayMining(plan, cells, []);
      if (!part.ok || !full.ok) throw new Error('팔 수 없는 칸');
      expect(part.replay.collected).not.toContain(itemId);
      expect(full.replay.collected.filter((id) => id === itemId)).toHaveLength(1);
      // 금 간 칸을 모두 건드려 낙석이 나도 남는다
      const cracks = plan.cells.map((_, i) => i).filter((i) => plan.cells[i]!.cracked);
      for (let n = 1; n <= cracks.length; n++) {
        const r = replayMining(plan, [...cells, ...cracks.slice(0, n)], []);
        if (!r.ok || !r.replay.over) continue;
        expect(r.replay.kept).toContain(itemId);
        break;
      }
      expect(isFlooded(plan, cells[0]!, 0)).toBe(false);
    }
  });

  it('물질: 정한 깊이보다 깊은 곳에 있고 에픽은 돌무더기 속이다', () => {
    const { minRow } = data.rarity.dive;
    for (let day = 1; day < 20; day++) {
      const rare = makeDivePlan(fresh('grade.g5'), ALWAYS_RARE, 'reef.meonmul', day, 9);
      expect(rare.cells[rare.find!.at]).toEqual({ kind: 'item', item: rare.find!.itemId });
      expect(Math.floor(rare.find!.at / rare.cols)).toBeGreaterThanOrEqual(minRow.rare);
      const epic = makeDivePlan(fresh('grade.g5'), ALWAYS_EPIC, 'reef.meonmul', day, 9);
      expect(epic.cells[epic.find!.at]).toEqual({ kind: 'pile', item: epic.find!.itemId });
      expect(Math.floor(epic.find!.at / epic.cols)).toBeGreaterThanOrEqual(minRow.epic);
    }
  });

  it('숲: 줍는 곳 한 자리에 놓이고, 없는 날에는 놓이지 않는다', () => {
    const rare = new Set(
      data.rarity.finds.flatMap((f) =>
        f.sites.some((x) => x.startsWith('trail.')) ? [f.item] : [],
      ),
    );
    for (const site of data.jobs.explore.sites) {
      let found = 0;
      for (let day = 1; day < 30; day++) {
        const s = fresh('grade.g5');
        s.clock.day = day;
        for (const wild of daysOf(s, ALWAYS_RARE, site.id)) {
          const here = wild.nodes.filter((n) => rare.has(n.itemId)).length;
          expect(here).toBeLessThanOrEqual(1);
          found += here;
        }
        for (const wild of daysOf(s, NEVER, site.id))
          expect(wild.nodes.filter((n) => rare.has(n.itemId))).toHaveLength(0);
      }
      // 필드 하나의 확률은 한 판의 절반(findShare)이다
      expect(found).toBeGreaterThan(10);
    }
  });

  it('밭: 심을 때 싹이 정해지고, 잘 돌본 칸만 귀한 작물이 함께 열린다', () => {
    let s = fresh('grade.g3');
    s.player.money = 5000;
    s.stats['money.earned'] = 9999;
    s.player.regionId = data.farm.region;
    const crop = data.farm.crops.find((c) => canGrow(s, data, c) && freePlots(s, data) >= 4)!;
    s = reduce(s, { type: 'farm/sow', cropId: crop.id, plots: 4 }, ALWAYS_EPIC).state;
    const seed = s.farm.plantings[0]!.find!;
    expect(rarityOf(data, seed)).toBe('epic');
    expect(s.farm.plantings).toHaveLength(4);
    const grown = structuredClone(s);
    const days = crop.growthDays;
    grown.clock.day += days;
    grown.clock.hour = data.game.calendar.dayStartHour;
    grown.farm.plantings.forEach((p, i) => (p.care = Array<number>(days).fill(i < 2 ? 1 : 0)));
    const r = reduce(grown, { type: 'farm/harvest' }, ALWAYS_EPIC);
    const e = r.events.find((x) => x.type === 'farm/harvested');
    expect(e).toMatchObject({
      finds: [
        { itemId: seed, grade: 'epic' },
        { itemId: seed, grade: 'epic' },
      ],
      faded: 2,
    });
    expect(r.state.inventory.find((l) => l.itemId === seed)?.qty).toBe(2);
  });

  it('공방: 상품 이상으로 만든 판에서만 걸작·보물이 나온다', () => {
    const s = fresh('grade.g4');
    const { quality, minQuality } = data.rarity.workshop;
    const roll = (d: GameData, q: number) => rollMasterwork(s, d, 'recipe.nails', q, [1, 8]);
    expect(roll(ALWAYS_EPIC, minQuality - 1)).toBeNull();
    expect(roll(ALWAYS_EPIC, minQuality)).toBe(quality.epic);
    expect(roll(ALWAYS_RARE, minQuality)).toBe(quality.rare);
    expect(roll(NEVER, minQuality)).toBeNull();
  });
});

describe('손에 넣기', () => {
  it('낚아야 내 것이 되고 알림에 실린다', () => {
    const s = reduce(
      fresh(),
      { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' },
      ALWAYS_RARE,
    ).state;
    const plan = fishingPlanFor(s, ALWAYS_RARE)!;
    const find = { ...plan.find!, ...plan.casts[plan.find!.cast]!.shadows![0]! };
    const result = {
      casts: plan.casts.length,
      catches: [{ castIndex: find.cast, distance: find.distance, itemId: find.itemId }],
      missed: 0,
      broke: 0,
      escaped: 0,
    };
    const r = reduce(s, { type: 'job/complete', result }, ALWAYS_RARE);
    const e = r.events.find((x) => x.type === 'job/completed');
    expect(e).toMatchObject({ finds: [{ itemId: find.itemId, grade: 'rare' }] });
    expect(r.state.stats['finds.rare']).toBe(1);
  });

  it('빠른 작업은 레어까지만 나오고 에픽 확률을 건드리지 않는다', () => {
    const s = fresh('grade.g3');
    s.jobs.mastery['job.fishing'] = 9999;
    s.jobs.recent['job.fishing/zone.dock'] = Array.from({ length: 5 }, () => ({
      items: { 'fish.goby': 3 },
      money: 0,
    }));
    s.finds['job.fishing'] = 7;
    const r = reduce(
      s,
      { type: 'job/quick', jobId: 'job.fishing', zoneId: 'zone.dock' },
      rig(1, 1),
    );
    const e = r.events.find((x) => x.type === 'job/completed');
    if (e?.type !== 'job/completed') throw new Error(JSON.stringify(r.events));
    expect(e.finds).toHaveLength(1);
    expect(e.finds![0]!.grade).toBe('rare');
    expect(r.state.finds['job.fishing']).toBe(7);
  });

  it('귀한 것을 들고 있으면 모으는 이가 후한 값에 부탁한다. 다른 의뢰는 그대로다', () => {
    const s = fresh('grade.g2');
    const { client, chance, rewardMul } = data.rarity.collector;
    const base = questBoard(s, data);
    const rich = structuredClone(s);
    rich.inventory.push({ itemId: 'gem.amber', qty: 1, age: 0, quality: 0 });
    let came = 0;
    for (let day = 1; day <= 300; day++) {
      rich.clock.day = day;
      const offers = questBoard(rich, data).filter((q) => q.clientId === client);
      expect(offers.length).toBeLessThanOrEqual(1);
      if (!offers[0]) continue;
      came += 1;
      expect(offers[0]).toMatchObject({ itemId: 'gem.amber', qty: 1 });
      expect(offers[0].reward).toBeGreaterThan(1600 * (rewardMul[0] - 0.1));
    }
    expect(came / 300).toBeCloseTo(chance, 1);
    rich.clock.day = 1;
    expect(questBoard(rich, data).filter((q) => q.clientId !== client)).toEqual(base);
  });

  it('귀한 것은 동료가 더 주워 오지 않는다', () => {
    expect(data.pets.pets.every((p) => !hasPet(fresh(), p.id))).toBe(true);
    const graded = data.items.filter((i) => i.rarity).map((i) => i.id);
    // 새끼 용의 알에 바치는 것과 상한에 쓰는 해 조각은 주워 오는 것이 아니다.
    // 하늘 섬의 보물은 내가 날아가서 연다(하루 값의 한도는 petSky.test.ts)
    const text = JSON.stringify(data.pets, (key, v) =>
      ['offer', 'past', 'cost', 'sky'].includes(key) ? undefined : v,
    );
    expect(graded.filter((id) => text.includes(id))).toEqual([]);
  });
});
