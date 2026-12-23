/** M5-03: 장비 — 벼리기 재료·품질, 강화(늘 성공), 능력치 비율, 대장장이가 다루는 단계 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  gearMul,
  hasIngredients,
  isGear,
  madeItems,
  maxPlus,
  toolEffects,
  upgradeCost,
} from './gear';
import { netWorth } from './selectors';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { STAT } from './statIds';

const data = getGameData();
const sword = (tier: number) => data.toolById[`tool.weapon.sword${tier}`]!;
const act = (s: GameState, a: Parameters<typeof reduce>[1]) => reduce(s, a, data);
const reason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const fresh = (region = 'region.mulbitnaru'): GameState => {
  const s = createInitialState(data, { seed: 'gear', now: 0 });
  s.player.gradeId = 'grade.g4';
  s.player.money = 1_000_000;
  s.player.regionId = region;
  return s;
};
const give = (s: GameState, itemId: string, qty: number, quality = 0) =>
  s.inventory.push({ itemId, qty, age: 0, quality });
const buy = (s: GameState, toolId: string) => act(s, { type: 'tool/buy', toolId, equip: true });

describe('장비 사기와 벼리기', () => {
  it('1~2단계는 돈만으로 사고 공격력이 오른다. 순자산에는 도구처럼 절반만 잡힌다', () => {
    const s = fresh();
    const before = netWorth(s, data);
    const r = buy(s, sword(2).id);
    expect(r.state.tools.equipped['slot.weapon']).toBe(sword(2).id);
    expect(statValue(r.state, data, STAT.combatAttack)).toBeCloseTo(12.5);
    expect(netWorth(r.state, data)).toBe(before - sword(2).price / 2);
    expect(r.state.stats['spent.gear']).toBe(sword(2).price);
  });

  it('3단계부터는 솔재 대장장이에게 재료를 가져가야 하고, 쇠의 품질이 장비 품질이 된다', () => {
    const home = fresh();
    give(home, 'ware.steel', 9);
    give(home, 'loot.tusk', 1);
    expect(reason(buy(home, sword(3).id))).toBe('wrong-region');
    const s = fresh('region.soljae');
    expect(reason(buy(s, sword(3).id))).toBe('not-enough-items');
    give(s, 'ware.steel', 3, 2);
    give(s, 'ware.steel', 9, 0);
    give(s, 'loot.tusk', 1);
    const r = buy(s, sword(3).id);
    expect(reason(r)).toBeNull();
    // 좋은 쇠 셋(특상 2)과 보통 쇠 하나 → 평균 1.5를 내림
    expect(r.state.gear.quality[sword(3).id]).toBe(1);
    expect(r.state.inventory).toEqual([{ itemId: 'ware.steel', qty: 8, age: 0, quality: 0 }]);
    expect(statValue(r.state, data, STAT.combatAttack)).toBeCloseTo(
      16 * (1 + data.gear.qualityRate),
    );
  });
});

describe('강화', () => {
  it('재료와 돈이 있으면 늘 성공하고 다섯 번까지 오른다', () => {
    let s = fresh();
    give(s, 'ore.coal', 40);
    give(s, 'loot.spine', 20);
    s = buy(s, sword(1).id).state;
    let last = statValue(s, data, STAT.combatAttack);
    for (let plus = 1; plus <= maxPlus(data); plus++) {
      const cost = upgradeCost(s, data, sword(1), plus - 1)!;
      const money = s.player.money;
      const r = act(s, { type: 'gear/upgrade', toolId: sword(1).id });
      expect(r.events).toEqual([
        { type: 'gear/upgraded', toolId: sword(1).id, plus, price: cost.money },
      ]);
      expect(r.state.player.money).toBe(money - cost.money);
      const now = statValue(r.state, data, STAT.combatAttack);
      expect(now).toBeGreaterThan(last);
      last = now;
      s = r.state;
    }
    expect(last).toBeCloseTo(10 * gearMul(data, 'slot.weapon', 5, 0));
    expect(reason(act(s, { type: 'gear/upgrade', toolId: sword(1).id }))).toBe('max-plus');
  });

  it('모자라거나 안 가진 장비, 장비가 아닌 도구는 거절하고 아무것도 잃지 않는다', () => {
    const s = buy(fresh(), sword(1).id).state;
    const up = (toolId: string, st = s) => reason(act(st, { type: 'gear/upgrade', toolId }));
    expect(up(sword(1).id)).toBe('not-enough-items');
    expect(up(sword(2).id)).toBe('tool-not-owned');
    expect(up(s.tools.owned[0]!)).toBe('unknown-tool');
    const poor = structuredClone(s);
    give(poor, 'ore.coal', 9);
    poor.player.money = 0;
    expect(up(sword(1).id, poor)).toBe('not-enough-money');
  });

  it('완전히 강화한 장비는 바로 다음 단계의 새 장비보다 조금 낫거나 비슷하다', () => {
    for (let tier = 1; tier < 5; tier++) {
      const mul = (n: number) => (sword(n).effects[0] as { mul: number }).mul;
      const full = mul(tier) * gearMul(data, 'slot.weapon', 5, 0);
      expect(full / mul(tier + 1)).toBeGreaterThan(0.95);
      expect(full / mul(tier + 1)).toBeLessThan(1.1);
    }
  });

  it('도구에는 비율을 곱하지 않는다', () => {
    const s = fresh();
    for (const tool of data.tools.filter((t) => !isGear(data, t)))
      expect(toolEffects(s, data, tool)).toEqual(tool.effects);
    expect(hasIngredients(s, madeItems(sword(1)))).toBe(true);
  });
});
