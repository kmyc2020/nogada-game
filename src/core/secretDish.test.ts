/** M8-10a: 비법 음식 서른, 두 그릇 상, 천하일미, 늘어난 섞어 심기 짝 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combos, dishPicks, secretPicks } from './combos';
import {
  dishEffects,
  dishFor,
  dishOf,
  FULL_MATCH,
  picksValue,
  planCook,
  secretKnown,
  secretMatch,
  tierFor,
  type Ingredient,
} from './cooking';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const COOK = data.fameByCategory.meal!.id;
const { secrets, tiers } = data.cooking;
const cook = (tier: number, seed = 'cook'): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.stats['money.earned'] = 100_000;
  if (tier > 0) s.fame.points[COOK] = data.fame.tiers[tier - 1]!.min;
  return s;
};
const pick = (itemId: string): Ingredient => ({ itemId, age: 0, quality: 0 });
const boil = (s: GameState, ids: readonly string[]) => {
  s.inventory = ids.map((itemId) => ({ itemId, qty: 1, age: 0, quality: 0 }));
  return reduce(s, { type: 'cook/make', picks: ids.map(pick), result: { presses: [] } }, data);
};
const madeOf = (r: ReturnType<typeof reduce>) => {
  const e = r.events.find((x) => x.type === 'cook/made');
  if (e?.type !== 'cook/made') throw new Error(JSON.stringify(r.events));
  return e;
};
const rare = secrets.find((s) => s.tier === 2)!;
const epic = secrets.find((s) => s.tier === 3)!;

describe('비법 음식', () => {
  it('서른 가지이고, 전설 요리사는 재료 셋을 맞추면 모두 끓인다', () => {
    expect(
      secrets
        .map((s) => s.tier)
        .sort()
        .join(''),
    ).toBe('2'.repeat(16) + '3'.repeat(10) + '4444');
    for (const s of secrets) {
      const e = madeOf(boil(cook(3), [...s.items].reverse()));
      expect(e.itemId, s.item).toBe(s.item);
      expect(e.tier).toBeGreaterThanOrEqual(s.tier);
    }
  });

  it('같은 재료로 끓인 여느 음식의 힘을 그대로 갖고 하나가 더 붙는다', () => {
    for (const s of secrets) {
      const base = dishEffects(dishFor(data, s.items), s.tier);
      const mine = dishEffects(dishOf(data, s.item)!, s.tier);
      expect(mine.slice(0, base.length), s.item).toEqual(base);
      expect(mine.length).toBe(base.length + s.effects.length);
    }
  });

  it('둘만 맞으면 여느 음식이 나오고 맞은 재료가 비법 책에 남는다', () => {
    const [a, b] = rare.items;
    const r = boil(cook(0), [a!, b!, 'loot.acorn']);
    const e = madeOf(r);
    expect(e.itemId).toBe(dishFor(data, [a!, b!, 'loot.acorn']).item);
    expect(e.hints).toEqual([{ itemId: rare.item, mask: 3 }]);
    expect(secretKnown(r.state, data, rare)).toBe(3);
    // 이미 아는 만큼만 맞으면 다시 알리지 않는다
    expect(planCook(r.state, data, [a!, b!, 'loot.acorn']).hints).toEqual([]);
  });

  it('솜씨가 모자라면 여느 음식이 나오고 비법은 자물쇠와 함께 적힌다', () => {
    const r = boil(cook(1), epic.items);
    expect(madeOf(r).itemId).not.toBe(epic.item);
    expect(madeOf(r).hints).toContainEqual({ itemId: epic.item, mask: FULL_MATCH });
    expect(secretKnown(r.state, data, epic)).toBe(FULL_MATCH);
    const combo = combos(r.state, data).find((c) => c.id === epic.item)!;
    expect(combo).toMatchObject({ known: true, picks: null });
    expect(madeOf(boil(cook(2), epic.items)).itemId).toBe(epic.item);
  });

  it('한 솥이 여러 비법의 실마리가 되면 모두 적힌다. 솜씨가 모자란 비법이 가리지 않는다', () => {
    const at = (id: string) => secrets.find((s) => s.item === id)!;
    const star = at('meal.star_urchin_rice');
    for (const tier of [0, 2]) {
      const r = boil(cook(tier), star.items);
      expect(secretKnown(r.state, data, at('meal.urchin_rice')), `${tier}단`).toBeGreaterThan(0);
      expect(madeOf(r).hints?.some((h) => h.itemId === star.item)).toBe(tier === 0);
    }
  });

  it('비싼 재료로 끓인 비법은 여느 음식보다 등급이 낮아지지 않는다', () => {
    const s = cook(0);
    const guest = secrets.find((x) => x.item === 'meal.guest_table')!;
    const top = data.market.quality.length - 1;
    const picks = guest.items.map((itemId) => ({ itemId, age: 0, quality: top }));
    s.inventory = picks.map((p) => ({ ...p, qty: 1 }));
    const e = madeOf(reduce(s, { type: 'cook/make', picks, result: { presses: [] } }, data));
    expect(e.itemId).toBe(guest.item);
    expect(e.tier).toBe(tierFor(data, picksValue(data, picks), 0));
    expect(e.tier).toBeGreaterThan(guest.tier);
  });

  it('조합 사전이 여느 음식의 재료를 고를 때는 비법이 되지 않게 고른다', () => {
    const s = cook(0);
    const steam = data.cooking.dishes.find((d) => d.item === 'meal.sea_steam')!;
    const lot = (itemId: string, qty: number) => ({ itemId, qty, age: 0, quality: 0 });
    s.inventory = [lot('sea.abalone', 1), lot('sea.seaweed', 2)];
    expect(dishPicks(s, data, steam)).toBeNull();
    s.inventory.push(lot('sea.conch', 1));
    const picks = dishPicks(s, data, steam)!;
    expect(
      planCook(
        s,
        data,
        picks.map((p) => p.itemId),
      ).item,
    ).toBe(steam.item);
  });

  it('같은 재료가 둘 드는 비법은 하나만 넣어서는 맞지 않는다', () => {
    const twin = secrets.find((s) => new Set(s.items).size === 2)!;
    const single = [...new Set(twin.items)];
    expect(secretMatch(twin, [...single, 'loot.acorn'])).not.toBe(FULL_MATCH);
    const s = cook(0);
    s.inventory = single.map((itemId) => ({ itemId, qty: 1, age: 0, quality: 0 }));
    expect(secretPicks(s, data, twin)).toBeNull();
  });

  it('쪽지는 정예를 이기거나, 부탁을 다 들어주거나, 이름난 어부가 되면 생긴다', () => {
    const s = cook(0);
    const by = (k: string) => secrets.filter((x) => x.note && k in x.note);
    for (const x of secrets) expect(secretKnown(s, data, x)).toBe(0);
    for (const x of by('door')) if (x.note && 'door' in x.note) s.fields.doors[x.note.door] = 3;
    s.fame.points['fame.fisher'] = data.fame.tiers[1]!.min;
    for (const p of data.neighbors.people)
      s.neighbors[p.id] = { ...s.neighbors[p.id]!, step: p.favors.length, shown: [] };
    for (const x of secrets) expect(secretKnown(s, data, x), x.item).toBe(x.note ? FULL_MATCH : 0);
  });
});

describe('두 그릇 상과 천하일미', () => {
  const eat = (s: GameState, itemId: string) =>
    reduce(s, { type: 'meal/eat', itemId, age: 0, quality: 1 }, data);
  const fed = (tier: number) => {
    const s = cook(tier);
    s.inventory = ['meal.grilled_fish', 'meal.spicy_stew', 'meal.herb_soup'].map((itemId) => ({
      itemId,
      qty: 2,
      age: 0,
      quality: 1,
    }));
    return eat(s, 'meal.grilled_fish').state;
  };
  it('2단부터 다른 음식 하나를 더 먹고, 두 음식의 힘이 함께 듣는다', () => {
    expect(eat(fed(1), 'meal.spicy_stew').events[0]).toMatchObject({ reason: 'already-ate' });
    expect(eat(fed(2), 'meal.grilled_fish').events[0]).toMatchObject({ reason: 'same-dish' });
    const two = eat(fed(2), 'meal.spicy_stew').state;
    const none = cook(2);
    for (const stat of ['fishing.extraCasts', 'mining.extraStrokes'])
      expect(statValue(two, data, stat)).toBeGreaterThan(statValue(none, data, stat));
    expect(eat(two, 'meal.herb_soup').events[0]).toMatchObject({ reason: 'already-ate' });
  });

  it('천하일미는 같은 시각에 여러 번 끓여도 한 그릇마다 따로 정해진다', () => {
    let s = cook(3);
    const got = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const r = boil(s, rare.items);
      got.add(madeOf(r).tier);
      s = structuredClone(r.state);
    }
    expect([...got].sort()).toEqual([rare.tier, tiers.length - 1]);
  });

  it('3단 요리사의 귀한 음식은 가끔 천하일미가 된다', () => {
    const rate = (tier: number) =>
      Array.from(
        { length: 200 },
        (_, i) => madeOf(boil(cook(tier, `f${i}`), rare.items)).tier,
      ).filter((x) => x === tiers.length - 1).length / 200;
    expect(rate(2)).toBe(0);
    expect(rate(3)).toBeGreaterThan(0.01);
    expect(rate(3)).toBeLessThan(0.3);
  });
});

it('섞어 심기 짝이 열 가지다', () => {
  expect(data.farm.pairs).toHaveLength(10);
});

describe('하늘 상(M8-11a)', () => {
  const sky = data.cooking.sky.dish.item;

  it('초전설 재료가 하나라도 들어가면 솜씨와 상관없이 하늘 상이 된다', () => {
    const e = madeOf(boil(cook(0), ['herb.snow_elixir', 'loot.acorn', 'loot.acorn']));
    expect(e).toMatchObject({ itemId: sky, tier: data.cooking.sky.tier });
    expect(planCook(cook(3), data, epic.items).item).toBe(epic.item);
  });

  it('조합 사전이 재료를 골라 줄 때 초전설 재료를 꺼내 쓰지 않는다', () => {
    const s = cook(0);
    s.inventory = [
      { itemId: 'herb.snow_elixir', qty: 3, age: 0, quality: 0 },
      { itemId: 'loot.acorn', qty: 1, age: 0, quality: 0 },
    ];
    expect(data.cooking.dishes.map((d) => dishPicks(s, data, d))).toEqual(
      data.cooking.dishes.map(() => null),
    );
  });

  it('먹은 날은 공격과 체력이 크게 오른다', () => {
    const s = cook(0);
    const before = statValue(s, data, 'combat.attack');
    s.kitchen.meal = { day: s.clock.day, itemId: sky, tier: data.cooking.sky.tier };
    expect(statValue(s, data, 'combat.attack')).toBeGreaterThan(before * 1.3);
  });
});
