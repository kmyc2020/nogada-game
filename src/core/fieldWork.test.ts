import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { isFound } from './collection';
import { standIn } from './field.testkit';
import { fishingPlanFor } from './jobs/fishing';
import { miningPlanFor } from './jobs/mining';
import { findChance, rollFind } from './rarity';
import { reduce } from './reducer';
import { inventoryValue, itemCount } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const spots = data.fields.fields.filter((f) => f.work);
const act = (s: GameState, a: Action) => reduce(s, a, data);
const no = (s: GameState, a: Action) => {
  const e = act(s, a).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
const WORK: Action = { type: 'field/work' };

function worker(field: (typeof spots)[number], seed = 'work'): GameState {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g5';
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  s.inventory.push({ itemId: data.fields.params.scroll, qty: 1, age: 0, quality: 0 });
  return standIn(s, data, field);
}

describe('필드의 노가다 자리(M8-08c ③)', () => {
  it('낚시 세 곳, 광맥 두 곳이다', () => {
    expect(spots.map((f) => [f.id, f.work!.job])).toEqual([
      ['field.flatrock', 'job.mining'],
      ['field.mossbog', 'job.fishing'],
      ['field.pools', 'job.fishing'],
      ['field.gallery', 'job.mining'],
      ['field.cliff', 'job.fishing'],
    ]);
  });

  it.each(spots.map((f) => [f.work!.name, f] as const))(
    '%s: 한 판을 시작하면 한 시간이 가고 숲에 그대로 있다',
    (_, field) => {
      const s = act(worker(field), WORK).state;
      expect(s.jobs.active).toMatchObject({ jobId: field.work!.job, field: true });
      expect(fishingPlanFor(s, data, null) ?? miningPlanFor(s, data)).not.toBeNull();
      // 하는 동안에는 숲을 걷지 못한다
      expect(no(s, WORK)).toBe('job-in-progress');
      expect(no(s, { type: 'field/walk' })).toBe('job-in-progress');
    },
  );

  it('캔 것은 배낭에 들고, 마을에 닿으면 창고에 들어간다. 쓰러지면 보따리에 남는다', () => {
    const field = data.fieldById['field.flatrock']!;
    // 광석이 나오는 판을 찾는다
    for (let i = 0; i < 40; i++) {
      const s = act(worker(field, `w${i}`), WORK).state;
      const plan = miningPlanFor(s, data)!;
      const at = plan.cells.findIndex((c) => c.ore && !c.hard && !c.cracked);
      const r = act(s, { type: 'job/complete', result: { hits: [at] } });
      const { haul, minutes } = r.state.fields.out!;
      if (haul.length === 0) continue;
      const { itemId, qty } = haul[0]!;
      expect(minutes).toBe(60);
      expect(r.state.clock.hour).toBe(s.clock.hour + 1);
      expect(itemCount(r.state, itemId)).toBe(itemCount(s, itemId));
      expect(r.state.stats['rounds.job.mining']).toBe(1);
      const home = act(r.state, { type: 'field/scroll' }).state;
      expect(home.fields.out).toBeNull();
      expect(itemCount(home, itemId)).toBe(itemCount(s, itemId) + qty);
      // 광석을 캔 것이지 탐험을 한 것은 아니다
      expect(home.stats['rounds.job.explore']).toBeUndefined();
      const fallen = structuredClone(r.state);
      fallen.fields.days[field.id]!.foes[0]!.done = undefined;
      const lost = act(fallen, {
        type: 'field/fight',
        foe: 0,
        result: { outcome: 'lost', hp: 0, ate: 0, bombs: 0 },
      });
      expect(lost.state.fields.out).toBeNull();
      expect(itemCount(lost.state, itemId)).toBe(itemCount(s, itemId));
      const { bundles } = lost.state.fields;
      expect(bundles).toEqual([expect.objectContaining({ field: field.id, haul })]);
      // 그 숲에 다시 와서 집으면 마을 창고까지 온다(M9-76d)
      const again = structuredClone(r.state);
      Object.assign(again.fields, { bundles });
      again.fields.out!.haul = [];
      const back = act(act(again, { type: 'field/bundle', no: 1 }).state, { type: 'field/scroll' });
      expect(itemCount(back.state, itemId)).toBe(itemCount(s, itemId) + qty);
      return;
    }
    throw new Error('광석이 나오는 판이 없다');
  });

  it('숲에서 낚은 것도 야영하면 묵고, 가진 것과 순자산에 들어간다', () => {
    const s = worker(data.fieldById['field.mossbog']!);
    const [fish] = data.items.filter((i) => i.category === 'fish' && i.perish !== undefined);
    const empty = inventoryValue(s, data);
    s.fields.out!.haul.push({ itemId: fish!.id, qty: 3, age: 0, quality: 0 });
    expect(inventoryValue(s, data)).toBeGreaterThan(empty);
    expect(isFound(s, fish!.id)).toBe(true);
    s.clock.hour = data.game.calendar.dayEndHour - 1;
    const camped = act(s, { type: 'field/camp' }).state;
    expect(camped.clock.day).toBe(s.clock.day + 1);
    expect(camped.fields.out!.haul[0]!.age).toBeGreaterThan(0);
  });

  it('한 판 하고 건너갈 시간이 없으면 시작하지 못한다', () => {
    const s = worker(data.fieldById['field.mossbog']!);
    s.clock = { ...s.clock, hour: data.game.calendar.dayEndHour - 1, minute: 0 };
    expect(no(s, WORK)).toBe('not-enough-time');
  });

  it('노가다 자리가 없는 필드에서는 못 한다', () => {
    expect(no(worker(data.fieldById['field.bamboo']!), WORK)).toBe('nothing-here');
  });

  it('귀한 것이 마을보다 1.5배 나온다', () => {
    const s = worker(data.fieldById['field.gallery']!);
    const here = act(s, WORK).state;
    const hits = (state: GameState) => {
      let n = 0;
      for (let i = 0; i < 6000; i++)
        if (
          rollFind(state, data, 'job.mining', 'mine.soljae_pit', { key: [i, 9], grades: ['rare'] })
        )
          n += 1;
      return n / 6000;
    };
    const chance = findChance(s, data, 'job.mining', 'rare', 0);
    const [village, field] = [hits(s), hits(here)];
    expect(village).toBeCloseTo(chance, 1.7);
    expect(field / village).toBeGreaterThan(1.3);
    expect(field / village).toBeLessThan(1.7);
  });
});
