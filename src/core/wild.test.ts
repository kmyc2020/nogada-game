import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { xpForLevel } from './growth';
import { addToInventory } from './inventory';
import { addPet } from './pets';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { hurtNow } from './wild';
import { lordPlan } from './wildPlan';

const data = getGameData();
const field = data.fieldById['field.bamboo']!;
const def = field.owner!;

function hiker(ready?: (s: GameState) => void): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'wild', now: 0 }));
  s.player.gradeId = 'grade.g2';
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  addToInventory(s.inventory, 'supply.riceball', 4);
  ready?.(s);
  return reduce(s, { type: 'field/enter', to: field.id, foods: [], bombs: 0 }, data).state;
}
const go = (s: GameState, big?: { spots: number[]; how: 'sell' | 'brew' }) =>
  reduce(s, { type: 'field/go', to: s.player.regionId, ...(big && { big }) }, data);

describe('숲의 주인과 나 사이 (M9-98)', () => {
  it('산삼은 많이 지고 나올수록 하나하나가 비싸고, 뽑은 자리는 이레 뒤에 다시 난다', () => {
    const s = hiker();
    const one = go(s, { spots: [1], how: 'sell' }).state.player.money - s.player.money;
    const three = go(s, { spots: [0, 1, 2], how: 'sell' }).state;
    expect(one).toBeGreaterThanOrEqual(def.price);
    expect(three.player.money - s.player.money).toBeGreaterThan(one * 2);
    expect(three.fields.wild[field.id]!.roots).toEqual([1, 1, 1]);
    const again = reduce(three, { type: 'field/enter', to: field.id, foods: [], bombs: 0 }, data);
    expect(go(again.state, { spots: [1], how: 'sell' }).events[0]).toMatchObject({
      type: 'action/rejected',
    });
    const later = structuredClone(again.state);
    later.clock.day += def.again;
    expect(go(later, { spots: [1], how: 'sell' }).state.fields.out).toBeNull();
  });

  it('달이면 돈 대신 산삼 부활약이 넷씩 나온다', () => {
    const s = hiker();
    const after = go(s, { spots: [0, 2], how: 'brew' }).state;
    expect(after.player.money).toBe(s.player.money);
    const got = after.inventory.filter((l) => l.itemId === def.brew.item);
    expect(got.reduce((n, l) => n + l.qty, 0)).toBeGreaterThanOrEqual(8);
  });

  it('산삼은 다른 숲으로 못 지고 가고, 없는 자리나 같은 자리를 두 번 댈 수 없다', () => {
    const s = hiker();
    const bad = (action: Parameters<typeof reduce>[1]) =>
      expect(reduce(s, action, data).events[0]!.type).toBe('action/rejected');
    bad({ type: 'field/go', to: 'field.flatrock', big: { spots: [0], how: 'sell' } });
    bad({ type: 'field/go', to: s.player.regionId, big: { spots: [0, 0], how: 'sell' } });
    bad({ type: 'field/go', to: s.player.regionId, big: { spots: [9], how: 'sell' } });
  });

  it('받히면 체력을 잃지만 쓰러지지는 않는다', () => {
    let s = hiker();
    for (let i = 0; i < 9; i++) s = reduce(s, { type: 'field/lord', gored: true }, data).state;
    expect(s.fields.out!.hp).toBe(1);
  });

  it('상처는 남고 하룻밤에 절반이 낫는다. 그날의 상처는 줄지 않는다', () => {
    let s = hiker();
    s = reduce(s, { type: 'field/lord', hurt: 0.6 }, data).state;
    s = reduce(s, { type: 'field/lord', hurt: 0.2 }, data).state;
    const r = s.fields.wild[field.id]!;
    expect(hurtNow(r, 1)).toBeCloseTo(0.6);
    expect(hurtNow(r, 2)).toBeCloseTo(0.3);
    expect(hurtNow(r, 9)).toBe(0);
  });

  it('처음 온 날은 기척뿐이고 이튿날부터 돌아다닌다. 이기면 문이 쉬는 동안 없다', () => {
    let s = hiker();
    expect(lordPlan(s, data, field)!.at).toBe('sign');
    s = structuredClone(reduce(s, { type: 'field/lord' }, data).state);
    expect(lordPlan(s, data, field)!.at).toBe('sign');
    s.clock.day += 1;
    expect(lordPlan(s, data, field)!.at).toBe('here');
    s.fields.doors[def.door] = s.clock.day;
    expect(lordPlan(s, data, field)!.at).toBe('none');
  });

  it('내가 세질수록 나를 대하는 태도가 바뀐다', () => {
    const weak = lordPlan(hiker(), data, field)!;
    expect(weak.rank).toBeLessThanOrEqual(2);
    const strong = hiker((s) => {
      s.self.xp = xpForLevel(data, 60);
      const p = addPet(s, data, 'pet.white_cub', { exp: xpForLevel(data, 20) });
      s.pets.with = [p.no];
    });
    expect(lordPlan(strong, data, field)!.rank).toBeGreaterThan(weak.rank);
  });
});
