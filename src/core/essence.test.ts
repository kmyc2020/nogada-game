import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { essenceOf, raiseCost, sendGain } from './essence';
import { xpForLevel } from './growth';
import {
  addPet,
  expLeft,
  giveGift,
  helpRate,
  knewPet,
  petCap,
  petLevel,
  petOf,
  petsToMeet,
} from './pets';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const fresh = (seed = 'essence') =>
  structuredClone(createInitialState(data, { seed, now: 0 })) as GameState;
const act = (s: GameState, a: Action) => {
  const r = reduce(s, a, data);
  const no = r.events.find((e) => e.type === 'action/rejected');
  return {
    state: r.state,
    events: r.events,
    no: no?.type === 'action/rejected' ? no.reason : null,
  };
};
/** 강아지가 앞장서고 두더지 셋이 마당에 있다 */
function yard(exp = 0) {
  const s = fresh();
  const puppy = addPet(s, data, 'pet.puppy', { locked: true });
  const moles = [1, 2, 3].map(() => addPet(s, data, 'pet.mole', { exp }));
  s.pets.with = [puppy.no];
  return { s, puppy: puppy.no, moles: moles.map((m) => m.no) };
}

describe('펫 보내기와 정수(M8-08f)', () => {
  it('정수로 남기면 등급마다 하나씩 남고, 경험치는 고른 펫이 물려받는다', () => {
    const { s, puppy, moles } = yard(40);
    const { state, events, no } = act(s, {
      type: 'pet/send',
      pets: moles.slice(0, 2),
      to: 'essence',
      heir: puppy,
    });
    expect(no).toBeNull();
    expect(state.pets.owned.map((p) => p.no)).toEqual([puppy, moles[2]]);
    expect(state.pets.essence).toEqual({ rare: 2 });
    expect(petOf(state, data, puppy)!.own.exp).toBe(80);
    expect(state.player.money).toBe(s.player.money);
    expect(events.find((e) => e.type === 'pet/sent')).toMatchObject({ exp: 80, heir: 'pet.puppy' });
  });

  it('팔면 등급마다 정한 값을 받는다', () => {
    const { s, moles } = yard();
    const { state } = act(s, { type: 'pet/send', pets: moles, to: 'sell', heir: null });
    expect(state.player.money - s.player.money).toBe(3 * data.pets.grades.rare.price);
    expect(state.pets.essence).toEqual({});
  });

  it('잠근 펫, 함께 다니는 펫, 없는 펫, 같은 번호 둘은 하나라도 섞이면 아무도 보내지 않는다', () => {
    const { s, puppy, moles } = yard();
    const send = (pets: number[], heir: number | null = null) =>
      act(s, { type: 'pet/send', pets, to: 'sell', heir });
    expect(send([moles[0]!, puppy]).no).toBe('pet-locked');
    const open = act(s, { type: 'pet/lock', pet: puppy, on: false }).state;
    expect(act(open, { type: 'pet/send', pets: [puppy], to: 'sell', heir: null }).no).toBe(
      'pet-with',
    );
    expect(send([99]).no).toBe('unknown-pet');
    expect(send([moles[0]!, moles[0]!]).no).toBe('invalid-amount');
    expect(send([]).no).toBe('invalid-amount');
    expect(send([moles[0]!], moles[0]!).no).toBe('unknown-pet');
    expect(send([moles[0]!, puppy]).state.pets).toEqual(s.pets);
  });

  it('숲으로 돌아간 동물은 처음부터 다시 사귄다', () => {
    const s = fresh();
    s.pets.gifts['pet.goat'] = data.petById['pet.goat']!.meet!.gifts;
    const goat = addPet(s, data, 'pet.goat');
    s.pets.with = [];
    const { state } = act(s, { type: 'pet/send', pets: [goat.no], to: 'essence', heir: null });
    expect(state.pets).toMatchObject({ gifts: {}, essence: { common: 1 }, owned: [] });
    // 도감에서는 지워지지 않는다
    expect(knewPet(state, 'pet.goat')).toBe(true);
  });
});

describe('정수 쓰기', () => {
  it('같은 정수 셋이 윗등급 하나가 되고, 가장 윗등급은 더 못 합친다', () => {
    const s = fresh();
    s.pets.essence = { common: 4 };
    const state = structuredClone(act(s, { type: 'pet/fuse', grade: 'common' }).state);
    expect(state.pets.essence).toEqual({ common: 1, rare: 1 });
    expect(act(state, { type: 'pet/fuse', grade: 'common' }).no).toBe('no-essence');
    state.pets.essence['legend'] = 9;
    expect(act(state, { type: 'pet/fuse', grade: 'legend' }).no).toBe('cap-max');
    expect(act(state, { type: 'pet/fuse', grade: 'nope' }).no).toBe('cap-max');
  });

  it('정수 아홉 개로 상한이 끝까지 오르고, 그만큼 더 자란다', () => {
    const ends = { common: 20, rare: 40, epic: 80 };
    for (const [grade, kind] of [
      ['common', 'pet.puppy'],
      ['rare', 'pet.mole'],
      ['epic', 'pet.crow'],
    ] as const) {
      let s = fresh();
      const { no } = addPet(s, data, kind, { exp: xpForLevel(data, data.pets.grades[grade].cap) });
      expect(expLeft(data, petOf(s, data, no)!)).toBe(0);
      expect(act(s, { type: 'pet/raise', pet: no }).no).toBe('no-essence');
      s.pets.essence[grade] = 9;
      while (raiseCost(data, petOf(s, data, no)!)) s = act(s, { type: 'pet/raise', pet: no }).state;
      expect(essenceOf(s, grade)).toBe(0);
      expect(petCap(data, petOf(s, data, no)!)).toBe(ends[grade]);
      expect(act(s, { type: 'pet/raise', pet: no }).no).toBe('cap-max');
      const before = helpRate(s, data, petOf(s, data, no)!);
      s = structuredClone(s);
      petOf(s, data, no)!.own.exp = xpForLevel(data, ends[grade]);
      expect(petLevel(data, petOf(s, data, no)!)).toBe(ends[grade]);
      expect(helpRate(s, data, petOf(s, data, no)!)).toBeGreaterThan(before);
    }
  });

  it('보내면 남는 것을 미리 보여 준 그대로다', () => {
    const { s, moles } = yard(10);
    expect(sendGain(s, data, moles, 'essence')).toEqual({
      money: 0,
      essence: { rare: 3 },
      exp: 30,
    });
  });
});

describe('사귄 동물을 또 만나기', () => {
  it('아직 못 사귄 동물이 있는 자리에서는 사귄 동물이 가로막지 않는다', () => {
    const site = 'trail.backhill';
    const { forks } = data.fieldById['field.flatrock']!.meets;
    for (let day = 2; day <= 60; day++) {
      const s = fresh();
      addPet(s, data, 'pet.otter');
      s.clock.day = day;
      expect(petsToMeet(s, data, site, forks).map((p) => p.id)).toEqual(['pet.magpie']);
    }
  });

  it('정한 확률의 날에만 나오고, 먹이 한 번에 속성을 새로 타고난 한 마리가 온다', () => {
    const goat = data.petById['pet.goat']!;
    const { site, fork } = goat.meet!;
    let days = 0;
    const attrs = new Set<string>();
    for (let day = 2; day <= 401; day++) {
      const s = fresh();
      addPet(s, data, goat.id, { locked: true });
      s.clock.day = day;
      if (petsToMeet(s, data, site, [fork])[0]?.id !== goat.id) continue;
      days++;
      expect(giveGift(s, data, goat.id)).toBe(true);
      expect(s.pets.owned).toHaveLength(2);
      expect(s.pets.owned[1]!.locked).toBe(false);
      attrs.add(s.pets.owned[1]!.attr);
      // 하루 한 마리뿐이다
      expect(petsToMeet(s, data, site, [fork])).toEqual([]);
    }
    expect(days / 400).toBeGreaterThan(data.pets.again - 0.06);
    expect(days / 400).toBeLessThan(data.pets.again + 0.06);
    expect(attrs.size).toBe(4);
  });
});
