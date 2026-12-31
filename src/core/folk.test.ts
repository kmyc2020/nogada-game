/** 마을 사람의 사건(M9-91): 부르기 · 미루기 · 곶감 서리를 마친 뒤 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { folkData } from '../data/folk';
import { FIRST_PAGE, folkCall, sillyStall, STALL_TALE, treeGrowth } from './folk';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { wall, tree, stall } = folkData;
const night = (day = wall.fromDay, hour = wall.hour): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'folk', now: 0 }));
  s.clock.day = day;
  s.clock.hour = hour;
  // 넉살의 사건은 끝난 것으로 두고 곶감 서리만 본다
  s.folk.who[stall.id] = { step: 2, day: 1, put: 0 };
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

describe('넉살이 부르는 날(M9-111)', () => {
  const at = (day: number, hour = 9): GameState => {
    const s = structuredClone(createInitialState(data, { seed: 'folk', now: 0 }));
    s.clock.day = day;
    s.clock.hour = hour;
    return s;
  };
  const played = (won: boolean) =>
    structuredClone(reduce(at(stall.fromDay), { type: 'folk/stall', won }, data).state);
  const on = (s: GameState, day: number, hour: number) => {
    const next = structuredClone(s);
    next.clock.day = day;
    next.clock.hour = hour;
    return next;
  };

  it('둘째 날 낮부터 부르고, 이기면 한 냥, 지면 빈손이지만 이야기는 이어진다', () => {
    expect(folkCall(at(stall.fromDay - 1))).toBeNull();
    expect(folkCall(at(stall.fromDay))).toEqual({ id: stall.id, put: 0 });
    const before = at(stall.fromDay).player.money;
    expect(played(true).player.money).toBe(before + stall.pay);
    expect(played(false).player.money).toBe(before);
    expect(played(false).folk.tales[STALL_TALE]).toEqual({ day: stall.fromDay, won: false });
    expect(folkCall(played(true))).toBeNull();
  });

  it('하루에 사건은 하나만: 넉살과 겪은 저녁에는 담 위에서 부르지 않고 이튿날 부른다', () => {
    const s = structuredClone(
      reduce(at(wall.fromDay), { type: 'folk/stall', won: true }, data).state,
    );
    expect(folkCall(on(s, wall.fromDay, wall.hour))).toBeNull();
    expect(folkCall(on(s, wall.fromDay + 1, wall.hour))?.id).toBe(wall.id);
  });

  it('이틀 뒤 저녁에 장부를 들고 오고, 미뤄도 그날의 일을 잊지 않는다', () => {
    const s = played(true);
    s.folk.who[wall.id] = { step: 1, day: 1, put: 0 };
    const due = stall.fromDay + stall.rest;
    expect(folkCall(on(s, due - 1, stall.hour))).toBeNull();
    expect(folkCall(on(s, due, stall.hour - 1))).toBeNull();
    const eve = on(s, due, stall.hour);
    expect(folkCall(eve)).toEqual({ id: stall.id, put: 0 });
    const later = reduce(eve, { type: 'folk/later' }, data).state;
    expect(later.folk.who[stall.id]).toEqual({ step: 1, day: due, put: 1 });
    expect(folkCall(later)).toBeNull();
    expect(folkCall(on(later, due + 1, stall.hour))).toEqual({ id: stall.id, put: 1 });
  });

  it('장부는 부를 때만 처음 적고, 그 뒤로는 언제든 다시 우긴다. 이긴 그림은 져도 그대로다', () => {
    const s = played(true);
    s.folk.who[wall.id] = { step: 1, day: 1, put: 0 };
    const page = (g: GameState, mine: boolean, ...seen: string[]) =>
      reduce(g, { type: 'folk/page', mine, seen }, data);
    expect(page(s, true).events[0]).toMatchObject({ type: 'action/rejected' });
    const eve = on(s, stall.fromDay + stall.rest, stall.hour);
    const lost = page(eve, false, 'tiny').state;
    expect(lost.folk.pages[FIRST_PAGE]).toMatchObject({ mine: false, seen: ['tiny'] });
    expect(folkCall(on(lost, 60, stall.hour))).toBeNull();
    const won = page(on(lost, 60, 9), true, 'tiny', 'flew').state;
    expect(won.folk.pages[FIRST_PAGE]).toMatchObject({ mine: true, seen: ['tiny', 'flew'] });
    expect(page(won, false).state.folk.pages[FIRST_PAGE]!.mine).toBe(true);
  });

  it('넉살의 좌판은 이튿날부터 날마다 하나씩 우스워지다 멈춘다', () => {
    const s = played(false);
    const n = (day: number) => sillyStall(on(s, day, 9));
    expect([0, 1, 2, 6, 40].map((d) => n(stall.fromDay + d))).toEqual([0, 1, 2, 6, stall.silly]);
  });
});
