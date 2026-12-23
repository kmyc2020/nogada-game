/** M2-06: 장터 사들이기·스프레드, 창고 용량, 낚시 미끼 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  canUseBait,
  biteFor,
  fishingPlanFor,
  makeFishingPlan,
  type FishingResult,
} from './jobs/fishing';
import { isBuyable, marketCell, quoteBuy, quoteSale } from './market';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { storageCapacity, storageFree, storageUsed } from './storage';
import { quietSeed } from './testing/quietSeed';

const data = getGameData();
const REGION = 'region.mulbitnaru';
const SEED = quietSeed(data, 10, 'trade');

function g2(money = 100_000): GameState {
  const s = createInitialState(data, { seed: SEED, now: 0 });
  s.player.gradeId = 'grade.g2';
  s.player.money = money;
  for (const cell of Object.values(s.market[REGION]!)) cell.x = 0;
  return s;
}

const buy = (itemId: string, qty: number) => ({ type: 'market/buy' as const, itemId, qty });

describe('장터 사들이기', () => {
  it('좌판상부터, 정한 분류만 살 수 있다', () => {
    const g1 = createInitialState(data, { seed: SEED, now: 0 });
    expect(isBuyable(g1, data, 'fish.mackerel')).toBe(false);
    expect(reduce(g1, buy('fish.mackerel', 1), data).events[0]).toMatchObject({
      type: 'action/rejected',
      reason: 'locked',
    });
    const s = g2();
    expect(isBuyable(s, data, 'fish.mackerel')).toBe(true);
    expect(isBuyable(s, data, 'junk.driftwood')).toBe(false);
    expect(isBuyable(s, data, 'supply.dynamite')).toBe(false);
  });

  it('값 = 시세 × (1 + 스프레드)의 적분, 사면 압력이 줄어 값이 오른다', () => {
    const s = g2();
    const spread = data.market.buy.spread;
    const q = quoteBuy(s, data, 'fish.mackerel', 10);
    const raw = 30 * (1 + spread) * 30 * (Math.exp(10 / 30) - 1);
    expect(q.cost).toBe(Math.ceil(raw));
    expect(q.firstUnit).toBeCloseTo(30 * (1 + spread));
    expect(q.lastUnit).toBeGreaterThan(q.firstUnit);

    const { state, events } = reduce(s, buy('fish.mackerel', 10), data);
    expect(events[0]).toMatchObject({ type: 'market/bought', qty: 10, cost: q.cost });
    expect(state.player.money).toBe(s.player.money - q.cost);
    expect(state.today.spent).toBe(q.cost);
    expect(state.inventory).toContainEqual({
      itemId: 'fish.mackerel',
      qty: 10,
      age: 0,
      quality: 0,
    });
    expect(marketCell(state, REGION, 'fish.mackerel')!.pressure).toBe(-10);
    expect(state.stats['bought.units']).toBe(10);
    // 압력이 음수라 파는 값도 올라 있다
    expect(quoteSale(state, data, 'fish.mackerel', 0, 1).firstUnit).toBeGreaterThan(30);
  });

  it('사서 바로 되팔면 늘 손해다(스프레드 + 수수료)', () => {
    for (const itemId of ['fish.goby', 'fish.mackerel', 'ore.iron', 'gem.amethyst']) {
      for (const qty of [1, 5, 20]) {
        const s0 = g2();
        const bought = reduce(s0, buy(itemId, qty), data).state;
        const sold = reduce(bought, { type: 'market/sell', itemId, age: 0, qty }, data).state;
        expect(sold.player.money).toBeLessThan(s0.player.money);
        expect(Math.abs(marketCell(sold, REGION, itemId)!.pressure)).toBeLessThan(1e-9);
      }
    }
  });

  it('돈·창고가 모자라거나 판 도중이면 거부한다', () => {
    const poor = g2(10);
    expect(reduce(poor, buy('fish.mackerel', 1), data).events[0]).toMatchObject({
      reason: 'not-enough-money',
    });
    const s = g2();
    const cap = storageCapacity(s, data);
    expect(reduce(s, buy('fish.goby', cap + 1), data).events[0]).toMatchObject({
      reason: 'storage-full',
    });
    expect(reduce(s, buy('fish.goby', 0), data).events[0]).toMatchObject({
      reason: 'invalid-amount',
    });
    const busy = reduce(s, { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' }, data);
    expect(reduce(busy.state, buy('fish.goby', 1), data).events[0]).toMatchObject({
      reason: 'job-in-progress',
    });
  });

  it('사들인 압력도 정산 때 절반씩 회복한다(음수에서 0으로)', () => {
    const bought = reduce(g2(), buy('ore.iron', 8), data).state;
    const next = reduce(bought, { type: 'day/sleep' }, data).state;
    expect(marketCell(next, REGION, 'ore.iron')!.pressure).toBeCloseTo(-4);
  });
});

describe('창고 용량', () => {
  it('쓰는 칸 = 부피 × 수량의 합, 창고 도구로 늘어난다', () => {
    const s = g2();
    s.inventory.push({ itemId: 'fish.goby', qty: 7, age: 0, quality: 0 });
    expect(storageUsed(s, data)).toBe(7 * data.itemById['fish.goby']!.volume);
    const base = storageCapacity(s, data);
    expect(base).toBe(data.statById['storage.capacity']!.default);
    const r = reduce(s, { type: 'tool/buy', toolId: 'tool.storage.shed', equip: true }, data);
    expect(storageCapacity(r.state, data)).toBe(base + 100);
  });

  it('칸이 다 차면 물건이 나오는 노가다·소모품 사기를 할 수 없다(짐 나르기·흥정은 된다)', () => {
    const s = g2();
    s.inventory.push({ itemId: 'ore.coal', qty: storageCapacity(s, data), age: 0, quality: 0 });
    expect(storageFree(s, data)).toBe(0);
    for (const [jobId, zoneId] of [
      ['job.fishing', 'zone.dock'],
      ['job.mining', 'mine.backhill'],
    ] as const) {
      expect(reduce(s, { type: 'job/start', jobId, zoneId }, data).events[0]).toMatchObject({
        reason: 'storage-full',
      });
    }
    const carry = data.jobs.carry.errands[0]!.id;
    expect(
      reduce(s, { type: 'job/start', jobId: 'job.carry', zoneId: carry }, data).events[0]?.type,
    ).toBe('job/started');
    expect(
      reduce(s, { type: 'job/start', jobId: 'job.haggle', zoneId: 'stall.ferry_market' }, data)
        .events[0]?.type,
    ).toBe('job/started');
    expect(
      reduce(s, { type: 'supply/buy', itemId: 'supply.worm', qty: 1 }, data).events[0],
    ).toMatchObject({
      reason: 'storage-full',
    });
  });
});

describe('낚시 미끼', () => {
  const HOUR = data.game.calendar.dayStartHour;

  it('미끼가 무는 것의 가중치를 바꾸고, 던지기 값은 그대로다', () => {
    const s = g2();
    const plain = makeFishingPlan(s, data, 'zone.dock', 1, HOUR);
    const worm = makeFishingPlan(s, data, 'zone.dock', 1, HOUR, 'supply.worm');
    expect(worm.casts).toEqual(plain.casts);
    expect(plain.bait).toBeNull();
    expect(worm.bait).toBe('supply.worm');
    const w = (p: typeof plain, id: string) => p.catches.find((c) => c.itemId === id)!.weightNear;
    expect(w(worm, 'junk.old_sandal')).toBeCloseTo(w(plain, 'junk.old_sandal') * 0.3);
    expect(w(worm, 'fish.mackerel')).toBeCloseTo(w(plain, 'fish.mackerel') * 1.4);
    const shrimp = makeFishingPlan(s, data, 'zone.dock', 1, HOUR, 'supply.shrimp');
    expect(w(shrimp, 'fish.black_rockfish')).toBeCloseTo(w(plain, 'fish.black_rockfish') * 2.5);
    expect(w(shrimp, 'fish.goby')).toBeCloseTo(w(plain, 'fish.goby'));
  });

  it('미끼를 쓴 판은 미끼 계획으로 검증하고 한 통을 줄인다', () => {
    let s = g2();
    s = reduce(s, { type: 'supply/buy', itemId: 'supply.worm', qty: 2 }, data).state;
    expect(canUseBait(s, data, 'supply.worm')).toBe(true);
    s = reduce(s, { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' }, data).state;
    const plan = fishingPlanFor(s, data, 'supply.worm')!;
    let taken = false;
    const catches = plan.casts.flatMap((cast, castIndex) => {
      const { itemId, power } = biteFor(plan, cast, 0, taken);
      if (power > plan.rod.maxPower) return [];
      taken ||= itemId === plan.find?.itemId;
      return [{ castIndex, distance: 0, itemId }];
    });
    const result: FishingResult = {
      casts: plan.casts.length,
      catches,
      missed: 0,
      broke: 0,
      escaped: 0,
      bait: 'supply.worm',
    };
    const r = reduce(s, { type: 'job/complete', result }, data);
    expect(r.events[0]).toMatchObject({
      type: 'job/completed',
      consumed: [{ itemId: 'supply.worm', qty: 1 }],
    });
    expect(r.state.inventory.find((l) => l.itemId === 'supply.worm')?.qty).toBe(1);
  });

  it('없는 미끼·가지지 않은 미끼·잘못된 값이면 성과를 받지 않는다', () => {
    let s = g2();
    s = reduce(s, { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' }, data).state;
    const base = { casts: 0, catches: [], missed: 0, broke: 0, escaped: 0 };
    for (const bait of ['supply.worm', 'supply.dynamite', 'fish.goby', 3]) {
      const r = reduce(
        s,
        { type: 'job/complete', result: { ...base, bait } as unknown as FishingResult },
        data,
      );
      expect(r.events[0]).toMatchObject({ reason: 'invalid-result' });
    }
    expect(reduce(s, { type: 'job/complete', result: base }, data).events[0]?.type).toBe(
      'job/completed',
    );
  });
});
