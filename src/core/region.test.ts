import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { displayPrice, isBuyable, quoteSale, regionalBasePrice } from './market';
import { questBoard } from './quests';
import { reduce } from './reducer';
import {
  allStocks,
  estimateSale,
  isItemKnown,
  knownPrice,
  newsletterItems,
  planTrip,
  stockAt,
  tripBlock,
} from './region';
import { quietSeed } from './testing/quietSeed';
import { inventoryValue, netWorth } from './selectors';
import { runShopDay } from './shop';
import { createRng } from './rng';
import { createInitialState, type GameState } from './state';
import { storageCapacity, storageUsed } from './storage';

const data = getGameData();
const HOME = 'region.mulbitnaru';
const SOL = 'region.soljae';

function g4(change: (s: GameState) => void = () => {}): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'region', now: 0 }));
  s.player.gradeId = 'grade.g4';
  s.player.money = 5000;
  change(s);
  return s;
}
const lot = (itemId: string, qty: number, age = 0) => ({ itemId, qty, age, quality: 0 });
const rejectOf = (s: GameState, action: Parameters<typeof reduce>[1]) => {
  const e = reduce(s, action, data).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};

describe('지역 이동 (M4-01)', () => {
  it('고른 짐만 싣고 가고, 남은 물건은 떠난 지역 창고에 남는다', () => {
    const s = g4((x) => (x.inventory = [lot('fish.mackerel', 10), lot('ore.iron', 6)]));
    const cargo = [{ itemId: 'fish.mackerel', age: 0, quality: 0, qty: 7 }];
    const plan = planTrip(s, data, SOL, cargo)!;
    const route = data.regionById[HOME]!.travel.find((r) => r.to === SOL)!;
    expect(plan).toMatchObject({ hours: route.hours, volume: 7 });
    expect(plan.fare).toBe(Math.ceil(route.fare + 7 * route.farePerVolume));

    const { state, events } = reduce(s, { type: 'travel/go', to: SOL, cargo }, data);
    expect(events[0]).toMatchObject({ type: 'travel/arrived', from: HOME, to: SOL, units: 7 });
    expect(state.player.regionId).toBe(SOL);
    expect(state.inventory).toEqual([lot('fish.mackerel', 7)]);
    expect(state.depots).toEqual({ [HOME]: [lot('fish.mackerel', 3), lot('ore.iron', 6)] });
    expect(state.clock.hour).toBe(s.clock.hour + plan.hours);
    expect(state.player.money).toBe(5000 - plan.fare);
    expect(state.today.spent).toBe(plan.fare);
    // 떠난 곳의 시세를 적어 둔다
    expect(state.visits[HOME]!.day).toBe(1);
    expect(state.visits[HOME]!.prices['fish.mackerel']).toBe(
      s.market[HOME]!['fish.mackerel']!.history[0],
    );
    expect(state.visits[SOL]).toBeUndefined();

    // 돌아오면 남긴 물건이 다시 지금 창고가 된다
    const back = reduce(state, { type: 'travel/go', to: HOME }, data).state;
    expect(back.inventory).toEqual([lot('fish.mackerel', 3), lot('ore.iron', 6)]);
    expect(back.depots).toEqual({ [SOL]: [lot('fish.mackerel', 7)] });
    expect(allStocks(back).flatMap((x) => x.lots)).toHaveLength(3);
  });

  it('떠날 수 없는 까닭: 등급·적재량·도착지 창고·시간·운임·판 도중·모자란 짐', () => {
    const cargo = (qty: number, itemId = 'ore.iron') => [{ itemId, age: 0, quality: 0, qty }];
    const s = g4((x) => (x.inventory = [lot('ore.iron', 200)]));
    const cap = planTrip(s, data, SOL)!.capacity;
    expect(tripBlock(s, data, SOL, cargo(cap))).toBeNull();
    expect(tripBlock(s, data, SOL, cargo(cap + 1))).toBe('cargo-limit');
    expect(tripBlock(s, data, SOL, cargo(0))).toBe('invalid-amount');
    expect(tripBlock(s, data, HOME)).toBe('no-route');
    expect(tripBlock(s, data, 'region.nowhere')).toBe('no-route');
    const g3 = g4((x) => (x.player.gradeId = 'grade.g3'));
    expect(tripBlock(g3, data, SOL)).toBe('locked');
    const late = g4((x) => (x.clock.hour = data.game.calendar.dayEndHour - 1));
    expect(tripBlock(late, data, SOL)).toBe('not-enough-time');
    expect(
      tripBlock(
        g4((x) => (x.player.money = 0)),
        data,
        SOL,
      ),
    ).toBe('not-enough-money');
    const full = g4((x) => {
      x.inventory = [lot('ore.iron', 5)];
      x.depots[SOL] = [lot('ore.coal', storageCapacity(x, data, SOL))];
    });
    expect(tripBlock(full, data, SOL, cargo(1))).toBe('depot-full');
    expect(tripBlock(full, data, SOL)).toBeNull();
    const busy = g4(
      (x) => (x.jobs.active = { jobId: 'job.fishing', zoneId: 'zone.dock', day: 1, hour: 8 }),
    );
    expect(tripBlock(busy, data, SOL)).toBe('job-in-progress');
    expect(rejectOf(s, { type: 'travel/go', to: SOL, cargo: cargo(1, 'ore.coal') })).toBe(
      'not-enough-items',
    );
  });

  it('창고 용량은 지역마다 따로고, 재고 평가는 물건이 있는 지역의 시세로 한다', () => {
    const s = g4((x) => {
      x.inventory = [lot('ore.iron', 10)];
      x.depots[SOL] = [lot('ore.iron', 10)];
      for (const r of [HOME, SOL]) x.market[r]!['ore.iron']!.x = 0;
    });
    const ratio = data.regionById[SOL]!.storageRatio;
    expect(storageCapacity(s, data, SOL)).toBe(Math.floor(storageCapacity(s, data) * ratio));
    expect(storageUsed(s, data)).toBe(10);
    expect(storageUsed(s, data, SOL)).toBe(10);
    const k = data.game.netWorth.inventoryRatio;
    const at = (r: string) => Math.floor(regionalBasePrice(data, r, 'ore.iron') * 10 * k);
    expect(at(SOL)).toBeLessThan(at(HOME));
    expect(inventoryValue(s, data)).toBe(at(HOME) + at(SOL));
    // 빈손으로 오가면 순자산은 운임만큼만 준다
    const plan = planTrip(s, data, SOL)!;
    const after = reduce(s, { type: 'travel/go', to: SOL }, data).state;
    expect(netWorth(after, data)).toBe(netWorth(s, data) - plan.fare);
  });

  it('다른 지역 창고의 물건도 정산 때 똑같이 상한다', () => {
    const s = g4((x) => (x.depots[SOL] = [lot('fish.goby', 4, 3), lot('fish.goby', 2)]));
    const { state } = reduce(s, { type: 'day/sleep' }, data);
    expect(state.depots[SOL]).toEqual([lot('fish.goby', 2, 1)]);
    expect(state.lastReport!.spoiled).toEqual([{ itemId: 'fish.goby', qty: 4 }]);
  });

  it('주인이 떠나 있어도 가게는 가게가 있는 지역 창고에서 판다', () => {
    const s = g4((x) => {
      x.player.regionId = SOL;
      x.inventory = [lot('ore.iron', 3)];
      x.depots[HOME] = [lot('ore.iron', 40)];
      x.shop = {
        spotId: 'spot.naru_alley',
        slots: [{ itemId: 'ore.iron', quality: 0, price: 10 }, null, null],
        clerk: true,
      };
    });
    const report = runShopDay(s, data, createRng('shop-away'))!;
    expect(report.slots[0]!.sold).toBeGreaterThan(0);
    expect(s.inventory).toEqual([lot('ore.iron', 3)]);
    expect(stockAt(s, HOME)[0]!.qty).toBe(40 - report.slots[0]!.sold);
  });

  it('의뢰·밭은 그 지역에서만 하고, 의뢰 보수는 어디에 있든 같다', () => {
    const home = g4();
    const away = g4((x) => {
      x.player.regionId = SOL;
      x.stats['money.earned'] = 1500;
    });
    expect(questBoard(away, data)).toEqual(questBoard(home, data));
    const key = questBoard(home, data)[0]!.key;
    expect(rejectOf(away, { type: 'quest/accept', key })).toBe('wrong-region');
    expect(rejectOf(away, { type: 'farm/harvest' })).toBe('wrong-region');
    expect(rejectOf(away, { type: 'farm/sow', cropId: 'crop.radish', plots: 1 })).toBe(
      'wrong-region',
    );
    expect(rejectOf(home, { type: 'quest/accept', key })).toBeNull();
  });

  it('솔재 특산물은 솔재에서만 사들일 수 있고, 솔재가 열린 뒤에 시세표에 보인다 (M4-02)', () => {
    const home = g4();
    const away = g4((x) => (x.player.regionId = SOL));
    const specialties = data.regionById[SOL]!.specialties;
    const local = data.items.filter((i) => specialties.includes(i.category) && !i.wild);
    expect(local.length).toBeGreaterThanOrEqual(5);
    for (const item of local) {
      expect(isBuyable(home, data, item.id)).toBe(false);
      expect(isBuyable(away, data, item.id)).toBe(true);
      expect(isItemKnown(home, data, item.id)).toBe(true);
      expect(
        isItemKnown(
          g4((x) => (x.player.gradeId = 'grade.g3')),
          data,
          item.id,
        ),
      ).toBe(false);
      // 솔재에서 사서 물빛나루에 파는 것이 사고파는 차이와 수수료를 넘는다
      const buy = regionalBasePrice(data, SOL, item.id) * (1 + data.market.buy.spread);
      expect(regionalBasePrice(data, HOME, item.id) * (1 - data.market.fee)).toBeGreaterThan(buy);
    }
  });

  it('솔재에서도 노가다를 할 수 있다: 막장·통나무 짐·좌판 (M4-02)', () => {
    const away = g4((x) => {
      x.player.regionId = SOL;
      x.tools.owned.push('tool.carrier.cart');
      x.tools.equipped['slot.carrier'] = 'tool.carrier.cart';
    });
    const start = (jobId: string, zoneId: string) =>
      rejectOf(away, { type: 'job/start', jobId, zoneId });
    expect(start('job.mining', 'mine.soljae_pit')).toBeNull();
    expect(start('job.carry', 'errand.timber')).toBeNull();
    expect(start('job.fishing', 'zone.dock')).toBe('locked');
    expect(start('job.mining', 'mine.backhill')).toBe('locked');
  });

  it('다른 지역 시세는 마지막으로 본 값과 소식지로만 안다 (M4-03)', () => {
    const { interval, items } = data.market.newsletter;
    let s = g4();
    // 첫 소식지 전, 가 본 적 없음 → 모름
    expect(data.items.every((i) => knownPrice(s, data, SOL, i.id) === null)).toBe(true);
    const sleep = () => (s = reduce(s, { type: 'day/sleep' }, data).state);
    while (s.clock.day < interval) sleep();
    const listed = newsletterItems(s, data, SOL);
    expect(new Set(listed).size).toBe(items);
    const issuedPrice = Object.fromEntries(
      listed.map((id) => [id, displayPrice(s, data, SOL, id)]),
    );
    sleep();
    for (const id of listed) {
      expect(knownPrice(s, data, SOL, id)).toEqual({
        price: issuedPrice[id],
        day: interval,
        source: 'news',
      });
    }
    // 다녀오면 모든 물건 값을 알고, 그날 값 그대로 남는다
    s = reduce(s, { type: 'travel/go', to: SOL }, data).state;
    const seen = displayPrice(s, data, SOL, 'herb.pine_nut');
    s = reduce(s, { type: 'travel/go', to: HOME }, data).state;
    const visitDay = s.clock.day;
    sleep();
    expect(knownPrice(s, data, SOL, 'herb.pine_nut')).toEqual({
      price: seen,
      day: visitDay,
      source: 'visit',
    });
  });

  it('짐 어림값은 그 지역에서 실제로 팔 때 받는 돈과 같다(시세가 그대로일 때)', () => {
    const cargo = [{ itemId: 'herb.pine_nut', age: 0, quality: 0, qty: 12 }];
    const s = g4((x) => {
      x.player.regionId = SOL;
      x.inventory = [lot('herb.pine_nut', 12)];
      x.visits[HOME] = { day: 1, prices: { 'herb.pine_nut': 130 } };
      const cell = x.market[HOME]!['herb.pine_nut']!;
      cell.x = Math.log(130 / regionalBasePrice(data, HOME, 'herb.pine_nut'));
      x.meta.seed = quietSeed(data, 1);
    });
    const est = estimateSale(s, data, HOME, cargo);
    const real = quoteSale(s, data, 'herb.pine_nut', 0, 12, HOME).net;
    expect(Math.abs(est.revenue - real)).toBeLessThanOrEqual(1);
    expect(estimateSale(s, data, HOME, [{ ...cargo[0]!, itemId: 'ore.iron' }])).toEqual({
      revenue: 0,
      unknown: 12,
    });
  });

  it('운송 수단이 좋을수록 많이 싣고, 달구지는 더 빠르고 싸다 (M4-03)', () => {
    const plans = [null, 'tool.vehicle.handcart', 'tool.vehicle.oxcart'].map((id) =>
      planTrip(
        g4((x) => {
          if (!id) return;
          x.tools.owned.push(id);
          x.tools.equipped['slot.vehicle'] = id;
        }),
        data,
        SOL,
        [{ itemId: 'ore.iron', age: 0, quality: 0, qty: 20 }],
      )!,
    );
    expect(plans[1]!.capacity).toBeGreaterThan(plans[0]!.capacity * 2);
    expect(plans[2]!.capacity).toBeGreaterThan(plans[1]!.capacity * 2);
    expect(plans[2]!.hours).toBeLessThan(plans[1]!.hours);
    expect(plans[2]!.fare).toBeLessThan(plans[1]!.fare);
  });
});

describe('먼물섬 (M6-03)', () => {
  const ISLE = 'region.meonmul';
  const g5 = (wins: number) =>
    g4((s) => {
      s.player.gradeId = 'grade.g5';
      s.explore['trail.grotto'] = { trips: 1, best: 4, dry: 0, wins, tired: 0 };
    });

  it('큰상인이 여울 이무기를 이겨야 배를 탄다', () => {
    expect(tripBlock(g5(0), data, ISLE)).toBe('locked');
    expect(tripBlock(g5(1), data, ISLE)).toBeNull();
    // 솔재에서 섬으로 바로 가는 길은 없다
    const away = g5(1);
    away.player.regionId = SOL;
    expect(tripBlock(away, data, ISLE)).toBe('no-route');
  });

  it('생선은 섬에서 싸고 뭍에서 온 채소·연장은 비싸다', () => {
    const mul = data.regionById[ISLE]!.priceMultipliers;
    expect(mul['fish']).toBeLessThan(1);
    for (const c of ['crop', 'craft', 'ware']) expect(mul[c]).toBeGreaterThan(1);
  });

  it('먼바다는 등대를 지어야 열리고, 먼바다 낚싯대라야 다랑어를 끌어올린다', () => {
    const zone = data.zoneById['zone.offshore']!;
    expect(zone.unlock).toEqual({ project: 'project.lighthouse' });
    const top = Math.max(...zone.catches.map((c) => c.power));
    const base = data.statById['fishing.maxPower']!.default;
    const power = (id: string) => {
      const e = data.toolById[id]!.effects.find((x) => x.stat === 'fishing.maxPower');
      return base + (e && 'add' in e ? e.add : 0);
    };
    expect(power('tool.rod.carbon')).toBeLessThan(top);
    expect(power('tool.rod.offshore')).toBeGreaterThanOrEqual(top);
  });
});
