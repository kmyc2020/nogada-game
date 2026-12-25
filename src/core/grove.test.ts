import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import {
  batches,
  FULL_HEARTS,
  fruitOn,
  giftOf,
  groveGoods,
  heartsOf,
  honeyIn,
  likes,
  maxLove,
  type Tree,
} from './grove';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { cap, growDays, love } = data.grove;
const start = (day = 1): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'grove', now: 0 }));
  s.player.gradeId = 'grade.g3';
  s.player.money = 100_000;
  s.clock.day = day;
  return s;
};
const run = (s: GameState, ...actions: Action[]) => {
  let state = s;
  const events = [];
  for (const a of actions) {
    const r = reduce(state, a, data);
    state = structuredClone(r.state);
    events.push(...r.events);
  }
  const no = events.find((e) => e.type === 'action/rejected');
  return { state, events, why: no?.type === 'action/rejected' ? no.reason : null };
};
const tree = (kind: string, since: number): Tree => ({ kind, since, grown: since, graft: null });
const later = (s: GameState, days: number) => {
  const t = structuredClone(s);
  t.clock.day += days;
  return t;
};

describe('쌓이는 셈', () => {
  it('정한 날마다 한 번씩, 끝까지만 쌓이고 나머지 날은 이어진다', () => {
    expect(batches(0, 0, 2, 4)).toEqual({ n: 0, at: 0 });
    expect(batches(0, 3, 2, 4)).toEqual({ n: 1, at: 2 });
    expect(batches(0, 8, 2, 4)).toEqual({ n: 4, at: 8 });
    // 다 찬 뒤의 날은 넘친다
    expect(batches(0, 50, 2, 4)).toEqual({ n: 4, at: 50 });
    // 맞는 날만 센다
    expect(batches(0, 6, 1, 9, (d) => d > 4)).toEqual({ n: 2, at: 6 });
  });
});

describe('뒤뜰의 문', () => {
  it('등급이 모자라거나 다른 고장이면 못 한다', () => {
    const buy: Action = { type: 'grove/buy', kind: 'animal.hen', name: null };
    const low = start();
    low.player.gradeId = data.grades[0]!.id;
    expect(run(low, buy).why).toBe('locked');
    const away = start();
    away.player.regionId = 'region.soljae';
    expect(run(away, buy).why).toBe('wrong-region');
  });
});

describe('과수원', () => {
  it('심은 나무는 다 자란 이튿날부터 제철에만 열리고, 거두면 다시 센다', () => {
    const { state, why } = run(start(), { type: 'grove/plant', spot: 2, kind: 'tree.plum' });
    expect(why).toBeNull();
    expect(state.player.money).toBe(100_000 - data.grove.trees[0]!.price);
    expect(state.grove.trees).toHaveLength(3);
    expect(groveGoods(later(state, growDays), data)).toEqual([]);
    const ripe = later(state, growDays + 2);
    expect(groveGoods(ripe, data)).toEqual([{ itemId: 'crop.green_plum', qty: 8, quality: 0 }]);
    const got = run(ripe, { type: 'grove/gather' });
    expect(got.why).toBeNull();
    expect(got.state.inventory.find((l) => l.itemId === 'crop.green_plum')?.qty).toBe(8);
    expect(run(got.state, { type: 'grove/gather' }).why).toBe('nothing-to-harvest');
    expect(groveGoods(later(got.state, 1), data)[0]!.qty).toBe(4);
    // 봄이 지나면 달려 있던 것만 남고, 가을에 가도 더 열리지 않는다
    const autumn = later(ripe, data.game.calendar.seasonLength * 2);
    expect(groveGoods(autumn, data)[0]!.qty).toBe(4 * cap);
  });

  it('다 자란 다른 나무가 있으면 접붙여 두 과일이 열리고, 한 번만 붙는다', () => {
    const s = start(30);
    s.grove.trees = [tree('tree.peach', 25), tree('tree.plum', 25)];
    const graft: Action = { type: 'grove/graft', spot: 0, kind: 'tree.plum' };
    expect(run(s, { ...graft, kind: 'tree.peach' }).why).toBe('nothing-to-tend');
    expect(run(s, { ...graft, kind: 'tree.apple' }).why).toBe('nothing-to-tend');
    const { state, why } = run(s, graft);
    expect(why).toBeNull();
    expect(state.grove.trees[0]!.graft).toEqual({ kind: 'tree.plum', since: 30 });
    expect(run(state, graft).why).toBe('nothing-to-tend');
    expect(run(state, { type: 'grove/fell', spot: 0 }).state.grove.trees[0]).toBeNull();
  });
});

describe('목장', () => {
  it('하루에 한 번 쓰다듬고 한 번 먹인다. 좋아하는 것이면 알게 되고 더 가까워진다', () => {
    const bought = run(start(), { type: 'grove/buy', kind: 'animal.hen', name: ' 콩떡 ' }).state;
    const hen = bought.grove.animals[0]!;
    expect(hen.name).toBe('콩떡');
    const best = likes(bought, data, hen);
    const other = data.farm.crops.find((c) => c.item !== best)!.item;
    for (const itemId of [best, other])
      bought.inventory.push({ itemId, qty: 1, age: 0, quality: 0 });
    const one = run(
      bought,
      { type: 'grove/stroke', id: 1 },
      { type: 'grove/feed', id: 1, itemId: best },
    );
    expect(one.why).toBeNull();
    expect(one.state.grove.animals[0]).toMatchObject({
      love: love.stroke + love.liked,
      known: true,
    });
    expect(one.state.inventory.some((l) => l.itemId === best)).toBe(false);
    expect(run(one.state, { type: 'grove/stroke', id: 1 }).why).toBe('already-done');
    expect(run(one.state, { type: 'grove/feed', id: 1, itemId: other }).why).toBe('already-done');
    const plain = run(bought, { type: 'grove/feed', id: 1, itemId: other }).state.grove.animals[0]!;
    expect(plain).toMatchObject({ love: love.feed, known: false });
  });

  it('하트가 차면 품질이 오르고 더 주며, 열 번째마다 금빛 달걀을 준다', () => {
    const s = run(start(), { type: 'grove/buy', kind: 'animal.hen', name: null }).state;
    const hen = () => s.grove.animals[0]!;
    s.clock.day += 1;
    expect(giftOf(s, data, hen()).goods).toEqual([{ itemId: 'crop.hen_egg', qty: 2, quality: 0 }]);
    hen().love = love.perHeart * 2;
    expect(giftOf(s, data, hen()).goods[0]!.quality).toBe(1);
    hen().love = maxLove(data);
    expect(heartsOf(data, hen())).toBe(FULL_HEARTS);
    expect(giftOf(s, data, hen()).goods).toEqual([{ itemId: 'crop.hen_egg', qty: 3, quality: 2 }]);
    let state = s;
    let gold = 0;
    for (let i = 0; i < love.treasureEvery * 2; i++) {
      const r = run(state, { type: 'grove/gather' });
      expect(r.why).toBeNull();
      const e = r.events.find((x) => x.type === 'grove/gathered');
      if (e?.type === 'grove/gathered')
        gold += e.items.filter((x) => x.itemId === 'crop.gold_egg').length;
      state = later(r.state, 1);
      state.clock.hour = s.clock.hour;
    }
    expect(gold).toBe(2);
  });

  it('우리가 차면 더 못 들이고, 보내면 산 값의 반을 받는다', () => {
    let s = start();
    for (let i = 0; i < data.grove.pens; i++)
      s = run(s, { type: 'grove/buy', kind: 'animal.hen', name: null }).state;
    expect(run(s, { type: 'grove/buy', kind: 'animal.hen', name: null }).why).toBe('pets-full');
    const sent = run(s, { type: 'grove/part', id: 2 }).state;
    expect(sent.grove.animals.map((a) => a.id)).not.toContain(2);
    expect(sent.player.money - s.player.money).toBe(data.grove.animals[0]!.price / 2);
  });
});

describe('벌통', () => {
  it('꽃이 핀 날만 모이고, 옮기면 처음부터 다시 센다', () => {
    const s = run(start(), { type: 'grove/hive', flower: 'flower.rape' }).state;
    const four = later(s, 7);
    expect(honeyIn(four, data, four.grove.hives[0]!).goods[0]).toMatchObject({
      itemId: 'crop.honey_rape',
      qty: data.grove.honeyQty * 2,
    });
    const moved = run(four, { type: 'grove/move', hive: 0, flower: 'flower.acacia' }).state;
    expect(groveGoods(later(moved, 3), data)).toEqual([]);
  });

  it('과수원 옆이면 다 자란 나무가 있어야 모이고, 나무에 과일이 더 열린다', () => {
    const s = start(8);
    s.grove.hives = [{ flower: 'flower.fruit', since: 1 }];
    expect(groveGoods(s, data)).toEqual([]);
    s.grove.trees = [tree('tree.plum', 5)];
    expect(fruitOn(s, data, s.grove.trees[0]!).goods[0]!.qty).toBe(3 * (4 + data.grove.beeFruit));
    expect(honeyIn(s, data, s.grove.hives[0]!).n).toBe(1);
  });
});
