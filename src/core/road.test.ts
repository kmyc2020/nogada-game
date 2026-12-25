/** M8-08b ②: 짐을 지고 걷는 장삿길과 길에서 만나는 일 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { RoadRoll } from '../data/schema';
import type { Action } from './actions';
import { ROAD_EVENTS } from '../data/schema';
import type { FightResult } from './field';
import { reduce } from './reducer';
import { freshnessMultiplier } from './market';
import { allStocks, cargoCapacity, planTrip } from './region';
import { banditsOut, crossMinOf, roadChoices, roadFoe, roadNow, roadTo, traderOffer } from './road';
import { itemCount, netWorth } from './selectors';
import { createInitialState, type GameState } from './state';
import { minutesLeftOf } from './time';

const data = getGameData();
const { road, params } = data.fields;
const HOME = 'region.mulbitnaru';
const SOL = 'region.soljae';
const FISH = 'fish.mackerel';
const PINE = 'wood.pine';

const act = (s: GameState, a: Action) => reduce(s, a, data);
const no = (s: GameState, a: Action) => {
  const e = act(s, a).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
const run = (s: GameState, ...actions: Action[]): GameState =>
  actions.reduce((now, a) => {
    expect(no(now, a), a.type).toBeNull();
    return act(now, a).state;
  }, s);
const lot = (itemId: string, qty: number, age = 0) => ({ itemId, qty, age, quality: 0 });

function trader(seed = 'road'): GameState {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g4';
  s.player.money = 50_000;
  s.tools.owned.push('tool.weapon.sword3');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword3';
  s.inventory = [lot(FISH, 20), lot(PINE, 5), lot('supply.riceball', 4), lot('supply.dynamite', 3)];
  return s;
}
const enter = (...cargo: ReturnType<typeof lot>[]): Action => ({
  type: 'field/enter',
  to: 'field.bamboo',
  foods: ['supply.riceball', 'supply.riceball'],
  bombs: 1,
  cargo,
});
const go = (to: string): Action => ({ type: 'field/go', to });
const pick = (choice: string, result?: FightResult): Action => ({
  type: 'field/road',
  choice,
  ...(result && { result }),
});
/** 짐을 지고 나서서 그 일을 만난 참 */
function met(event: RoadRoll | null, cargo = [lot(FISH, 12), lot(PINE, 4)]): GameState {
  const s = structuredClone(run(trader(), enter(...cargo)));
  const today = s.fields.days['field.bamboo']!;
  if (event) today.road = { id: event };
  else delete today.road;
  return s;
}
/** 지금 있는 필드의 일을 없던 것으로 */
function clear(s: GameState): GameState {
  const next = structuredClone(s);
  for (const d of Object.values(next.fields.days)) delete d.road;
  return next;
}

describe('짐을 지고 걷기', () => {
  it('솔재까지 네 칸이면 창에서 떠나는 것과 같은 시간이 들고, 짐은 솔재 창고에 풀린다', () => {
    const s = trader();
    const way = roadTo(s, data, SOL)!;
    expect(way.fields).toEqual(['field.bamboo', 'field.flatrock', 'field.mossbog']);
    expect(way.minutes).toBe(planTrip(s, data, SOL)!.hours * 60);
    const before = minutesLeftOf(s, data);
    let now = clear(run(s, enter(lot(FISH, 12))));
    expect(itemCount(now, FISH)).toBe(8);
    for (const to of [...way.fields.slice(1), SOL]) now = clear(run(now, go(to)));
    expect(before - minutesLeftOf(now, data)).toBe(way.minutes);
    expect(now.player.regionId).toBe(SOL);
    expect(now.fields.out).toBeNull();
    expect(itemCount(now, FISH)).toBe(12);
    expect(now.depots[HOME]!.find((l) => l.itemId === FISH)!.qty).toBe(8);
    expect(now.player.money).toBe(s.player.money);
  });

  it('이동 시간이 한 시간 줄면 걷는 길도 한 시간 줄고, 짐이 없으면 예전 그대로다', () => {
    const s = trader();
    s.explore['trail.backhill'] = { trips: 1, best: 4, dry: 0, wins: 1, tired: 0 };
    expect(roadTo(s, data, SOL)!.minutes).toBe(planTrip(s, data, SOL)!.hours * 60);
    expect(crossMinOf(s, data, null)).toBe(params.crossMin);
  });

  it('실을 수 있는 것보다 많거나 없는 물건은 지고 나설 수 없다', () => {
    const s = trader();
    const heavy = trader();
    heavy.inventory.push(lot('ore.coal', 9999));
    expect(no(heavy, enter(lot('ore.coal', cargoCapacity(s, data) + 1)))).toBe('cargo-limit');
    expect(no(s, enter(lot(FISH, 21)))).toBe('not-enough-items');
    expect(no(s, enter(lot(FISH, 0)))).toBe('invalid-amount');
  });

  it('도착할 곳의 창고가 차 있으면 들어가지 못하고, 돌아서면 짐이 그대로 있다', () => {
    let s = met(null);
    s = clear(run(s, go('field.flatrock')));
    s = clear(run(s, go('field.mossbog')));
    s.depots[SOL] = [lot('ore.coal', 9999)];
    expect(no(s, go(SOL))).toBe('depot-full');
    s = run(s, go('field.flatrock'));
    expect(s.fields.out!.load).toHaveLength(2);
  });

  it('쓰러져도 짐은 떠나온 마을로 돌아오고, 야영하면 짐도 묵으며, 순자산에 들어간다', () => {
    const s = met(null);
    expect(netWorth(s, data)).toBeCloseTo(netWorth(trader(), data), -1);
    s.fields.days['field.bamboo']!.foes[0]!.done = undefined;
    const lost = run(s, {
      type: 'field/fight',
      foe: 0,
      result: { outcome: 'lost', hp: 0, ate: 0, bombs: 0 },
    });
    expect(lost.player.regionId).toBe(HOME);
    expect(itemCount(lost, FISH)).toBe(20);
    const camped = run(s, { type: 'field/camp' });
    expect(camped.fields.out!.load.find((l) => l.itemId === FISH)!.age).toBe(1);
  });
});

describe('길에서 만나는 일', () => {
  it('짐이 있을 때만 생기고, 같은 날 같은 곳은 늘 같으며, 일곱 가지가 모두 나온다', () => {
    expect(run(trader(), enter()).fields.days['field.bamboo']!.road).toBeUndefined();
    const seen = new Set<string>();
    for (let i = 0; i < 80 && seen.size < ROAD_EVENTS.length; i++) {
      let s = run(trader(`r${i}`), enter(lot(FISH, 5)));
      for (const next of ['field.flatrock', 'field.mossbog']) {
        const id = roadNow(s, data);
        if (id) seen.add(id);
        s = clear(s);
        s = run(s, go(next));
      }
      const again = run(trader(`r${i}`), enter(lot(FISH, 5)));
      expect(roadNow(again, data)).toBe(roadNow(run(trader(`r${i}`), enter(lot(FISH, 5))), data));
    }
    expect([...seen].sort()).toEqual([...ROAD_EVENTS].sort());
  });

  it('끊어진 다리는 풀기 전에는 지나갈 수 없다. 고치면 다음부터 빨라진다', () => {
    const s = met('bridge');
    expect(no(s, go('field.flatrock'))).toBe('road-blocked');
    expect(no(s, go(HOME))).toBe('road-blocked');
    const fixed = run(s, pick('fix'));
    expect(fixed.fields.out!.load.map((l) => l.itemId)).toEqual([FISH]);
    expect(crossMinOf(fixed, data, 'field.bamboo')).toBe(road.loadMin - road.bridge.cutMin);
    expect(minutesLeftOf(fixed, data)).toBe(minutesLeftOf(s, data));
    expect(no(fixed, pick('fix'))).toBe('nothing-here');
    const round = run(s, pick('round'));
    expect(minutesLeftOf(s, data) - minutesLeftOf(round, data)).toBe(road.bridge.roundMin);
    const blast = run(s, pick('blast'));
    expect(blast.fields.out!.bombs).toBe(0);
    expect(itemCount(blast, 'supply.dynamite')).toBe(2);
    run(blast, go('field.flatrock'));
    // 목재를 싣지 않았으면 고칠 수 없다
    expect(no(met('bridge', [lot(FISH, 12)]), pick('fix'))).toBe('not-enough-items');
  });

  it('너구리 떼: 싸움·먹을 것·동료·짐 조금', () => {
    const s = met('raccoons');
    const foe = roadFoe(s, data)!;
    const won = run(s, pick('fight', { outcome: 'won', hp: 30, ate: 0, bombs: 0 }));
    expect(won.fields.out!.fights).toBe(1);
    for (const l of foe.loot) expect(won.fields.out!.bag[l.itemId]).toBe(l.qty);
    expect(no(s, pick('fight'))).toBe('invalid-result');
    const lost = run(s, pick('fight', { outcome: 'lost', hp: 0, ate: 0, bombs: 0 }));
    expect(itemCount(lost, FISH)).toBe(20);
    const fed = run(s, pick('feed'));
    expect(fed.fields.out!.belt).toHaveLength(1);
    expect(itemCount(fed, 'supply.riceball')).toBe(3);
    expect(no(s, pick('pet'))).toBe('unknown-pet');
    const drop = run(s, pick('drop'));
    const units = (v: GameState) => v.fields.out!.load.reduce((n, l) => n + l.qty, 0);
    expect(units(s) - units(drop)).toBe(1);
  });

  it('도적: 싸우거나 통행세를 내거나 돌아가고, 두목을 이기면 쉬는 동안 나오지 않는다', () => {
    const s = met('bandits');
    expect(no(s, go('field.flatrock'))).toBe('road-blocked');
    const units = (v: GameState) => v.fields.out!.load.reduce((n, l) => n + l.qty, 0);
    const won = run(s, pick('fight', { outcome: 'won', hp: 30, ate: 0, bombs: 0 }));
    for (const l of roadFoe(s, data)!.loot) expect(won.fields.out!.bag[l.itemId]).toBe(l.qty);
    expect(units(run(s, pick('drop')))).toBeLessThan(units(s));
    const round = run(s, pick('round'));
    expect(units(round)).toBe(units(s));
    expect(minutesLeftOf(s, data) - minutesLeftOf(round, data)).toBe(road.bandits.roundMin);

    const calm = structuredClone(s);
    calm.fields.doors[road.bandits.door] = calm.clock.day;
    expect(banditsOut(s, data)).toBe(true);
    expect(banditsOut(calm, data)).toBe(false);
    calm.clock.day += 4;
    expect(banditsOut(calm, data)).toBe(true);
    // 한 번 알아낸 지름길은 두목이 돌아와도 남는다
    const [slow, fast] = [s, calm].map((v) => crossMinOf(v, data, 'field.flatrock', true));
    expect(slow! - fast!).toBe(road.bandits.cutMin);
  });

  it('장수와 바꾸면 창고에 들어갈 만큼만, 조금 이득으로 바뀐다', () => {
    const s = met('trader');
    const { give, get } = traderOffer(s, data)!;
    const price = (q: { itemId: string; qty: number }) =>
      data.itemById[q.itemId]!.basePrice * q.qty;
    expect(price(get)).toBeLessThanOrEqual(price(give) * road.trader.bonus);
    expect(price(get)).toBeGreaterThanOrEqual(price(give));
    const after = run(s, pick('swap'));
    const has = (v: GameState, id: string) =>
      v.fields.out!.load.reduce((n, l) => n + (l.itemId === id ? l.qty : 0), 0);
    expect(has(after, get.itemId)).toBe(get.qty);
    expect(has(after, give.itemId)).toBe(has(s, give.itemId) - give.qty);
    run(run(s, pick('pass')), go('field.flatrock'));
  });

  it('장수는 묵은 짐을 새것 값으로 쳐 주지 않고, 내민 그 묶음에서만 가져간다', () => {
    const fresh = met('trader', [lot(FISH, 12)]);
    const stale = structuredClone(fresh);
    stale.fields.out!.load = [lot(FISH, 12, 2)];
    const worth = (s: GameState) => {
      const o = traderOffer(s, data);
      return o ? data.itemById[o.get.itemId]!.basePrice * o.get.qty : 0;
    };
    const rate = freshnessMultiplier(data, FISH, 2);
    expect(rate).toBeLessThan(1);
    expect(worth(stale)).toBeLessThanOrEqual(12 * 30 * rate * road.trader.bonus);
    const mixed = structuredClone(fresh);
    mixed.fields.out!.load = [lot(FISH, 12), lot(FISH, 3, 2)];
    const after = run(mixed, pick('swap'));
    expect(after.fields.out!.load.find((l) => l.itemId === FISH && l.age === 2)!.qty).toBe(3);
  });

  it('짐 없이 다시 나서면 그날의 다리나 너구리 떼가 막지 않는다', () => {
    const s = met('bridge');
    s.inventory.push(lot('supply.homeward', 1));
    const back = run(run(s, { type: 'field/scroll' }), enter());
    expect(back.fields.days['field.bamboo']!.road).toEqual({ id: 'bridge' });
    expect(roadNow(back, data)).toBeNull();
    run(back, go('field.flatrock'));
  });

  it('지고 있는 짐도 가진 물건이다', () => {
    const lots = allStocks(met(null)).flatMap((s) => s.lots);
    expect(lots.reduce((n, l) => n + (l.itemId === FISH ? l.qty : 0), 0)).toBe(20);
  });

  it('소나기에 서두르면 상하는 짐만 하루 묵고, 쉬면 길 끝 마을의 오늘 값을 듣는다', () => {
    const s = met('rain');
    const ages = (v: GameState) => v.fields.out!.load.map((l) => [l.itemId, l.age]);
    expect(ages(run(s, pick('hurry')))).toEqual([
      [FISH, 1],
      [PINE, 0],
    ]);
    const heard = run(s, pick('wait'));
    expect(ages(heard)).toEqual(ages(s));
    expect(heard.visits[SOL]!.day).toBe(s.clock.day);
  });

  it('아이를 데려다주면 한 시간이 들고 보답을 받는다. 샛길에서는 그 산에서 나는 것을 줍는다', () => {
    const s = met('child');
    const taken = run(s, pick('take'));
    expect(minutesLeftOf(s, data) - minutesLeftOf(taken, data)).toBe(road.child.minutes);
    for (const g of road.child.gifts) expect(taken.fields.out!.bag[g.item]).toBe(g.qty);
    const path = met('path');
    const gets = roadChoices(path, data)[0]!.gets;
    expect(gets.length).toBeGreaterThan(0);
    const looked = run(path, pick('look'));
    for (const g of gets) expect(looked.fields.out!.bag[g.itemId]).toBe(g.qty);
    // 비켜 가도 되는 일은 그냥 지나갈 수 있다
    run(path, go('field.flatrock'));
  });

  it('시간이 모자라면 시간이 드는 것은 고를 수 없다', () => {
    const s = met('bridge', [lot(FISH, 1)]);
    s.fields.out!.bombs = 0;
    s.clock.hour = 19;
    s.clock.minute = 50;
    const blocks = roadChoices(s, data).map((c) => c.block);
    expect(blocks).toEqual(['not-enough-items', 'not-enough-items', 'not-enough-time']);
    // 야영하고 나면 길이 다시 열린다
    const camped = run(s, { type: 'field/camp' });
    expect(minutesLeftOf(camped, data)).toBeGreaterThan(road.loadMin);
  });
});
