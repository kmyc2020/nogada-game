/** 굴의 무리 층 숫자(M9-101 가): 고른 힘 마흔이 저마다 무엇이든 바꾸나 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { giftsOf } from '../minigames/horde/gifts';
import type { AbyssRun } from './abyss';
import { hordeFloor } from './abyssHorde';
import { maxHpOf } from './field';
import { standIn } from './field.testkit';
import { addPet } from './pets';
import { createInitialState, type GameState } from './state';

const data = getGameData();
function inside(run: Partial<AbyssRun> = {}): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'deep', now: 0 }));
  const weapon = 'tool.weapon.sword5';
  s.player.gradeId = 'grade.g6';
  s.player.regionId = 'region.meonmul';
  s.tools.owned.push(weapon);
  s.tools.equipped['slot.weapon'] = weapon;
  s.fields.doors['door.charcoal'] = 1;
  s.pets.with = [addPet(s, data, 'pet.puppy').no];
  const t = standIn(s, data, data.fieldById[data.abyss.at]!);
  const { out } = t.fields;
  out!.belt = ['supply.herbtea'];
  out!.abyss = { floor: 1, day: 1, boons: [], picks: 0, beaten: [], trial: null, ...run };
  out!.hp = maxHpOf(t, data);
  return t;
}
/** 판에 넘어가는 것 모두 */
const seen = (boons: string[]) => {
  const f = hordeFloor(inside({ boons }), data)!;
  const { gifts, powers } = giftsOf(f.talents, f.wide);
  const mates = f.mates.map((m) => [m.k, m.cool, m.def.maxHp]);
  return JSON.stringify([f.might, f.hurt, f.maxHp, f.foods, mates, gifts, powers]);
};

describe('굴의 무리 층', () => {
  // 샘물(내려갈 때 회복)과 보물 냄새(얻는 것)는 판 밖의 규칙이 맡는다
  const outside = ['boon.spring', 'boon.scent'];
  const inn = data.abyss.boons.map((b) => b.id).filter((id) => !outside.includes(id));
  it.each(inn)('%s: 고르면 판에서 무엇이든 달라진다', (id) => {
    expect(seen([id])).not.toBe(seen([]));
  });
  it('깊을수록 많고 아프다', () => {
    const at = (floor: number) => hordeFloor(inside({ floor }), data)!;
    expect(at(1).count).toBeLessThan(at(18).count);
    expect(at(1).hurt).toBeLessThan(at(18).hurt);
    expect(at(1).might).toBeGreaterThan(at(18).might);
    expect(at(9).big).toBe(true);
    expect(at(5).boss?.id).toBeTruthy();
    expect(hordeFloor(inside({ floor: 10 }), data)).toBeNull();
  });
});
