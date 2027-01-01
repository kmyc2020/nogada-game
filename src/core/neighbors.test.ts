import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import { canEngrave, engraveCost } from './gear';
import { daysOf } from './field.testkit';
import { fighterOf } from './fighter';
import { withTrait } from './duel';
import {
  clientNeighbor,
  currentFavor,
  favorBlock,
  heartsOf,
  isNeighborDone,
  lostItemAt,
  neighborRecord,
  neighborsHere,
  NEW_NEIGHBOR,
  showable,
  untoldHeart,
} from './neighbors';
import { nightBoatWaits } from './jobs/fishing';
import {
  applyHaggleMove,
  currentVisit,
  defaultDisplay,
  hagglePlanFor,
  startHaggle,
} from './jobs/haggle';
import { shelfable, shelfLuck } from './shelf';
import { statValue } from './progression';
import { addPet } from './pets';
import { reduce } from './reducer';
import { minutesLeftOf } from './time';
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
const OLD = ['neighbor.dallae', 'neighbor.moru', 'neighbor.salpi', 'neighbor.ssuktteum'];
/** 여러 일을 해 봐서 새 이웃까지 다 만날 수 있는 사람 */
const worked = (s: GameState) => {
  for (const job of ['fishing', 'dive', 'workshop', 'haggle']) s.stats[`rounds.job.${job}`] = 10;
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
    addPet(ready, data, pet);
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
    expect(neighborsHere(start(), data).map((n) => n.id)).toEqual(OLD);
    // 일을 해 봐야 아는 사람들(M8-07e)
    expect(neighborsHere(start(worked), data).map((n) => n.id)).toEqual(
      people.filter((n) => n.region === data.game.start.regionId).map((n) => n.id),
    );
    // 다른 마을에서는 만날 수 없다
    const away = start((s) => void (s.player.regionId = 'region.soljae'));
    expect(neighborsHere(away, data)).toEqual([]);
    expect(no(away, { type: 'neighbor/hear', id: people[0]!.id })).toBe('no-favor');
  });

  it('부탁을 들으면 기록되고, 같은 부탁을 두 번 듣지 않는다', () => {
    const id = 'neighbor.dallae';
    const { state } = reduce(start(), { type: 'neighbor/hear', id }, data);
    expect(state.neighbors[id]).toEqual({ ...NEW_NEIGHBOR, heard: 1 });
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
  /** 그날 뒷산에서 나는 것 모두 */
  const places = (s: GameState, day: number) =>
    daysOf({ ...s, clock: { ...s.clock, day } }, data, site).flatMap((d) => d.nodes);

  it('모루의 망치는 부탁을 들은 뒤에만 샛길에 놓이고, 찾으면 사라진다. 팔 수는 없다', () => {
    const s = helpOnce(hiker(), 'neighbor.moru');
    expect(lostItemAt(s, data, site)).toBeNull();
    const heard = reduce(s, { type: 'neighbor/hear', id: 'neighbor.moru' }, data).state;
    expect(lostItemAt(heard, data, 'trail.foggy')).toBeNull();
    for (let day = 10; day < 40; day++) {
      const found = places(heard, day).filter((n) => n.itemId === 'loot.hammer');
      expect(found).toEqual([expect.objectContaining({ art: 'cache', qty: 1 })]);
    }
    // 쓰러져 보따리에 두고 온 것도 가진 것이다(M9-76d)
    const left = structuredClone(heard);
    const bag = { 'loot.hammer': 1 };
    left.fields.bundles = [{ no: 1, field: 'field.bamboo', at: [0, 0], day: 9, bag, haul: [] }];
    expect(lostItemAt(left, data, site)).toBeNull();
    const held = structuredClone(heard);
    give(held, 'loot.hammer', 1);
    expect(places(held, 10).some((n) => n.itemId === 'loot.hammer')).toBe(false);
    expect(no(held, { type: 'market/sell', itemId: 'loot.hammer', age: 0, qty: 1 })).toBe(
      'unknown-item',
    );
  });

  it('살피를 도우면 갈 때마다 숨은 자리가 하나 있고, 그 산길 물건이 배로 나온다', () => {
    const friend = befriend(hiker(), 'neighbor.salpi');
    const { secret } = data.jobs.explore.params;
    let rares = 0;
    for (let day = 10; day < 60; day++) {
      expect(places(hiker(), day).some((n) => n.art === 'cache')).toBe(false);
      const found = places(friend, day).filter((n) => n.art === 'cache');
      expect(found.length).toBeGreaterThanOrEqual(secret.nodes[0]);
      expect(found.every((n) => n.qty % secret.qtyMul === 0)).toBe(true);
      if (found.some((n) => n.rare)) rares += 1;
    }
    expect(rares).toBeGreaterThan(5);
    expect(rares).toBeLessThan(28);
  });

  it('쑥뜸의 보약이 있으면 탐험에서 져도 남은 시간을 쓴다', () => {
    const lose = (s: GameState, up: boolean) => {
      const out = reduce(s, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 }, data);
      const result = { outcome: 'lost' as const, hp: 0, ate: 0, bombs: 0 };
      const { state, events } = reduce(out.state, { type: 'field/fight', foe: 0, result }, data);
      expect(events.some((e) => e.type === 'job/completed')).toBe(true);
      expect(state.fields.out).toBeNull();
      expect(events.find((e) => e.type === 'field/fell')).toMatchObject({ up, fetched: !up });
      expect(state.together.carried > 0).toBe(!up);
      return minutesLeftOf(state, data);
    };
    const { crossMin, fightMin } = data.fields.params;
    // 없으면 저녁(17시)에 깬다
    const evening = { ...hiker(), clock: { ...hiker().clock, hour: 17, minute: 0 } };
    expect(lose(hiker(), false)).toBe(minutesLeftOf(evening, data));
    expect(lose(befriend(hiker(), 'neighbor.ssuktteum'), true)).toBe(
      minutesLeftOf(hiker(), data) - crossMin - fightMin,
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
    const cost = engraveCost(s, data, data.toolById[toolId]!, quick!.id);
    for (const i of cost.items) give(s, i.itemId, i.qty * 2);
    const once = reduce(s, act(quick!.id), data).state;
    expect(once.player.money).toBe(s.player.money - cost.money);
    expect(fighterOf(once, data)!.trait).toBe(quick);
    expect(no(once, act(quick!.id))).toBe('already-done');
    const twice = reduce(once, act(heavy!.id), data).state;
    expect(twice.gear.trait).toEqual({ [toolId]: heavy!.id });
  });

  it('버릇은 싸움 규칙의 그 부분만 바꾼다', () => {
    const base = combatOf(data.combat);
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

describe('호감 (M8-07e)', () => {
  const act = (s: GameState, action: Action) => reduce(s, action, data);
  const bondOf = (s: GameState, id: string) => neighborRecord(s, id).bond;
  const { bond } = data.neighbors;

  it('모든 의뢰인은 이웃 하나와 이어지고, 의뢰를 끝내면 그 이웃과 가까워진다', () => {
    for (const c of data.quests.clients) expect(clientNeighbor(data, c.id), c.id).toBeDefined();
    const s = start();
    const t = data.quests.templates[0]!;
    const friend = clientNeighbor(data, t.client)!;
    const quest = { id: 7, templateId: t.id, clientId: t.client, itemId: t.item, qty: 1 };
    s.quests.active.push({ ...quest, reward: 10, minTier: 0, acceptedDay: 9, dueDay: 20 });
    give(s, t.item, 1);
    const { state, events } = act(s, { type: 'quest/deliver', questId: 7 });
    expect(bondOf(state, friend.id)).toBe(bond.quest);
    expect(events).toContainEqual({
      type: 'neighbor/closer',
      id: friend.id,
      points: bond.quest,
      hearts: null,
    });
  });

  it('분야 이름이 나거나 평판이 처음 오르면 그 이웃이 좋아한다. 떨어졌다 다시 오른 평판은 세지 않는다', () => {
    const merchant = people.find((n) => n.field === null)!;
    const tiers = data.reputation.tiers.map((x) => x.min);
    const s = start((x) => {
      x.player.reputation = tiers[1]! - 1;
      const t = data.quests.templates[0]!;
      const quest = { id: 1, templateId: t.id, clientId: t.client, itemId: t.item, qty: 1 };
      x.quests.active.push({ ...quest, reward: 10, minTier: 0, acceptedDay: 9, dueDay: 20 });
      x.quests.active.push({ ...quest, id: 2, reward: 10, minTier: 0, acceptedDay: 9, dueDay: 20 });
      give(x, t.item, 2);
    });
    const own = clientNeighbor(data, data.quests.templates[0]!.client)!.id === merchant.id;
    const up = act(s, { type: 'quest/deliver', questId: 1 }).state;
    expect(bondOf(up, merchant.id)).toBe(bond.fame + (own ? bond.quest : 0));
    const fell = structuredClone(up);
    fell.player.reputation = tiers[1]! - 1;
    const again = act(fell, { type: 'quest/deliver', questId: 2 }).state;
    expect(bondOf(again, merchant.id) - bondOf(up, merchant.id)).toBe(own ? bond.quest : 0);
  });

  it('부탁을 들어주면 하트가 차고, 하트 이야기는 차례로 하나씩 듣는다', () => {
    const id = 'neighbor.dallae';
    const def = data.neighborById[id]!;
    let s = befriend(start(), id);
    expect(bondOf(s, id)).toBe(bond.favor * def.favors.length);
    const full = heartsOf(s, data, id);
    expect(full).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < full; i++) {
      expect(untoldHeart(s, data, def)).toBe(i);
      const r = act(s, { type: 'neighbor/listen', id });
      expect(r.events[0]).toEqual({ type: 'neighbor/told', id, heart: i });
      s = r.state;
    }
    expect(no(s, { type: 'neighbor/listen', id })).toBe('no-favor');
  });

  it('세 번째 하트의 단골 값은 이야기를 들은 뒤부터 붙는다', () => {
    for (const def of people) {
      const gift = def.hearts[2]!.gift!;
      const stat = gift.effects[0]!.stat;
      const s = start((x) => {
        x.player.regionId = def.region;
        worked(x);
        x.neighbors[def.id] = { ...NEW_NEIGHBOR, bond: bond.hearts[2]!, told: 2 };
      });
      const before = statValue(s, data, stat);
      const { state } = act(s, { type: 'neighbor/listen', id: def.id });
      expect(statValue(state, data, stat), def.id).toBeCloseTo(before * 0.95);
    }
  });

  it('귀한 것을 보여 주면 종류마다 한 번 가까워지고, 물건은 그대로 남는다', () => {
    const id = 'neighbor.moru';
    const def = data.neighborById[id]!;
    const gem = data.items.find((i) => i.category === 'gem' && i.rarity)!;
    const s = start((x) => {
      give(x, gem.id, 2);
      give(x, 'ore.iron', 3);
    });
    expect(showable(s, data, def).map((x) => x.itemId)).toEqual([gem.id]);
    const { state } = act(s, { type: 'neighbor/show', id, itemId: gem.id, quality: 0 });
    expect(bondOf(state, id)).toBe(bond.show);
    expect(state.inventory).toEqual(s.inventory);
    expect(no(state, { type: 'neighbor/show', id, itemId: gem.id, quality: 0 })).toBe(
      'already-done',
    );
    expect(no(s, { type: 'neighbor/show', id, itemId: 'ore.iron', quality: 0 })).toBe(
      'already-done',
    );
  });
});

describe('새 이웃이 주는 것 (M8-07e)', () => {
  const friendOf = (id: string, edit?: (s: GameState) => void) =>
    start((s) => {
      worked(s);
      s.neighbors[id] = { ...NEW_NEIGHBOR, step: data.neighborById[id]!.favors.length };
      edit?.(s);
    });
  const FISH = 'job.fishing';
  const zone = data.jobs.fishing.zones[0]!.id;

  it('노을: 해가 지면 하루에 한 번 시간을 쓰지 않고 낚시를 더 한다', () => {
    const late = (s: GameState) => void (s.clock.hour = data.game.calendar.dayEndHour);
    expect(no(start(late), { type: 'job/start', jobId: FISH, zoneId: zone })).toBe(
      'not-enough-time',
    );
    const s = friendOf('neighbor.noeul', late);
    expect(nightBoatWaits(friendOf('neighbor.noeul'), data, FISH)).toBe(false);
    expect(nightBoatWaits(s, data, FISH)).toBe(true);
    const going = reduce(s, { type: 'job/start', jobId: FISH, zoneId: zone }, data).state;
    expect(going.jobs.active?.night).toBe(true);
    const { state, events } = reduce(
      going,
      { type: 'job/complete', result: { casts: 0, catches: [], missed: 0, broke: 0, escaped: 0 } },
      data,
    );
    expect(events[0]!.type).toBe('job/completed');
    expect(state.clock.hour).toBe(s.clock.hour);
    expect(nightBoatWaits(state, data, FISH)).toBe(false);
    const slept = reduce(state, { type: 'day/sleep' }, data).state;
    expect(slept.today.nightBoat).toBe(false);
  });

  it('물결: 부탁을 다 들어주면 깊은 자리가 열린다', () => {
    const deep = data.jobs.dive.sites.find((x) => x.id === 'reef.deep')!;
    const dive = (s: GameState) => {
      s.player.regionId = deep.region;
      return no(s, { type: 'job/start', jobId: 'job.dive', zoneId: deep.id });
    };
    const islander = (s: GameState) => {
      worked(s);
      s.player.gradeId = 'grade.g5';
      s.explore['trail.grotto'] = { trips: 1, best: 9, dry: 0, wins: 1, tired: 0 };
    };
    expect(dive(start(islander))).toBe('locked');
    let s = start(islander);
    s.player.regionId = deep.region;
    s = befriend(s, 'neighbor.mulgyeol');
    s.clock.hour = data.game.calendar.dayStartHour;
    expect(dive(s)).not.toBe('locked');
  });

  it('대패: 전시대에 올린 귀한 것은 그 일의 운을 올리고, 내리면 그대로 돌아온다', () => {
    const gem = data.items.find((i) => i.category === 'gem' && i.rarity)!;
    expect(
      no(
        start((s) => give(s, gem.id, 1)),
        put(gem.id),
      ),
    ).toBe('storage-full');
    const s = friendOf('neighbor.daepae', (x) => {
      give(x, gem.id, 1);
      give(x, 'ore.iron', 1);
    });
    expect(shelfable(s, data).map((l) => l.itemId)).toEqual([gem.id]);
    expect(no(s, put('ore.iron'))).toBe('unknown-item');
    const luck = data.rarity.luck['job.mining']!;
    const on = reduce(s, put(gem.id), data).state;
    expect(on.inventory.map((l) => l.itemId)).toEqual(['ore.iron']);
    expect(statValue(on, data, luck)).toBe(statValue(s, data, luck) + shelfLuck(data, gem.id, 0));
    const off = reduce(on, { type: 'shelf/take', index: 0 }, data).state;
    expect(off.shelf).toEqual([]);
    expect(statValue(off, data, luck)).toBe(statValue(s, data, luck));
    expect(off.inventory.find((l) => l.itemId === gem.id)?.qty).toBe(1);
  });
  const put = (itemId: string) => ({ type: 'shelf/put', itemId, age: 0, quality: 0 }) as const;

  it('넉살: 한 판에 한 번, 손님이 낼 수 있는 가장 높은 값을 듣는다', () => {
    const s = friendOf('neighbor.neoksal', (x) => give(x, 'ore.iron', 20));
    const stall = data.jobs.haggle.stalls.find((x) => !x.shop)!.id;
    const going = reduce(s, { type: 'job/start', jobId: 'job.haggle', zoneId: stall }, data).state;
    const plan = hagglePlanFor(going, data)!;
    expect(plan.asks).toBe(1);
    const begun = startHaggle(plan, defaultDisplay(plan));
    if (!begun.ok) throw new Error(begun.problem);
    const visit = currentVisit(begun.session)!;
    expect(applyHaggleMove(begun.session, { kind: 'ask' }).ok).toBe(true);
    expect(visit.counter).toBe(visit.wtp);
    expect(applyHaggleMove(begun.session, { kind: 'ask' }).ok).toBe(false);
    expect(applyHaggleMove(begun.session, { kind: 'accept' }).ok).toBe(true);
    expect(visit).toMatchObject({ status: 'sold', price: visit.wtp });
  });
});
