/** 내가 키운 펫이 싸움터로 나간다(M9-73). 첫 판(M9-70·70b·80b)에서 좋다고 하신 세기를 잇는지 본다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import { IDLE_INPUT, startDuel, stepDuel, type DuelPlan } from './duel';
import { MAX_MATES, MOON_MATE, PACK_MATES, TOP_MATES } from './duelMate';
import { applyFight } from './field';
import { xpForLevel } from './growth';
import { isFighter, mateData, mateDef, squadFor, squadNow, type Me } from './mates';
import { addPet, petOf } from './pets';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const config = combatOf(data.combat);
/** 첫 판들이 맞춘 나: 가볍게 한 대 6, 체력 100 */
const LOW: Me = { light: 6, maxHp: 100 };
const fresh = (): GameState => {
  const s = createInitialState(data, { seed: 'mates', now: 0 });
  s.pets.owned = [];
  s.pets.with = [];
  return s;
};
function give(s: GameState, kind: string, level = 1, more: object = {}) {
  const own = addPet(s, data, kind, { exp: xpForLevel(data, level) });
  Object.assign(own, { cap: 99, up: 0, ...more });
  if (!s.pets.with.includes(own.no) && !data.petById[kind]!.soar) s.pets.with.push(own.no);
  return own;
}
const defOf = (kind: string, level: number, me = LOW, more: object = {}) => {
  const s = fresh();
  return mateDef(s, data, petOf(s, data, give(s, kind, level, more).no)!, me);
};
const near = (a: number, b: number, by = 0.35) => {
  expect(a / b).toBeGreaterThan(1 - by);
  expect(a / b).toBeLessThan(1 + by);
};

describe('세기', () => {
  it('강아지와 숯돼지는 첫 판의 숫자와 비슷하다', () => {
    const dog = defOf('pet.puppy', 1);
    near(dog.maxHp, PACK_MATES['pet.puppy'].maxHp);
    near(dog.bite, PACK_MATES['pet.puppy'].bite, 0.6);
    const pig = defOf('pet.charcoal_pig', 20);
    expect(pig.maxHp).toBeGreaterThan(PACK_MATES['pet.charcoal_pig'].maxHp * 0.6);
    expect(pig.bite).toBeGreaterThan(dog.bite * 5);
  });

  it('다 자란 전설은 저희끼리 합을 내고 큰 재주가 있다', () => {
    for (const { id } of MAX_MATES) {
      const def = defOf(id, 50);
      expect(def.grown, id).toBe(true);
      expect(def.burst, id).toBeTruthy();
      expect(def.form, id).toBe(2);
    }
    expect(defOf('pet.charcoal_pig', 1).grown).toBeUndefined();
  });

  it('등급이 높을수록, 자랄수록 세다', () => {
    const bites = ['pet.badger', 'pet.pony', 'pet.ember_fox', 'pet.white_cub', 'pet.sky_horse'].map(
      (id) => defOf(id, 1).bite / (mateData.fighters[id]!.biteMs * mateData.fighters[id]!.tooth),
    );
    expect(bites).toEqual([...bites].sort((a, b) => a - b));
    for (const id of Object.keys(mateData.fighters))
      expect(defOf(id, 10).maxHp, id).toBeGreaterThanOrEqual(defOf(id, 1).maxHp);
  });

  it('최종진화한 토끼는 시간을 멈추고, 용의 숨결은 강한 보스의 3할을 날린다', () => {
    expect(defOf('pet.moon_rabbit', 1000).hold).toEqual(MOON_MATE.hold);
    expect(defOf('pet.moon_rabbit', 100).hold).toBeUndefined();
    const dragon = defOf('pet.baby_dragon', 1000);
    expect(dragon.breath!.hit).toBeGreaterThan(TOP_MATES[1]!.breath!.hit * 0.9);
    expect(dragon.breath!.wide).toBe(true);
  });

  it('강아지는 저장된 모습을 따르고 레벨만으로는 안 자란다', () => {
    expect(defOf('pet.puppy', 30).pup).toBe('pup');
    expect(defOf('pet.puppy', 6, LOW, { form: 1 }).pup).toBe('friend');
    expect(defOf('pet.puppy', 12, LOW, { form: 2 }).pup).toBe('friend');
    expect(defOf('pet.puppy', 12, LOW, { form: 2, branch: 'a' }).pup).toBe('guard');
    expect(defOf('pet.puppy', 12, LOW, { form: 2, branch: 'b' }).pup).toBe('sled');
  });
});

describe('누가 나가나', () => {
  it('일하는 펫은 싸움에 안 나간다', () => {
    const s = fresh();
    const idle = data.pets.pets.filter((p) => !isFighter(p.id));
    expect(idle.map((p) => p.id).sort()).toEqual(
      ['cat', 'cormorant', 'gold_toad', 'magpie', 'mole', 'otter', 'seal_pup']
        .map((x) => `pet.${x}`)
        .sort(),
    );
    for (const p of idle) give(s, p.id);
    expect(squadFor(s, data, LOW)).toBeNull();
    give(s, 'pet.goat');
    expect(squadFor(s, data, LOW)!.mates.map((m) => m.def.id)).toEqual(['pet.goat']);
  });

  it('다섯까지, 용은 맨 뒤에. 쓰러진 펫은 못 나간다', () => {
    const s = fresh();
    const kinds = ['puppy', 'goat', 'badger', 'bee', 'pony', 'crow'].map((x) => `pet.${x}`);
    for (const k of kinds) give(s, k);
    s.pets.owned[1]!.hp = 0;
    s.pets.owned[2]!.hp = 0.5;
    expect(squadFor(s, data, LOW)!.mates).toHaveLength(5);
    give(s, 'pet.baby_dragon');
    const squad = squadFor(s, data, LOW)!;
    expect(squad.mates.map((m) => m.def.id)).toEqual([...kinds.slice(0, 4), 'pet.baby_dragon']);
    expect(squad.mates[1]).toMatchObject({ hp: 0, down: true });
    expect(squad.mates[2]!.hp / squad.mates[2]!.def.maxHp).toBeCloseTo(0.5, 1);
  });

  it('싸운 뒤의 체력이 남고, 안 데리고 있는 펫이나 이상한 값은 거절한다', () => {
    const s = fresh();
    const dog = give(s, 'pet.puppy');
    const idle = addPet(s, data, 'pet.goat');
    s.pets.with = [dog.no];
    s.fields.out = { hp: 50, belt: [], bombs: 0, wear: {} } as never;
    const end = (mates: { no: number; hp: number; out: boolean }[]) =>
      applyFight(s, data, { outcome: 'won', hp: 50, ate: 0, bombs: 0, mates }, () => true, 'foe');
    expect(end([{ no: dog.no, hp: 1.2, out: true }])).toBe('invalid-result');
    expect(end([{ no: idle.no, hp: 0.5, out: true }])).toBe('invalid-result');
    expect(end([{ no: dog.no, hp: 0.4567, out: true }])).toBeNull();
    expect(dog.hp).toBe(0.46);
    expect(s.stats['pack.fights']).toBe(1);
    expect(end([{ no: dog.no, hp: 0, out: false }])).toBeNull();
    expect(dog.hp).toBe(0);
    expect(s.stats['pack.fights']).toBe(1);
  });

  it('지금 든 무기로 센다', () => {
    const s = createInitialState(data, { seed: 'mates', now: 0 });
    give(s, 'pet.puppy');
    const squad = squadNow(s, data);
    if (squad) expect(squad.mates[0]!.def.bite).toBeGreaterThan(0);
  });
});

/** 나는 등 뒤로 돌며 때리고, 펫은 차는 대로 내보낸다 */
function fightOut(enemyId: string, kinds: readonly string[], level: number) {
  const s0 = fresh();
  for (const k of kinds) give(s0, k, level, k === 'pet.puppy' ? { form: 2, branch: 'b' } : {});
  const squad = squadFor(s0, data, LOW)!;
  const plan: DuelPlan = {
    config,
    seed: `${enemyId}/${kinds.join()}`,
    enemyId,
    weaponId: 'style.sword',
    gearId: '',
    foe: { hp: 1, damage: 1 },
    kit: {
      hp: 1e6,
      maxHp: 1e6,
      attackMul: 1,
      bombs: 0,
      foods: [],
      pack: { mates: squad.mates, nod: squad.nod, boon: squad.boon, sweep: true, boss: true },
    },
  };
  const s = startDuel(plan);
  for (let t = 0; t < 400_000 && s.outcome === 'playing'; t += 1000 / 60) {
    const mates = s.pack!.mates.flatMap((m, i) =>
      m.zeal >= 1 && m.mode !== 'down'
        ? [{ i, out: true, big: true as const }]
        : m.mode === 'home' && s.t >= m.readyAt
          ? [{ i, out: true }]
          : [],
    );
    const far = Math.hypot(s.foe.x - s.me.x, s.foe.y - s.me.y);
    const go = far > 50 ? 1 / far : 0;
    stepDuel(plan, s, 1000 / 60, {
      ...IDLE_INPUT,
      moveX: (s.foe.x - s.me.x) * go,
      moveY: (s.foe.y - s.me.y) * go,
      attackPressed: Math.floor(t / 400) !== Math.floor((t - 17) / 400),
      mates,
    });
    for (const m of [...s.pack!.mates, s.foe, s.me])
      if (!Number.isFinite(m.x + m.y + m.hp)) throw new Error(`${enemyId}: 숫자가 깨졌다`);
  }
  return s;
}

describe('모든 적과', () => {
  const teams = [
    ['pet.puppy', 'pet.goat', 'pet.charcoal_pig'],
    ['pet.tiny_spider', 'pet.little_imugi', 'pet.white_cub', 'pet.moon_rabbit', 'pet.baby_dragon'],
  ];
  it.each(config.enemies.map((e) => e.id))('%s: 펫과 함께 끝까지 싸운다', (id) => {
    for (const [i, team] of teams.entries())
      expect(fightOut(id, team, i ? 50 : 20).outcome, `${id} ${i}`).toBe('won');
  });
});
