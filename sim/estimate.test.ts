import { describe, expect, it } from 'vitest';
import { getGameData } from '../src/data';
import { createInitialState } from '../src/core/state';
import { estimateCache, withItem, withTool } from './estimate';
import { profiles } from './schema';

const data = getGameData();
const state = createInitialState(data, { seed: 'estimate', now: 0 });

describe('봇의 추정', () => {
  it('기억은 실행마다 따로다: 먼저 돈 실행이 다음 실행의 값을 바꾸지 않는다', () => {
    const first = estimateCache(data, profiles[0]!);
    const second = estimateCache(data, profiles[0]!);
    expect(first(state, '열쇠', () => 1)).toBe(1);
    expect(first(state, '열쇠', () => 2)).toBe(1);
    expect(second(state, '열쇠', () => 2)).toBe(2);
  });

  it('시험용 사본은 원래 상태를 건드리지 않는다', () => {
    const before = JSON.stringify(state);
    const tool = data.tools.find((t) => t.price > 0)!;
    const withNew = withTool(state, tool.slot, tool.id);
    expect(withNew.tools.equipped[tool.slot]).toBe(tool.id);
    expect(withNew.tools.owned).toContain(tool.id);
    const item = data.jobs.mining.params.blastItem;
    expect(withItem(withItem(state, item, 1), item, 3).inventory).toEqual([
      ...state.inventory,
      { itemId: item, qty: 3, age: 0, quality: 0 },
    ]);
    expect(JSON.stringify(state)).toBe(before);
  });
});
