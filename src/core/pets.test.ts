/** M5-05: 동료 — 만남·친해지기, 먹이와 단계, 마당, 마을 도움, 싸움 재주 */
import { describe, expect, it } from 'vitest';
import { getGameData, type PetDef } from '../data';
import { IDLE_INPUT, startDuel, stepDuel, type DuelPlan } from './duel';
import { standIn } from './field.testkit';
import {
  addPet,
  duelPet,
  expLeft,
  feedLimit,
  foodValue,
  harvestHelp,
  helpRate,
  giftsOf,
  hasPet,
  maxPetLevel,
  petFoods,
  petLevel,
  petNewsItems,
  petsOf,
  petToMeet,
  petWay,
  pickTreats,
  roundHelp,
} from './pets';
import { reduce } from './reducer';
import { knownPrice } from './region';
import { itemCount } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const pet = (id: string) => data.petById[id]!;
const puppy = pet('pet.puppy');
const act = (s: GameState, a: Parameters<typeof reduce>[1]) => reduce(s, a, data);
const reason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const fresh = (seed = 'pets'): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g2';
  s.player.money = 50_000;
  s.stats['money.earned'] = 15_000;
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  return s;
};
const befriend = (s: GameState, p: PetDef, exp = 0) => {
  addPet(s, data, p.id, { exp });
  s.pets.with = [];
  return s;
};
/** 그 종류의 내 펫 */
const mine = (s: GameState, p: PetDef) => petsOf(s, data).find((x) => x.def === p)!;
const noOf = (s: GameState, p: PetDef) => mine(s, p).own.no;
const stock = (s: GameState, itemId: string, qty: number) => {
  s.inventory.push({ itemId, qty, age: 0, quality: 0 });
  return s;
};
/** 그 동물이 좋아하는 물건 하나 */
const liked = (p: PetDef) => data.items.find((i) => foodValue(data, p, i.id) > 0)!.id;

/** 그 동물이 나오는 필드에 서서 먹이를 건넨다 */
function visitPet(s: GameState, p: PetDef, itemId = liked(p)) {
  const field = data.fieldsBySite[p.meet.site]!.find((f) => f.meets.forks.includes(p.meet.fork))!;
  return act(standIn(s, data, field), { type: 'field/meet', itemId });
}

describe('만남', () => {
  it.each(data.pets.pets.map((p) => [p.name, p] as const))(
    '%s: 정해진 필드에 늘 나오고, 정한 횟수만큼 먹이를 주면 친해진다',
    (_, p) => {
      let s = fresh();
      s.player.regionId = data.trailById[p.meet.site]!.region;
      s.player.gradeId = 'grade.g5';
      s.stats['money.earned'] = 10_000_000;
      for (const id of ['trail.backhill', 'trail.grotto'])
        s.explore[id] = { trips: 9, best: 5, dry: 0, wins: 3, tired: 0 };
      // 한 필드에서 둘을 만날 수 있으면 먼저 온 친구가 있어야 다음이 나온다
      for (const o of data.pets.pets)
        if (o.meet.site === p.meet.site && o.meet.fork < p.meet.fork) addPet(s, data, o.id);
      s.pets.with = [];
      stock(s, liked(p), 9);
      for (let n = 1; n <= p.meet.gifts; n++) {
        const before = itemCount(s, liked(p));
        const r = visitPet({ ...s, clock: { ...s.clock, day: n } }, p);
        expect(reason(r)).toBeNull();
        const done = r.events.find((e) => e.type === 'field/met');
        expect(done).toMatchObject({ petId: p.id, friend: n === p.meet.gifts });
        s = r.state;
        expect(itemCount(s, liked(p))).toBe(before - 1);
        expect(giftsOf(s, p.id)).toBe(n);
      }
      expect(hasPet(s, p.id)).toBe(true);
      expect(s.pets.with).toEqual([noOf(s, p)]);
      expect(petToMeet(s, data, p.meet.site, p.meet.fork)).toBeNull();
    },
  );

  it('창고에 없는 먹이나 안 좋아하는 물건을 줬다는 결과는 받지 않는다', () => {
    const cat = pet('pet.cat');
    const isle = () => {
      const s = fresh();
      s.player.regionId = data.trailById[cat.meet.site]!.region;
      s.player.gradeId = 'grade.g5';
      s.explore['trail.grotto'] = { trips: 9, best: 5, dry: 0, wins: 3, tired: 0 };
      return s;
    };
    expect(reason(visitPet(isle(), cat))).not.toBeNull();
    const s = stock(isle(), 'supply.wax', 3);
    expect(reason(visitPet(s, cat, 'supply.wax'))).not.toBeNull();
  });

  it('건넬 먹이는 값싼 것부터, 가방에 넣은 몫은 남긴다', () => {
    const s = stock(fresh(), 'supply.riceball', 1);
    expect(pickTreats(s, data, [puppy.id], [])).toEqual({ [puppy.id]: 'supply.riceball' });
    expect(pickTreats(s, data, [puppy.id], ['supply.riceball'])).toEqual({ [puppy.id]: null });
  });
});

describe('먹이와 단계', () => {
  it('밥값만큼 자라고, 다 자라면 더 먹지 않는다', () => {
    let s = stock(befriend(fresh(), puppy), 'supply.riceball', 2_000);
    const value = foodValue(data, puppy, 'supply.riceball');
    expect(petLevel(data, mine(s, puppy).own)).toBe(1);
    const first = Math.ceil(data.pets.grow[0]! / value);
    const feed = (qty: number) =>
      act(s, { type: 'pet/feed', pet: noOf(s, puppy), itemId: 'supply.riceball', qty });
    const r = feed(first);
    expect(r.events).toContainEqual(expect.objectContaining({ type: 'pet/fed', level: 2 }));
    s = r.state;
    const all = feedLimit(s, data, mine(s, puppy), 'supply.riceball');
    expect(reason(feed(all + 1))).toBe('not-enough-items');
    s = feed(all).state;
    expect(petLevel(data, mine(s, puppy).own)).toBe(maxPetLevel(data));
    expect(expLeft(data, mine(s, puppy).own)).toBe(0);
    expect(reason(feed(1))).toBe('pet-grown');
  });

  it('모르는 동물, 싫어하는 물건, 잘못된 수는 거절한다', () => {
    const s = stock(befriend(fresh(), puppy), 'supply.wax', 3);
    const feed = (pet: number, itemId: string, qty: number) =>
      reason(act(s, { type: 'pet/feed', pet, itemId, qty }));
    expect(feed(99, 'supply.wax', 1)).toBe('unknown-pet');
    expect(feed(noOf(s, puppy), 'supply.wax', 1)).toBe('pet-dislikes');
    expect(feed(noOf(s, puppy), 'supply.riceball', 0)).toBe('invalid-amount');
    expect(feed(noOf(s, puppy), 'supply.riceball', 1)).toBe('not-enough-items');
  });

  it('모든 동료가 좋아하는 먹이는 구할 수 있는 물건이다', () => {
    for (const p of data.pets.pets) {
      const s = stock(fresh(), liked(p), 1);
      expect(petFoods(s, data, p)).toHaveLength(1);
    }
  });
});

describe('데리고 다니기와 마당', () => {
  it('데리고 다니면 온전히, 쉬면 마당만큼 돕는다', () => {
    let s = befriend(fresh(), puppy);
    expect(helpRate(s, data, mine(s, puppy))).toBe(0);
    s = act(s, { type: 'pet/take', pet: noOf(s, puppy) }).state;
    const full = puppy.help.rate[0]!;
    expect(helpRate(s, data, mine(s, puppy))).toBe(full);
    s = act(s, { type: 'pet/take', pet: null }).state;
    for (const yard of data.pets.yard.slice(1)) {
      const money = s.player.money;
      const r = act(s, { type: 'pet/build' });
      expect(reason(r)).toBeNull();
      s = r.state;
      expect(money - s.player.money).toBe(yard.price);
      expect(helpRate(s, data, mine(s, puppy))).toBeCloseTo(full * yard.share);
    }
    expect(reason(act(s, { type: 'pet/build' }))).toBe('yard-max');
  });

  it('친구가 없거나 돈이 모자라면 못 넓히고, 안 친한 동물은 못 데려간다', () => {
    expect(reason(act(fresh(), { type: 'pet/build' }))).toBe('unknown-pet');
    const poor = befriend(fresh(), puppy);
    poor.player.money = 10;
    expect(reason(act(poor, { type: 'pet/build' }))).toBe('not-enough-money');
    expect(reason(act(poor, { type: 'pet/take', pet: 99 }))).toBe('unknown-pet');
  });
});

describe('마리마다(M8-08e)', () => {
  it('같은 종류가 둘이어도 따로 자라고, 일은 가장 잘 돕는 하나만 돕는다', () => {
    const s = befriend(befriend(fresh(), puppy, data.pets.grow.at(-1)!), puppy);
    const [old, young] = petsOf(s, data);
    expect(old!.own.no).not.toBe(young!.own.no);
    expect(petLevel(data, young!.own)).toBe(1);
    s.pets.yard = data.pets.yard.length - 1;
    const helps = roundHelp(s, data, 'job.carry', [], 1_000);
    expect(helps).toHaveLength(1);
    expect(helps[0]!.money).toBe(Math.floor(1_000 * puppy.help.rate.at(-1)!));
    stock(s, 'supply.riceball', 1);
    const fed = act(s, { type: 'pet/feed', pet: young!.own.no, itemId: 'supply.riceball', qty: 1 });
    const [a, b] = petsOf(fed.state, data);
    expect(a!.own.exp).toBe(old!.own.exp);
    expect(b!.own.exp).toBeGreaterThan(0);
  });
});

describe('마을 도움', () => {
  const grown = data.pets.grow.at(-1)!;
  it('강아지는 짐 보수를, 염소는 수확을 정한 비율만큼 보탠다', () => {
    const s = befriend(fresh(), puppy, grown);
    s.pets.with = [noOf(s, puppy)];
    const [help] = roundHelp(s, data, 'job.carry', [], 1_000);
    expect(help!.money).toBe(Math.floor(1_000 * puppy.help.rate.at(-1)!));
    expect(roundHelp(s, data, 'job.fishing', [], 1_000)).toEqual([]);
    const goat = pet('pet.goat');
    befriend(s, goat, grown).pets.with = [noOf(s, goat)];
    const [more] = harvestHelp(s, data, [{ itemId: 'item.crop.potato', qty: 100, quality: 0 }]);
    expect(more!.items[0]!.qty).toBe(Math.round(100 * goat.help.rate.at(-1)!));
  });

  it('수달은 낚은 것 가운데 하나를 표시한 확률로 더 가져온다(같은 날·시각이면 같은 결과)', () => {
    const otter = pet('pet.otter');
    const s = befriend(fresh(), otter, grown);
    s.pets.with = [noOf(s, otter)];
    const caught = [{ itemId: 'item.fish.mackerel', qty: 2 }];
    let hits = 0;
    for (let day = 0; day < 400; day++) {
      s.clock.day = day;
      const got = roundHelp(s, data, 'job.fishing', caught, 0);
      expect(roundHelp(s, data, 'job.fishing', caught, 0)).toEqual(got);
      if (got.length > 0) {
        hits++;
        expect(got[0]!.items).toEqual([{ itemId: 'item.fish.mackerel', qty: 1, quality: 0 }]);
      }
    }
    expect(Math.abs(hits / 400 - otter.help.rate.at(-1)!)).toBeLessThan(0.08);
  });

  it('까치는 날마다 다른 지역의 오늘 값을 알려 준다', () => {
    const magpie = pet('pet.magpie');
    const s = befriend(fresh(), magpie, grown);
    s.pets.with = [noOf(s, magpie)];
    const other = data.regions.find((r) => r.id !== s.player.regionId)!.id;
    const items = petNewsItems(s, data, other);
    expect(items).toHaveLength(magpie.help.rate.at(-1)!);
    expect(new Set(items).size).toBe(items.length);
    const known = items.map((id) => knownPrice(s, data, other, id));
    expect(known.some((k) => k?.source === 'bird' && k.day === s.clock.day)).toBe(true);
  });
});

describe('싸움 재주', () => {
  /** 가만히 서서 맞는다. 재주는 쓸 수 있을 때마다 쓴다 */
  const stand = (id: string | null, enemyId: string, seed: string) => {
    const plan: DuelPlan = {
      config: data.combat,
      seed,
      enemyId,
      weaponId: 'style.sword',
      gearId: 'gear.cheap',
      kit: {
        hp: 400,
        maxHp: 400,
        attackMul: 1,
        foods: [],
        bombs: 0,
        pet: id ? duelPet(pet(id), 3) : null,
      },
    };
    const s = startDuel(plan);
    const seen = new Set<string>();
    for (let t = 0; t < 25 * 60 && s.me.hp > 0 && s.foe.hp > 0; t++) {
      stepDuel(plan, s, 1000 / 60, { ...IDLE_INPUT, pet: true });
      for (const e of s.events) seen.add(e.type);
    }
    return { me: s.me.hp, foe: s.foe.hp, seen };
  };
  it.each(data.pets.pets.map((p) => [p.name, p] as const))(
    '%s: 재주를 쓰면 여러 판을 합쳐 덜 맞고, 적은 더 다친다',
    (_, p) => {
      const sum = (id: string | null) => {
        let score = 0;
        for (const foe of data.combat.enemies)
          for (let n = 0; n < 8; n++) {
            const r = stand(id, foe.id, `s${n}`);
            if (id) expect(r.seen).toContain('trick');
            score += r.me - r.foe;
          }
        return score;
      };
      expect(sum(p.id)).toBeGreaterThan(sum(null));
    },
  );
});

describe('별식 (M8-02c)', () => {
  const { ways, grow } = data.pets;
  const exp = grow[ways.minLevel - 2]!;
  const dish = (way: string) => data.cooking.dishes.find((d) => d.way === way)!.item;
  const treat = (itemId: string, quality: number) =>
    ({ type: 'pet/treat', pet: 1, itemId, age: 0, quality }) as const;
  const ready = (itemId: string, quality: number, e = exp) => {
    const s = befriend(fresh(), puppy, e);
    s.pets.with = [noOf(s, puppy)];
    s.inventory.push({ itemId, age: 0, quality, qty: 1 });
    return s;
  };

  it('귀한 음식을 먹이면 방향이 정해지고, 음식을 하나 쓴다', () => {
    const r = act(ready(dish('way.busy'), 2), treat(dish('way.busy'), 2));
    expect(r.events).toEqual([
      { type: 'pet/treated', petId: puppy.id, itemId: dish('way.busy'), way: 'way.busy', rank: 1 },
    ]);
    expect(itemCount(r.state, dish('way.busy'))).toBe(0);
    expect(petWay(data, mine(r.state, puppy).own)).toMatchObject({
      rank: 1,
      way: { id: 'way.busy' },
    });
  });

  it('어린 동료, 흔한 음식, 같은 방향의 같은 등급은 받지 않는다', () => {
    const strong = dish('way.strong');
    expect(reason(act(ready(strong, 2, 0), treat(strong, 2)))).toBe('pet-young');
    expect(reason(act(ready(strong, 1), treat(strong, 1)))).toBe('plain-meal');
    const again = ready(strong, 2);
    mine(again, puppy).own.way = { id: 'way.strong', rank: 1 };
    expect(reason(act(again, treat(strong, 2)))).toBe('already-done');
    // 더 좋은 음식이면 한 번 더 자라고, 다른 방향으로도 바꿀 수 있다
    const better = ready(strong, 3);
    mine(better, puppy).own.way = { id: 'way.strong', rank: 1 };
    expect(mine(act(better, treat(strong, 3)).state, puppy).own.way!.rank).toBe(2);
    const other = ready(dish('way.quick'), 2);
    mine(other, puppy).own.way = { id: 'way.strong', rank: 2 };
    expect(mine(act(other, treat(dish('way.quick'), 2)).state, puppy).own.way).toEqual({
      id: 'way.quick',
      rank: 1,
    });
  });

  it('일손은 마을 도움을, 힘과 재주는 싸움 재주를 키운다', () => {
    const s = ready(dish('way.busy'), 2);
    const base = helpRate(s, data, mine(s, puppy));
    mine(s, puppy).own.way = { id: 'way.busy', rank: 1 };
    expect(helpRate(s, data, mine(s, puppy))).toBeGreaterThan(base * 1.2);
    const splash = data.pets.pets.find((p) => p.trick.kind === 'splash')!;
    addPet(s, data, splash.id);
    const by = (id: string, rank: number) => {
      mine(s, splash).own.way = { id, rank };
      return duelPet(splash, 3, petWay(data, mine(s, splash).own));
    };
    const plain = duelPet(splash, 3);
    expect(by('way.quick', 2).cooldownMs).toBeLessThan(by('way.quick', 1).cooldownMs);
    expect(by('way.quick', 1).cooldownMs).toBeLessThan(plain.cooldownMs);
    expect(by('way.strong', 1).power).toBeGreaterThan(plain.power);
    // 힘을 다 키워도 적의 공격이 사라지지는 않는다
    const top = by('way.strong', 2);
    expect(
      duelPet(splash, maxPetLevel(data), petWay(data, mine(s, splash).own)).power,
    ).toBeLessThan(0.8);
    expect(top.ribbon).toMatchObject({ rank: 2 });
  });
});
