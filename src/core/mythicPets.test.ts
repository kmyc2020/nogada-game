/** M8-06d ②: 초전설 펫 넷. 얻는 길, 판의 규칙을 깨는 재주, 싸울 때 늘 켜진 힘 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { jobText } from '../ui/jobTexts';
import { combatOf } from '../data/foes';
import { relished } from './cooking';
import { IDLE_INPUT, startDuel, stepDuel, type DuelPlan } from './duel';
import { careAverage, moonGrow, ripeDay } from './farm';
import { huntDoors } from './hunts';
import { makeDivePlan, moveCost, startDive } from './jobs/dive';
import { makeFishingPlan } from './jobs/fishing';
import { makeMiningPlan } from './jobs/mining';
import { palsFor, palUses } from './jobs/pal';
import { makeWorkshopPlan } from './jobs/workshop';
import { addPet, duelPet, petAttrs, petChances, petForms, petOf, rollPets } from './pets';
import { gradeRank, rarityOf } from './rarity';
import { cargoCapacity } from './region';
import { reduce } from './reducer';
import { crossMinOf, isDusk } from './road';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const mythics = data.pets.pets.filter((p) => p.rarity === 'mythic' && !p.soar);
const fresh = (seed = 'mythic'): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g5';
  return s;
};
const withPet = (id?: string, seed?: string): GameState => {
  const s = fresh(seed);
  if (id) addPet(s, data, id);
  return s;
};
const BIRD = 'pet.firebird';
const chanceOf = (s: GameState, ownSky = false) =>
  petChances(s, data, 'foe.charcoal', ownSky).find((x) => x.def.id === BIRD)!.chance;

describe('초전설 펫을 얻는 길', () => {
  it('네 최종 보스가 하나씩, 분야마다 하나씩 준다', () => {
    expect(mythics.map((p) => p.field).sort()).toEqual(['farm', 'mine', 'road', 'sea']);
    const finals = huntDoors(data).flatMap((x) => x.door.guard?.foe ?? []);
    for (const p of mythics) {
      expect(finals).toContain(p.from!.foes[0]);
      // 같은 보스가 같은 분야의 전설 펫도 준다
      const [legend, mythic] = petChances(fresh(), data, p.from!.foes[0]!);
      expect([legend!.def.rarity, mythic!.def.id]).toEqual(['legend', p.id]);
      expect(legend!.def.field).toBe(p.field);
      expect(data.itemById[p.from!.egg!]!.keep).toBe(true);
    }
  });

  it('1%, 제 날씨에는 10%이고, 못 얻으면 그 판의 확률이 쌓인다', () => {
    const s = fresh();
    expect(chanceOf(s)).toBeCloseTo(0.01);
    expect(chanceOf(s, true)).toBeCloseTo(0.1);
    s.pets.misses[BIRD] = 30;
    expect(chanceOf(s)).toBeCloseTo(0.31);
    expect(chanceOf(s, true)).toBeCloseTo(0.4);
    s.player.gradeId = 'grade.g4';
    expect(chanceOf(s, true)).toBe(0);
  });

  it('제 날씨만 골라 이기면 늦어도 열 번 안에 알이 나오고, 처음 확률로 돌아간다', () => {
    const tries = Array.from({ length: 200 }, (_, k) => {
      const s = fresh(`t${k}`);
      for (let n = 1; ; n++) {
        s.clock.day = n;
        const got = rollPets(s, data, 'foe.charcoal', true).find((x) => x.def.id === BIRD);
        if (!got) continue;
        expect(got.own).toBeNull();
        expect(s.pets.misses[BIRD]).toBeUndefined();
        return n;
      }
    });
    expect(Math.max(...tries)).toBeLessThanOrEqual(10);
    const mean = tries.reduce((a, b) => a + b, 0) / tries.length;
    expect(mean).toBeGreaterThan(2.8);
    expect(mean).toBeLessThan(4.6);
  });

  it('초전설로는 승급할 수 없고, 속성 넷을 모두 지닌다', () => {
    for (const p of data.pets.pets)
      expect(petForms(data, p.id).some((f, i) => i > 0 && f.rarity === 'mythic')).toBe(false);
    const s = fresh();
    const { no } = addPet(s, data, BIRD, { attr: 'earth' });
    const attrs = petAttrs(data, petOf(s, data, no)!);
    expect(attrs[0]).toBe('earth');
    expect([...attrs].sort()).toEqual(['earth', 'light', 'water', 'wind']);
  });
});

describe('판의 규칙을 깨는 재주', () => {
  it('불새: 가장 값진 광석과 귀한 원석의 칸이 모두 빛나고, 벼리면 한 등급 위다', () => {
    const s = withPet(BIRD);
    for (const layer of data.jobs.mining.layers) {
      const plan = makeMiningPlan(s, data, layer.id, 3, 9);
      const worth = (id: string | null) => (id ? data.itemById[id]!.basePrice : 0);
      expect(plan.gleam!.length).toBeGreaterThan(0);
      expect(plan.gleam!.every((i) => plan.cells[i]!.ore)).toBe(true);
      const dark = plan.cells.filter((c, i) => c.ore && !plan.gleam!.includes(i));
      const least = Math.min(...plan.gleam!.map((i) => worth(plan.cells[i]!.ore)));
      if (!plan.find) for (const c of dark) expect(worth(c.ore)).toBeLessThan(least);
      expect(makeMiningPlan(withPet(), data, layer.id, 3, 9).gleam).toBeUndefined();
    }
    const temper = (slot: string) =>
      palUses(
        makeWorkshopPlan(
          s,
          data,
          Object.values(data.recipeById).find((r) => r.facility === slot)!,
          3,
          9,
        ),
        'temper',
      );
    expect([temper('slot.forge'), temper('slot.rack')]).toEqual([1, 0]);
  });

  it('달 토끼: 자라던 칸이 모두 이튿날 익고 돌봄 점수는 그대로다', () => {
    const s = fresh();
    s.clock.day = 5;
    const { id: cropId } = [...Object.values(data.cropById)].sort(
      (a, b) => b.growthDays - a.growthDays,
    )[0]!;
    s.farm.plantings = [
      { id: 1, cropId, sownDay: 5, care: [0.8] },
      { id: 2, cropId, sownDay: 4, care: [0.6, 0.6] },
    ] as GameState['farm']['plantings'];
    expect(moonGrow(s, data, 5)).toBe(2);
    expect(s.farm.plantings.map((p) => ripeDay(data, p))).toEqual([6, 6]);
    expect(careAverage(data, s.farm.plantings[0]!)).toBeCloseTo(0.8);
    expect(careAverage(data, s.farm.plantings[1]!)).toBeCloseTo(0.6);
    expect(moonGrow(s, data, 5)).toBe(0);
  });

  it('달 토끼: 음식이 한 등급 위로 나오되 가장 높은 등급은 넘지 않는다', () => {
    const top = data.cooking.tiers.length - 1;
    const s = withPet('pet.moon_rabbit');
    expect([0, 1, top].map((t) => relished(s, data, t))).toEqual([1, 2, top]);
    expect(relished(withPet(), data, 1)).toBe(1);
  });

  it('하늘 고래: 판마다 레어 이상의 그림자가 있고, 물속에서 숨이 닳지 않는다', () => {
    for (let day = 1; day <= 30; day++) {
      const s = withPet('pet.sky_whale', `w${day}`);
      const plan = makeFishingPlan(s, data, data.jobs.fishing.zones[0]!.id, day, 9);
      expect(gradeRank(data, rarityOf(data, plan.find!.itemId))).toBeGreaterThanOrEqual(1);
    }
    const site = data.jobs.dive.sites[0]!.id;
    const cost = (s: GameState) => {
      const plan = makeDivePlan(s, data, site, 3, 9);
      return moveCost(plan, startDive(plan), 'D');
    };
    expect([cost(withPet()), cost(withPet('pet.sky_whale'))]).toEqual([1, 0]);
  });

  it('천마: 짐이 없으면 시간이 들지 않고, 장삿짐을 두 배로 싣는다', () => {
    const horse = withPet('pet.sky_horse');
    expect(crossMinOf(horse, data, null, false)).toBe(0);
    expect(crossMinOf(horse, data, 'field.bamboo', true)).toBeGreaterThan(0);
    expect(cargoCapacity(horse, data)).toBe(2 * cargoCapacity(withPet(), data));
    expect(palsFor(horse, data, data.jobs.explore.id).length).toBeGreaterThan(3);
  });

  it('천마를 타도 남은 시간이 없으면 날이 저문 것이고, 밤길로 돌아갈 수 있다', () => {
    const s = withPet('pet.sky_horse');
    s.tools.owned.push('tool.weapon.sword1');
    s.tools.equipped[data.jobs.explore.toolSlot] = 'tool.weapon.sword1';
    s.clock = { ...s.clock, hour: data.game.calendar.dayEndHour - 1, minute: 59 };
    expect(isDusk(s, data)).toBe(false);
    const out = reduce(
      s,
      { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 },
      data,
    ).state;
    expect(out.fields.out).not.toBeNull();
    const late = structuredClone(out);
    late.clock = { ...late.clock, hour: data.game.calendar.dayEndHour, minute: 0 };
    expect(isDusk(late, data)).toBe(true);
    expect(reduce(late, { type: 'field/walk' }, data).state.clock.day).toBe(s.clock.day + 1);
  });

  it('공방에서 거드는 재주마다 안내 글이 있다', () => {
    const labels: Record<string, unknown> = jobText.workshop.labels;
    for (const recipe of Object.values(data.recipeById))
      for (const pet of data.pets.pets)
        for (const { trick } of makeWorkshopPlan(withPet(pet.id), data, recipe, 1, 8).pals)
          expect(labels[`pal_${trick}`], `${pet.id} ${trick}`).toBeTypeOf('string');
  });
});

describe('싸울 때 늘 켜진 힘', () => {
  const fight = (id: string | null) => {
    const s = fresh();
    const pet = id ? duelPet(data, petOf(s, data, addPet(s, data, id).no)!) : null;
    const p: DuelPlan = {
      config: combatOf(data.combat),
      seed: 't',
      enemyId: 'foe.boar',
      weaponId: 'style.sword',
      gearId: 'gear.cheap',
      kit: { hp: 100, maxHp: 100, attackMul: 1, foods: [], bombs: 0, pet },
    };
    const d = startDuel(p);
    // 적은 가만히 두고 나만 본다
    d.foe.phase = 'gap';
    d.foe.until = 1e9;
    return { p, d };
  };
  /** 맞을 때까지 적의 공격을 받는다 */
  const beaten = (id: string | null) => {
    const { p, d } = fight(id);
    d.foe.until = 0;
    const seen: string[] = [];
    for (let t = 0; t < 240_000 && d.outcome === 'playing'; t += 16) {
      d.me.x = d.foe.x;
      d.me.y = Math.min(460, d.foe.y + 40);
      stepDuel(p, d, 16, IDLE_INPUT);
      seen.push(...d.events.map((e) => e.type));
    }
    return { d, seen };
  };

  it('불새는 쓰러진 나를 한 번 되살린다', () => {
    const { d, seen } = beaten(BIRD);
    expect(d.outcome).toBe('lost');
    expect(seen.filter((x) => x === 'revive')).toHaveLength(1);
    expect(beaten(null).seen).not.toContain('revive');
  });

  it('하늘 고래는 처음 맞을 공격 하나를 지운다', () => {
    const { seen } = beaten('pet.sky_whale');
    expect(seen.filter((x) => x === 'ward')).toHaveLength(1);
    expect(seen.indexOf('ward')).toBeLessThan(seen.indexOf('hurt'));
  });

  it('달 토끼와 싸우면 체력이 1초에 하나씩 차고, 늘 정수다', () => {
    const { p, d } = fight('pet.moon_rabbit');
    d.me.hp = 50;
    for (let t = 0; t < 10_000; t += 16) stepDuel(p, d, 16, IDLE_INPUT);
    expect(Number.isInteger(d.me.hp)).toBe(true);
    expect(d.me.hp).toBeGreaterThanOrEqual(59);
    expect(d.me.hp).toBeLessThanOrEqual(61);
  });
});
