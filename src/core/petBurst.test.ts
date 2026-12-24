/** 큰 재주(M9-05): 때리고 피하면 기운이 차고, 가득 차면 펫마다 다르게 터진다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import {
  BURST_MS,
  IDLE_INPUT,
  isMounted,
  NO_TALENTS,
  startDuel,
  stepDuel,
  type DuelEvent,
  type DuelPlan,
  type DuelState,
} from './duel';
import { xpForLevel } from './growth';
import { petKit } from './petSkills';
import { addPet, duelPet, petBurst, petGrade, petOf } from './pets';
import { createInitialState } from './state';

const data = getGameData();
const STEP = 1000 / 60;

function team(ids: string[], level = 1) {
  const s = createInitialState(data, { seed: 'burst', now: 0 });
  for (const id of ids) {
    const own = addPet(s, data, id, { attr: 'light', exp: xpForLevel(data, level) });
    own.cap = 99;
  }
  s.pets.with = s.pets.owned.map((p) => p.no);
  return s;
}
function planFor(ids: string[], energy: number, level = 1): DuelPlan {
  const s = team(ids, level);
  const pet = petOf(s, data, 1)!;
  return {
    config: combatOf(data.combat),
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
      pet: duelPet(data, pet, petKit(s, data, pet)),
      energy,
    },
  };
}
function begin(p: DuelPlan): DuelState {
  const s = startDuel(p);
  s.foe.phase = 'recover';
  s.foe.until = 1e9;
  Object.assign(s.foe, { x: 180, y: 140 });
  Object.assign(s.me, { x: 180, y: 300 });
  return s;
}
/** 펫 단추를 한 번 누르고 ms만큼 */
function press(p: DuelPlan, s: DuelState, ms: number): DuelEvent[] {
  const events: DuelEvent[] = [];
  for (let t = 0; t < ms; t += STEP) {
    stepDuel(p, s, STEP, { ...IDLE_INPUT, pet: t === 0 });
    events.push(...s.events);
  }
  return events;
}
const nine = data.pets.pets.filter((d) => ['legend', 'mythic'].includes(petGrade(d)));

describe('큰 재주', () => {
  it('전설·초전설 아홉이 저마다 다르고, 흔한 펫에게는 없다', () => {
    expect(nine).toHaveLength(9);
    expect(new Set(nine.map((d) => d.burst!.look)).size).toBe(9);
    const s = team(['pet.puppy']);
    expect(petBurst(data, petOf(s, data, 1)!)).toBeNull();
  });

  it.each(nine.filter((d) => !d.soar).map((d) => [d.name, d]))(
    '%s: 가득 찼을 때 누르면 정해진 번수만큼 때리고, 그동안 다치지 않는다',
    (_name, def) => {
      const p = planFor([def.id], 1);
      const s = begin(p);
      const events = press(p, s, BURST_MS + 50);
      expect(events.filter((e) => e.type === 'crash')).toHaveLength(def.burst!.hits);
      expect(s.pet!.energy).toBe(0);
      expect(s.pet!.burst).toBeNull();
      expect(s.foe.hp).toBeLessThan(s.foe.maxHp);
      expect(s.me.safeUntil).toBeGreaterThan(s.t);
      if (def.burst!.heal) expect(s.me.hp).toBeGreaterThan(50);
      if (def.burst!.shield) expect(s.pet!.shield).toBe(def.burst!.shield);
      if (def.burst!.carry) expect(Math.hypot(s.me.x - s.foe.x, s.me.y - s.foe.y)).toBeLessThan(90);
    },
  );

  it('덜 찼으면 여느 재주가 나가고, 재주를 부리면 기운이 조금 찬다', () => {
    const p = planFor(['pet.sky_whale'], 0.5);
    const s = begin(p);
    const events = press(p, s, 200);
    expect(events.some((e) => e.type === 'trick')).toBe(true);
    expect(events.some((e) => e.type === 'burst')).toBe(false);
    expect(s.pet!.energy).toBeGreaterThan(0.5);
  });

  it('때리면 기운이 찬다. 큰 재주가 없는 펫은 모으지 않는다', () => {
    for (const [id, fills] of [
      ['pet.white_cub', true],
      ['pet.puppy', false],
    ] as const) {
      const p = planFor([id], 0);
      const s = begin(p);
      Object.assign(s.me, { x: 180, y: 185 });
      for (let i = 0; i < 90; i++)
        stepDuel(p, s, STEP, { ...IDLE_INPUT, attackPressed: i % 30 === 0 });
      expect(s.foe.hp, id).toBeLessThan(s.foe.maxHp);
      expect(s.pet!.energy > 0, id).toBe(fills);
    }
  });

  it('터뜨리는 동안 적은 하던 채로 굳었다가 이어 간다', () => {
    const p = planFor(['pet.moon_rabbit'], 1);
    const s = begin(p);
    s.foe.until = s.t + 700;
    press(p, s, 1500);
    expect(s.foe.phase).toBe('recover');
    expect(s.foe.until - s.t).toBeGreaterThan(600);
  });

  it('새끼 용이 하늘에 있으면 맨 앞 펫에 이어 용의 숨결이 터진다', () => {
    const p = planFor(['pet.firebird', 'pet.baby_dragon'], 1);
    expect(p.kit!.pet!.bursts.map((b) => b.look)).toEqual(['sunset', 'breath']);
    const events = press(p, begin(p), BURST_MS * 2 + 100);
    expect(events.filter((e) => e.type === 'burst')).toHaveLength(2);
  });

  it('자랄수록 세진다', () => {
    const at = (level: number) => petBurst(data, petOf(team(['pet.firebird'], level), data, 1)!)!;
    expect(at(1000).power).toBeGreaterThan(at(1).power * 1.4);
  });
});

describe('타고 싸우기(M9-05 ③)', () => {
  const ride = (kind: string) => {
    const p = planFor([kind], 0);
    p.kit!.ride = data.petById[kind]!.ride!;
    const s = begin(p);
    Object.assign(s.pet!, { x: s.me.x, y: s.me.y + 6 });
    return { p, s };
  };
  const go = (p: DuelPlan, s: DuelState, ms: number, input: Partial<typeof IDLE_INPUT>) => {
    const events: DuelEvent[] = [];
    for (let t = 0; t < ms; t += STEP) {
      stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input, ...(t > 0 && { dash: false }) });
      events.push(...s.events);
    }
    return events;
  };
  const kinds = data.pets.pets.filter((x) => x.ride);

  it('전설 이상 아홉 마리가 저마다 다르게 태운다', () => {
    expect(kinds.map((x) => x.id)).toEqual(data.pets.pets.filter((x) => x.burst).map((x) => x.id));
    expect(new Set(kinds.map((x) => x.ride!.name)).size).toBe(9);
    expect(kinds.filter((x) => x.ride!.sky).length).toBe(4);
  });

  it.each(kinds.map((x) => x.id))('%s: 타면 더 빠르고, 펫이 함께 움직인다', (id) => {
    const { p, s } = ride(id);
    const x = s.me.x;
    go(p, s, 400, { moveX: -1 });
    const rode = x - s.me.x;
    expect(isMounted(s)).toBe(true);
    const foot = planFor([id], 0);
    const w = begin(foot);
    go(foot, w, 400, { moveX: -1 });
    expect(rode).toBeGreaterThan((x - w.me.x) * 1.3);
  });

  it('탄 채로 때리면 더 아프다', () => {
    const hit = (up: boolean) => {
      const { p, s } = ride('pet.firebird');
      s.pet!.riding = up;
      s.me.y = 185;
      const e = go(p, s, 500, { attackPressed: true }).find((v) => v.type === 'hit');
      return e?.type === 'hit' ? e.amount : 0;
    };
    expect(hit(false)).toBeGreaterThan(0);
    expect(hit(true)).toBeGreaterThan(hit(false) * 1.2);
  });

  it('구르기를 누르면 뛰어내리고, 그 싸움에서는 걸어서 싸운다', () => {
    const { p, s } = ride('pet.white_cub');
    const events = go(p, s, 600, { dash: true });
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['dismount', 'dash']));
    expect(isMounted(s)).toBe(false);
    go(p, s, 1500, {});
    expect(isMounted(s)).toBe(false);
  });

  it('재주를 부리러 간 동안은 내려서 있다가 돌아오면 다시 탄다', () => {
    const { p, s } = ride('pet.charcoal_pig');
    go(p, s, STEP * 6, { pet: true });
    expect(isMounted(s)).toBe(false);
    go(p, s, 2500, {});
    expect(isMounted(s)).toBe(true);
  });
});
