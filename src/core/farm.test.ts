/** M3-02: 밭 — 심기(씨앗값 + 밭세), 익기, 거두기(수확량·품질), 시듦, 품질 값 배율 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  careAverage,
  farmPlots,
  harvestYield,
  isRipe,
  qualityFor,
  ripeDay,
  sowCost,
  witherDay,
} from './farm';
import { qualityMultiplier, quoteSale } from './market';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const f = data.farm;
const radish = data.cropById['crop.radish']!;

const fresh = (seed = 'farm', grade = 'grade.g3', money = 100_000): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = grade;
  s.player.money = money;
  s.stats['money.earned'] = 1500;
  return s;
};
const sleep = (s: GameState) => reduce(s, { type: 'day/sleep' }, data).state;
const sow = (s: GameState, cropId: string, plots: number) =>
  reduce(s, { type: 'farm/sow', cropId, plots }, data);
const harvest = (s: GameState) => reduce(s, { type: 'farm/harvest' }, data);
const rejectReason = (r: ReturnType<typeof sow>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;

describe('심기', () => {
  it('돈을 조금 벌기 전에는 잠겨 있고, 등급과 상관없이 열린다', () => {
    const s = fresh('a', 'grade.g1');
    expect(rejectReason(sow(s, radish.id, 1))).toBeNull();
    s.stats['money.earned'] = 1499;
    expect(rejectReason(sow(s, radish.id, 1))).toBe('locked');
  });

  it('씨앗값 + 밭세(칸 × 자라는 날 수)를 한꺼번에 내고, 심는 시간이 든다', () => {
    const s = fresh();
    const r = sow(s, radish.id, 2);
    const cost = 2 * (radish.seedPrice + f.rentPerPlotDay * radish.growthDays);
    expect(sowCost(s, data, radish, 2)).toBe(cost);
    expect(r.state.player.money).toBe(s.player.money - cost);
    expect(r.state.clock.hour).toBe(s.clock.hour + f.sowHours);
    expect(r.state.farm.plantings.map((p) => p.id)).toEqual([1, 2]);
    expect(r.events[0]).toMatchObject({ type: 'farm/sown', cropId: radish.id, plots: 2, cost });
  });

  it('제철이 아니거나 빈 칸이 모자라거나 돈이 모자라면 거부', () => {
    const summerOnly = data.farm.crops.find((c) => !c.seasons.includes('season.spring'))!;
    expect(rejectReason(sow(fresh(), summerOnly.id, 1))).toBe('out-of-season');
    const s = fresh();
    expect(rejectReason(sow(s, radish.id, farmPlots(s, data) + 1))).toBe('no-free-plot');
    expect(rejectReason(sow(fresh('m', 'grade.g3', 10), radish.id, 1))).toBe('not-enough-money');
    expect(rejectReason(sow(fresh(), 'crop.none', 1))).toBe('unknown-crop');
    expect(rejectReason(sow(fresh(), radish.id, 0))).toBe('invalid-amount');
  });
});

describe('익기·거두기', () => {
  it('자라는 날 수만큼 자고 나면 익고, 거두면 기본 수확량·보통 품질로 창고에 들어간다', () => {
    let s = sow(fresh(), radish.id, 2).state;
    expect(rejectReason(harvest(s))).toBe('nothing-to-harvest');
    for (let i = 0; i < radish.growthDays; i++) {
      expect(isRipe(data, s.farm.plantings[0]!, s.clock.day)).toBe(false);
      s = sleep(s);
    }
    expect(s.clock.day).toBe(ripeDay(data, s.farm.plantings[0]!));
    const want = s.farm.plantings.map((p) => harvestYield(s, data, p));
    const r = harvest(s);
    expect(r.state.farm.plantings).toHaveLength(0);
    const got = r.state.inventory.filter((l) => l.itemId === radish.item);
    expect(got.reduce((n, l) => n + l.qty, 0)).toBe(want.reduce((n, y) => n + y.qty, 0));
    for (const y of want) {
      expect(y.qty).toBeGreaterThanOrEqual(radish.yield[0]);
      expect(y.qty).toBeLessThanOrEqual(radish.yield[1]);
      expect(y.quality).toBe(0);
    }
    expect(r.state.clock.hour).toBe(s.clock.hour + f.harvestHours);
  });

  it('수확량은 시드와 칸으로 정해진다(같은 저장이면 같은 수확)', () => {
    const a = sow(fresh('same'), radish.id, 1).state;
    const b = sow(fresh('same'), radish.id, 1).state;
    expect(harvestYield(a, data, a.farm.plantings[0]!)).toEqual(
      harvestYield(b, data, b.farm.plantings[0]!),
    );
  });

  it('돌봄 평균이 높을수록 수확량이 늘고 품질이 오른다', () => {
    const s = sow(fresh(), radish.id, 1).state;
    const p = s.farm.plantings[0]!;
    const base = harvestYield(s, data, p);
    const cared = { ...p, care: Array(radish.growthDays).fill(1) };
    expect(careAverage(data, cared)).toBe(1);
    const best = harvestYield(s, data, cared);
    expect(best.quality).toBe(f.qualityThresholds.length);
    expect(best.qty).toBe(Math.round(base.qty * (1 + f.careYieldBonus)));
    expect(qualityFor(data, 0)).toBe(0);
    expect(qualityFor(data, f.qualityThresholds[0]!)).toBe(1);
  });

  it('창고가 모자라면 거두지 못한다', () => {
    let s = sow(fresh(), radish.id, 1).state;
    for (let i = 0; i < radish.growthDays; i++) s = sleep(s);
    s = structuredClone(s);
    s.inventory.push({ itemId: 'ore.coal', qty: 100, age: 0, quality: 0 });
    expect(rejectReason(harvest(s))).toBe('storage-full');
  });

  it('익은 뒤 오래 두면 그날 밤 시들고, 정산 리포트에 남는다', () => {
    let s = sow(fresh(), radish.id, 2).state;
    const wither = witherDay(data, s.farm.plantings[0]!);
    while (s.clock.day < wither) s = sleep(s);
    expect(s.farm.plantings).toHaveLength(2);
    s = sleep(s);
    expect(s.farm.plantings).toHaveLength(0);
    expect(s.lastReport!.cropsWithered).toEqual([{ cropId: radish.id, plots: 2 }]);
  });
});

describe('품질 값', () => {
  it('품질 단계마다 시세 배율이 곱해진다', () => {
    const s = fresh();
    const q0 = quoteSale(s, data, radish.item, 0, 1, undefined, 0).firstUnit;
    data.market.quality.forEach((tier, i) => {
      expect(qualityMultiplier(data, i)).toBe(tier.mul);
      expect(quoteSale(s, data, radish.item, 0, 1, undefined, i).firstUnit).toBeCloseTo(
        q0 * tier.mul,
        8,
      );
    });
  });

  it('품질 있는 묶음을 팔면 그 묶음에서 빠지고 배율만큼 더 받는다', () => {
    const s = fresh();
    s.inventory.push({ itemId: radish.item, qty: 1, age: 0, quality: 0 });
    s.inventory.push({ itemId: radish.item, qty: 1, age: 0, quality: 2 });
    const r0 = reduce(
      s,
      { type: 'market/sell', itemId: radish.item, age: 0, quality: 0, qty: 1 },
      data,
    );
    const r2 = reduce(
      s,
      { type: 'market/sell', itemId: radish.item, age: 0, quality: 2, qty: 1 },
      data,
    );
    const earned = (r: typeof r0) => r.state.player.money - s.player.money;
    expect(earned(r2)).toBeGreaterThan(earned(r0));
    expect(r2.state.inventory.find((l) => l.itemId === radish.item)?.quality).toBe(0);
  });
});
