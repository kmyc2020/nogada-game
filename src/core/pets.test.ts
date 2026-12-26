/** M5-05: 동료 — 만남·친해지기, 먹이와 단계, 마당, 마을 도움, 싸움 재주 */
import { describe, expect, it } from 'vitest';
import { getGameData, type PetDef } from '../data';
import { combatOf } from '../data/foes';
import { IDLE_INPUT, startDuel, stepDuel, type DuelPlan } from './duel';
import { standIn } from './field.testkit';
import {
  addPet,
  companion,
  companions,
  duelPet,
  expLeft,
  feedLimit,
  foodValue,
  foodXp,
  harvestHelp,
  helpRate,
  giftsOf,
  hasPet,
  petCap,
  petSlots,
  petFoods,
  petLevel,
  petNewsItems,
  petsOf,
  petsToMeet,
  petChance,
  petsGain,
  growPet,
  rollPets,
  type OwnedPet,
  petWay,
  pickTreats,
  roundHelp,
} from './pets';
import { xpForLevel } from './growth';
import { reduce } from './reducer';
import { knownPrice } from './region';
import { itemCount } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const pet = (id: string) => data.petById[id]!;
const puppy = pet('pet.puppy');
/** 만나서 사귀는 여섯 */
const tame = data.pets.pets.filter((p) => p.meet);
const MAX = xpForLevel(data, data.pets.grades.common.cap);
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
/** 그 레벨까지 자란 한 마리의 싸움 모습 */
const raised = (id: string, level: number, way: OwnedPet['way'] = null) => {
  const s = befriend(fresh(), pet(id), xpForLevel(data, level));
  s.pets.owned[0]!.way = way;
  return duelPet(data, petsOf(s, data)[0]!);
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
  const field = data.fieldsBySite[p.meet!.site]!.find((f) => f.meets.forks.includes(p.meet!.fork))!;
  return act(standIn(s, data, field), { type: 'field/meet', itemId });
}

describe('만남', () => {
  it.each(tame.map((p) => [p.name, p] as const))(
    '%s: 정해진 필드에 늘 나오고, 정한 횟수만큼 먹이를 주면 친해진다',
    (_, p) => {
      let s = fresh();
      s.player.regionId = data.trailById[p.meet!.site]!.region;
      s.player.gradeId = 'grade.g5';
      s.stats['money.earned'] = 10_000_000;
      for (const id of ['trail.backhill', 'trail.grotto'])
        s.explore[id] = { trips: 9, best: 5, dry: 0, wins: 3, tired: 0 };
      // 한 필드에서 둘을 만날 수 있으면 먼저 온 친구가 있어야 다음이 나온다
      for (const o of tame)
        if (o.meet!.site === p.meet!.site && o.meet!.fork < p.meet!.fork) addPet(s, data, o.id);
      s.pets.with = [];
      stock(s, liked(p), 9);
      for (let n = 1; n <= p.meet!.gifts; n++) {
        const before = itemCount(s, liked(p));
        const r = visitPet({ ...s, clock: { ...s.clock, day: n } }, p);
        expect(reason(r)).toBeNull();
        const done = r.events.find((e) => e.type === 'field/met');
        expect(done).toMatchObject({ petId: p.id, friend: n === p.meet!.gifts });
        s = r.state;
        expect(itemCount(s, liked(p))).toBe(before - 1);
        expect(giftsOf(s, p.id)).toBe(n);
      }
      expect(hasPet(s, p.id)).toBe(true);
      expect(s.pets.with).toEqual([noOf(s, p)]);
      expect(petsToMeet(s, data, p.meet!.site, [p.meet!.fork])).toEqual([]);
    },
  );

  it('창고에 없는 먹이나 안 좋아하는 물건을 줬다는 결과는 받지 않는다', () => {
    const cat = pet('pet.cat');
    const isle = () => {
      const s = fresh();
      s.player.regionId = data.trailById[cat.meet!.site]!.region;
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
    expect(petLevel(data, mine(s, puppy))).toBe(1);
    const first = Math.ceil(xpForLevel(data, 2) / foodXp(data, value));
    const feed = (qty: number) =>
      act(s, { type: 'pet/feed', pet: noOf(s, puppy), itemId: 'supply.riceball', qty });
    const r = feed(first);
    expect(r.events).toContainEqual(expect.objectContaining({ type: 'pet/fed', level: 2 }));
    s = r.state;
    const all = feedLimit(s, data, mine(s, puppy), 'supply.riceball');
    expect(reason(feed(all + 1))).toBe('not-enough-items');
    s = feed(all).state;
    expect(petLevel(data, mine(s, puppy))).toBe(petCap(data, mine(s, puppy)));
    expect(expLeft(data, mine(s, puppy))).toBe(0);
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
  it('함께하는 펫만 돕고, 마당을 넓혀도 쉬는 펫은 돕지 않는다(M8-10e)', () => {
    let s = befriend(fresh(), puppy);
    const paid = () => roundHelp(s, data, 'job.carry', 'zone', [], 1_000)[0]?.money ?? 0;
    expect(paid()).toBe(0);
    s = act(s, { type: 'pet/take', pet: noOf(s, puppy) }).state;
    expect(paid()).toBe(Math.floor(1_000 * puppy.help.rate[0]!));
    s = act(s, { type: 'pet/take', pet: null }).state;
    s = { ...s, player: { ...s.player, money: 1_000_000 } };
    for (const yard of data.pets.yard.slice(1)) {
      const money = s.player.money;
      const r = act(s, { type: 'pet/build' });
      expect(reason(r)).toBeNull();
      s = r.state;
      expect(money - s.player.money).toBe(yard.price);
      expect(paid()).toBe(0);
    }
    expect(reason(act(s, { type: 'pet/build' }))).toBe('yard-max');
  });

  it('처음부터 셋까지 함께하고, 새로 부르면 맨 앞에 서며 넷째는 마당으로 간다(M8-08e, M9-73)', () => {
    const [a, b, c, d] = ['pet.puppy', 'pet.goat', 'pet.magpie', 'pet.otter'].map(pet);
    let s = befriend(befriend(befriend(befriend(fresh(), a!), b!), c!), d!);
    const [na, nb, nc, nd] = [a!, b!, c!, d!].map((p) => noOf(s, p));
    const take = (no: number) => (s = act(s, { type: 'pet/take', pet: no }).state).pets.with;
    expect(take(na!)).toEqual([na]);
    expect(take(nb!)).toEqual([nb, na]);
    // 싸움에는 맨 앞이 나선다
    expect(companion(s, data)!.def.id).toBe(b!.id);
    expect(take(na!)).toEqual([na, nb]);
    expect(take(nc!)).toEqual([nc, na, nb]);
    expect(take(nd!)).toEqual([nd, nc, na]);
    s = act(s, { type: 'pet/leave', pet: nc! }).state;
    expect(s.pets.with).toEqual([nd, na]);
    expect(reason(act(s, { type: 'pet/leave', pet: nc! }))).toBe('unknown-pet');
  });

  it('새로 얻은 펫은 빈자리가 있을 때만 바로 따라온다', () => {
    const s = fresh();
    for (const id of ['pet.puppy', 'pet.goat', 'pet.magpie', 'pet.otter']) addPet(s, data, id);
    expect(s.pets.with).toEqual([1, 2, 3]);
  });

  it('친구가 없거나 돈이 모자라면 못 넓히고, 안 친한 동물은 못 데려간다', () => {
    expect(reason(act(fresh(), { type: 'pet/build' }))).toBe('unknown-pet');
    const poor = befriend(fresh(), puppy);
    poor.player.money = 10;
    expect(reason(act(poor, { type: 'pet/build' }))).toBe('not-enough-money');
    expect(reason(act(poor, { type: 'pet/take', pet: 99 }))).toBe('unknown-pet');
  });
});

describe('함께하는 자리(M8-10e)', () => {
  const level = (s: GameState, n: number) => {
    s.self.xp = xpForLevel(data, n);
    return s;
  };
  const crowd = (n: number) => {
    const s = level(fresh(), n);
    for (const p of data.pets.pets) befriend(s, p);
    return s;
  };

  it('레벨이 오르면 셋에서 열까지 늘고, 넘치면 못 들어간다', () => {
    const s = fresh();
    expect(petSlots(s, data)).toBe(3);
    data.pets.slots.forEach((n, i) => {
      const open = petSlots(level(s, n), data);
      expect(open).toBeGreaterThan(i);
      if (n > 1) expect(petSlots(level(s, n - 1), data)).toBe(i);
    });
    expect(petSlots(level(s, 999), data)).toBe(10);
    let c = crowd(12);
    for (const no of [1, 2, 3]) c = act(c, { type: 'pet/join', pet: no }).state;
    expect(c.pets.with).toEqual([1, 2, 3]);
    expect(reason(act(c, { type: 'pet/join', pet: 4 }))).toBe('pets-full');
    expect(reason(act(c, { type: 'pet/join', pet: 3 }))).toBe('already-done');
    // 맨 앞에 세우면 맨 뒤가 쉰다
    expect(act(c, { type: 'pet/take', pet: 4 }).state.pets.with).toEqual([4, 1, 2]);
    // 곁에서 걷는 것은 앞의 둘이다
    expect(companions(c, data).map((p) => p.own.no)).toEqual([1, 2]);
  });

  it('알아서 고르면 앞의 둘은 두고 등급 높은 차례로, 같은 종류와 일터의 펫은 빼고 채운다', () => {
    let s = crowd(30);
    const [cat, hen] = [s.pets.owned[0]!, s.pets.owned[1]!];
    const best = petsOf(s, data).filter((p) => p.def.rarity === 'mythic');
    befriend(s, best[1]!.def);
    s.pets.with = [cat.no, hen.no];
    s.pets.posts = { 'post.fishery': [best[0]!.own.no] };
    s = act(s, { type: 'pet/team' }).state;
    expect(s.pets.with).toHaveLength(5);
    expect(s.pets.with.slice(0, 2)).toEqual([cat.no, hen.no]);
    expect(s.pets.with.slice(2)).toEqual(best.slice(1, 4).map((p) => p.own.no));
    expect(s.pets.posts).toEqual({ 'post.fishery': [best[0]!.own.no] });
  });

  it('물약과 음식은 며칠 자리를 늘리고, 다 되면 뒤의 펫부터 마당으로 간다', () => {
    const { tonic, meal } = data.pets.extra;
    let s = stock(crowd(1), tonic.item, 1);
    const more = (itemId: string, quality: number) => ({
      ...s,
      inventory: [{ itemId, age: 0, quality, qty: 1 }],
    });
    expect(reason(act(crowd(1), { type: 'pet/tonic' }))).toBe('not-enough-items');
    s = act(s, { type: 'pet/tonic' }).state;
    expect(petSlots(s, data)).toBe(3 + tonic.add);
    expect(reason(act(more(tonic.item, 0), { type: 'pet/tonic' }))).toBe('already-done');
    s = act(more('meal.fish_porridge', meal.minTier), {
      type: 'meal/eat',
      itemId: 'meal.fish_porridge',
      age: 0,
      quality: meal.minTier,
    }).state;
    expect(petSlots(s, data)).toBe(3 + tonic.add + meal.add[0]!);
    s = act(s, { type: 'pet/team' }).state;
    expect(s.pets.with).toHaveLength(6);
    const first = s.pets.with.slice(0, 3);
    for (let d = 1; d < tonic.days; d++) s = act(s, { type: 'day/sleep' }).state;
    expect(s.pets.with).toHaveLength(6);
    s = act(s, { type: 'day/sleep' }).state;
    expect(s.pets.with).toEqual(first);
    expect(s.pets.extra).toEqual({});
  });
});

describe('마리마다(M8-08e)', () => {
  it('같은 종류가 둘이어도 따로 자라고, 일은 가장 잘 돕는 하나만 돕는다', () => {
    const s = befriend(befriend(fresh(), puppy, MAX), puppy);
    const [old, young] = petsOf(s, data);
    expect(old!.own.no).not.toBe(young!.own.no);
    expect(petLevel(data, young!)).toBe(1);
    s.pets.with = petsOf(s, data).map((p) => p.own.no);
    const helps = roundHelp(s, data, 'job.carry', 'zone', [], 1_000);
    expect(helps).toHaveLength(1);
    expect(helps[0]!.money).toBe(Math.floor(1_000 * puppy.help.rate.at(-1)!));
    stock(s, 'supply.riceball', 1);
    const fed = act(s, { type: 'pet/feed', pet: young!.own.no, itemId: 'supply.riceball', qty: 1 });
    const [a, b] = petsOf(fed.state, data);
    expect(a!.own.exp).toBe(old!.own.exp);
    expect(b!.own.exp).toBeGreaterThan(0);
  });
});

describe('등급과 레벨(M8-08e)', () => {
  const rare = data.pets.pets.filter((p) => p.rarity === 'rare');
  it('갓 얻은 레어가 끝까지 키운 일반보다 일도 싸움도 세다', () => {
    const { common } = data.pets.grades;
    const best = Math.max(
      ...tame.filter((p) => ['pay', 'harvest'].includes(p.help.kind)).map((p) => p.help.rate[4]!),
    );
    for (const p of rare) {
      expect(p.help.rate[0]!).toBeGreaterThan(best);
      const same = tame.filter((t) => t.trick.kind === p.trick.kind);
      for (const t of same) {
        const [young, old] = [raised(p.id, 1), raised(t.id, common.cap)];
        expect(young.power).toBeGreaterThanOrEqual(old.power);
        expect(young.cooldownMs).toBeLessThanOrEqual(old.cooldownMs);
        expect(young.ms).toBeGreaterThanOrEqual(old.ms);
      }
    }
  });

  it('갓 얻은 에픽이 끝까지 키운 레어보다 일도 싸움도 세다', () => {
    const { cap } = data.pets.grades.rare;
    for (const p of data.pets.pets.filter((x) => x.rarity === 'epic')) {
      expect(p.help.rate[0]!).toBeGreaterThan(Math.max(...rare.map((r) => r.help.rate.at(-1)!)));
      for (const r of rare.filter((x) => x.trick.kind === p.trick.kind)) {
        const [young, old] = [raised(p.id, 1), raised(r.id, cap)];
        expect(young.power).toBeGreaterThanOrEqual(old.power);
        expect(young.cooldownMs).toBeLessThanOrEqual(old.cooldownMs);
        expect(young.ms).toBeGreaterThanOrEqual(old.ms);
      }
    }
  });

  it('에픽 펫은 대상인(G3)부터 우두머리가 주고, 우두머리마다 하나씩 맡는다', () => {
    const epic = data.pets.pets.filter((x) => x.rarity === 'epic');
    const bosses = data.jobs.explore.sites.map((x) => x.boss.foe);
    for (const foe of bosses)
      expect(epic.filter((p) => p.from!.foes.includes(foe))).toHaveLength(1);
    const s = fresh();
    expect(petChance(s, data, 'foe.boar')).toMatchObject({
      def: { id: 'pet.ember_fox' },
      chance: 0,
    });
    s.player.gradeId = 'grade.g3';
    expect(petChance(s, data, 'foe.boar')!.chance).toBe(data.pets.grades.epic.drop!.chance);
  });

  it('상한에서 멈추고, 레벨 사이의 값은 고르게 이어진다', () => {
    const s = befriend(fresh(), puppy, xpForLevel(data, 4));
    s.pets.with = [noOf(s, puppy)];
    const [, two, , four] = puppy.help.rate;
    expect(helpRate(data, mine(s, puppy))).toBeCloseTo((two! + puppy.help.rate[2]!) / 2);
    expect(growPet(s, data, noOf(s, puppy), 1e9)).toBe(10);
    expect(mine(s, puppy).own.exp).toBe(MAX);
    expect(four).toBeLessThan(helpRate(data, mine(s, puppy)));
  });

  it('내가 얻은 경험치를 따라오는 펫은 그대로, 마당에서 쉬는 펫은 집이 있으면 절반 얻는다', () => {
    const goat = pet('pet.goat');
    const s = befriend(befriend(fresh(), puppy), goat);
    s.pets.with = [noOf(s, puppy)];
    expect(petsGain(s, data, 100)).toEqual([{ petId: puppy.id, level: 2 }]);
    expect([mine(s, puppy).own.exp, mine(s, goat).own.exp]).toEqual([100, 0]);
    s.pets.yard = 1;
    petsGain(s, data, 100);
    expect([mine(s, puppy).own.exp, mine(s, goat).own.exp]).toEqual([200, 50]);
  });

  it('정예를 이기면 정한 확률로 따라오고, 못 얻을 때마다 오르며, 얻으면 처음으로 돌아간다', () => {
    const { drop } = data.pets.grades.rare;
    const mole = pet('pet.mole');
    const [first, second] = mole.from!.foes;
    let got = 0;
    let tries = 0;
    for (let n = 0; n < 300; n++) {
      const s = fresh(`roll${n}`);
      for (let day = 1; day <= 20 && !hasPet(s, mole.id); day++) {
        s.clock.day = day;
        const misses = s.pets.misses[mole.id] ?? 0;
        expect(petChance(s, data, second!)!.chance).toBeCloseTo(
          Math.min(1, drop!.chance + drop!.miss * misses),
        );
        // 같은 펫을 주는 정예끼리는 못 얻은 횟수를 함께 센다
        rollPets(s, data, day % 2 ? first! : second!);
        tries++;
      }
      expect(hasPet(s, mole.id)).toBe(true);
      expect(s.pets.misses[mole.id]).toBeUndefined();
      got++;
    }
    // 보통 세 번
    expect(tries / got).toBeGreaterThan(2.5);
    expect(tries / got).toBeLessThan(3.6);
  });

  it('첫 등급에서는 나오지 않고, 못 얻은 횟수도 세지 않는다. 속성은 마리마다 다르다', () => {
    const [foe] = pet('pet.bee').from!.foes;
    const young = fresh();
    young.player.gradeId = 'grade.g1';
    expect(petChance(young, data, foe!)!.chance).toBe(0);
    for (let day = 1; day < 30; day++) {
      young.clock.day = day;
      expect(rollPets(young, data, foe!)).toEqual([]);
    }
    expect(young.pets.misses).toEqual({});
    const s = fresh();
    for (let day = 1; day < 200; day++) {
      s.clock.day = day;
      rollPets(s, data, foe!);
    }
    expect(new Set(s.pets.owned.map((p) => p.attr)).size).toBe(4);
  });

  it('레어의 일손: 맡은 일의 보통 물건과 보수만 절반 늘고, 귀한 것과 다른 작업대는 그대로다', () => {
    const s = befriend(fresh(), pet('pet.mole'));
    s.pets.with = [1];
    const caught = [
      { itemId: 'ore.iron', qty: 10 },
      { itemId: 'gem.moss_jade', qty: 2 },
    ];
    const help = roundHelp(s, data, 'job.mining', 'x', caught, 0);
    expect(help[0]!.items).toEqual([{ itemId: 'ore.iron', qty: 5, quality: 0 }]);
    const at = (facility: string) =>
      data.jobs.workshop.recipes.find((r) => r.facility === facility)!;
    const craft = (facility: string) =>
      roundHelp(
        s,
        data,
        'job.workshop',
        at(facility).id,
        [{ itemId: at(facility).output.item, qty: 4 }],
        0,
        3,
      );
    expect(craft('slot.forge')[0]!.items[0]).toMatchObject({ qty: 2, quality: 3 });
    expect(craft('slot.rack')).toEqual([]);
    const pony = befriend(fresh(), pet('pet.pony'));
    pony.pets.with = [1];
    expect(roundHelp(pony, data, 'job.carry', 'x', [], 101)).toEqual([
      { petId: 'pet.pony', items: [], money: 50 },
    ]);
    const bee = befriend(fresh(), pet('pet.bee'));
    bee.pets.with = [1];
    expect(
      harvestHelp(bee, data, [{ itemId: 'crop.potato', qty: 10, quality: 1 }])[0]!.items,
    ).toEqual([{ itemId: 'crop.potato', qty: 5, quality: 1 }]);
  });
});

describe('마을 도움', () => {
  const grown = MAX;
  it('강아지는 짐 보수를, 염소는 수확을 정한 비율만큼 보탠다', () => {
    const s = befriend(fresh(), puppy, grown);
    s.pets.with = [noOf(s, puppy)];
    const [help] = roundHelp(s, data, 'job.carry', 'zone', [], 1_000);
    expect(help!.money).toBe(Math.floor(1_000 * puppy.help.rate.at(-1)!));
    expect(roundHelp(s, data, 'job.fishing', 'zone', [], 1_000)).toEqual([]);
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
      const got = roundHelp(s, data, 'job.fishing', 'zone', caught, 0);
      expect(roundHelp(s, data, 'job.fishing', 'zone', caught, 0)).toEqual(got);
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
      config: combatOf(data.combat),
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
        pet: id ? raised(id, 5) : null,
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
        for (const foe of combatOf(data.combat).enemies)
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
  const { ways } = data.pets;
  const exp = xpForLevel(data, ways.minLevel);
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
    const base = helpRate(data, mine(s, puppy));
    mine(s, puppy).own.way = { id: 'way.busy', rank: 1 };
    expect(helpRate(data, mine(s, puppy))).toBeGreaterThan(base * 1.2);
    const splash = data.pets.pets.find((p) => p.trick.kind === 'splash')!;
    const by = (id: string, rank: number) => raised(splash.id, 5, { id, rank });
    const plain = raised(splash.id, 5);
    expect(by('way.quick', 2).cooldownMs).toBeLessThan(by('way.quick', 1).cooldownMs);
    expect(by('way.quick', 1).cooldownMs).toBeLessThan(plain.cooldownMs);
    expect(by('way.strong', 1).power).toBeGreaterThan(plain.power);
    // 힘을 다 키워도 적의 공격이 사라지지는 않는다
    const top = by('way.strong', 2);
    for (const p of data.pets.pets.filter((x) => x.trick.kind === 'splash'))
      expect(raised(p.id, 99, { id: 'way.strong', rank: 2 }).power).toBeLessThan(0.8);
    expect(top.ribbon).toMatchObject({ rank: 2 });
  });
});
