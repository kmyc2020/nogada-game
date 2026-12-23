/** M5-05: 동료 — 만남·친해지기, 먹이와 단계, 마당, 마을 도움, 싸움 재주 */
import { describe, expect, it } from 'vitest';
import { getGameData, type PetDef } from '../data';
import { IDLE_INPUT, startDuel, stepDuel, type DuelPlan } from './duel';
import { explorePlanFor, type ExploreResult } from './jobs/explore';
import {
  duelPet,
  expLeft,
  feedLimit,
  foodValue,
  harvestHelp,
  helpRate,
  isFriend,
  maxPetLevel,
  petFoods,
  petLevel,
  petNewsItems,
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
  s.pets.friends[p.id] = { bond: p.meet.gifts, exp };
  return s;
};
const stock = (s: GameState, itemId: string, qty: number) => {
  s.inventory.push({ itemId, qty, age: 0, quality: 0 });
  return s;
};
/** 그 동물이 좋아하는 물건 하나 */
const liked = (p: PetDef) => data.items.find((i) => foodValue(data, p, i.id) > 0)!.id;

/** 동물이 나오는 갈림길까지 가서 먹이를 주고 돌아온다 */
function visitPet(s: GameState, p: PetDef, itemId = liked(p)) {
  const r = act(s, { type: 'job/start', jobId: 'job.explore', zoneId: p.meet.site });
  expect(reason(r)).toBeNull();
  const plan = explorePlanFor(r.state, data)!;
  const fork = p.meet.fork;
  const path = plan.stages.slice(0, fork + 1).map((stage, i) => {
    if (i < fork) return stage.findIndex((x) => x.kind !== 'meet');
    return stage.findIndex((x) => x.kind === 'meet' && x.petId === p.id);
  });
  expect(path[fork]).toBeGreaterThanOrEqual(0);
  const result: ExploreResult = {
    start: 0,
    path,
    // 앞의 갈림길에서는 싸움이면 이기고, 나머지는 그냥 지나간다. 마지막에는 먹이를 준다
    done: path.map((c, i) => (plan.stages[i]![c]!.kind === 'fight' || i === fork ? [0] : [])),
    used: [],
    gifts: [{ petId: p.id, itemId }],
    outcome: 'home',
  };
  return act(r.state, { type: 'job/complete', result });
}

describe('만남', () => {
  // 뒷산과 안개골 친구들은 필드에서 만난다(field.test.ts)
  const onTrail = data.pets.pets.filter((p) => !data.fieldsBySite[p.meet.site]);
  it.each(onTrail.map((p) => [p.name, p] as const))(
    '%s: 정해진 갈림길에 늘 나오고, 정한 횟수만큼 먹이를 주면 친해진다',
    (_, p) => {
      let s = fresh();
      s.player.regionId = data.trailById[p.meet.site]!.region;
      s.player.gradeId = 'grade.g5';
      s.stats['money.earned'] = 10_000_000;
      for (const id of ['trail.backhill', 'trail.grotto'])
        s.explore[id] = { trips: 9, best: 5, dry: 0, wins: 3, tired: 0 };
      stock(s, liked(p), 9);
      for (let n = 1; n <= p.meet.gifts; n++) {
        const before = itemCount(s, liked(p));
        const r = visitPet({ ...s, clock: { ...s.clock, hour: 8 } }, p);
        expect(reason(r)).toBeNull();
        const done = r.events.find((e) => e.type === 'job/completed');
        expect(done).toMatchObject({ met: [{ petId: p.id, friend: n === p.meet.gifts }] });
        s = r.state;
        expect(itemCount(s, liked(p))).toBe(before - 1);
        expect(s.pets.friends[p.id]!.bond).toBe(n);
      }
      expect(isFriend(s, p)).toBe(true);
      expect(s.pets.with).toBe(p.id);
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
    expect(petLevel(s, data, puppy)).toBe(1);
    const first = Math.ceil(data.pets.grow[0]! / value);
    const feed = (qty: number) =>
      act(s, { type: 'pet/feed', petId: puppy.id, itemId: 'supply.riceball', qty });
    const r = feed(first);
    expect(r.events).toContainEqual(expect.objectContaining({ type: 'pet/fed', level: 2 }));
    s = r.state;
    const all = feedLimit(s, data, puppy, 'supply.riceball');
    expect(reason(feed(all + 1))).toBe('not-enough-items');
    s = feed(all).state;
    expect(petLevel(s, data, puppy)).toBe(maxPetLevel(data));
    expect(expLeft(s, data, puppy.id)).toBe(0);
    expect(reason(feed(1))).toBe('pet-grown');
  });

  it('모르는 동물, 싫어하는 물건, 잘못된 수는 거절한다', () => {
    const s = stock(befriend(fresh(), puppy), 'supply.wax', 3);
    const feed = (petId: string, itemId: string, qty: number) =>
      reason(act(s, { type: 'pet/feed', petId, itemId, qty }));
    expect(feed('pet.goat', 'supply.wax', 1)).toBe('unknown-pet');
    expect(feed(puppy.id, 'supply.wax', 1)).toBe('pet-dislikes');
    expect(feed(puppy.id, 'supply.riceball', 0)).toBe('invalid-amount');
    expect(feed(puppy.id, 'supply.riceball', 1)).toBe('not-enough-items');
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
    expect(helpRate(s, data, puppy)).toBe(0);
    s = act(s, { type: 'pet/take', petId: puppy.id }).state;
    const full = puppy.help.rate[0]!;
    expect(helpRate(s, data, puppy)).toBe(full);
    s = act(s, { type: 'pet/take', petId: null }).state;
    for (const yard of data.pets.yard.slice(1)) {
      const money = s.player.money;
      const r = act(s, { type: 'pet/build' });
      expect(reason(r)).toBeNull();
      s = r.state;
      expect(money - s.player.money).toBe(yard.price);
      expect(helpRate(s, data, puppy)).toBeCloseTo(full * yard.share);
    }
    expect(reason(act(s, { type: 'pet/build' }))).toBe('yard-max');
  });

  it('친구가 없거나 돈이 모자라면 못 넓히고, 안 친한 동물은 못 데려간다', () => {
    expect(reason(act(fresh(), { type: 'pet/build' }))).toBe('unknown-pet');
    const poor = befriend(fresh(), puppy);
    poor.player.money = 10;
    expect(reason(act(poor, { type: 'pet/build' }))).toBe('not-enough-money');
    expect(reason(act(poor, { type: 'pet/take', petId: 'pet.goat' }))).toBe('unknown-pet');
  });
});

describe('마을 도움', () => {
  const grown = data.pets.grow.at(-1)!;
  it('강아지는 짐 보수를, 염소는 수확을 정한 비율만큼 보탠다', () => {
    const s = befriend(fresh(), puppy, grown);
    s.pets.with = puppy.id;
    const [help] = roundHelp(s, data, 'job.carry', [], 1_000);
    expect(help!.money).toBe(Math.floor(1_000 * puppy.help.rate.at(-1)!));
    expect(roundHelp(s, data, 'job.fishing', [], 1_000)).toEqual([]);
    const goat = pet('pet.goat');
    befriend(s, goat, grown).pets.with = goat.id;
    const [more] = harvestHelp(s, data, [{ itemId: 'item.crop.potato', qty: 100, quality: 0 }]);
    expect(more!.items[0]!.qty).toBe(Math.round(100 * goat.help.rate.at(-1)!));
  });

  it('수달은 낚은 것 가운데 하나를 표시한 확률로 더 가져온다(같은 날·시각이면 같은 결과)', () => {
    const otter = pet('pet.otter');
    const s = befriend(fresh(), otter, grown);
    s.pets.with = otter.id;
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
    s.pets.with = magpie.id;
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
    ({ type: 'pet/treat', petId: puppy.id, itemId, age: 0, quality }) as const;
  const ready = (itemId: string, quality: number, e = exp) => {
    const s = befriend(fresh(), puppy, e);
    s.pets.with = puppy.id;
    s.inventory.push({ itemId, age: 0, quality, qty: 1 });
    return s;
  };

  it('귀한 음식을 먹이면 방향이 정해지고, 음식을 하나 쓴다', () => {
    const r = act(ready(dish('way.busy'), 2), treat(dish('way.busy'), 2));
    expect(r.events).toEqual([
      { type: 'pet/treated', petId: puppy.id, itemId: dish('way.busy'), way: 'way.busy', rank: 1 },
    ]);
    expect(itemCount(r.state, dish('way.busy'))).toBe(0);
    expect(petWay(r.state, data, puppy.id)).toMatchObject({ rank: 1, way: { id: 'way.busy' } });
  });

  it('어린 동료, 흔한 음식, 같은 방향의 같은 등급은 받지 않는다', () => {
    const strong = dish('way.strong');
    expect(reason(act(ready(strong, 2, 0), treat(strong, 2)))).toBe('pet-young');
    expect(reason(act(ready(strong, 1), treat(strong, 1)))).toBe('plain-meal');
    const again = ready(strong, 2);
    again.pets.ways[puppy.id] = { id: 'way.strong', rank: 1 };
    expect(reason(act(again, treat(strong, 2)))).toBe('already-done');
    // 더 좋은 음식이면 한 번 더 자라고, 다른 방향으로도 바꿀 수 있다
    const better = ready(strong, 3);
    better.pets.ways[puppy.id] = { id: 'way.strong', rank: 1 };
    expect(act(better, treat(strong, 3)).state.pets.ways[puppy.id]!.rank).toBe(2);
    const other = ready(dish('way.quick'), 2);
    other.pets.ways[puppy.id] = { id: 'way.strong', rank: 2 };
    expect(act(other, treat(dish('way.quick'), 2)).state.pets.ways[puppy.id]).toEqual({
      id: 'way.quick',
      rank: 1,
    });
  });

  it('일손은 마을 도움을, 힘과 재주는 싸움 재주를 키운다', () => {
    const s = ready(dish('way.busy'), 2);
    const base = helpRate(s, data, puppy);
    s.pets.ways[puppy.id] = { id: 'way.busy', rank: 1 };
    expect(helpRate(s, data, puppy)).toBeGreaterThan(base * 1.2);
    const splash = data.pets.pets.find((p) => p.trick.kind === 'splash')!;
    const by = (id: string, rank: number) => {
      s.pets.ways[splash.id] = { id, rank };
      return duelPet(splash, 3, petWay(s, data, splash.id));
    };
    const plain = duelPet(splash, 3);
    expect(by('way.quick', 2).cooldownMs).toBeLessThan(by('way.quick', 1).cooldownMs);
    expect(by('way.quick', 1).cooldownMs).toBeLessThan(plain.cooldownMs);
    expect(by('way.strong', 1).power).toBeGreaterThan(plain.power);
    // 힘을 다 키워도 적의 공격이 사라지지는 않는다
    const top = by('way.strong', 2);
    expect(duelPet(splash, maxPetLevel(data), petWay(s, data, splash.id)).power).toBeLessThan(0.8);
    expect(top.ribbon).toMatchObject({ rank: 2 });
  });
});
