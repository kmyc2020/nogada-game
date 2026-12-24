/** M8-09b ②: 장인 비법 2단 쇠 섞기와 3단 이름 새기기 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { fighterOf } from './fighter';
import { alloyBlock, alloyCost, alloyFor } from './gear';
import { jobRules } from './jobs';
import { replayWorkshop, workshopPlanFor } from './jobs/workshop';
import { statValue } from './progression';
import { reduce } from './reducer';
import { itemCount } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const SWORD = 'tool.weapon.sword4';
const VEST = 'tool.armor.vest4';
const MAKER = data.fameByJob[data.jobs.workshop.id]!.id;
/** tier단 장인. 쇠마다 재료를 두 벌씩 들고 있다 */
const maker = (tier: number, seed = 'alloy'): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  if (tier > 0) s.fame.points[MAKER] = data.fame.tiers[tier - 1]!.min;
  for (const id of [SWORD, VEST, 'tool.dry_rack.small', 'tool.forge.small'].filter(
    (x) => data.toolById[x],
  )) {
    s.tools.owned.push(id);
    s.tools.equipped[data.toolById[id]!.slot] = id;
  }
  for (const { items } of data.gear.alloys.list)
    for (const { item, qty } of items)
      s.inventory.push({ itemId: item, qty: qty * 2, age: 0, quality: 0 });
  return s;
};

describe('쇠 섞기', () => {
  it('이름난 장인만 입힐 수 있고, 재료와 돈을 쓰고, 다시 입히면 바뀐다', () => {
    const alloyId = 'alloy.star';
    expect(alloyBlock(maker(1), data, SWORD, alloyId)).toBe('locked');
    const s = maker(2);
    const star = data.gear.alloys.list.find((x) => x.id === alloyId)!;
    const cost = alloyCost(s, data, data.toolById[SWORD]!, star);
    const { state } = reduce(s, { type: 'gear/alloy', toolId: SWORD, alloyId }, data);
    expect(state.player.money).toBe(s.player.money - cost.money);
    expect(itemCount(state, 'gem.night_sky')).toBe(1);
    expect(statValue(state, data, 'combat.attack')).toBeCloseTo(
      statValue(s, data, 'combat.attack') * 1.1,
    );
    expect(fighterOf(state, data)!.blade).toBe(star.color);
    expect(alloyBlock(state, data, SWORD, alloyId)).toBe('already-done');
    const next = reduce(state, { type: 'gear/alloy', toolId: SWORD, alloyId: 'alloy.gold' }, data);
    expect(next.state.gear.alloy).toEqual({ [SWORD]: 'alloy.gold' });
    expect(statValue(next.state, data, 'combat.attack')).toBeCloseTo(
      statValue(s, data, 'combat.attack'),
    );
  });

  it('쇠를 입힐 때는 품질이 낮은 것부터 쓴다', () => {
    const s = maker(2);
    s.inventory.push({ itemId: 'ware.steel', qty: 1, age: 0, quality: 6 });
    const left = (x: GameState) => x.inventory.filter((l) => l.quality === 6).length;
    const alloyed = reduce(s, { type: 'gear/alloy', toolId: SWORD, alloyId: 'alloy.silver' }, data);
    expect(left(alloyed.state)).toBe(1);
  });

  it('여덟 쇠가 무기와 갑옷에서 모두 힘을 준다', () => {
    for (const alloy of data.gear.alloys.list)
      for (const toolId of [SWORD, VEST]) {
        const s = maker(2);
        const { state } = reduce(s, { type: 'gear/alloy', toolId, alloyId: alloy.id }, data);
        for (const e of alloyFor(data, data.toolById[toolId]!, alloy))
          expect(statValue(state, data, e.stat), `${alloy.id} ${toolId}`).toBeGreaterThan(
            statValue(s, data, e.stat),
          );
      }
  });
});

describe('이름 새기기', () => {
  /** 여섯 차례를 모두 맞추는 손질이 있는 판을 찾는다 */
  const perfect = (tier: number) => {
    const recipe = data.jobs.workshop.recipes.find(
      (r) => r.facility === 'slot.forge' && r.region === 'region.soljae' && !r.deprecated,
    )!;
    for (let i = 0; i < 60; i++) {
      const s = maker(tier, `name${i}`);
      s.player.regionId = recipe.region ?? 'region.soljae';
      s.inventory = [];
      for (const { item, qty } of recipe.inputs)
        s.inventory.push({ itemId: item, qty: qty * 3, age: 0, quality: 0 });
      const { state, events } = reduce(
        s,
        { type: 'job/start', jobId: data.jobs.workshop.id, zoneId: recipe.id },
        data,
      );
      expect(events.find((e) => e.type === 'action/rejected')).toBeUndefined();
      const plan = workshopPlanFor(state, data)!;
      for (let n = 0; n < 3 ** 6; n++) {
        const choices = Array.from({ length: 6 }, (_, k) => Math.floor(n / 3 ** k) % 3);
        const r = replayWorkshop(plan, { choices });
        if (r.ok && r.replay.score === 1) return { state, plan, result: { choices } };
      }
    }
    throw new Error('다 맞출 수 있는 판이 없습니다');
  };
  const { legend } = data.rarity.workshop.quality;

  it('3단 장인이 여섯 차례를 모두 맞추면 하나가 전설 물건이 되고, 하루에 한 번이다', () => {
    const { state, plan, result } = perfect(3);
    expect(plan.naming).toBe(true);
    const done = reduce(state, { type: 'job/complete', result }, data);
    expect(done.state.inventory.filter((l) => l.quality === legend)).toMatchObject([{ qty: 1 }]);
    expect(done.state.today.named).toBe(true);
    expect(done.state.stats['finds.legend']).toBe(1);
    const again = structuredClone(state) as GameState;
    again.today.named = true;
    expect(workshopPlanFor(again, data)!.naming).toBeUndefined();
  });

  it('하나라도 벗어나거나 2단이면 새기지 못한다', () => {
    const { state, plan, result } = perfect(3);
    const off = [0, 1, 2]
      .map((c) => ({ choices: [...result.choices.slice(0, 5), c] }))
      .find((x) => {
        const r = replayWorkshop(plan, x);
        return r.ok && r.replay.score < 1;
      })!;
    expect(jobRules(data, plan.jobId)!.rewards(state, data, off)!.named).toBeUndefined();
    const low = perfect(2);
    expect(low.plan.naming).toBeUndefined();
    expect(
      jobRules(data, low.plan.jobId)!.rewards(low.state, data, low.result)!.masterwork,
    ).not.toBe(legend);
  });
});
