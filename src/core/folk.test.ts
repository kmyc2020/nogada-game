/** 마을 사람의 사건(M9-91): 부르기 · 미루기 · 곶감 서리를 마친 뒤 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { folkData } from '../data/folk';
import { folkCall, treeGrowth } from './folk';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { wall, tree } = folkData;
const night = (day = wall.fromDay, hour = wall.hour): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'folk', now: 0 }));
  s.clock.day = day;
  s.clock.hour = hour;
  return s;
};
const count = (s: GameState) =>
  s.inventory.filter((l) => l.itemId === wall.item).reduce((n, l) => n + l.qty, 0);

describe('밤에 담 위에서 부르는 사람', () => {
  it('셋째 날 저녁부터, 이 고장에 있을 때만 부른다', () => {
    expect(folkCall(night(wall.fromDay - 1))).toBeNull();
    expect(folkCall(night(wall.fromDay, wall.hour - 1))).toBeNull();
    expect(folkCall(night())).toEqual({ id: wall.id, put: 0 });
    // 하루를 다 써도(해가 져도) 아직 부르고 있다
    expect(folkCall(night(40, data.game.calendar.dayEndHour))).not.toBeNull();
    const away = night();
    away.player.regionId = 'region.soljae';
    expect(folkCall(away)).toBeNull();
  });

  it('미루면 그날은 가고 이튿날 더 요란하게 온다. 잃는 것은 없다', () => {
    const s = night();
    const later = reduce(s, { type: 'folk/later' }, data).state;
    expect(folkCall(later)).toBeNull();
    expect(later.player).toEqual(s.player);
    const next = structuredClone(later);
    next.clock.day++;
    expect(folkCall(next)).toEqual({ id: wall.id, put: 1 });
    const again = reduce(later, { type: 'folk/later' }, data);
    expect(again.events[0]).toMatchObject({ type: 'action/rejected' });
  });

  it('다녀오면 들고 나온 줄이 창고에 들고, 다시 부르지 않고, 집 곁에 씨를 묻는다', () => {
    const { state, events } = reduce(night(), { type: 'folk/wall', strings: 5 }, data);
    expect(events).toContainEqual({ type: 'folk/walled', got: 5 });
    expect(count(state)).toBe(5);
    expect(treeGrowth(state, data)).toBe(0);
    const next = structuredClone(state);
    next.clock.day += 5;
    expect(folkCall(next)).toBeNull();
  });

  it('창고가 가득해도 이야기는 끝나고, 있을 수 없는 줄 수는 받지 않는다', () => {
    const full = night();
    full.inventory.push({ itemId: 'fish.mackerel', qty: 99999, age: 0, quality: 0 });
    const { state, events } = reduce(full, { type: 'folk/wall', strings: 9 }, data);
    expect(events).toContainEqual({ type: 'folk/walled', got: 0 });
    expect(state.folk.tree).toBe(wall.fromDay);
    for (const strings of [-1, 2.5, wall.most + 1])
      expect(reduce(night(), { type: 'folk/wall', strings }, data).events[0]).toMatchObject({
        reason: 'invalid-result',
      });
  });

  it('감나무는 철이 바뀔 때마다 한 뼘씩 자라다 다 자란다', () => {
    const { seasonLength } = data.game.calendar;
    const s = structuredClone(reduce(night(), { type: 'folk/wall', strings: 1 }, data).state);
    const at = (day: number) => ((s.clock.day = day), treeGrowth(s, data));
    expect(at(seasonLength)).toBe(0);
    expect(at(seasonLength + 1)).toBe(1);
    expect(at(seasonLength * 3 + 1)).toBe(3);
    expect(at(seasonLength * 40)).toBe(tree.steps);
    expect(treeGrowth(night(), data)).toBeNull();
  });
});
