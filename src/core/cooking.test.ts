/** M8-02b: 요리 — 재료로 정해지는 음식과 등급, 불 보기, 먹은 날의 효과 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  cookableLots,
  dishEffects,
  dishFor,
  dishOf,
  groupOf,
  makeFirePlan,
  replayFire,
  tierFor,
} from './cooking';
import { computeStats } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { STAT } from './statIds';
import { playFire } from './testing/cookBot';
import { hoursLeftOf } from './time';
import { firstRoundRate } from './variety';

const data = getGameData();
const { cooking } = data;

function kitchen(change: (s: GameState) => void = () => {}): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'cook', now: 0 }));
  s.stats['money.earned'] = 5000;
  s.inventory = [
    { itemId: 'fish.goby', age: 0, quality: 0, qty: 3 },
    { itemId: 'fish.horse_mackerel', age: 1, quality: 0, qty: 3 },
  ];
  change(s);
  return s;
}
const pick = (itemId: string, age = 0, quality = 0) => ({ itemId, age, quality });
const three = [pick('fish.goby'), pick('fish.goby'), pick('fish.horse_mackerel', 1)];
const best = (s: GameState, dish: string) => playFire(makeFirePlan(s, data, dish), 0);
const withMeal = (itemId: string, tier: number) =>
  kitchen((s) => void (s.kitchen.meal = { day: s.clock.day, itemId, tier }));

describe('음식 정하기', () => {
  it('재료의 종류가 음식을 정하고, 어디에도 안 맞으면 잡탕이다', () => {
    const name = (...ids: string[]) => dishFor(data, ids).item;
    expect(name('fish.goby', 'fish.goby', 'fish.horse_mackerel')).toBe('meal.grilled_fish');
    expect(name('fish.goby', 'fish.goby', 'supply.riceball')).toBe('meal.fish_porridge');
    expect(name('supply.riceball', 'supply.riceball', 'fish.goby')).toBe('meal.hotpot');
  });

  it('음식마다 그 음식이 나오는 재료가 있다', () => {
    const sample = (g: string) => data.items.find((i) => groupOf(data, i.id)?.id === g)!.id;
    for (const d of cooking.dishes) {
      const ids = Object.entries(d.needs).flatMap(([g, n]) => Array.from({ length: n }, () => g));
      while (ids.length < cooking.slots) ids.push(ids[0] ?? 'grain');
      expect(dishFor(data, ids.map(sample)).item).toBe(d.item);
    }
  });

  it('광석·음식처럼 못 먹는 것과 상한 것은 재료가 아니다', () => {
    expect(groupOf(data, 'meal.hotpot')).toBeNull();
    expect(data.items.filter((i) => i.category === 'ore').map((i) => groupOf(data, i.id))).toEqual(
      data.items.filter((i) => i.category === 'ore').map(() => null),
    );
    const s = kitchen((x) => void (x.inventory[0]!.age = 30));
    expect(cookableLots(s, data).map((l) => l.itemId)).toEqual(['fish.horse_mackerel']);
  });

  it('비싼 재료일수록, 불을 잘 볼수록 등급이 높고, 등급이 높을수록 효과가 세다', () => {
    const mins = cooking.tiers.map((t) => t.min);
    expect(mins.map((m) => tierFor(data, m, 0))).toEqual(mins.map((_, i) => i));
    const nearly = mins[1]! - 1;
    expect(tierFor(data, nearly, 0)).toBe(0);
    expect(tierFor(data, nearly, 1)).toBe(1);
    for (const d of cooking.dishes) {
      expect(dishEffects(d, 0).length).toBeGreaterThan(0);
      for (const e of d.effects) {
        const v = 'add' in e ? e.add : e.mul;
        expect([...v].sort((a, b) => a - b)).toEqual(v);
        expect(v.at(-1)).toBeGreaterThan(v[0]!);
      }
    }
  });
});

describe('불 보기', () => {
  const plan = makeFirePlan(kitchen(), data, 'meal.grilled_fish');
  it('반 초 늦게 알아차려도 좋은 점수가 나오고, 손을 놓고 있으면 0점이다', () => {
    expect(replayFire(plan, playFire(plan, 0))).toBe(1);
    expect(replayFire(plan, playFire(plan, 30))).toBeGreaterThan(0.7);
    expect(replayFire(plan, { presses: [] })).toBeLessThan(0.05);
  });
  it('말이 안 되는 기록은 받지 않는다', () => {
    for (const bad of [null, {}, { presses: [5, 5] }, { presses: [-1] }, { presses: [1.5] }])
      expect(replayFire(plan, bad)).toBeNull();
  });
});

describe('cook/make · meal/eat', () => {
  it('재료를 쓰고 음식이 창고에 생기며 음식 책에 남는다. 시간은 흐르지 않는다', () => {
    const s = kitchen();
    const { state, events } = reduce(
      s,
      { type: 'cook/make', picks: three, result: best(s, 'meal.grilled_fish') },
      data,
    );
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'cook/made', itemId: 'meal.grilled_fish', fresh: true }),
    );
    expect(state.inventory).toEqual([
      { itemId: 'fish.goby', age: 0, quality: 0, qty: 1 },
      { itemId: 'fish.horse_mackerel', age: 1, quality: 0, qty: 2 },
      { itemId: 'meal.grilled_fish', age: 0, quality: 0, qty: 1 },
    ]);
    expect(state.kitchen.known).toEqual({ 'meal.grilled_fish': 0 });
    expect(state.clock).toEqual(s.clock);
  });

  it('만들어 본 음식만 맡겨 둘 수 있다', () => {
    const s = kitchen();
    const auto = { type: 'cook/make', picks: three, result: null } as const;
    expect(reduce(s, auto, data).events[0]).toMatchObject({ reason: 'invalid-result' });
    const knows = kitchen((x) => void (x.kitchen.known['meal.grilled_fish'] = 0));
    expect(reduce(knows, auto, data).events[0]).toMatchObject({ type: 'cook/made', fresh: false });
  });

  it('안 되는 요리는 창고를 건드리지 않는다', () => {
    const s = kitchen();
    const result = best(s, 'meal.grilled_fish');
    const goby = pick('fish.goby');
    const cases = [
      [s, [goby, goby], 'invalid-amount'],
      [s, [goby, goby, pick('ore.none')], 'unknown-item'],
      [s, [goby, goby, pick('fish.goby', 3)], 'not-enough-items'],
      [kitchen((x) => void (x.stats['money.earned'] = 0)), three, 'locked'],
    ] as const;
    for (const [state, picks, reason] of cases) {
      const r = reduce(state, { type: 'cook/make', picks: [...picks], result }, data);
      expect(r.events).toEqual([expect.objectContaining({ type: 'action/rejected', reason })]);
      expect(r.state).toBe(state);
    }
  });

  it('하루에 하나만 먹고, 자고 나면 힘이 사라진다', () => {
    const s = kitchen((x) => {
      x.inventory = [{ itemId: 'meal.grilled_fish', age: 1, quality: 2, qty: 2 }];
    });
    const eat = { type: 'meal/eat', itemId: 'meal.grilled_fish', age: 1, quality: 2 } as const;
    const base = computeStats(s, data)[STAT.fishingExtraCasts]!;
    const one = reduce(s, eat, data).state;
    expect(computeStats(one, data)[STAT.fishingExtraCasts]).toBe(base + 2);
    expect(reduce(one, eat, data).events[0]).toMatchObject({ reason: 'already-ate' });
    const next = reduce(one, { type: 'day/sleep' }, data).state;
    expect(computeStats(next, data)[STAT.fishingExtraCasts]).toBe(base);
    expect(reduce(next, { ...eat, age: 2 }, data).events[0]).toMatchObject({ type: 'meal/eaten' });
  });

  it('약밥은 하루를 늘리고, 도시락은 첫 판 덤을 키운다', () => {
    const plain = kitchen();
    expect(dishOf(data, 'meal.herb_rice')).toBeDefined();
    expect(hoursLeftOf(withMeal('meal.herb_rice', 3), data)).toBe(hoursLeftOf(plain, data) + 2);
    expect(firstRoundRate(withMeal('meal.lunch_box', 3), data, 'job.fishing')).toBeCloseTo(
      firstRoundRate(plain, data, 'job.fishing') * 2,
    );
  });

  it('팔거나 동료에게 먹일 수 없다', () => {
    const s = kitchen((x) => {
      x.inventory = [{ itemId: 'meal.hotpot', age: 0, quality: 1, qty: 1 }];
    });
    const sell = {
      type: 'market/sell',
      itemId: 'meal.hotpot',
      age: 0,
      quality: 1,
      qty: 1,
    } as const;
    expect(reduce(s, sell, data).events[0]).toMatchObject({ type: 'action/rejected' });
  });
});
