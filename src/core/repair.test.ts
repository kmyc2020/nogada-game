/** M8-09a: 장비 내구도와 수리 — 닳기, 구간마다 드는 것, 망가졌을 때의 1단 장비, 직접 고치기 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { standIn } from './field.testkit';
import { fighterOf } from './fighter';
import { workshopPlanFor } from './jobs/workshop';
import { computeStats } from './progression';
import { reduce } from './reducer';
import {
  durability,
  gearInUse,
  mendSite,
  repairCost,
  settleWear,
  shakyGear,
  wearByFight,
} from './repair';
import { createInitialState, type GameState } from './state';
import { STAT } from './statIds';

const data = getGameData();
const act = (s: GameState, a: Parameters<typeof reduce>[1]) => reduce(s, a, data);
const reason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const sword = (tier: number) => `tool.weapon.sword${tier}`;
const vest = (tier: number) => `tool.armor.vest${tier}`;
const tool = (id: string) => data.toolById[id]!;

/** 칼과 갑옷을 갖추고 솔재에 있는 큰상인. wear는 무기가 닳은 만큼 */
const geared = (tier: number, wear = 0, region = 'region.soljae'): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'repair', now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  s.player.regionId = region;
  s.tools.owned.push(sword(tier), vest(tier));
  s.tools.equipped['slot.weapon'] = sword(tier);
  s.tools.equipped['slot.armor'] = vest(tier);
  if (wear > 0) s.gear.wear[sword(tier)] = wear;
  return s;
};
const attack = (s: GameState) => computeStats(s, data)[STAT.combatAttack]!;
const give = (s: GameState, tier: number) => {
  for (const m of tool(sword(tier)).made?.items ?? [])
    s.inventory.push({ itemId: m.item, qty: m.qty, age: 0, quality: 0 });
};

describe('닳기', () => {
  /** 대숲에 서 있는 상태에서 시작한다 */
  const outside = (tier: number, wear = 0) =>
    standIn(geared(tier, wear), data, data.fieldById['field.bamboo']!);

  it('무기는 싸운 만큼, 갑옷은 맞은 만큼 닳고 지면 더 닳는다', () => {
    const s = outside(3);
    const { wear } = s.fields.out!;
    wearByFight(s, data, { kind: 'foe', lost: false, hurt: 0 });
    expect(wear).toEqual({ [sword(3)]: 2 });
    wearByFight(s, data, { kind: 'boss', lost: false, hurt: 0.25 });
    expect(wear).toEqual({ [sword(3)]: 12, [vest(3)]: 5 });
    wearByFight(s, data, { kind: 'elite', lost: true, hurt: 1 });
    expect(wear).toEqual({ [sword(3)]: 30, [vest(3)]: 23 });
    expect(settleWear(s, wear)).toEqual([]);
    expect(s.gear.wear).toEqual(wear);
  });

  it('1단은 닳지 않는다', () => {
    const s = outside(1);
    wearByFight(s, data, { kind: 'boss', lost: true, hurt: 1 });
    expect(s.fields.out!.wear).toEqual({});
  });

  it('숲에서는 힘이 그대로이고, 마을에 닿으면 망가진다', () => {
    const s = outside(3, 55);
    const before = attack(s);
    for (let i = 0; i < 5; i++) wearByFight(s, data, { kind: 'boss', lost: false, hurt: 0 });
    expect(attack(s)).toBe(before);
    expect(settleWear(s, s.fields.out!.wear)).toEqual([sword(3)]);
    expect(durability(s, sword(3))).toBe(0);
    expect(settleWear(s, s.fields.out!.wear)).toEqual([]);
  });

  it('먹어서 채운 만큼도 맞은 것으로 세고, 걸어 나오면 닳아 있다', () => {
    const s = outside(3);
    const out = s.fields.out!;
    const foe = s.fields.days['field.bamboo']!.foes.findIndex((f) => !f.done);
    const food = data.jobs.explore.foods[0]!.item;
    s.inventory.push({ itemId: food, qty: 1, age: 0, quality: 0 });
    out.belt = [food];
    out.hp = 50;
    const result = { outcome: 'won' as const, hp: 50, ate: 1, bombs: 0 };
    const won = act(s, { type: 'field/fight', foe, result });
    expect(reason(won)).toBeNull();
    expect(won.state.fields.out!.wear).toEqual({ [sword(3)]: 2, [vest(3)]: 1 });
    const home = act(won.state, { type: 'field/go', to: 'region.mulbitnaru' });
    expect(reason(home)).toBeNull();
    expect(home.state.gear.wear).toEqual({ [sword(3)]: 2, [vest(3)]: 1 });
  });
});

describe('닳은 장비의 힘', () => {
  it('위태로우면 10% 약하고, 망가지면 집에 있던 같은 갈래의 1단으로 싸운다', () => {
    const full = attack(geared(4));
    expect(attack(geared(4, 60))).toBe(full);
    expect(attack(geared(4, 61))).toBeCloseTo(full * 0.9);
    const broken = geared(4, 100);
    expect(gearInUse(broken, data, 'slot.weapon')!.id).toBe(sword(1));
    expect(attack(broken)).toBeCloseTo(attack(geared(1)));
    expect(broken.tools.equipped['slot.weapon']).toBe(sword(4));
    // 돈이 한 푼도 없어도 뒷산에는 간다
    broken.player.money = 0;
    broken.player.regionId = 'region.mulbitnaru';
    broken.tools.owned.push(vest(1));
    expect(fighterOf(broken, data)?.weaponId).toBe('style.sword');
    const out = act(broken, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 });
    expect(reason(out)).toBeNull();
    expect(out.state.fields.out?.at).toBe('field.bamboo');
  });

  it('손볼 것은 위태롭거나 망가진 것이다', () => {
    expect(shakyGear(geared(3, 60), data)).toEqual([]);
    expect(shakyGear(geared(3, 61), data).map((t) => t.id)).toEqual([sword(3)]);
  });
});

describe('고치기', () => {
  it('미룰수록 비싸지고, 망가지면 값의 25%와 재료의 40%(내림)', () => {
    const costs = [1, 30, 31, 60, 61, 99, 100].map(
      (w) => repairCost(geared(6, w), data, tool(sword(6)))!.money,
    );
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
    expect(costs[1]).toBe(4_500);
    expect(costs[6]).toBe(37_500);
    expect(repairCost(geared(6), data, tool(sword(6)))).toBeNull();
    const needs = (tier: number) =>
      Object.fromEntries(
        repairCost(geared(tier, 100), data, tool(sword(tier)))!.items.map((i) => [i.itemId, i.qty]),
      );
    expect(needs(3)).toEqual({ 'ware.steel': 1 });
    expect(needs(4)).toEqual({ 'ware.steel': 3, 'ore.silver': 4 });
    expect(needs(5)).toEqual({ 'ware.steel': 5, 'ore.gold': 4, 'loot.pearl': 1 });
    expect(needs(6)).toEqual({ 'ware.steel': 8, 'loot.horn': 3, 'loot.claw': 1 });
  });

  it('어느 마을 대장간에서든 고치고, 강화는 그대로 남는다', () => {
    const s = geared(4, 100, 'region.mulbitnaru');
    s.gear.plus[sword(4)] = 3;
    expect(reason(act(s, { type: 'gear/repair', toolId: sword(4) }))).toBe('not-enough-items');
    give(s, 4);
    const r = act(s, { type: 'gear/repair', toolId: sword(4) });
    expect(reason(r)).toBeNull();
    expect(r.state.gear.wear).toEqual({});
    expect(r.state.gear.plus[sword(4)]).toBe(3);
    expect(r.state.player.money).toBe(1_000_000 - 7_500);
    expect(r.state.stats['spent.gear']).toBe(7_500);
    expect(reason(act(r.state, { type: 'gear/repair', toolId: sword(4) }))).toBe('not-worn');
  });

  it('수리에는 못한 쇠부터 쓴다', () => {
    const s = geared(4, 100);
    s.inventory.push(
      { itemId: 'ware.steel', qty: 3, age: 9, quality: 3 },
      { itemId: 'ware.steel', qty: 3, age: 0, quality: 0 },
      { itemId: 'ore.silver', qty: 4, age: 0, quality: 0 },
    );
    const r = act(s, { type: 'gear/repair', toolId: sword(4) });
    expect(r.state.inventory).toEqual([{ itemId: 'ware.steel', qty: 3, age: 9, quality: 3 }]);
  });

  /** 손질마다 가장 좋은 점수를 내는 것을 고른다 */
  const mend = (s: GameState, choices: number[]) => {
    const start = act(s, {
      type: 'job/start',
      jobId: data.jobs.workshop.id,
      zoneId: mendSite(sword(4)),
    });
    expect(reason(start)).toBeNull();
    expect(workshopPlanFor(start.state, data)!.facility).toBe('slot.forge');
    return act(start.state, { type: 'job/complete', result: { choices } });
  };

  it('자기 화덕에서 벼리면 돈은 절반이고, 잘 벼리면 세 번 나들이하는 동안 새것보다 세다', () => {
    const s = geared(4, 100);
    give(s, 4);
    const start = { type: 'job/start', jobId: data.jobs.workshop.id, zoneId: mendSite(sword(4)) };
    expect(reason(act(s, start as Parameters<typeof act>[1]))).toBe('no-facility');
    s.tools.owned.push('tool.forge.small');
    s.tools.equipped['slot.forge'] = 'tool.forge.small';
    // 창고가 꽉 차도 고칠 수 있다
    s.inventory.push({ itemId: 'wood.pine', qty: 999, age: 0, quality: 0 });
    const results = [];
    for (let n = 0; n < 3 ** 6; n++)
      results.push(Array.from({ length: 6 }, (_, i) => Math.floor(n / 3 ** i) % 3));
    let keen: GameState | null = null;
    let plain: GameState | null = null;
    for (const choices of results) {
      const r = mend(s, choices);
      if (r.state.gear.keen[sword(4)]) keen ??= r.state;
      else plain ??= r.state;
      if (keen && plain) break;
    }
    expect(plain!.gear.wear).toEqual({});
    expect(plain!.player.money).toBe(1_000_000 - 3_750);
    expect(plain!.today.jobs[data.jobs.workshop.id]).toBeUndefined();
    expect(plain!.jobs.recent).toEqual({});
    expect(attack(keen!)).toBeCloseTo(attack(plain!) * data.gear.repair.keen.mul);
    const days = structuredClone(keen!);
    for (let i = 0; i < 3; i++) {
      expect(days.gear.keen[sword(4)]).toBe(3 - i);
      settleWear(days, {});
    }
    expect(days.gear.keen).toEqual({});
  });
});
