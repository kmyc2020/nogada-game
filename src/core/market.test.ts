import { fateOf } from './calendar';
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { isMarketDay } from './calendar';
import {
  displayPrice,
  initMarket,
  marketDepth,
  priceFactor,
  priceOn,
  quoteSale,
  referencePrice,
} from './market';
import { reduce } from './reducer';
import { SETTLE_STEPS } from './settlement';
import { createInitialState, type GameState } from './state';
import { settleDay } from './time';
import { quietSeed } from './testing/quietSeed';

const data = getGameData();
const REGION = 'region.mulbitnaru';
/** 처음 열흘 동안 사건이 없는 시드(공식 검산용) */
const SEED = quietSeed(data, 10);
const fresh = (seed = SEED) => createInitialState(data, { seed, now: 0 });

/** 시세 변동을 0으로 고정한 상태(공식 검산용) */
function flat(seed = 'flat'): GameState {
  const s = fresh(seed);
  for (const cell of Object.values(s.market[REGION]!)) cell.x = 0;
  return s;
}

function withFish(s: GameState, itemId: string, qty: number, age = 0): GameState {
  s.inventory.push({ itemId, qty, age, quality: 0 });
  return s;
}

describe('시세 공식', () => {
  it('기준가 × 장날 배율 × exp(X), 변동 배율은 구간으로 제한', () => {
    expect(priceOn(data, fateOf(SEED), REGION, 'fish.mackerel', 0, 1)).toBe(30);
    expect(isMarketDay(data, 5)).toBe(true);
    expect(priceOn(data, fateOf(SEED), REGION, 'fish.mackerel', 0, 5)).toBeCloseTo(36);
    expect(priceOn(data, fateOf(SEED), REGION, 'fish.mackerel', Math.log(1.1), 1)).toBeCloseTo(33);
    expect(priceFactor(data, 10)).toBe(data.market.priceFactorRange[1]);
    expect(priceFactor(data, -10)).toBe(data.market.priceFactorRange[0]);
  });

  it('장날에는 시장 깊이도 커진다', () => {
    const on = (day: number) => {
      const s = createInitialState(data, { seed: SEED, now: 0 });
      return { ...s, clock: { ...s.clock, day } };
    };
    expect(marketDepth(on(1), data, 'fish.goby')).toBe(30);
    expect(marketDepth(on(5), data, 'fish.goby')).toBe(45);
    expect(marketDepth(on(1), data, 'junk.driftwood')).toBe(15);
  });
});

describe('새 게임 시세', () => {
  it('모든 지역·물건에 시세가 있고, 시드가 같으면 같다', () => {
    const a = initMarket(data, 'seed-a');
    expect(a).toEqual(initMarket(data, 'seed-a'));
    expect(a).not.toEqual(initMarket(data, 'seed-b'));
    for (const item of data.items.filter((i) => !i.keep)) {
      const cell = a[REGION]![item.id]!;
      expect(cell.pressure).toBe(0);
      expect(cell.history).toHaveLength(1);
      expect(cell.history[0]).toBe(
        Math.round(priceOn(data, fateOf('seed-a'), REGION, item.id, cell.x, 1)),
      );
    }
  });

  it('첫 변동값은 정상 분포(생선 σ/√(1−(1−θ)²) ≈ 0.12)를 따른다', () => {
    const xs = Array.from(
      { length: 3000 },
      (_, i) => initMarket(data, `s${i}`)[REGION]!['fish.goby']!.x,
    );
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    expect(Math.abs(mean)).toBeLessThan(0.01);
    expect(sd).toBeGreaterThan(0.11);
    expect(sd).toBeLessThan(0.13);
  });
});

describe('판매 포화', () => {
  it('적분 수입 공식과 수수료', () => {
    const s = flat();
    const q = quoteSale(s, data, 'fish.mackerel', 0, 10);
    const gross = 30 * 30 * (1 - Math.exp(-10 / 30));
    expect(q.gross).toBe(Math.floor(gross));
    expect(q.net).toBe(Math.floor(gross * 0.97));
    expect(q.fee).toBe(q.gross - q.net);
    expect(q.firstUnit).toBeCloseTo(30);
    expect(q.lastUnit).toBeCloseTo(30 * Math.exp(-9 / 30));
    expect(quoteSale(s, data, 'fish.mackerel', 0, 0).net).toBe(0);
  });

  it('많이 팔수록 1개당 수입이 줄어든다(대량 판매 체감)', () => {
    const s = flat();
    const per = (n: number) => quoteSale(s, data, 'fish.goby', 0, n).averageUnit;
    expect(per(1)).toBeGreaterThan(per(10));
    expect(per(10)).toBeGreaterThan(per(30));
    expect(per(30)).toBeGreaterThan(per(100));
    // 100마리를 한 번에 팔면 시세 기준 매출의 30%도 안 된다
    expect(quoteSale(s, data, 'fish.goby', 0, 100).saturation).toBeLessThan(0.3);
  });

  it('나눠 팔아도 같은 날이면 총수입은 같다(경로 무관), 다음 날 회복 후에는 더 받는다', () => {
    const once = reduce(withFish(flat(), 'fish.mackerel', 20), sell('fish.mackerel', 20), data);
    let split = withFish(flat(), 'fish.mackerel', 20);
    split = reduce(split, sell('fish.mackerel', 10), data).state;
    split = reduce(split, sell('fish.mackerel', 10), data).state;
    expect(Math.abs(split.player.money - once.state.player.money)).toBeLessThanOrEqual(1);

    // 오늘 10마리 → 잠 → 내일 10마리 (신선도 손실이 없는 잡동사니로 비교)
    const base = withFish(flat(), 'junk.driftwood', 20);
    const sameDay = reduce(base, { ...sell('junk.driftwood', 20) }, data).state.player.money;
    let twoDays = reduce(base, sell('junk.driftwood', 10), data).state;
    twoDays = structuredClone(reduce(twoDays, { type: 'day/sleep' }, data).state);
    for (const cell of Object.values(twoDays.market[REGION]!)) cell.x = 0;
    twoDays = reduce(twoDays, sell('junk.driftwood', 10), data).state;
    expect(twoDays.player.money).toBeGreaterThan(sameDay);
  });

  it('신선도 배율이 적용된다', () => {
    const s = flat();
    const a = quoteSale(s, data, 'fish.mackerel', 0, 1).gross;
    const b = quoteSale(s, data, 'fish.mackerel', 2, 1).firstUnit;
    expect(b).toBeCloseTo(30 * 0.7);
    expect(a).toBeGreaterThan(b);
  });
});

function sell(itemId: string, qty: number, age = 0) {
  return { type: 'market/sell' as const, itemId, age, qty };
}

describe('market/sell 액션', () => {
  it('재고를 줄이고 돈·오늘 수입·판매 압력·통계를 늘린다', () => {
    const s0 = withFish(fresh(), 'fish.mackerel', 5);
    const quote = quoteSale(s0, data, 'fish.mackerel', 0, 3);
    const { state, events } = reduce(s0, sell('fish.mackerel', 3), data);
    expect(state.inventory).toEqual([{ itemId: 'fish.mackerel', qty: 2, age: 0, quality: 0 }]);
    expect(state.player.money).toBe(s0.player.money + quote.net);
    expect(state.today.earned).toBe(quote.net);
    expect(state.market[REGION]!['fish.mackerel']!.pressure).toBe(3);
    expect(state.stats['income.market']).toBe(quote.net);
    expect(state.stats['sold.units']).toBe(3);
    expect(events).toEqual([
      {
        type: 'market/sold',
        regionId: REGION,
        itemId: 'fish.mackerel',
        age: 0,
        quality: 0,
        qty: 3,
        revenue: quote.net,
        fee: quote.fee,
      },
    ]);
    // 같은 물건을 이어서 팔면 첫 단가가 내려가 있다
    expect(quoteSale(state, data, 'fish.mackerel', 0, 1).firstUnit).toBeLessThan(quote.firstUnit);
  });

  it('지정한 묶음(경과 일수)에서만 판다', () => {
    const s0 = withFish(withFish(fresh(), 'fish.goby', 2, 0), 'fish.goby', 2, 1);
    const { state } = reduce(s0, sell('fish.goby', 2, 1), data);
    expect(state.inventory).toEqual([{ itemId: 'fish.goby', qty: 2, age: 0, quality: 0 }]);
  });

  it.each([
    ['없는 물건', sell('fish.whale', 1), 'unknown-item'],
    ['0개', sell('fish.goby', 0), 'invalid-amount'],
    ['소수', sell('fish.goby', 1.5), 'invalid-amount'],
    ['재고보다 많이', sell('fish.goby', 6), 'not-enough-items'],
    ['없는 묶음', sell('fish.goby', 1, 2), 'not-enough-items'],
    ['상한 물건', sell('fish.goby', 1, 9), 'spoiled'],
  ] as const)('거부: %s', (_, action, reason) => {
    const s0 = withFish(fresh(), 'fish.goby', 5);
    const { state, events } = reduce(s0, action, data);
    expect(state).toBe(s0);
    expect(events[0]).toMatchObject({ type: 'action/rejected', reason });
  });
});

describe('정산의 시세 갱신', () => {
  it('판매 압력은 하루에 절반 회복하고, 기록은 7일까지 남는다', () => {
    let s = withFish(fresh(), 'fish.goby', 20);
    s = reduce(s, sell('fish.goby', 20), data).state;
    s = reduce(s, { type: 'day/sleep' }, data).state;
    expect(s.market[REGION]!['fish.goby']!.pressure).toBeCloseTo(10);
    for (let i = 0; i < 10; i++) s = reduce(s, { type: 'day/sleep' }, data).state;
    const cell = s.market[REGION]!['fish.goby']!;
    expect(cell.history).toHaveLength(data.market.historyDays);
    expect(cell.history.at(-1)).toBe(displayPrice(s, data, REGION, 'fish.goby'));
  });

  it('시세 변동은 플레이어 행동과 무관하다(같은 시드면 팔든 안 팔든 같은 X)', () => {
    let a = withFish(fresh('same'), 'fish.goby', 30);
    let b = fresh('same');
    a = reduce(a, sell('fish.goby', 30), data).state;
    for (let i = 0; i < 5; i++) {
      a = reduce(a, { type: 'day/sleep' }, data).state;
      b = reduce(b, { type: 'day/sleep' }, data).state;
    }
    for (const item of data.items.filter((i) => !i.keep)) {
      expect(a.market[REGION]![item.id]!.x).toBe(b.market[REGION]![item.id]!.x);
    }
  });

  it('장날에는 시세가 오르고 다음 날 돌아온다', () => {
    let s = flat('marketday');
    const xs: number[] = [];
    const prices: number[] = [];
    for (let day = 1; day <= 6; day++) {
      xs.push(s.market[REGION]!['fish.mackerel']!.x);
      prices.push(referencePrice(s, data, REGION, 'fish.mackerel'));
      s = reduce(s, { type: 'day/sleep' }, data).state;
    }
    // 장날(5일) 시세 = 변동만 반영한 값 × 1.2
    expect(prices[4]).toBeCloseTo(30 * priceFactor(data, xs[4]!) * 1.2);
    expect(prices[5]).toBeCloseTo(30 * priceFactor(data, xs[5]!));
  });

  it('평균 회귀: 오래 돌려도 X의 평균은 0 근처, 표준편차는 정상값 근처', () => {
    const s = fresh('long');
    const xs: number[] = [];
    for (let i = 0; i < 3000; i++) {
      settleDay(s, data, SETTLE_STEPS);
      xs.push(s.market[REGION]!['fish.mackerel']!.x);
      s.inventory = [];
    }
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(sd).toBeGreaterThan(0.09);
    expect(sd).toBeLessThan(0.15);
  });

  it('시세 상태가 없는 물건(나중에 추가된 콘텐츠)도 정산 때 만들어진다', () => {
    const s = fresh();
    delete s.market[REGION]!['fish.goby'];
    expect(referencePrice(s, data, REGION, 'fish.goby')).toBe(12);
    settleDay(s, data, SETTLE_STEPS);
    expect(s.market[REGION]!['fish.goby']!.history.length).toBeGreaterThan(0);
  });
});
