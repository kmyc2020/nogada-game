/** 전설·초전설 펫이 자라며 얻는 모습과 힘 (M9-04 ①) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import {
  IDLE_INPUT,
  NO_TALENTS,
  startDuel,
  stepDuel,
  type DuelEvent,
  type DuelPlan,
  type DuelState,
} from './duel';
import { xpForLevel } from './growth';
import {
  addPet,
  duelPet,
  petForm,
  petGifts,
  petGrade,
  petGrowth,
  petsOf,
  type PetGifts,
} from './pets';
import { createInitialState } from './state';

const data = getGameData();
const config = combatOf(data.combat);
const STEP = 1000 / 60;

/** 그 레벨의 펫 한 마리 */
function petAt(id: string, level: number) {
  const s = createInitialState(data, { seed: 'grow', now: 0 });
  const own = addPet(s, data, id, { attr: 'light', exp: xpForLevel(data, level) });
  own.cap = 99;
  return petsOf(s, data).find((p) => p.own.no === own.no)!;
}
const planWith = (gifts: PetGifts): DuelPlan => ({
  config,
  seed: 't',
  enemyId: 'foe.boar',
  weaponId: 'style.sword',
  gearId: '',
  foe: { hp: 1000, damage: 10 },
  kit: {
    hp: 50,
    maxHp: 100,
    attackMul: 1,
    foods: [],
    bombs: 0,
    talents: { ...NO_TALENTS },
    pet: { ...duelPet(data, petAt('pet.firebird', 1)), gifts },
  },
});
/** 재주를 부리고 ms만큼 흐른 뒤 */
function trick(p: DuelPlan, ms: number, set?: (s: DuelState) => void) {
  const s = startDuel(p);
  s.foe.phase = 'recover';
  s.foe.until = 1e9;
  Object.assign(s.foe, { x: 180, y: 140 });
  Object.assign(s.me, { x: 180, y: 300 });
  const events: DuelEvent[] = [];
  stepDuel(p, s, STEP, { ...IDLE_INPUT, pet: true });
  events.push(...s.events);
  set?.(s);
  for (let t = 0; t < ms; t += STEP) {
    stepDuel(p, s, STEP, IDLE_INPUT);
    events.push(...s.events);
  }
  return { s, events, has: (type: DuelEvent['type']) => events.some((e) => e.type === type) };
}

describe('자라기', () => {
  it('전설은 20·50, 초전설은 30·100·300·1,000레벨에 자란다', () => {
    const forms = (id: string, levels: number[]) => levels.map((n) => petForm(data, petAt(id, n)));
    expect(forms('pet.white_cub', [19, 20, 49, 50])).toEqual([0, 1, 1, 2]);
    expect(forms('pet.firebird', [29, 30, 100, 300, 999, 1000])).toEqual([0, 1, 2, 3, 3, 4]);
    expect(petForm(data, petAt('pet.puppy', 100))).toBe(0);
  });

  it('전설·초전설은 자랄 때마다 새 힘이 하나씩 있다', () => {
    for (const def of data.pets.pets) {
      const steps = data.pets.grades[petGrade(def)].grow?.length ?? 0;
      expect(petGrowth(data, petAt(def.id, 1)), def.id).toHaveLength(steps);
    }
    for (const list of Object.values(data.pets.grown)) expect(list).toHaveLength(2);
  });

  it('자란 만큼만 힘이 붙고, 새끼 용의 힘은 더해진다', () => {
    const pet = petAt('pet.firebird', 30);
    const [first] = petGrowth(data, pet);
    expect(petGifts(data, petAt('pet.firebird', 29))).toEqual({});
    expect(petGifts(data, pet)).toEqual({ [first!.gift.kind]: first!.gift.value });
    expect(petGifts(data, pet, { [first!.gift.kind]: 1 })[first!.gift.kind]).toBeCloseTo(
      first!.gift.value + 1,
    );
  });
});

describe('재주에 붙은 힘', () => {
  it('이어 때리기: 한 번 더 크게 다친다', () => {
    const plain = trick(planWith({}), 3000);
    const more = trick(planWith({ strike: 2 }), 3000);
    expect(more.events.filter((e) => e.type === 'after')).toHaveLength(1);
    expect(plain.s.foe.hp - more.s.foe.hp).toBeGreaterThan(20);
  });

  it('기운 되찾기: 넘치지 않는다', () => {
    expect(trick(planWith({ heal: 0.2 }), 0).s.me.hp).toBe(70);
    expect(trick(planWith({ heal: 0.9 }), 0).s.me.hp).toBe(100);
  });

  it('막아 주기: 한 번 막고 사라지며 쌓이지 않는다', () => {
    const run = trick(planWith({ shield: 1 }), 1500, (s) => {
      expect(s.pet!.shield).toBe(1);
      s.foe.queue = ['move.charge'];
      s.foe.phase = 'windup';
      s.foe.until = s.t;
      Object.assign(s.me, { x: 180, y: 200 });
    });
    expect(run.has('ward')).toBe(true);
    expect(run.s.pet!.shield).toBe(0);
    expect(run.s.me.hp).toBe(50);
  });

  it('멈추기: 재주 뒤에 준비하는 첫 공격만 멈춘다', () => {
    const run = trick(planWith({ stun: 1.5 }), 200, (s) => {
      s.foe.phase = 'windup';
      s.foe.until = s.t + 5000;
    });
    expect(run.has('interrupt')).toBe(true);
    expect(run.s.foe.phase).toBe('stunned');
    expect(run.s.pet!.stopUntil).toBeLessThanOrEqual(run.s.t);
  });
});
