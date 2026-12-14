import { describe, expect, it } from 'vitest';
import { addToInventory, removeFromInventory } from './inventory';
import type { Lot } from './state';

describe('재고', () => {
  it('같은 물건·경과 일수·품질은 합친다', () => {
    const inv: Lot[] = [];
    addToInventory(inv, 'fish.goby', 2);
    addToInventory(inv, 'fish.goby', 3);
    addToInventory(inv, 'fish.goby', 1, 1);
    addToInventory(inv, 'fish.goby', 0);
    expect(inv).toEqual([
      { itemId: 'fish.goby', qty: 5, age: 0, quality: 0 },
      { itemId: 'fish.goby', qty: 1, age: 1, quality: 0 },
    ]);
  });

  it('오래된 것부터 꺼내고 빈 묶음은 지운다', () => {
    const inv: Lot[] = [];
    addToInventory(inv, 'fish.goby', 2, 0);
    addToInventory(inv, 'fish.goby', 2, 2);
    addToInventory(inv, 'fish.mackerel', 1, 0);
    expect(removeFromInventory(inv, 'fish.goby', 3)).toBe(true);
    expect(inv).toEqual([
      { itemId: 'fish.goby', qty: 1, age: 0, quality: 0 },
      { itemId: 'fish.mackerel', qty: 1, age: 0, quality: 0 },
    ]);
  });

  it('모자라면 아무것도 바꾸지 않는다', () => {
    const inv: Lot[] = [{ itemId: 'fish.goby', qty: 2, age: 0, quality: 0 }];
    expect(removeFromInventory(inv, 'fish.goby', 3)).toBe(false);
    expect(removeFromInventory(inv, 'fish.goby', 0)).toBe(false);
    expect(inv).toEqual([{ itemId: 'fish.goby', qty: 2, age: 0, quality: 0 }]);
  });

  it('조건에 맞는 묶음만 꺼낼 수 있다', () => {
    const inv: Lot[] = [];
    addToInventory(inv, 'fish.goby', 2, 0);
    addToInventory(inv, 'fish.goby', 2, 3);
    expect(removeFromInventory(inv, 'fish.goby', 2, (l) => l.age === 0)).toBe(true);
    expect(inv).toEqual([{ itemId: 'fish.goby', qty: 2, age: 3, quality: 0 }]);
  });
});
