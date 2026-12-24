import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { doorOpensOn } from './field';
import { huntDoors, traceNeed, traceOf } from './hunts';
import { addToInventory } from './inventory';
import { addPet } from './pets';
import { favorsOf, petFavorBlock, recallDoors } from './petFavor';
import { reduce } from './reducer';
import { planTrip } from './region';
import { createInitialState, type Lot } from './state';

const data = getGameData();
const itemQty = (lots: readonly Lot[], id: string) =>
  lots.reduce((n, l) => n + (l.itemId === id ? l.qty : 0), 0);
const KINDS = data.pets.pets.filter((p) => p.favor);

function setup(kind: string) {
  let s = structuredClone(createInitialState(data, { seed: 'favor', now: 0 }));
  s.player.gradeId = 'grade.g6';
  s.player.money = 1_000_000;
  s.clock = { day: 40, hour: 14, minute: 0 };
  const pet = addPet(s, data, `pet.${kind}`);
  return {
    get s() {
      return s;
    },
    no: pet.no,
    act(a: Action) {
      const r = reduce(s, a, data);
      s = structuredClone(r.state);
      return r.events;
    },
    ask(door: string | null = null) {
      return this.act({ type: 'pet/favor', pet: pet.no, door });
    },
  };
}
const why = (events: ReturnType<ReturnType<typeof setup>['act']>) =>
  events.flatMap((e) => (e.type === 'action/rejected' ? [e.reason] : []))[0] ?? null;

describe('하루 한 번 큰 부탁 (M9-05)', () => {
  it('전설 이상 아홉 마리가 저마다 다른 부탁을 들어준다', () => {
    expect(new Set(KINDS.map((p) => p.favor!.kind)).size).toBe(9);
    const top = data.pets.pets.filter((p) => p.rarity === 'legend' || p.rarity === 'mythic');
    expect(KINDS.map((p) => p.id).sort()).toEqual(top.map((p) => p.id).sort());
  });

  it('하루에 한 번만 들어주고 이튿날 다시 들어준다', () => {
    const w = setup('sky_horse');
    expect(why(w.ask())).toBeNull();
    expect(why(w.ask())).toBe('favor-done');
    w.act({ type: 'day/sleep' });
    expect(favorsOf(w.s).flights).toBe(0);
    expect(why(w.ask())).toBeNull();
  });

  it('같은 종류가 둘이어도 하루에 한 번이다', () => {
    const w = setup('sky_horse');
    const twin = addPet(w.s, data, 'pet.sky_horse');
    w.ask();
    expect(petFavorBlock(w.s, data, twin.no)).toBe('favor-done');
  });

  it('할 일이 없으면 부탁을 쓰지 않는다', () => {
    for (const kind of [
      'charcoal_pig',
      'tiny_spider',
      'little_imugi',
      'firebird',
      'moon_rabbit',
      'sky_whale',
    ]) {
      const w = setup(kind);
      expect(why(w.ask()), kind).toBe('favor-idle');
      expect(favorsOf(w.s).done).toEqual([]);
    }
  });

  it('숯돼지는 닳은 장비를 모두 고친다', () => {
    const w = setup('charcoal_pig');
    w.s.gear.wear = { 'tool.weapon.sword4': 100, 'tool.armor.vest4': 30 };
    w.ask();
    expect(w.s.gear.wear).toEqual({});
  });

  it('꼬마 거미는 빈자리만큼 값진 것부터 끌어오고, 남은 것은 그대로 둔다', () => {
    const w = setup('tiny_spider');
    const { depots } = w.s;
    depots['region.soljae'] = [];
    addToInventory(depots['region.soljae'], 'ore.silver', 3);
    addToInventory(depots['region.soljae'], 'junk.driftwood', 100_000);
    w.ask();
    expect(itemQty(w.s.inventory, 'ore.silver')).toBe(3);
    const here = itemQty(w.s.inventory, 'junk.driftwood');
    expect(here).toBeGreaterThan(0);
    expect(here + itemQty(w.s.depots['region.soljae']!, 'junk.driftwood')).toBe(100_000);
  });

  it('새끼 이무기는 줄어든 일터를 가득 채운다', () => {
    const w = setup('little_imugi');
    const site = data.workers.sites.find((x) => x.kind === 'gather')!;
    w.s.resources[site.id] = 1;
    w.ask();
    expect(w.s.resources[site.id]).toBeUndefined();
  });

  it('흰 범 새끼는 흔적을 하나 찾고, 다 찾았으면 특이한 적의 숲을 알려 준다', () => {
    const w = setup('white_cub');
    const total = () => huntDoors(data).reduce((n, d) => n + traceOf(w.s, d.door.id).found, 0);
    const before = total();
    if (why(w.ask()) === null) expect(total()).toBe(before + 1);
    const v = setup('white_cub');
    for (const { door } of huntDoors(data))
      v.s.fields.traces[door.id] = { found: traceNeed(data, door), missed: 0 };
    expect(why(v.ask())).toBe('favor-idle');
    v.s.fields.days['field.bamboo'] = {
      day: 3,
      foes: [],
      nodes: [],
      rested: false,
      fed: false,
    };
    const told = v.ask();
    expect(why(told)).toBeNull();
    expect(v.s.pets.tip).toEqual({ day: 40, field: 'field.bamboo' });
  });

  it('불새는 이겨서 닫힌 문을 오늘만 다시 연다', () => {
    const w = setup('firebird');
    const { door } = huntDoors(data)[0]!;
    w.s.fields.traces[door.id] = { found: traceNeed(data, door), missed: 0 };
    w.s.fields.doors[door.id] = 40;
    expect(doorOpensOn(w.s, data, door)).not.toBeNull();
    expect(recallDoors(w.s, data).map((d) => d.door.id)).toEqual([door.id]);
    expect(why(w.ask('door.nowhere'))).toBe('favor-idle');
    w.ask(door.id);
    expect(doorOpensOn(w.s, data, door)).toBeNull();
    w.s.clock.day = 41;
    expect(doorOpensOn(w.s, data, door)).not.toBeNull();
  });

  it('달 토끼는 자라던 칸을 그 자리에서 모두 익힌다', () => {
    const w = setup('moon_rabbit');
    const crop = data.farm.crops[0]!;
    w.s.farm.plantings = [{ id: 1, cropId: crop.id, sownDay: 40, care: [] } as never];
    w.ask();
    const p = w.s.farm.plantings[0]!;
    expect(p.sownDay).toBeLessThan(40);
    expect(p.care).toHaveLength(40 - p.sownDay);
  });

  it('하늘 고래는 이 고장에서 떨어진 값을 되돌린다', () => {
    const w = setup('sky_whale');
    addToInventory(w.s.inventory, 'fish.goby', 20);
    w.act({ type: 'market/sell', itemId: 'fish.goby', age: 0, qty: 20 });
    const cell = () => w.s.market[w.s.player.regionId]!['fish.goby']!;
    expect(cell().pressure).toBeGreaterThan(0);
    w.ask();
    expect(cell().pressure).toBe(0);
  });

  it('천마는 세 번까지 시간과 삯 없이 난다', () => {
    const w = setup('sky_horse');
    const to = data.regionById[w.s.player.regionId]!.travel[0]!.to;
    expect(planTrip(w.s, data, to)!.hours).toBeGreaterThan(0);
    w.ask();
    const { money } = w.s.player;
    for (let i = 0; i < 3; i++) {
      const next = data.regionById[w.s.player.regionId]!.travel[0]!.to;
      expect(why(w.act({ type: 'travel/go', to: next }))).toBeNull();
    }
    expect(w.s.clock.hour).toBe(14);
    expect(w.s.player.money).toBe(money);
    const back = data.regionById[w.s.player.regionId]!.travel[0]!.to;
    expect(planTrip(w.s, data, back)!.hours).toBeGreaterThan(0);
  });

  it('새끼 용은 해를 세 시간 붙잡되 아침보다 앞서지는 않는다', () => {
    const kind = data.pets.pets.find((p) => p.soar)!.id.slice(4);
    const w = setup(kind);
    w.ask();
    expect(w.s.clock.hour).toBe(11);
    const v = setup(kind);
    v.s.clock.hour = data.game.calendar.dayStartHour + 1;
    v.ask();
    expect(v.s.clock.hour).toBe(data.game.calendar.dayStartHour);
  });
});
