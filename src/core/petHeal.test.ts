/** 다친 펫 낫기(M9-73): 고약·부활약·잠·모닥불, 처음 쓰러질 때의 약 한 병, 쓰러진 펫이 못 하는 일 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import type { FightResult } from './field';
import { squadFor } from './mates';
import { cureOf, isDown, needsCare, petCare } from './petHeal';
import { addPet, mountOf, petOf } from './pets';
import { reduce } from './reducer';
import { itemCount } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const act = (s: GameState, a: Action) => reduce(s, a, data);
const no = (s: GameState, a: Action) => {
  const e = act(s, a).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
/** 강아지를 데리고 숲에 나설 수 있는 사람 */
function owner(hp: number, kind = 'pet.puppy') {
  const s = createInitialState(data, { seed: 'heal', now: 0 });
  s.player.gradeId = 'grade.g2';
  s.player.money = 50_000;
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  s.pets.owned = [];
  s.pets.with = [];
  const own = addPet(s, data, kind);
  s.pets.with = [own.no];
  own.hp = hp;
  return { s, no: own.no };
}
const put = (s: GameState, itemId: string) =>
  s.inventory.push({ itemId, qty: 1, age: 0, quality: 0 });
const hpOf = (s: GameState, n: number) => petOf(s, data, n)!.own.hp;
const outside = (s: GameState) =>
  act(s, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 }).state;
const fight = (mates: NonNullable<FightResult['mates']>): Action => ({
  type: 'field/fight',
  foe: 0,
  result: { outcome: 'won', hp: 50, ate: 0, bombs: 0, mates },
});

describe('약', () => {
  it('고약은 다친 펫을 낫게 하고 한 병이 준다. 멀쩡하면 바르지 않는다', () => {
    const { s, no: pet } = owner(0.3);
    expect(no(s, { type: 'pet/heal', pet })).toBe('not-enough-items');
    put(s, petCare.salve.item);
    const r = act(s, { type: 'pet/heal', pet });
    expect(hpOf(r.state, pet)).toBeCloseTo(0.3 + petCare.salve.heal);
    expect(itemCount(r.state, petCare.salve.item)).toBe(0);
    expect(r.events[0]).toMatchObject({ type: 'pet/healed', no: pet, up: false });
    expect(no(owner(1).s, { type: 'pet/heal', pet })).toBe('pet-well');
  });

  it('쓰러진 펫은 고약이 아니라 등급에 맞는 부활약으로 일어난다', () => {
    const { s, no: pet } = owner(0);
    put(s, petCare.salve.item);
    expect(no(s, { type: 'pet/heal', pet })).toBe('not-enough-items');
    put(s, petCare.revive.common);
    const r = act(s, { type: 'pet/heal', pet });
    expect(hpOf(r.state, pet)).toBe(petCare.wake);
    expect(r.events[0]).toMatchObject({ up: true });
    const tiger = owner(0, 'pet.white_cub');
    expect(cureOf(petOf(tiger.s, data, tiger.no)!)).toBe(petCare.revive.legend);
  });

  it('약은 모두 가게에서 판다', () => {
    const sold = data.supplies.map((x) => x.item);
    for (const id of [petCare.salve.item, ...Object.values(petCare.revive)])
      expect(sold, id).toContain(id);
  });

  it('숲에서 약 단추는 쓰러진 펫을 먼저 고르고, 약이 없으면 뜨지 않는다', () => {
    const { s, no: pup } = owner(0.2);
    expect(needsCare(s, data)).toBeNull();
    const goat = addPet(s, data, 'pet.goat');
    goat.hp = 0;
    s.pets.with.push(goat.no);
    put(s, petCare.salve.item);
    expect(needsCare(s, data)!.own.no).toBe(pup);
    put(s, petCare.revive.rare);
    expect(needsCare(s, data)!.own.no).toBe(goat.no);
  });
});

describe('쉬기', () => {
  it('자고 나면 다친 펫은 다 낫고, 쓰러진 펫은 그대로다', () => {
    const hurt = owner(0.2);
    expect(hpOf(act(hurt.s, { type: 'day/sleep' }).state, hurt.no)).toBe(1);
    const down = owner(0);
    expect(hpOf(act(down.s, { type: 'day/sleep' }).state, down.no)).toBe(0);
  });

  it('내가 멀쩡해도 펫이 다쳤으면 모닥불에서 쉰다', () => {
    const well = owner(1);
    expect(no(outside(well.s), { type: 'field/rest' })).toBe('nothing-here');
    const hurt = owner(0.2);
    expect(hpOf(act(outside(hurt.s), { type: 'field/rest' }).state, hurt.no)).toBe(1);
  });
});

describe('쓰러지면', () => {
  it('처음 한 번은 보따리에서 부활약이 나온다. 두 번째는 없다', () => {
    const { s, no: pet } = owner(0.5);
    const first = act(outside(s), fight([{ no: pet, hp: 0, out: true }]));
    expect(isDown(petOf(first.state, data, pet)!.own)).toBe(true);
    expect(first.events).toContainEqual({
      type: 'pet/first-down',
      no: pet,
      itemId: petCare.revive.common,
    });
    expect(itemCount(first.state, petCare.revive.common)).toBe(1);
    const up = act(first.state, { type: 'pet/heal', pet }).state;
    expect(hpOf(up, pet)).toBe(petCare.wake);
    const again = act(up, { ...fight([{ no: pet, hp: 0, out: true }]), foe: 1 } as Action);
    expect(again.events.some((e) => e.type === 'pet/first-down')).toBe(false);
    expect(itemCount(again.state, petCare.revive.common)).toBe(0);
  });

  it('일어날 때까지 싸움에 못 나가고 탈 수도 없다', () => {
    const { s, no: pet } = owner(0, 'pet.white_cub');
    const me = { light: 6, maxHp: 100 };
    expect(squadFor(s, data, me)!.mates[0]).toMatchObject({ hp: 0, down: true });
    expect(mountOf(s, data)).toBeNull();
    petOf(s, data, pet)!.own.hp = 0.1;
    expect(squadFor(s, data, me)!.mates[0]).toMatchObject({ down: false });
    expect(mountOf(s, data)).not.toBeNull();
  });
});
