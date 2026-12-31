/** 먹으면 바뀌는 몸을 요리에 잇기(M9-107) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { dishFor } from './cooking';
import { addToInventory } from './inventory';
import { bodyToday, brewOf, potBody } from './mealBody';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const start = (): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'body', now: 0 }));
  s.stats['money.earned'] = 5000;
  for (const id of ['crop.chili', 'crop.potato', 'crop.melon', 'crop.radish'])
    addToInventory(s.inventory, id, 9);
  return s;
};
const pick = (itemId: string) => ({ itemId, age: 0, quality: 0 });

describe('솥이 몸을 정한다', () => {
  it('가장 많은 맛, 모두 다르면 먼저 넣은 것', () => {
    expect(potBody(data, ['crop.chili', 'crop.melon', 'crop.melon'])).toBe('honey');
    expect(potBody(data, ['crop.chili', 'crop.melon', 'crop.radish'])).toBe('fire');
    expect(potBody(data, ['crop.radish', 'crop.melon', 'crop.chili'])).toBe('ice');
    // 쌉쌀한 맛은 몸이 없다
    expect(potBody(data, ['herb.deodeok', 'herb.deodeok', 'crop.chili'])).toBeNull();
  });
  it('몸은 모두 저마다의 맛에서 나온다', () => {
    const bodies = data.cooking.own.tastes.flatMap((x) => x.body ?? []);
    expect(new Set(bodies).size).toBe(6);
  });
});

describe('끓이고, 먹고, 되돌리기', () => {
  /** 고추 셋을 끓인다 */
  const cooked = () => {
    const s = start();
    const picks = [pick('crop.chili'), pick('crop.chili'), pick('crop.chili')];
    const dish = dishFor(
      data,
      picks.map((p) => p.itemId),
    ).item;
    s.kitchen.known[dish] = 0;
    return { dish, state: reduce(s, { type: 'cook/make', picks, result: null }, data).state };
  };
  it('먹은 날만 몸이 바뀌고, 물을 마시면 몸만 돌아온다', () => {
    const { dish, state } = cooked();
    expect(brewOf(state, dish)).toBe('fire');
    expect(bodyToday(state)).toBeNull();
    const bowl = state.inventory.find((l) => l.itemId === dish)!;
    const eat = { type: 'meal/eat', itemId: dish, age: bowl.age, quality: bowl.quality } as const;
    const ate = reduce(state, eat, data).state;
    expect(bodyToday(ate)).toBe('fire');
    const next = structuredClone(ate);
    next.clock.day++;
    expect(bodyToday(next)).toBeNull();
    const back = reduce(ate, { type: 'meal/water' }, data).state;
    expect(bodyToday(back)).toBeNull();
    expect(back.kitchen.meal?.itemId).toBe(dish);
    expect(reduce(back, { type: 'meal/water' }, data).events[0]?.type).toBe('action/rejected');
  });
  it('같은 음식을 다른 맛으로 다시 끓이면 새 솥의 몸을 따른다', () => {
    const { dish, state } = cooked();
    const picks = [pick('crop.melon'), pick('crop.melon'), pick('crop.melon')];
    expect(
      dishFor(
        data,
        picks.map((p) => p.itemId),
      ).item,
    ).toBe(dish);
    const again = reduce(state, { type: 'cook/make', picks, result: null }, data).state;
    expect(brewOf(again, dish)).toBe('honey');
  });
});
