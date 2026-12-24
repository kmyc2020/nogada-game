/** M3-06: 가게 — 빌리기·진열·점원, 정산 자동 판매(포아송 손님·지불 의사), 임대료·일당, 평판, 가격-이익 최적점 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { referencePrice } from './market';
import { reduce } from './reducer';
import { createRng } from './rng';
import {
  buyProbability,
  expectedSlotSales,
  maxShopPrice,
  normalCdf,
  poisson,
  shopCustomerRate,
  shopStock,
} from './shop';
import { createInitialState, type GameState } from './state';
import type { Action } from './actions';
import { makeHagglePlan, shopExtraCustomers } from './jobs/haggle';
import { quietSeed } from './testing/quietSeed';

const data = getGameData();
const alley = data.spotById['spot.naru_alley']!;
const ITEM = 'fish.mackerel';

const fresh = (seed = 'shop', grade = 'grade.g3', money = 100_000): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = grade;
  s.player.money = money;
  return s;
};
const act = (s: GameState, a: Action) => reduce(s, a, data);
const run = (s: GameState, ...actions: Action[]) => actions.reduce((x, a) => act(x, a).state, s);
const reason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const sleep = (s: GameState) => act(s, { type: 'day/sleep' }).state;
const price = (s: GameState, k: number) =>
  Math.round(referencePrice(s, data, alley.region, ITEM) * k);

/** 가게를 빌리고 칸 0에 고등어를 k배 값에 올린 상태 */
const opened = (k: number, stock = 200, clerk = true, seed = 'shop'): GameState => {
  let s = fresh(seed);
  if (stock > 0) s.inventory.push({ itemId: ITEM, qty: stock, age: 0, quality: 0 });
  s = run(s, { type: 'shop/rent', spotId: alley.id });
  s = run(s, { type: 'shop/set-slot', slot: 0, itemId: ITEM, quality: 0, price: price(s, k) });
  if (clerk) s = run(s, { type: 'shop/hire' });
  return s;
};

describe('빌리기·진열·점원', () => {
  it('G3 전에는 잠겨 있고, 다른 지역·이미 빌린 경우를 거부한다', () => {
    expect(reason(act(fresh('a', 'grade.g2'), { type: 'shop/rent', spotId: alley.id }))).toBe(
      'locked',
    );
    expect(reason(act(fresh(), { type: 'shop/rent', spotId: 'spot.none' }))).toBe('unknown-spot');
    const s = run(fresh(), { type: 'shop/rent', spotId: alley.id });
    expect(s.shop).toEqual({ spotId: alley.id, slots: [null, null, null], clerk: false });
    expect(reason(act(s, { type: 'shop/rent', spotId: alley.id }))).toBe('shop-rented');
    const far = fresh();
    far.player.regionId = 'region.elsewhere';
    expect(reason(act(far, { type: 'shop/rent', spotId: alley.id }))).toBe('wrong-region');
  });

  it('진열 값은 1 이상, 기준가 × 상한 배율 이하이고 칸 번호를 확인한다', () => {
    const s = run(fresh(), { type: 'shop/rent', spotId: alley.id });
    const max = maxShopPrice(data, ITEM, 0);
    const set = (slot: number, p: number) =>
      act(s, { type: 'shop/set-slot', slot, itemId: ITEM, quality: 0, price: p });
    expect(reason(set(0, 0))).toBe('bad-price');
    expect(reason(set(0, max + 1))).toBe('bad-price');
    expect(reason(set(3, 10))).toBe('unknown-slot');
    expect(set(2, max).state.shop.slots[2]).toEqual({ itemId: ITEM, quality: 0, price: max });
    const cleared = run(set(2, max).state, { type: 'shop/clear-slot', slot: 2 });
    expect(cleared.shop.slots[2]).toBeNull();
  });

  it('점원 고용·내보내기, 가게를 비우면 진열과 점원도 없어진다', () => {
    let s = run(fresh(), { type: 'shop/rent', spotId: alley.id }, { type: 'shop/hire' });
    expect(s.shop.clerk).toBe(true);
    expect(reason(act(s, { type: 'shop/hire' }))).toBe('clerk-hired');
    s = run(s, { type: 'shop/close' });
    expect(s.shop).toEqual({ spotId: null, slots: [], clerk: false });
    expect(reason(act(s, { type: 'shop/hire' }))).toBe('no-shop');
  });
});

describe('정산 판매', () => {
  it('점원이 없으면 팔지 않고 임대료만 낸다', () => {
    const s = opened(1, 50, false);
    const next = sleep(s);
    const r = next.lastReport!.shop!;
    expect(r).toMatchObject({ open: false, customers: 0, revenue: 0, rent: alley.rent, wage: 0 });
    expect(shopStock(next, data, ITEM, 0)).toBe(50);
    expect(next.player.money).toBe(s.player.money - alley.rent);
  });

  it('점원이 있으면 손님에게 팔고, 판 만큼 재고가 줄고 돈·장터 압력이 는다', () => {
    const s = opened(0.9);
    const next = sleep(s);
    const r = next.lastReport!.shop!;
    expect(r.open).toBe(true);
    expect(r.customers).toBeGreaterThan(0);
    const line = r.slots[0]!;
    expect(line.visitors + r.browsed).toBe(r.customers);
    expect(line.sold).toBeGreaterThan(0);
    expect(line.revenue).toBe(line.sold * line.price);
    expect(shopStock(next, data, ITEM, 0)).toBe(200 - line.sold);
    expect(next.player.money).toBe(s.player.money + r.revenue - alley.rent - data.shop.clerk.wage);
    expect(next.stats['shop.sold']).toBe(line.sold);
  });

  it('같은 시드·같은 상태면 판매가 같다(결정론)', () => {
    expect(sleep(opened(1.1)).lastReport!.shop).toEqual(sleep(opened(1.1)).lastReport!.shop);
  });

  it('재고가 없으면 놓친 손님으로 남고, 너무 비싸면 비싸서 놓친다', () => {
    const empty = sleep(opened(1, 0)).lastReport!.shop!.slots[0]!;
    expect(empty.sold).toBe(0);
    expect(empty.missedStock).toBe(empty.visitors);
    const dear = sleep(opened(4)).lastReport!.shop!.slots[0]!;
    expect(dear.sold).toBe(0);
    expect(dear.missedPrice).toBe(dear.visitors);
  });

  it('임대료·일당은 현금이 모자라면 예금에서, 그래도 모자라면 가게를 비운다', () => {
    const s = structuredClone(opened(4, 0));
    s.player.money = 100;
    s.bank.deposit = 1000;
    const paid = sleep(s);
    const due = alley.rent + data.shop.clerk.wage;
    expect(paid.player.money + paid.bank.deposit).toBe(1100 - due + paid.lastReport!.interest);
    expect(paid.shop.spotId).toBe(alley.id);
    const broke = structuredClone(opened(4, 0));
    broke.player.money = 10;
    const out = sleep(broke);
    expect(out.lastReport!.shop!.evicted).toBe(true);
    expect(out.shop.spotId).toBeNull();
    expect(out.player.money).toBe(10);
  });

  it('바가지에 많이 팔면 평판이 내려가고, 적정 값이면 오른다', () => {
    // 지불 의사가 넉넉한 경우를 만들기 위해 시세의 1.7배·0.9배로 여러 날 돌려 본다
    let gouge = 0;
    let fair = 0;
    for (let i = 0; i < 20; i++) {
      gouge += sleep(opened(1.7, 200, true, `g${i}`)).lastReport!.shop!.reputation;
      fair += sleep(opened(0.9, 200, true, `f${i}`)).lastReport!.shop!.reputation;
    }
    expect(gouge).toBeLessThan(0);
    expect(fair).toBeGreaterThan(0);
  });
});

describe('판매 모델', () => {
  it('정규 누적분포와 포아송 평균', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1)).toBeCloseTo(0.1587, 3);
    const rng = createRng('poisson');
    let sum = 0;
    for (let i = 0; i < 4000; i++) sum += poisson(rng, 8);
    expect(sum / 4000).toBeCloseTo(8, 0);
  });

  it('살 확률은 값이 오를수록 줄고, 손님 수는 유동 인구·장날을 따른다', () => {
    expect(buyProbability(data, 100, 50)).toBeGreaterThan(buyProbability(data, 100, 100));
    expect(buyProbability(data, 100, 100)).toBeGreaterThan(buyProbability(data, 100, 150));
    const s = fresh();
    const main = data.spotById['spot.naru_main']!;
    expect(shopCustomerRate(s, data, main)).toBeCloseTo(
      shopCustomerRate(s, data, alley) * main.traffic,
    );
  });

  it('가격-이익 곡선에 내부 최적점이 있다(너무 싸거나 비싸면 이익 감소)', () => {
    const s = fresh();
    const unit = 100;
    const cost = 90; // 장터에 팔면 받을 값(기회비용)
    const profit = (k: number) =>
      (unit * k - cost) * expectedSlotSales(s, data, alley, unit, unit * k);
    const ks = Array.from({ length: 41 }, (_, i) => 0.8 + i * 0.03);
    const values = ks.map(profit);
    const best = values.indexOf(Math.max(...values));
    expect(best).toBeGreaterThan(0);
    expect(best).toBeLessThan(ks.length - 1);
    expect(ks[best]).toBeGreaterThan(1);
  });
});

describe('가게 보기(M3-07, 흥정 재사용)', () => {
  const STALL = 'stall.shop_alley';

  it('그 가게를 빌려야 시작할 수 있다', () => {
    const s = fresh(quietSeed(data, 2, 'tend'));
    s.inventory.push({ itemId: ITEM, qty: 10, age: 0, quality: 0 });
    expect(reason(act(s, { type: 'job/start', jobId: 'job.haggle', zoneId: STALL }))).toBe(
      'no-shop',
    );
    const rented = run(s, { type: 'shop/rent', spotId: alley.id });
    const r = act(rented, { type: 'job/start', jobId: 'job.haggle', zoneId: STALL });
    expect(r.events[0]).toMatchObject({ type: 'job/started', zoneId: STALL });
  });

  it('진열 칸은 가게 칸 수이고, 손님이 좌판보다 많이 온다', () => {
    const s = run(fresh(quietSeed(data, 2, 'tend')), { type: 'shop/rent', spotId: alley.id });
    const [lo, hi] = data.jobs.haggle.params.customers;
    const extra = shopExtraCustomers(data, STALL);
    expect(extra).toBe(Math.round(data.shop.tending.extraCustomers * alley.traffic));
    expect(extra).toBeGreaterThan(0);
    expect(shopExtraCustomers(data, 'stall.ferry_market')).toBe(0);
    for (let hour = 8; hour < 20; hour++) {
      const plan = makeHagglePlan(s, data, STALL, 1, hour);
      expect(plan.slots).toBe(alley.slots);
      // 까다로운 손님(M9-30a)은 이 수에 들지 않는다
      const plain = plan.customers.filter((c) => !c.fussy).length;
      expect(plan.customers.length - plain).toBe(data.jobs.haggle.params.fussy.perDay);
      expect(plain).toBeGreaterThanOrEqual(lo + extra);
      expect(plain).toBeLessThanOrEqual(hi + extra);
    }
  });
});
