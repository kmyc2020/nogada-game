/** M3-04: 공방 — 설비 묶음 수, 재료 확인(상한 것 제외), 레시피 데이터 점검 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { loadGameData } from '../data/load';
import { rawGameData } from '../data/raw';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import {
  craftBatches,
  craftBlock,
  craftInputs,
  craftOutput,
  facilityBatch,
  usableQty,
  valueAddRatio,
} from './workshop';

const data = getGameData();
const mackerel = data.recipeById['recipe.dried_mackerel']!;

const fresh = (): GameState => {
  const s = createInitialState(data, { seed: 'ws', now: 0 });
  s.player.gradeId = 'grade.g3';
  s.player.money = 100_000;
  return s;
};
const buy = (s: GameState, toolId: string) =>
  reduce(s, { type: 'tool/buy', toolId, equip: true }, data).state;

describe('설비', () => {
  it('설비를 사기 전에는 묶음 수 0, 사면 1, 큰 설비는 2', () => {
    let s = fresh();
    expect(facilityBatch(s, data, 'slot.rack')).toBe(0);
    expect(craftBlock(s, data, mackerel.id)).toBe('no-facility');
    s = buy(s, 'tool.rack.bamboo');
    expect(facilityBatch(s, data, 'slot.rack')).toBe(1);
    s = buy(s, 'tool.rack.shed');
    expect(facilityBatch(s, data, 'slot.rack')).toBe(2);
    expect(facilityBatch(s, data, 'slot.kitchen')).toBe(0);
  });

  it('G2 전에는 설비를 살 수 없다', () => {
    const s = fresh();
    s.player.gradeId = 'grade.g1';
    const r = reduce(s, { type: 'tool/buy', toolId: 'tool.rack.bamboo', equip: true }, data);
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'locked' });
  });
});

describe('재료', () => {
  it('묶음 수 = 설비 묶음 수와 재료가 허락하는 수 중 작은 것, 상한 재료는 세지 않는다', () => {
    let s = buy(buy(fresh(), 'tool.rack.bamboo'), 'tool.rack.shed');
    const need = mackerel.inputs[0]!.qty;
    s = structuredClone(s);
    s.inventory.push({ itemId: 'fish.mackerel', qty: need - 1, age: 0, quality: 0 });
    expect(craftBlock(s, data, mackerel.id)).toBe('not-enough-items');
    s.inventory.push({ itemId: 'fish.mackerel', qty: 50, age: 99, quality: 0 }); // 상함
    expect(usableQty(s, data, 'fish.mackerel')).toBe(need - 1);
    expect(craftBlock(s, data, mackerel.id)).toBe('not-enough-items');
    s.inventory.push({ itemId: 'fish.mackerel', qty: 1, age: 1, quality: 0 });
    expect(craftBatches(s, data, mackerel)).toBe(1);
    s.inventory.push({ itemId: 'fish.mackerel', qty: need * 5, age: 0, quality: 0 });
    expect(craftBatches(s, data, mackerel)).toBe(2);
    expect(craftBlock(s, data, mackerel.id)).toBeNull();
    expect(craftInputs(mackerel, 2).get('fish.mackerel')).toBe(need * 2);
    expect(craftOutput(mackerel, 2)).toEqual({
      itemId: mackerel.output.item,
      qty: mackerel.output.qty * 2,
    });
    expect(craftBlock(s, data, 'recipe.none')).toBe('unknown-zone');
  });
});

describe('레시피 데이터', () => {
  it('모든 레시피의 기준가 부가가치(제품 ÷ 재료)는 1.1~1.6 (PLAN §5.6)', () => {
    for (const r of data.jobs.workshop.recipes) {
      const ratio = valueAddRatio(data, r);
      expect(ratio, r.id).toBeGreaterThanOrEqual(1.1);
      expect(ratio, r.id).toBeLessThanOrEqual(1.6);
    }
  });

  it('대장간은 솔재, 목공방은 물빛나루에서만 하고, 한 설비의 레시피는 한 지역에 모인다 (M4-06)', () => {
    const regionsOf = (slot: string) => [
      ...new Set(
        data.jobs.workshop.recipes.filter((r) => r.facility === slot).map((r) => r.region),
      ),
    ];
    expect(regionsOf('slot.forge')).toEqual(['region.soljae']);
    expect(regionsOf('slot.carpentry')).toEqual(['region.mulbitnaru']);
    let s = fresh();
    s.player.gradeId = 'grade.g4';
    s.inventory = [
      { itemId: 'ore.iron', qty: 6, age: 0, quality: 0 },
      { itemId: 'ore.coal', qty: 5, age: 0, quality: 0 },
    ];
    s = buy(s, 'tool.forge.small');
    const start = { type: 'job/start', jobId: 'job.workshop', zoneId: 'recipe.nails' } as const;
    expect(reduce(s, start, data).events[0]!.type).toBe('action/rejected');
    const there = structuredClone(s);
    there.player.regionId = 'region.soljae';
    const done = reduce(
      reduce(there, start, data).state,
      { type: 'job/complete', result: { choices: [] } },
      data,
    ).state;
    expect(done.inventory.filter((l) => l.itemId === 'ware.nails')[0]!.qty).toBe(4);
    expect(done.inventory.find((l) => l.itemId === 'ore.iron')).toBeUndefined();
  });

  it('레시피만 더하면 새 제품을 만들 수 있다(코드 수정 없이)', () => {
    const raw = structuredClone(rawGameData) as typeof rawGameData & {
      jobs: { workshop: { recipes: unknown[] } };
    };
    raw.jobs.workshop.recipes.push({
      id: 'recipe.test_dried_horse_mackerel',
      name: '전갱이 말리기',
      facility: 'slot.rack',
      region: 'region.mulbitnaru',
      unlock: { grade: 'grade.g3' },
      inputs: [{ item: 'fish.horse_mackerel', qty: 5 }],
      output: { item: 'craft.dried_mackerel', qty: 1 },
      desc: '시험용',
    });
    const d = loadGameData(raw);
    const r = d.recipeById['recipe.test_dried_horse_mackerel']!;
    const s = structuredClone(buy(fresh(), 'tool.rack.bamboo'));
    s.inventory.push({ itemId: 'fish.horse_mackerel', qty: 5, age: 0, quality: 0 });
    expect(craftBlock(s, d, r.id)).toBeNull();
  });

  it('잘못된 레시피(없는 설비·재료, 재료 = 제품)는 검증에서 걸린다', () => {
    const bad = (patch: Record<string, unknown>) => {
      const raw = structuredClone(rawGameData) as typeof rawGameData & {
        jobs: { workshop: { recipes: Record<string, unknown>[] } };
      };
      Object.assign(raw.jobs.workshop.recipes[0]!, patch);
      return (): void => void loadGameData(raw);
    };
    expect(bad({ facility: 'slot.rod' })).toThrow(/공방 설비가 아닙니다/);
    expect(bad({ inputs: [{ item: 'fish.none', qty: 1 }] })).toThrow(/없는 물건/);
    expect(bad({ output: { item: 'fish.mackerel', qty: 1 } })).toThrow(/재료와 같습니다/);
  });
});
