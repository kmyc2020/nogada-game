/** 강아지가 자라는 길(M9-75): 레벨과 함께 이긴 적, 두 갈래, 거저 오가기, 예전에 다 키운 강아지 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { xpForLevel } from './growth';
import { mateDef } from './mates';
import { addPet, petLook, petOf, pupOf, roundHelp } from './pets';
import { pupSteps, wantedFoes } from './pupGrow';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const BOAR = 'foe.boar';
const CHIEF = 'foe.bandit_chief';
const WOLF = 'foe.snowwolf';
const act = (s: GameState, a: Action) => reduce(s, a, data);
const grow = (s: GameState, pet: number, to: 'friend' | 'guard' | 'sled') =>
  act(s, { type: 'pet/pup', pet, to });
const no = (r: ReturnType<typeof act>) => {
  const e = r.events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
function pup(level: number, more: object = {}) {
  const s = createInitialState(data, { seed: 'pup', now: 0 });
  s.player.gradeId = 'grade.g2';
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  s.pets.owned = [];
  s.pets.with = [];
  const own = addPet(s, data, 'pet.puppy', { exp: xpForLevel(data, level) });
  Object.assign(own, more);
  s.pets.with = [own.no];
  return { s, no: own.no };
}
const formOf = (s: GameState, n: number) => pupOf(petOf(s, data, n)!);

describe('자라기', () => {
  it('레벨과 함께 이긴 적이 다 있어야 길동무개가 된다', () => {
    const young = pup(4, { deeds: [BOAR] });
    expect(no(grow(young.s, young.no, 'friend'))).toBe('locked');
    const alone = pup(8);
    expect(no(grow(alone.s, alone.no, 'friend'))).toBe('locked');
    const ready = pup(5, { deeds: [BOAR] });
    const r = grow(ready.s, ready.no, 'friend');
    expect(formOf(r.state, ready.no)).toBe('friend');
    expect(r.events[0]).toMatchObject({ type: 'pet/pup-grown', to: 'friend', first: true });
    expect(petLook(data, petOf(r.state, data, ready.no)!).pup).toBe('friend');
  });

  it('어린 강아지가 갈래로 건너뛰지 못하고, 이룬 쪽만 고를 수 있다', () => {
    const young = pup(10, { deeds: [BOAR, CHIEF, WOLF] });
    expect(no(grow(young.s, young.no, 'guard'))).toBe('locked');
    const one = pup(10, { form: 1, deeds: [BOAR, WOLF] });
    expect(no(grow(one.s, one.no, 'guard'))).toBe('locked');
    const r = grow(one.s, one.no, 'sled');
    expect(formOf(r.state, one.no)).toBe('sled');
    const me = { light: 6, maxHp: 100 };
    expect(mateDef(r.state, data, petOf(r.state, data, one.no)!, me).pup).toBe('sled');
  });

  it('두 갈래를 다 이루면 언제든 오가고, 아니면 못 오간다', () => {
    const both = pup(10, { form: 2, branch: 'b', deeds: [BOAR, CHIEF, WOLF] });
    const a = grow(both.s, both.no, 'guard');
    expect(a.events[0]).toMatchObject({ to: 'guard', first: false });
    const b = grow(a.state, both.no, 'sled');
    expect(formOf(b.state, both.no)).toBe('sled');
    const single = pup(10, { form: 2, branch: 'b', deeds: [BOAR, WOLF] });
    expect(no(grow(single.s, single.no, 'guard'))).toBe('locked');
  });

  it('예전에 다 키운 강아지는 처음 한 번 그냥 고르고, 다른 쪽은 적을 이겨야 한다', () => {
    const old = pup(12, { form: 2, branch: null });
    expect(formOf(old.s, old.no)).toBe('friend');
    expect(pupSteps(data, petOf(old.s, data, old.no)!).every((x) => x.free)).toBe(true);
    const r = grow(old.s, old.no, 'guard');
    expect(formOf(r.state, old.no)).toBe('guard');
    expect(no(grow(r.state, old.no, 'sled'))).toBe('locked');
  });
});

describe('함께 이기기', () => {
  const boarDoor = data.fieldById['field.bamboo']!.doors.find((d) => !d.guard)!;
  const fight = (s: GameState, pet: number, more: object) =>
    act(act(s, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 }).state, {
      type: 'field/door',
      door: boarDoor.id,
      result: {
        outcome: 'won',
        hp: 40,
        ate: 0,
        bombs: 0,
        mates: [{ no: pet, hp: 0.5, out: true, ...more }],
      },
    });
  it('나가서 끝까지 서 있었을 때만 기억한다', () => {
    const p = pup(5);
    const r = fight(p.s, p.no, {});
    expect(r.events).toContainEqual({ type: 'pet/deed', no: p.no, foe: BOAR });
    expect(petOf(r.state, data, p.no)!.own.deeds).toEqual([BOAR]);
    for (const more of [{ hp: 0 }, { out: false }])
      expect(petOf(fight(p.s, p.no, more).state, data, p.no)!.own.deeds).toEqual([]);
  });

  it('데리고 다니는 강아지가 아직 못 이긴 적은 새끼 용이 넘겨준다', () => {
    const p = pup(5, { deeds: [BOAR] });
    expect(wantedFoes(p.s)).toEqual([CHIEF, WOLF]);
    p.s.pets.owned[0]!.hp = 0;
    expect(wantedFoes(p.s)).toEqual([]);
  });
});

it('쓰러진 펫은 일을 돕지 못한다(M9-73)', () => {
  const s = createInitialState(data, { seed: 'help', now: 0 });
  s.pets.owned = [];
  const own = addPet(s, data, 'pet.otter', { exp: xpForLevel(data, 10) });
  s.pets.with = [own.no];
  const { jobs } = data.petById['pet.otter']!.help;
  const days = () =>
    Array.from({ length: 40 }, (_, day) => {
      s.clock.day = day + 1;
      return roundHelp(s, data, jobs[0]!, '', [{ itemId: 'fish.goby', qty: 3 }], 1000).length;
    }).reduce((a, b) => a + b);
  expect(days()).toBeGreaterThan(0);
  own.hp = 0;
  expect(days()).toBe(0);
});
