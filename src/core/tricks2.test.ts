/** M8-07f: 어부·광부·농부의 비법 2·3단과 조합 사전 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combos, dishPicks } from './combos';
import { dishFor } from './cooking';
import { graftChance, growDays, harvestYield, pairFor, ripeDay } from './farm';
import { glidePath, makeDivePlan, startDive, stepDive, type DivePlan } from './jobs/dive';
import { canFishDark, makeFishingPlan } from './jobs/fishing';
import { makeMiningPlan, replayMining, veinFrom, veinHit } from './jobs/mining';
import { reduce } from './reducer';
import { createInitialState, type GameState, type Planting } from './state';

const data = getGameData();
const tiered = (field: string, tier: number, seed = 'two'): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g4';
  s.player.money = 100_000;
  s.stats['money.earned'] = 100_000;
  if (tier > 0) s.fame.points[field] = data.fame.tiers[tier - 1]!.min;
  return s;
};
const plot = (id: number, cropId: string, more: Partial<Planting> = {}): Planting => ({
  id,
  cropId,
  sownDay: 1,
  care: [],
  find: null,
  strain: 0,
  ...more,
});

describe('어부 2·3단', () => {
  it('줄 놓아주기와 물길 타기는 2단, 밤낚시는 3단 저녁부터', () => {
    const at = (tier: number) => tiered('fame.fisher', tier);
    expect(makeFishingPlan(at(1), data, 'zone.dock', 1, 8).slack).toBeUndefined();
    expect(makeFishingPlan(at(2), data, 'zone.dock', 1, 8).slack).toBe(true);
    expect(makeDivePlan(at(1), data, 'reef.meonmul', 1, 8).glide).toBe(0);
    expect(makeDivePlan(at(2), data, 'reef.meonmul', 1, 8).glide).toBe(data.jobs.dive.params.glide);
    const s = at(3);
    expect(canFishDark(s, data)).toBe(false);
    s.clock.hour = data.jobs.fishing.params.dark.fromHour;
    expect(canFishDark(s, data)).toBe(true);
    expect(canFishDark({ ...at(2), clock: s.clock }, data)).toBe(false);
    const start = { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' } as const;
    expect(reduce(s, { ...start, dark: true }, data).state.jobs.active?.dark).toBe(true);
    const day = { ...s, clock: { day: 1, hour: 9, minute: 0 } };
    expect(reduce(day, { ...start, dark: true }, data).state.jobs.active).toBeNull();
  });

  it('물길은 한 번에 세 칸, 물질마다 한 번. 바위에서 멈추고 지나는 것을 담는다', () => {
    const base = makeDivePlan(tiered('fame.fisher', 2), data, 'reef.meonmul', 1, 8);
    const cells = base.cells.map(() => ({ kind: 'water' }) as DivePlan['cells'][number]);
    cells[2 * base.cols + base.start] = { kind: 'item', item: 'sea.clam' };
    const plan = { ...base, cells };
    const s = startDive(plan);
    const step = stepDive(plan, s, 'd')!;
    expect(step.state.row).toBe(3);
    expect(step.state.breath).toBe(plan.breath - 1);
    expect(step.state.bag).toEqual(['sea.clam']);
    expect(stepDive(plan, step.state, 'u')).toBeNull();
    cells[2 * base.cols + base.start] = { kind: 'rock' };
    expect(glidePath(plan, startDive(plan), 'd')).toEqual([base.cols + base.start]);
  });
});

describe('광부 2단: 결 따라 캐기', () => {
  it('이어진 같은 광석을 힘 하나로 모두 캔다', () => {
    const base = makeMiningPlan(tiered('fame.miner', 2), data, 'mine.backhill', 1, 8);
    expect(base.vein).toBe(true);
    const ore = base.ores[0]!.itemId;
    const cells = base.cells.map(() => ({ ore: null, cracked: false, hard: false }));
    const line = [0, 1, 2, 2 + base.size];
    const plan = {
      ...base,
      cells: cells.map((c, i) => (line.includes(i) ? { ...c, ore } : c)),
      revealed: [],
    };
    delete (plan as { find?: unknown }).find;
    const dug = plan.cells.map((_, i) => i === 0);
    expect(veinFrom(plan, dug, 0)).toEqual([1, 2, 2 + base.size]);
    const r = replayMining(plan, [0, veinHit(0)]);
    expect(r.ok && r.replay.kept).toHaveLength(4);
    expect(r.ok && r.replay.strokesUsed).toBe(2);
    expect(replayMining(plan, [veinHit(0)]).ok).toBe(false);
  });
});

describe('농부 2·3단', () => {
  const [a, b] = ['crop.radish', 'crop.cabbage'];
  const autumn = (tier: number) => {
    const s = tiered('fame.farmer', tier);
    s.clock.day = 41;
    return s;
  };

  it('섞어 심으면 번갈아 심기고, 짝의 덕을 본다', () => {
    const s = autumn(2);
    const sow = { type: 'farm/sow', cropId: a!, mate: b!, plots: 4 } as const;
    const { state, events } = reduce(s, sow, data);
    expect(events.find((e) => e.type === 'action/rejected')).toBeUndefined();
    expect(state.farm.plantings.map((p) => p.cropId)).toEqual([a, b, a, b]);
    const { days } = pairFor(data, a!, b!)!;
    for (const p of state.farm.plantings) {
      expect(growDays(data, p)).toBe(data.cropById[p.cropId]!.growthDays - days!);
      expect(ripeDay(data, p)).toBe(41 + growDays(data, p));
    }
    expect(reduce(autumn(1), sow, data).state.farm.plantings).toEqual([]);
    expect(reduce(s, { ...sow, mate: 'crop.melon' }, data).state.farm.plantings).toEqual([]);
  });

  it('이끼 거름은 칸마다 하나 들고, 모자라면 심지 않는다', () => {
    const s = autumn(0);
    s.inventory.push({ itemId: 'supply.moss', qty: 3, age: 0, quality: 0 });
    const sow = (plots: number) =>
      reduce(s, { type: 'farm/sow', cropId: a!, plots, moss: true }, data).state;
    expect(sow(4).farm.plantings).toEqual([]);
    expect(sow(2).inventory.find((l) => l.itemId === 'supply.moss')?.qty).toBe(1);
    expect(sow(2).farm.plantings.every((p) => p.moss)).toBe(true);
    const plain = plot(1, a!, { sownDay: 41 });
    expect(harvestYield(s, data, { ...plain, moss: true }).qty).toBeGreaterThanOrEqual(
      harvestYield(s, data, plain).qty,
    );
  });

  it('접붙이기는 하루 한 번, 안 되면 다음 확률이 오른다', () => {
    let s = autumn(3);
    s.farm.plantings = [plot(1, b!, { sownDay: 41 }), plot(2, a!, { sownDay: 41 })];
    const before = graftChance(s, data);
    const r = reduce(s, { type: 'farm/graft', stock: 1, scion: 2 }, data);
    expect(r.state.farm.plantings.map((p) => p.id)).toEqual([1]);
    const won = r.state.farm.plantings[0]!.find !== null;
    expect(graftChance(r.state, data)).toBeCloseTo(
      won ? data.farm.graft.base : before + data.farm.graft.perMiss,
    );
    s = { ...r.state, farm: { ...r.state.farm, plantings: [plot(3, b!), plot(4, a!)] } };
    expect(
      reduce(s, { type: 'farm/graft', stock: 3, scion: 4 }, data).state.farm.plantings,
    ).toHaveLength(2);
  });
});

describe('조합 사전', () => {
  it('가진 것으로 만들 수 있는 음식은 바로 솥에 넣을 재료를 알려 준다', () => {
    const s = tiered('fame.cook', 0);
    const give = (itemId: string, qty: number) =>
      s.inventory.push({ itemId, qty, age: 0, quality: 0 });
    give('fish.mackerel', 5);
    give('crop.radish', 5);
    give('supply.riceball', 5);
    for (const dish of data.cooking.dishes) {
      const picks = dishPicks(s, data, dish);
      if (!picks) continue;
      expect(picks).toHaveLength(data.cooking.slots);
      expect(
        dishFor(
          data,
          picks.map((p) => p.itemId),
        ).item,
      ).toBe(dish.item);
    }
    const ready = combos(s, data).filter((c) => c.kind === 'dish' && c.picks);
    expect(ready.map((c) => c.id)).toContain('meal.lunch_box');
    expect(ready.map((c) => c.id)).not.toContain('meal.sea_stew');
  });

  it('섞어 심기는 소문난 농부부터 적힌다', () => {
    const mixes = (tier: number) =>
      combos(tiered('fame.farmer', tier), data).filter((c) => c.kind === 'mix' && c.known);
    expect(mixes(1)).toHaveLength(0);
    expect(mixes(2)).toHaveLength(data.farm.pairs.length);
  });
});
