import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { canEngrave, engraveCost } from './gear';
import { makeExplorePlan } from './jobs/explore';
import { withTrait } from './duel';
import { currentFavor, favorBlock, isNeighborDone, lostItemAt, neighborsHere } from './neighbors';
import { statValue } from './progression';
import { reduce } from './reducer';
import type { RejectReason } from './events';
import type { Action } from './actions';
import { createInitialState, type GameState } from './state';
import { STAT } from './statIds';

const data = getGameData();
const { people } = data.neighbors;
const start = (edit?: (s: GameState) => void): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'n', now: 0 }));
  s.clock.day = 10;
  s.player.gradeId = 'grade.g4';
  s.player.money = 100_000;
  s.stats['money.earned'] = 200_000;
  edit?.(s);
  return s;
};
const give = (s: GameState, itemId: string, qty: number) =>
  s.inventory.push({ itemId, qty, age: 0, quality: 0 });
const no = (s: GameState, action: Action): RejectReason | null => {
  const e = reduce(s, action, data).events[0]!;
  return e.type === 'action/rejected' ? e.reason : null;
};
/** 부탁 물건을 채우고 건넨 뒤 하루 지난다 */
function helpOnce(s: GameState, id: string): GameState {
  const def = data.neighborById[id]!;
  const favor = currentFavor(s, def)!;
  const ready = structuredClone(s);
  for (const need of favor.needs) give(ready, need.items[0]!, need.qty);
  if (favor.withPet) {
    const pet = data.pets.pets[0]!.id;
    ready.pets.friends[pet] = { bond: 99, exp: 0 };
    ready.pets.with = pet;
  }
  const { state, events } = reduce(ready, { type: 'neighbor/help', id }, data);
  expect(events[0]).toMatchObject({ type: 'neighbor/helped', id });
  const next = structuredClone(state);
  next.clock.day += 1;
  return next;
}
const befriend = (s: GameState, id: string) =>
  data.neighborById[id]!.favors.reduce((x) => helpOnce(x, id), s);

describe('이웃 (M8-01)', () => {
  it('첫날에는 아무도 없고, 돈을 벌고 등급이 오르면 하나씩 나타난다', () => {
    const fresh = createInitialState(data, { seed: 'n', now: 0 });
    expect(neighborsHere(fresh, data)).toEqual([]);
    expect(neighborsHere(start(), data).map((n) => n.id)).toEqual(people.map((n) => n.id));
    // 다른 마을에서는 만날 수 없다
    const away = start((s) => void (s.player.regionId = 'region.soljae'));
    expect(neighborsHere(away, data)).toEqual([]);
    expect(no(away, { type: 'neighbor/hear', id: people[0]!.id })).toBe('no-favor');
  });

  it('부탁을 들으면 기록되고, 같은 부탁을 두 번 듣지 않는다', () => {
    const id = 'neighbor.dallae';
    const { state } = reduce(start(), { type: 'neighbor/hear', id }, data);
    expect(state.neighbors[id]).toEqual({ step: 0, heard: 1, day: 0 });
    expect(no(state, { type: 'neighbor/hear', id })).toBe('already-done');
    expect(state.clock).toEqual(start().clock);
  });

  it('모자라면 받지 않고, 섞어서 채워도 된다. 상한 것은 세지 않는다', () => {
    const id = 'neighbor.dallae';
    const few = start((s) => give(s, 'fish.goby', 3));
    expect(no(few, { type: 'neighbor/help', id })).toBe('not-enough-items');
    const rotten = start((s) => {
      give(s, 'fish.goby', 3);
      s.inventory.push({ itemId: 'fish.horse_mackerel', qty: 5, age: 90, quality: 0 });
    });
    expect(no(rotten, { type: 'neighbor/help', id })).toBe('not-enough-items');
    const mixed = start((s) => {
      give(s, 'fish.goby', 3);
      give(s, 'fish.horse_mackerel', 3);
    });
    const { state, events } = reduce(mixed, { type: 'neighbor/help', id }, data);
    expect(events[0]).toMatchObject({
      given: [
        { itemId: 'fish.goby', qty: 3 },
        { itemId: 'fish.horse_mackerel', qty: 1 },
      ],
      step: 1,
      finished: false,
    });
    expect(state.inventory).toEqual([
      { itemId: 'fish.horse_mackerel', qty: 2, age: 0, quality: 0 },
    ]);
  });

  it('다음 부탁은 하루 지나야 한다', () => {
    const id = 'neighbor.dallae';
    const def = data.neighborById[id]!;
    const next = helpOnce(start(), id);
    const sameDay = { ...next, clock: { ...next.clock, day: next.clock.day - 1 } };
    expect(currentFavor(sameDay, def)).toBeNull();
    expect(no(sameDay, { type: 'neighbor/help', id })).toBe('no-favor');
    expect(currentFavor(next, def)).toBe(def.favors[1]);
  });

  it('살피의 두 번째 부탁은 동료를 데려와야 한다', () => {
    const def = data.neighborById['neighbor.salpi']!;
    const s = helpOnce(start(), def.id);
    give(s, 'loot.egg', 2);
    expect(favorBlock(s, data, currentFavor(s, def)!)).toBe('no-companion');
  });

  it('다 들어주면 저마다 다른 능력을 늘 얻고, 더 부탁하지 않는다', () => {
    const stats = {
      'neighbor.dallae': 'workshop.kitchenBatch',
      'neighbor.moru': STAT.gearEngrave,
      'neighbor.salpi': STAT.exploreSecret,
      'neighbor.ssuktteum': STAT.exploreTonic,
    };
    for (const [id, stat] of Object.entries(stats)) {
      const s = start();
      const done = befriend(s, id);
      expect(isNeighborDone(done, data.neighborById[id]!)).toBe(true);
      expect(statValue(done, data, stat)).toBe(statValue(s, data, stat) + 1);
      expect(no(done, { type: 'neighbor/help', id })).toBe('no-favor');
    }
  });
});

describe('이웃이 여는 것 (M8-01)', () => {
  const hiker = (edit?: (s: GameState) => void) =>
    start((s) => {
      s.tools.owned.push('tool.weapon.sword1');
      s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
      edit?.(s);
    });
  const site = 'trail.backhill';
  const places = (s: GameState, day: number) =>
    makeExplorePlan(s, data, site, day, 8)!.stages.flat();

  it('모루의 망치는 부탁을 들은 뒤에만 샛길에 놓이고, 찾으면 사라진다. 팔 수는 없다', () => {
    const s = helpOnce(hiker(), 'neighbor.moru');
    expect(lostItemAt(s, data, site)).toBeNull();
    const heard = reduce(s, { type: 'neighbor/hear', id: 'neighbor.moru' }, data).state;
    expect(lostItemAt(heard, data, 'trail.foggy')).toBeNull();
    for (let day = 10; day < 40; day++) {
      const found = places(heard, day).filter((p) => p.id === 'room.lost');
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ nodes: [{ itemId: 'loot.hammer', qty: 1 }] });
    }
    const held = structuredClone(heard);
    give(held, 'loot.hammer', 1);
    expect(places(held, 10).some((p) => p.id === 'room.lost')).toBe(false);
    expect(no(held, { type: 'market/sell', itemId: 'loot.hammer', age: 0, qty: 1 })).toBe(
      'unknown-item',
    );
  });

  it('살피를 도우면 갈 때마다 숨은 자리가 하나 있고, 그 산길 물건이 배로 나온다', () => {
    const friend = befriend(hiker(), 'neighbor.salpi');
    const { secret } = data.jobs.explore.params;
    let rares = 0;
    for (let day = 10; day < 60; day++) {
      expect(places(hiker(), day).some((p) => p.id === 'room.secret')).toBe(false);
      const found = places(friend, day).filter((p) => p.id === 'room.secret');
      expect(found).toHaveLength(1);
      const [place] = found;
      if (place!.kind !== 'gather') throw new Error('줍는 곳이 아닙니다');
      expect(place!.nodes.length).toBeGreaterThanOrEqual(secret.nodes[0]);
      expect(place!.nodes.every((n) => n.qty % secret.qtyMul === 0)).toBe(true);
      if (place!.rare) rares += 1;
    }
    expect(rares).toBeGreaterThan(5);
    expect(rares).toBeLessThan(28);
  });

  it('쑥뜸의 보약이 있으면 탐험에서 져도 남은 시간을 쓴다', () => {
    const lose = (s: GameState) => {
      const going = reduce(
        s,
        { type: 'job/start', jobId: 'job.explore', zoneId: site },
        data,
      ).state;
      const result = {
        start: 0,
        path: [0],
        done: [[]],
        used: [],
        gifts: [],
        outcome: 'lost' as const,
      };
      const { state, events } = reduce(going, { type: 'job/complete', result }, data);
      expect(events[0]!.type).toBe('job/completed');
      return state.clock.hour;
    };
    const { dayEndHour, dayStartHour } = data.game.calendar;
    // 첫 길이 싸움터인 날을 고른다
    const fightDay = (s: GameState) => {
      while (places(s, s.clock.day)[0]!.kind !== 'fight') s.clock.day += 1;
      return s;
    };
    expect(lose(fightDay(hiker()))).toBe(dayEndHour);
    expect(lose(fightDay(befriend(hiker(), 'neighbor.ssuktteum')))).toBe(
      dayStartHour + data.jobs.explore.round.hours,
    );
  });

  it('모루에게 배우면 무기에 버릇을 새기고, 다시 새기면 바뀐다', () => {
    const toolId = 'tool.weapon.sword1';
    const [quick, heavy] = data.gear.engrave.traits;
    const act = (traitId: string) => ({ type: 'gear/engrave', toolId, traitId }) as const;
    expect(no(hiker(), act(quick!.id))).toBe('locked');
    const s = befriend(hiker(), 'neighbor.moru');
    expect(canEngrave(s, data)).toBe(true);
    expect(no(s, act(quick!.id))).toBe('not-enough-items');
    const cost = engraveCost(data, data.toolById[toolId]!);
    for (const i of cost.items) give(s, i.itemId, i.qty * 2);
    const once = reduce(s, act(quick!.id), data).state;
    expect(once.player.money).toBe(s.player.money - cost.money);
    expect(makeExplorePlan(once, data, site, 10, 8)!.trait).toBe(quick);
    expect(no(once, act(quick!.id))).toBe('already-done');
    const twice = reduce(once, act(heavy!.id), data).state;
    expect(twice.gear.trait).toEqual({ [toolId]: heavy!.id });
  });

  it('버릇은 싸움 규칙의 그 부분만 바꾼다', () => {
    const base = data.combat;
    expect(withTrait(base, null)).toBe(base);
    const by = (id: string) =>
      withTrait(
        base,
        data.gear.engrave.traits.find((t) => t.id === id)!,
      );
    expect(by('trait.quick').player.chargeMs).toBeLessThan(base.player.chargeMs);
    expect(by('trait.quick').weapons).toEqual(base.weapons);
    by('trait.heavy').weapons.forEach((w, i) => {
      expect(w.heavy.damage).toBeGreaterThan(base.weapons[i]!.heavy.damage);
      expect(w.light).toEqual(base.weapons[i]!.light);
    });
    const sling = by('trait.sling').player.throw;
    expect(sling.damage).toBeGreaterThan(base.player.throw.damage);
    expect(sling.cooldownMs).toBeLessThan(base.player.throw.cooldownMs);
  });
});
