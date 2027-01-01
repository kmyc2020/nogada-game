/** 달래와 함께하는 저녁의 일(M9-76): 차례 · 재료 · 국 · 도시락 · 말 놓기 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { togetherData, type EveId } from '../data/together';
import { healOf, maxHpOf } from './field';
import { addToInventory } from './inventory';
import { addPet, petOf } from './pets';
import { pupSteps } from './pupGrow';
import { reduce } from './reducer';
import { migrateState } from './save/migrations';
import { createInitialState, type GameState } from './state';
import { callOf, pickSay } from './talk';
import { settleDay } from './time';
import { SETTLE_STEPS } from './settlement';
import { weatherOn } from './world';
import { BOX, eveNow, eveWait, hasBox, innMarks, nextEve, soupReady, yardNow } from './together';

const data = getGameData();
const { eves, fromDay, hour, neighbor } = togetherData;
const evening = (day = fromDay, done: Partial<Record<EveId, number>> = {}): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'eve', now: 0 }));
  s.clock.day = day;
  s.clock.hour = hour;
  s.neighbors[neighbor] = { step: 1, heard: 1, day: 1, bond: 0, told: 0, shown: [] };
  s.together.done = { ...done } as Record<string, number>;
  return s;
};
const finish = (s: GameState, id: string, sign = id === 'sign' ? 2 : 0) =>
  reduce(s, { type: 'together/done', id, ...(sign && { sign }) }, data);
const nights = eves.filter((e) => !e.morning);
const five = { fire: 2, salt: 3, chair: 4, brawl: 5, tusk: 6 };
const have = (s: GameState, id: string) =>
  s.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);

describe('저녁의 일', () => {
  it('첫 부탁을 들어준 뒤 둘째 날 저녁부터, 이 고장에서만', () => {
    expect(eveNow(evening(), data)).toBe('fire');
    expect(eveNow(evening(fromDay - 1), data)).toBeNull();
    const noon = evening();
    noon.clock.hour = hour - 1;
    expect(nextEve(noon, data)?.when).toBe('evening');
    expect(eveNow(noon, data)).toBeNull();
    const stranger = evening();
    delete stranger.neighbors[neighbor];
    expect(nextEve(stranger, data)).toBeNull();
    const away = evening();
    away.player.regionId = 'region.soljae';
    expect(nextEve(away, data)).toBeNull();
  });

  it('하루에 하나씩 차례로. 재료는 마쳤을 때만 준다', () => {
    let s = evening();
    s.fields.doors['door.boar'] = 1;
    s.together.done.laundry = 1;
    nights.forEach((eve, i) => {
      s.clock.day = fromDay + i + (eve.rain ?? 0);
      s.clock.hour = hour;
      expect(nextEve(s, data)?.eve.id).toBe(eve.id);
      if (eve.needs) {
        expect(eveNow(s, data)).toBeNull();
        expect(finish(s, eve.id).events[0]?.type).toBe('action/rejected');
        addToInventory(s.inventory, eve.needs.items[1]!, eve.needs.qty);
      }
      const { state, events } = finish(s, eve.id);
      expect(events).toContainEqual({ type: 'together/did', id: eve.id });
      if (eve.needs) expect(have(state, eve.needs.items[1]!)).toBe(0);
      // 그날은 더 없다
      expect(eveNow(state, data)).toBeNull();
      expect(finish(state, nights[i + 1]?.id ?? eve.id).events[0]?.type).toBe('action/rejected');
      s = structuredClone(state);
    });
    expect(nextEve(s, data)).toBeNull();
  });

  it('엄니 거는 날은 숲의 주인을 이긴 날 저녁부터', () => {
    const s = evening(9, { fire: 2, salt: 3, chair: 4, brawl: 5 });
    expect(nextEve(s, data)).toBeNull();
    s.fields.doors['door.boar'] = 0;
    expect(nextEve(s, data)).toBeNull();
    s.fields.doors['door.boar'] = 9;
    expect(eveNow(s, data)).toBe('tusk');
    s.clock.hour = hour - 3;
    expect(nextEve(s, data)?.when).toBe('evening');
    // 대숲의 주인이 지키는 문이다
    expect(eves.find((e) => e.id === 'tusk')!.after).toBe(
      data.fieldById['field.bamboo']!.owner!.door,
    );
  });

  it('차례가 아닌 일은 못 한다', () => {
    expect(finish(evening(), 'brawl').events[0]?.type).toBe('action/rejected');
  });
});

it('저녁 국은 하루 한 그릇, 다친 펫이 낫고 쓰러진 펫은 그대로다', () => {
  const s = evening(5, { fire: 2 });
  const [hurt, down] = [0.2, 0].map((hp) => {
    const own = addPet(s, data, 'pet.puppy', { exp: 0 });
    own.hp = hp;
    return own.no;
  });
  expect(soupReady(s)).toBe(true);
  const { state, events } = reduce(s, { type: 'together/soup' }, data);
  expect(events).toContainEqual({ type: 'together/fed', healed: 1 });
  expect(state.pets.owned.find((p) => p.no === hurt)?.hp).toBe(1);
  expect(state.pets.owned.find((p) => p.no === down)?.hp).toBe(0);
  expect(reduce(state, { type: 'together/soup' }, data).events[0]?.type).toBe('action/rejected');
  expect(soupReady(evening())).toBe(false);
});

it('도시락은 소금을 부은 이튿날부터, 체력의 절반', () => {
  expect(hasBox(evening(3, { salt: 3 }))).toBe(false);
  const s = evening(4, { salt: 3 });
  expect(hasBox(s)).toBe(true);
  expect(healOf(s, data, BOX)).toBe(maxHpOf(s, data) * 0.5);
  s.together.box = 4;
  expect(hasBox(s)).toBe(false);
});

it('도시락을 허리춤에 넣고 나가서 먹으면 그날은 없고, 창고는 그대로다', () => {
  const s = evening(4, { salt: 3 });
  s.clock.hour = 9;
  s.player.gradeId = 'grade.g2';
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  const field = data.fields.fields.find((f) => f.id === 'field.bamboo')!;
  const out = reduce(s, { type: 'field/enter', to: field.id, foods: [], bombs: 0 }, data);
  expect(out.state.fields.out?.belt).toEqual([BOX]);
  const hurt = structuredClone(out.state);
  hurt.fields.out!.hp = 1;
  const ate = reduce(hurt, { type: 'field/eat' }, data);
  expect(ate.events).toContainEqual(expect.objectContaining({ type: 'field/ate', itemId: BOX }));
  expect(ate.state.fields.out?.belt).toEqual([]);
  expect(ate.state.together.box).toBe(4);
  expect(ate.state.inventory).toEqual(hurt.inventory);
});

it('주막에 남는 것이 하나씩 는다', () => {
  expect(innMarks(evening())).toBeNull();
  expect(innMarks(evening(3, { fire: 2 }))).toEqual({
    chairs: false,
    guests: 2,
    hole: false,
    tusk: false,
    bowl: false,
    sign: 0,
    goat: false,
  });
  expect(innMarks(evening(6, { fire: 2, chair: 4, brawl: 5 }))).toEqual({
    chairs: true,
    guests: 4,
    hole: true,
    tusk: false,
    bowl: false,
    sign: 0,
    goat: false,
  });
  expect(innMarks(evening(9, { fire: 2, chair: 4, brawl: 5, tusk: 9 }))?.guests).toBe(6);
});

it('씨름꾼을 쫓아낸 뒤로 달래가 말을 놓는다', () => {
  const before = evening();
  const after = evening(6, { brawl: 5 });
  before.talk.name = after.talk.name = 'nick.forget';
  expect(callOf(before, neighbor)).not.toBe(callOf(after, neighbor));
  const said = pickSay(after, data, neighbor, [], [])!;
  expect(said.text).not.toMatch(/요[.!?]/);
});

it('예전 저장: 부탁 셋을 다 들어줬으면 앞의 셋을 한 것으로 치고 씨름꾼은 그대로 나온다', () => {
  const old = (step: number) => {
    const raw = JSON.parse(JSON.stringify(evening(40))) as Record<string, unknown>;
    delete raw.together;
    raw.meta = { ...(raw.meta as object), saveVersion: 80 };
    raw.neighbors = { [neighbor]: { step, heard: step, day: 12, bond: 0, told: 0, shown: [] } };
    return migrateState(raw, 80) as unknown as GameState;
  };
  expect(old(3).together.done).toEqual({ fire: 12, salt: 12, chair: 12 });
  expect(nextEve(old(3), data)?.eve.id).toBe('brawl');
  expect(old(2).together.done).toEqual({});
});

describe('빨래를 문 염소', () => {
  const yard = (grown: number, done: Partial<Record<EveId, number>> = five): GameState => {
    const s = evening(8, done);
    s.clock.hour = 9;
    s.together.grown = grown;
    return s;
  };

  it('말을 놓은 뒤, 강아지가 자란 이튿날 낮에만', () => {
    expect(yardNow(yard(7))).toBe(true);
    expect(yardNow(yard(8))).toBe(false);
    expect(yardNow(yard(0))).toBe(false);
    expect(yardNow(yard(7, { fire: 2, salt: 3, chair: 4 }))).toBe(false);
    expect(innMarks(yard(7))?.goat).toBe(true);
    const late = yard(7);
    late.clock.hour = hour;
    expect(yardNow(late)).toBe(false);
    expect(finish(late, 'laundry').events[0]?.type).toBe('action/rejected');
  });

  it('이기면 염소가 따라오고, 그날 저녁에 간판도 단다', () => {
    const { state, events } = finish(yard(7), 'laundry');
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'pet/joined', petId: 'pet.goat', follows: true }),
    );
    expect(state.pets.owned.map((p) => p.kind)).toEqual(['pet.goat']);
    expect(yardNow(state)).toBe(false);
    const night = structuredClone(state);
    night.clock.hour = hour;
    expect(eveNow(night, data)).toBe('sign');
  });

  it('강아지가 처음 자란 날만 적는다', () => {
    const s = evening(8);
    const pup = addPet(s, data, 'pet.puppy', { exp: 1e6 });
    pup.deeds = ['foe.rooster', 'boss.bandit', 'boss.snow_wolf'];
    const step = pupSteps(data, petOf(s, data, pup.no)!)[0]!;
    pup.deeds = [step.foe];
    const grown = reduce(s, { type: 'pet/pup', pet: pup.no, to: 'friend' }, data).state;
    expect(grown.together.grown).toBe(8);
    expect(yardNow({ ...grown, clock: { ...grown.clock, day: 9 } })).toBe(false);
  });
});

describe('간판', () => {
  it('강아지가 자라고 빨래를 마친 뒤에야 나오고, 무엇을 기다리는지 알려 준다', () => {
    const s = evening(8, { fire: 2, salt: 3, chair: 4, brawl: 5 });
    expect(eveWait(s, data)).toBe('boar');
    s.together.done = { ...five };
    expect([nextEve(s, data), eveWait(s, data)]).toEqual([null, 'pup']);
    s.together.grown = 7;
    expect(eveWait(s, data)).toBe('laundry');
    s.together.done.laundry = 8;
    expect([eveNow(s, data), eveWait(s, data)]).toEqual(['sign', null]);
  });

  it('이름 넷 가운데 하나를 골라야 한다', () => {
    const s = evening(8, { ...five, laundry: 7 });
    for (const bad of [0, 5, 1.5, -1])
      expect(finish(s, 'sign', bad).events[0]?.type).toBe('action/rejected');
    expect(finish(s, 'sign', 3).state.together).toMatchObject({ sign: 3, done: { sign: 8 } });
  });

  it('이튿날부터 밤마다 그날 남긴 돈의 한 몫을 받는다', () => {
    const night = (sign: number, earned: number, spent: number) => {
      const s = evening(9, { ...five, laundry: 7, sign });
      Object.assign(s.today, { earned, spent });
      const before = s.player.money;
      settleDay(s, data, SETTLE_STEPS);
      return [s.lastReport?.inn, s.player.money - before];
    };
    expect(night(8, 1000, 200)).toEqual([40, 40]);
    expect(night(9, 1000, 200)).toEqual([undefined, 0]);
    expect(night(8, 200, 1000)).toEqual([undefined, 0]);
  });
});

it('비 새는 밤은 비 오는 날 저녁에, 사흘 안에 안 오면 그날', () => {
  const at = (day: number, sign: number) => evening(day, { ...five, laundry: 7, sign });
  const wet = (day: number) => !!weatherOn(data, at(day, 1).meta, day).wet;
  const days = Array.from({ length: 80 }, (_, i) => i + 10);
  const rain = days.find(wet)!;
  const dry = days.find((d) => !wet(d))!;
  expect(eveNow(at(rain, rain - 1), data)).toBe('leak');
  expect([nextEve(at(dry, dry - 1), data), eveWait(at(dry, dry - 1), data)]).toEqual([
    null,
    'rain',
  ]);
  expect(eveNow(at(dry, dry - 3), data)).toBe('leak');
  // 간판을 단 날에 비가 와도 내일을 약속하지 않는다
  expect([nextEve(at(rain, rain), data), eveWait(at(rain, rain), data)]).toEqual([null, 'rain']);
});

it('예전 저장: 이미 자란 강아지가 있으면 이튿날 아침부터 시작한다', () => {
  const old = (form: number) => {
    const s = evening(40, { brawl: 30 });
    addPet(s, data, 'pet.puppy').form = form;
    const raw = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
    const { grown: _g, sign: _s, ...together } = raw.together as Record<string, unknown>;
    return migrateState(
      { ...raw, together, meta: { ...(raw.meta as object), saveVersion: 82 } },
      82,
    ) as unknown as GameState;
  };
  expect(old(2).together).toMatchObject({ grown: 1, sign: 0 });
  expect(old(0).together.grown).toBe(0);
});
