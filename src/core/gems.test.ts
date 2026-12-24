/** M8-09b ①: 보석 박기 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { fighterOf } from './fighter';
import { gemEffects, gemOf, pairOf, socketsOf } from './gems';
import { computeStats, statValue } from './progression';
import { findChance } from './rarity';
import { reduce } from './reducer';
import { itemCount } from './selectors';
import { firstRoundRate } from './variety';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const SWORD = 'tool.weapon.sword4';
const PICK = 'tool.pickaxe.claw';
const ready = (): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'gem', now: 0 }));
  s.player.gradeId = 'grade.g5';
  for (const id of [SWORD, PICK, 'tool.pickaxe.basic'].filter((x) => data.toolById[x])) {
    if (!s.tools.owned.includes(id)) s.tools.owned.push(id);
    s.tools.equipped[data.toolById[id]!.slot] = id;
  }
  s.tools.equipped[data.toolById[PICK]!.slot] = PICK;
  for (const itemId of ['gem.ruby', 'gem.ember_ruby', 'gem.pearl', 'gem.jade'])
    s.inventory.push({ itemId, qty: 2, age: 0, quality: 0 });
  return s;
};
const gem = (toolId: string, at: number, itemId: string | null): Action => ({
  type: 'gear/gem',
  toolId,
  at,
  itemId,
});
const run = (s: GameState, ...actions: Action[]) =>
  actions.reduce((state, a) => {
    const next = reduce(state, a, data);
    expect(next.events.find((e) => e.type === 'action/rejected')).toBeUndefined();
    return next.state;
  }, s);
const no = (s: GameState, a: Action) => reduce(s, a, data).events[0];

describe('보석 박기', () => {
  it('박으면 힘이 붙고 보석이 줄며, 빼면 그대로 돌아온다', () => {
    const s = ready();
    const one = run(s, gem(SWORD, 0, 'gem.ruby'));
    expect(itemCount(one, 'gem.ruby')).toBe(1);
    const { power } = gemOf(data, 'gem.ruby')!;
    expect(statValue(one, data, 'combat.attack')).toBeCloseTo(
      statValue(s, data, 'combat.attack') * (1 + 0.02 * power),
    );
    expect(fighterOf(one, data)!.glow).toBe(gemOf(data, 'gem.ruby')!.nature.color);
    const back = run(one, gem(SWORD, 0, null));
    expect(itemCount(back, 'gem.ruby')).toBe(2);
    expect(back.gear.gems).toEqual({});
    expect(computeStats(back, data)).toEqual(computeStats(s, data));
  });

  it('두 자리가 차면 짝이 되고, 짝의 힘은 약한 쪽을 따른다. 처음 찾은 짝만 새롭다', () => {
    const one = run(ready(), gem(SWORD, 0, 'gem.ruby'));
    const { state: two, events } = reduce(one, gem(SWORD, 1, 'gem.ember_ruby'), data);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'gear/gemmed', pair: '잉걸불', fresh: true }),
    );
    const weak = Math.min(gemOf(data, 'gem.ruby')!.power, gemOf(data, 'gem.ember_ruby')!.power);
    expect(pairOf(data, two.gear.gems[SWORD]!)!.power).toBe(weak);
    const again = reduce(run(two, gem(SWORD, 1, null)), gem(SWORD, 1, 'gem.ember_ruby'), data);
    expect(again.events).toContainEqual(expect.objectContaining({ fresh: false }));
  });

  it('있던 보석 자리에 다른 것을 박으면 먼저 것이 돌아온다', () => {
    const s = run(ready(), gem(SWORD, 0, 'gem.ruby'), gem(SWORD, 0, 'gem.pearl'));
    expect(s.gear.gems[SWORD]).toEqual(['gem.pearl']);
    expect(itemCount(s, 'gem.ruby')).toBe(2);
    expect(itemCount(s, 'gem.pearl')).toBe(1);
  });

  it('작업 도구의 보석은 그 도구를 쓰는 일을 하는 동안만 힘을 쓴다', () => {
    const s = run(ready(), gem(PICK, 0, 'gem.jade'));
    expect(statValue(s, data, 'round.yield')).toBe(statValue(ready(), data, 'round.yield'));
    const at = (jobId: string) => {
      const x = structuredClone(s) as GameState;
      x.jobs.active = { jobId } as GameState['jobs']['active'];
      return statValue(x, data, 'round.yield');
    };
    expect(at('job.mining')).toBeCloseTo(at('job.fishing') + 0.01 * gemOf(data, 'gem.jade')!.power);
  });

  it('판을 시작하기 전에 보이는 확률과 첫 판 덤에도 그 일의 보석이 들어간다', () => {
    const s = ready();
    s.inventory.push({ itemId: 'gem.star_amethyst', qty: 2, age: 0, quality: 0 });
    const lucky = run(s, gem(PICK, 0, 'gem.star_amethyst'));
    expect(findChance(lucky, data, 'job.mining', 'rare')).toBeGreaterThan(
      findChance(s, data, 'job.mining', 'rare'),
    );
    expect(findChance(lucky, data, 'job.fishing', 'rare')).toBe(
      findChance(s, data, 'job.fishing', 'rare'),
    );
    const hot = run(s, gem(PICK, 0, 'gem.ruby'));
    expect(firstRoundRate(hot, data, 'job.mining')).toBeCloseTo(
      firstRoundRate(s, data, 'job.mining') * (1 + 0.08 * gemOf(data, 'gem.ruby')!.power),
    );
  });

  it('얻는 것이 없는 밭 돌보기의 도구에는 자리가 없다', () => {
    expect(socketsOf(ready(), data, data.toolById['tool.hoe.horn']!)).toBe(0);
  });

  it('자리가 없거나 없는 보석, 모르는 물건은 박을 수 없다', () => {
    const s = ready();
    expect(no(s, gem(SWORD, 1, 'gem.ruby'))).toMatchObject({ reason: 'invalid-amount' });
    expect(no(s, gem(SWORD, 0, 'gem.amber'))).toMatchObject({ reason: 'not-enough-items' });
    expect(no(s, gem(SWORD, 0, 'ore.copper'))).toMatchObject({ reason: 'unknown-item' });
    const full = run(s, gem(SWORD, 0, 'gem.ruby'), gem(SWORD, 1, 'gem.pearl'));
    expect(socketsOf(full, data, data.toolById[SWORD]!)).toBe(2);
    expect(no(full, gem(SWORD, 2, 'gem.jade'))).toMatchObject({ reason: 'locked' });
    // 낮은 단의 무기에는 자리가 없다
    expect(socketsOf(s, data, data.toolById['tool.weapon.sword1']!)).toBe(0);
  });

  it('이름난 광부가 되면 자리가 하나 더 생긴다', () => {
    const s = ready();
    const { job, tier } = data.gear.gems.extra;
    const field = data.fameByJob[job]!;
    s.fame.points[field.id] = data.fame.tiers[tier - 1]!.min;
    expect(socketsOf(s, data, data.toolById[SWORD]!)).toBe(3);
    const three = run(
      s,
      gem(SWORD, 0, 'gem.ruby'),
      gem(SWORD, 1, 'gem.pearl'),
      gem(SWORD, 2, 'gem.jade'),
    );
    expect(pairOf(data, three.gear.gems[SWORD]!)!.pair.name).toBe('김 서린 솥');
  });

  it('성질의 모든 짝이 무기와 도구에서 모두 힘을 준다', () => {
    const { natures } = data.gear.gems;
    for (const [i, a] of natures.entries())
      for (const b of natures.slice(i))
        for (const id of [SWORD, PICK]) {
          const both = [a.items[0]!, b.items[0]!];
          const tool = data.toolById[id]!;
          const single = gemEffects(data, tool, both.slice(0, 1)).length * 2;
          expect(gemEffects(data, tool, both).length).toBeGreaterThan(single);
        }
  });
});
