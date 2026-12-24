/** 펫의 재주·장비·빛깔·새끼 (M9-04 ②③) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { daysUntilMarketDay } from './calendar';
import { fighterOf } from './fighter';
import { xpForLevel } from './growth';
import { addToInventory } from './inventory';
import { cleanName, heritage } from './petNest';
import { addPet, petOf } from './pets';
import { showPay } from './petSkills';
import { computeStats } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { itemCount } from './selectors';

const data = getGameData();

function world(ready?: (s: GameState) => void) {
  const s = createInitialState(data, { seed: 'care', now: 0 });
  s.player.money = 5_000_000;
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  ready?.(s);
  let state = s;
  return {
    get s() {
      return state;
    },
    set(f: (d: GameState) => void) {
      state = structuredClone(state);
      f(state);
    },
    /** 거절되면 그 까닭, 되면 null */
    act(a: Action): string | null {
      const r = reduce(state, a, data);
      state = r.state;
      const no = r.events.find((e) => e.type === 'action/rejected');
      return no?.type === 'action/rejected' ? no.reason : null;
    },
  };
}
const pup = (s: GameState) => void addPet(s, data, 'pet.puppy');
const teach = (s: GameState, no: number, ...ids: string[]) => {
  const own = s.pets.owned.find((p) => p.no === no)!;
  own.skills.known.push(...ids);
  own.skills.on.push(...ids);
};

describe('재주 가르치기', () => {
  it('하트가 다 차면 익히고 빈자리에 끼운다. 바꿔 배워도 쌓인 하트는 남는다', () => {
    const w = world(pup);
    const hour = w.s.clock.hour;
    expect(w.act({ type: 'pet/goal', pet: 1, skill: 'skill.stride' })).toBeNull();
    expect(w.act({ type: 'pet/play', pet: 1, hearts: 2 })).toBeNull();
    expect(w.s.clock.hour).toBe(hour + 1);
    w.act({ type: 'pet/goal', pet: 1, skill: 'skill.dig' });
    w.act({ type: 'pet/play', pet: 1, hearts: 1 });
    const own = () => w.s.pets.owned[0]!;
    expect(own().skills.hearts).toEqual({ 'skill.stride': 2, 'skill.dig': 1 });
    w.act({ type: 'pet/goal', pet: 1, skill: 'skill.stride' });
    w.act({ type: 'pet/play', pet: 1, hearts: 1 });
    expect(own().skills).toEqual({
      known: ['skill.stride'],
      on: ['skill.stride'],
      hearts: { 'skill.dig': 1 },
      goal: null,
    });
    expect(own().bond).toBe(4);
  });

  it('등급이 모자라면 못 가르치고, 자리가 차면 끼울 수 없다', () => {
    const w = world((s) => {
      pup(s);
      teach(s, 1, 'skill.stride');
      s.pets.owned[0]!.skills.known.push('skill.dig');
    });
    expect(w.act({ type: 'pet/goal', pet: 1, skill: 'skill.guard' })).toBe('locked');
    expect(w.act({ type: 'pet/skill', pet: 1, skill: 'skill.dig', on: true })).toBe('skills-full');
    expect(w.act({ type: 'pet/skill', pet: 1, skill: 'skill.stride', on: false })).toBeNull();
    expect(w.act({ type: 'pet/skill', pet: 1, skill: 'skill.dig', on: true })).toBeNull();
    expect(w.act({ type: 'pet/play', pet: 1, hearts: 9 })).toBe('invalid-amount');
  });

  it('곁에서 걷는 펫의 효과만, 같은 재주는 하나만 듣는다', () => {
    const w = world((s) => {
      for (const id of ['pet.puppy', 'pet.goat', 'pet.magpie']) addPet(s, data, id);
      s.pets.with = [1, 2, 3];
    });
    const strokes = () => computeStats(w.s, data)['mining.extraStrokes']!;
    const base = strokes();
    w.set((s) => teach(s, 3, 'skill.dig'));
    expect(strokes()).toBe(base);
    w.set((s) => teach(s, 1, 'skill.dig'));
    w.set((s) => teach(s, 2, 'skill.dig'));
    expect(strokes()).toBe(base + 1);
  });

  it('싸움 재주는 맨 앞 펫의 싸움에 듣는다', () => {
    const w = world(pup);
    const before = fighterOf(w.s, data)!.pet!;
    w.set((s) => teach(s, 1, 'skill.bite'));
    expect(fighterOf(w.s, data)!.pet!.power).toBeCloseTo(before.power * 1.12);
  });

  it('장날에 한 번 뽐내고 익힌 만큼 돈을 받는다', () => {
    const w = world((s) => {
      pup(s);
      teach(s, 1, 'skill.stride');
      s.clock.day = 2 + daysUntilMarketDay(data, 2);
    });
    const { money } = w.s.player;
    const pay = showPay(data, petOf(w.s, data, 1)!);
    expect(w.act({ type: 'pet/show', pet: 1 })).toBeNull();
    expect(w.s.player.money).toBe(money + pay);
    expect(w.act({ type: 'pet/show', pet: 1 })).toBe('already-done');
  });
});

describe('펫 장비', () => {
  it('만들고 키우고 보석을 박아 걸면 싸움에 듣고, 옮겨 걸 수 있다', () => {
    const w = world((s) => {
      pup(s);
      addPet(s, data, 'pet.goat');
      addToInventory(s.inventory, 'loot.shell', 4);
      addToInventory(s.inventory, 'loot.pearl', 3);
      addToInventory(s.inventory, 'gem.ruby', 1);
    });
    const base = fighterOf(w.s, data)!.pet!;
    expect(w.act({ type: 'pet/gear-make', slot: 'collar', at: null })).toBeNull();
    expect(w.act({ type: 'pet/gear-make', slot: 'collar', at: 0 })).toBeNull();
    expect(w.act({ type: 'pet/gear-make', slot: 'collar', at: 0 })).toBe('not-enough-items');
    expect(w.act({ type: 'pet/gear-gem', at: 0, itemId: 'gem.ruby' })).toBeNull();
    expect(w.act({ type: 'pet/gear-wear', at: 0, pet: 1 })).toBeNull();
    const now = fighterOf(w.s, data)!.pet!;
    expect(now.power).toBeCloseTo(base.power * 1.2);
    expect(now.gifts.fury).toBeGreaterThan(0);
    w.act({ type: 'pet/gear-wear', at: 0, pet: 2 });
    expect(fighterOf(w.s, data)!.pet!.power).toBeCloseTo(base.power);
    w.act({ type: 'pet/gear-gem', at: 0, itemId: null });
    expect(itemCount(w.s, 'gem.ruby')).toBe(1);
  });

  it('펫을 보내면 장비는 돌아온다', () => {
    const w = world((s) => {
      pup(s);
      s.pets.with = [];
      s.pets.gear = [{ slot: 'bell', tier: 1, gem: null, on: 1 }];
    });
    expect(w.act({ type: 'pet/send', pets: [1], to: 'essence', heir: null })).toBeNull();
    expect(w.s.pets.gear[0]!.on).toBeNull();
  });
});

describe('이름과 빛깔', () => {
  it('이름은 여덟 자까지, 비우면 처음 이름', () => {
    expect(cleanName('  몽 \n 이 ')).toBe('몽 이');
    expect(cleanName('가나다라마바사아자차')).toBe('가나다라마바사아');
    expect(cleanName('   ')).toBeNull();
  });

  it('보석 박은 장비 셋을 걸고 놀면 보석빛을 찾고, 입고 벗을 수 있다', () => {
    const w = world((s) => {
      pup(s);
      s.pets.gear = (['collar', 'saddle', 'bell'] as const).map((slot) => ({
        slot,
        tier: 1,
        gem: 'gem.ruby',
        on: 1,
      }));
      s.pets.owned[0]!.coats = data.pets.coats.map((c) => c.id).filter((id) => id !== 'coat.jewel');
    });
    expect(w.act({ type: 'pet/coat', pet: 1, coat: 'coat.jewel' })).toBe('locked');
    w.act({ type: 'pet/play', pet: 1, hearts: 1 });
    expect(w.s.pets.owned[0]!.coat).toBe('coat.jewel');
    expect(w.act({ type: 'pet/coat', pet: 1, coat: null })).toBeNull();
    expect(w.s.pets.owned[0]!.coat).toBeNull();
  });
});

describe('둘을 닮은 새끼', () => {
  const couple = (bond: number) =>
    world((s) => {
      const a = addPet(s, data, 'pet.puppy');
      const b = addPet(s, data, 'pet.goat', { attr: 'wind' });
      a.bond = b.bond = bond;
      a.coats = ['coat.snow'];
      teach(s, b.no, 'skill.dig');
      s.pets.with = [];
    });
  const wish = {
    type: 'pet/nest',
    pets: [1, 2],
    kind: 'pet.puppy',
    coat: 'coat.snow',
    skill: 'skill.dig',
  } as const;

  it('고른 빛깔과 재주를 물려받는다', () => {
    const w = couple(data.pets.nest.bond);
    expect(w.act({ ...wish, pets: [1, 2] })).toBeNull();
    expect(w.act({ type: 'pet/meet-young' })).toBe('nothing-here');
    expect(w.act({ ...wish, pets: [1, 2] })).toBe('already-done');
    w.set((s) => (s.clock.day += data.pets.nest.days));
    expect(w.act({ type: 'pet/meet-young' })).toBeNull();
    expect(w.s.pets.nest).toBeNull();
    const young = w.s.pets.owned.at(-1)!;
    expect(young).toMatchObject({
      kind: 'pet.puppy',
      coat: 'coat.snow',
      kin: ['pet.puppy', 'pet.goat'],
    });
    expect(young.skills.on).toEqual(['skill.dig']);
  });

  it('덜 친하거나 초전설이면 안 되고, 새끼는 정수도 돈도 되지 않는다', () => {
    expect(couple(1).act({ ...wish, pets: [1, 2] })).toBe('pet-shy');
    const w = couple(99);
    w.set((s) => {
      addPet(s, data, 'pet.firebird').bond = 99;
      s.pets.owned[0]!.kin = ['pet.puppy', 'pet.goat'];
      s.pets.owned[0]!.exp = xpForLevel(data, 3);
      s.pets.with = [];
    });
    expect(w.act({ ...wish, pets: [1, 3] })).toBe('pet-shy');
    w.act({ type: 'pet/send', pets: [1], to: 'essence', heir: null });
    expect(w.s.pets.owned.some((p) => p.no === 1)).toBe(false);
    expect(w.s.pets.essence).toEqual({});
  });

  it('등급이 모자란 새끼에게는 높은 등급의 재주가 가지 않는다', () => {
    const w = couple(99);
    w.set((s) => teach(s, 1, 'skill.guard'));
    const pair = [1, 2].map((no) => petOf(w.s, data, no)!);
    expect(heritage(data, pair, 'pet.puppy').skills).toEqual(['skill.dig']);
  });
});
