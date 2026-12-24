import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { ripeDay, witherDay } from './farm';
import { openField } from './field';
import { addToInventory } from './inventory';
import { addPet, petsGain } from './pets';
import { arrangePosts, orderChoices, petPower, postAt, postCrew, postOf, postPower } from './posts';
import { cheapPicks } from './postWork';
import { reduce } from './reducer';
import { shopCustomerRate } from './shop';
import { createInitialState, type GameState } from './state';
import { storageFree } from './storage';

const data = getGameData();
const fresh = (edit?: (s: GameState) => void, seed = 'posts') => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 })) as GameState;
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  s.pets.yard = 1;
  edit?.(s);
  return s;
};
const act = (s: GameState, a: Action) => {
  const r = reduce(s, a, data);
  const no = r.events.find((e) => e.type === 'action/rejected');
  return { state: r.state, no: no?.type === 'action/rejected' ? no.reason : null };
};
/** 따라다니지 않는 펫을 더한다 */
const rest = (s: GameState, kind: string) => {
  const { no } = addPet(s, data, kind);
  s.pets.with = s.pets.with.filter((x) => x !== no);
  return no;
};
const sleep = (s: GameState) => reduce(s, { type: 'day/sleep' }, data).state;
const count = (lots: readonly { itemId: string; qty: number }[], id: string) =>
  lots.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);
const post = (id: string) => postOf(data, id)!;

describe('펫을 일터에 두기(M8-08f)', () => {
  it('일터에 두면 데리고 다니지 않고, 다시 데리고 다니면 일터에서 나온다', () => {
    const s = fresh();
    const { no } = addPet(s, data, 'pet.otter');
    expect(s.pets.with).toEqual([no]);
    const put = act(s, { type: 'pet/post', pet: no, post: 'post.fishery' });
    expect(put.no).toBeNull();
    expect(put.state.pets.with).toEqual([]);
    expect(postAt(put.state, no)).toBe('post.fishery');
    const { state } = act(put.state, { type: 'pet/take', pet: no });
    expect(state.pets.posts).toEqual({});
    expect(state.pets.with).toEqual([no]);
  });

  it('자리는 마당을 넓힐수록 는다', () => {
    const seats = data.pets.yard.map((_, yard) => {
      let s = fresh((x) => {
        x.pets.yard = yard;
        for (let i = 0; i < 8; i++) rest(x, 'pet.mole');
      });
      for (const { no } of s.pets.owned)
        for (const p of ['post.fishery', 'post.field'])
          if (postAt(s, no) === null) s = act(s, { type: 'pet/post', pet: no, post: p }).state;
      return Object.values(s.pets.posts).map((crew) => crew.length);
    });
    expect(seats).toEqual([[1], [1, 1], [2, 2], [3, 3]]);
  });

  it('빈 마당에서도 하나뿐인 펫을 다른 일터로 바로 옮긴다', () => {
    const s = fresh((x) => {
      x.pets.yard = 0;
      x.pets.posts = { 'post.fishery': [rest(x, 'pet.otter')] };
    });
    const { state, no } = act(s, { type: 'pet/post', pet: 1, post: 'post.field' });
    expect(no).toBeNull();
    expect(state.pets.posts).toEqual({ 'post.field': [1] });
  });

  it('아직 못 가는 일터와 없는 일터에는 못 보낸다', () => {
    const s = fresh((x) => {
      x.player.gradeId = 'grade.g1';
      rest(x, 'pet.mole');
    });
    expect(act(s, { type: 'pet/post', pet: 1, post: 'post.vein' }).no).toBe('locked');
    expect(act(s, { type: 'pet/post', pet: 1, post: 'post.none' }).no).toBe('unknown-worksite');
    expect(act(s, { type: 'pet/post', pet: 9, post: 'post.fishery' }).no).toBe('unknown-pet');
  });

  it('등급이 높을수록 많이 하고, 분야가 안 맞으면 절반만 한다', () => {
    const s = fresh((x) => {
      for (const k of ['pet.otter', 'pet.cormorant', 'pet.seal_pup', 'pet.mole']) rest(x, k);
    });
    const power = (no: number) => {
      const own = s.pets.owned.find((p) => p.no === no)!;
      return petPower(data, { own, def: data.petById[own.kind]! }, post('post.fishery'));
    };
    expect(power(1)).toBeLessThan(power(2));
    expect(power(2)).toBeLessThan(power(3));
    expect(power(4)).toBeCloseTo(power(2) / 2);
  });

  it('보낸 펫은 일터에서도 사라지고, 일터의 펫은 마당이 비어도 경험치를 절반 얻는다', () => {
    const s = fresh((x) => {
      x.pets.yard = 0;
      x.pets.posts = { 'post.fishery': [rest(x, 'pet.otter')] };
      rest(x, 'pet.goat');
    });
    const gone = act(s, { type: 'pet/send', pets: [1], to: 'essence', heir: null }).state;
    expect(gone.pets.posts).toEqual({});
    const grown = structuredClone(s) as GameState;
    petsGain(grown, data, 40);
    expect(grown.pets.owned.map((p) => p.exp)).toEqual([20, 0]);
  });

  it('알아서 배치는 힘센 펫부터 분야가 맞는 일터에 고르게 두고, 할 일 없는 곳은 비운다', () => {
    const s = fresh((x) => {
      x.pets.yard = 2;
      for (const k of ['pet.puppy', 'pet.magpie']) addPet(x, data, k);
      for (const k of ['pet.otter', 'pet.seal_pup', 'pet.mole', 'pet.goat']) rest(x, k);
    });
    const posts = arrangePosts(s, data);
    const [otter, seal, mole, goat] = [3, 4, 5, 6];
    expect(posts['post.fishery']).toEqual(expect.arrayContaining([seal]));
    expect(posts['post.vein']).toEqual([mole]);
    expect(posts['post.field']).toEqual([goat]);
    expect(Object.values(posts).flat().sort()).toEqual([otter, seal, mole, goat]);
    // 데리고 다니는 둘은 그대로 두고, 가게·밭·정해 준 것 없는 곳에는 안 보낸다
    for (const id of ['post.shop', 'post.farm', 'post.forge', 'post.cart', 'post.kitchen'])
      expect(posts[id]).toBeUndefined();
  });
});

describe('밤에 하는 일(M8-08f)', () => {
  it('어장의 펫은 아침마다 생선을 가져오고, 어장을 축내지 않는다', () => {
    let s = fresh((x) => (x.pets.posts = { 'post.fishery': [rest(x, 'pet.seal_pup')] }));
    let got = 0;
    for (let i = 0; i < 10; i++) {
      s = sleep(s);
      got += s.lastReport!.pets!.posts[0]!.made.reduce((n, m) => n + m.qty, 0);
    }
    expect(got).toBeGreaterThan(100);
    expect(got).toBeLessThan(140);
    expect(s.resources).toEqual({});
  });

  it('솔재 광맥의 광석은 솔재 창고에 쌓인다', () => {
    const s = sleep(fresh((x) => (x.pets.posts = { 'post.vein': [rest(x, 'pet.ember_fox')] })));
    expect(s.depots['region.soljae']!.length).toBeGreaterThan(0);
  });

  it('공방의 펫은 정해 준 것을 재료만큼만 만든다', () => {
    const base = fresh((x) => {
      const rack = data.jobs.workshop.recipes.find((r) => r.facility === 'slot.rack')!;
      x.tools.owned.push(...data.tools.filter((t) => t.slot === 'slot.rack').map((t) => t.id));
      x.tools.equipped['slot.rack'] = x.tools.owned.at(-1)!;
      for (const i of rack.inputs) addToInventory(x.inventory, i.item, i.qty * 2);
      x.pets.yard = 3;
      x.pets.posts = { 'post.workshop': [1, 2, 3].map(() => rest(x, 'pet.ember_fox')) };
    });
    expect(sleep(base).lastReport!.pets!.posts[0]!.stopped).toBe('recipe');
    const recipeId = orderChoices(base, data, post('post.workshop'))[0]!;
    const recipe = data.recipeById[recipeId]!;
    const { state, no } = act(base, { type: 'pet/order', post: 'post.workshop', order: recipeId });
    expect(no).toBeNull();
    const [line] = sleep(state).lastReport!.pets!.posts;
    expect(line!.made).toEqual([{ itemId: recipe.output.item, qty: recipe.output.qty * 2 }]);
    expect(line!.stopped).toBe('input');
    expect(act(base, { type: 'pet/order', post: 'post.workshop', order: 'recipe.none' }).no).toBe(
      'unknown-item',
    );
  });

  it('부엌의 펫은 만들어 본 음식만, 값싼 재료부터 써서 만든다', () => {
    const s = fresh((x) => {
      x.stats['money.earned'] = 50_000;
      x.pets.posts = { 'post.kitchen': [rest(x, 'pet.gold_toad')] };
      addToInventory(x.inventory, 'fish.horse_mackerel', 4);
      addToInventory(x.inventory, 'fish.sea_bass', 5);
      x.kitchen.known = { 'meal.grilled_fish': 0 };
    });
    expect(act(s, { type: 'pet/order', post: 'post.kitchen', order: 'meal.sea_stew' }).no).toBe(
      'unknown-item',
    );
    const set = act(s, { type: 'pet/order', post: 'post.kitchen', order: 'meal.grilled_fish' });
    const next = sleep(set.state);
    const [line] = next.lastReport!.pets!.posts;
    expect(line!.made).toEqual([{ itemId: 'meal.grilled_fish', qty: 2 }]);
    expect(count(next.inventory, 'fish.horse_mackerel')).toBe(0);
    expect(count(next.inventory, 'fish.sea_bass')).toBe(3);
  });

  it('밭의 펫은 돌봄을 채우고, 시들 작물을 미리 거둔다', () => {
    const crop = data.farm.crops[0]!;
    const s = fresh((x) => {
      x.farm.plantings = [1, 2].map((id) => ({
        id,
        cropId: crop.id,
        sownDay: 1,
        care: [],
        find: null,
        mate: null,
        pollen: false,
        strain: 0,
        moss: false,
      })) as unknown as GameState['farm']['plantings'];
      x.pets.posts = { 'post.farm': [rest(x, 'pet.gold_toad')] };
    });
    const first = sleep(s);
    expect(first.farm.plantings[0]!.care[0]).toBeGreaterThan(0.9);
    const p = s.farm.plantings[0]!;
    const late = structuredClone(s);
    late.clock.day = witherDay(data, p);
    expect(late.clock.day).toBeGreaterThan(ripeDay(data, p));
    const done = sleep(late);
    expect(done.farm.plantings).toEqual([]);
    expect(done.lastReport!.cropsWithered).toEqual([]);
    expect(count(done.inventory, crop.item)).toBeGreaterThan(0);
  });

  it('밭에서 펫이 거둔 것은 내 손으로 거둔 기록이 아니고, 창고가 좁으면 귀한 것부터 넣는다', () => {
    const crop = data.farm.crops[0]!;
    const rare = data.items.find((i) => i.rarity === 'rare' && i.category === 'crop')!;
    const s = fresh((x) => {
      x.farm.plantings = [
        {
          id: 1,
          cropId: crop.id,
          sownDay: 1,
          care: Array.from({ length: 9 }, () => 1),
          find: rare.id,
          mate: null,
          pollen: false,
          strain: 0,
          moss: false,
        },
      ] as unknown as GameState['farm']['plantings'];
      x.pets.posts = { 'post.farm': [rest(x, 'pet.gold_toad')] };
      x.clock.day = witherDay(data, x.farm.plantings[0]!);
      addToInventory(x.inventory, 'ore.iron', storageFree(x, data) - 2);
    });
    const done = sleep(s);
    expect(count(done.inventory, rare.id)).toBe(1);
    expect(count(done.inventory, crop.item)).toBe(1);
    expect(done.stats[`harvested.${crop.item}`]).toBeUndefined();
  });

  it('부엌의 펫은 값싼 재료가 한 종류뿐이어도 다른 종류를 섞어야 하는 음식을 만든다', () => {
    const s = fresh((x) => {
      addToInventory(x.inventory, 'crop.radish', 5);
      addToInventory(x.inventory, 'fish.mackerel', 1);
      addToInventory(x.inventory, 'sea.conch', 1);
    });
    const { region } = post('post.kitchen');
    const picks = cheapPicks(s, data, region, data.cooking.dishes.at(-1)!.item);
    expect(picks?.map((p) => p.itemId).sort()).toEqual([
      'crop.radish',
      'fish.mackerel',
      'sea.conch',
    ]);
    expect(cheapPicks(s, data, region, 'meal.grilled_fish')).toBeNull();
  });

  it('힘이 약한 펫의 수레도 부피 큰 물건을 가끔은 팔고, 걸작은 싣지 않는다', () => {
    const chest = data.items.find((i) => i.volume === 3 && !i.rarity && !i.keep)!;
    let sold = 0;
    for (let i = 0; i < 30; i++) {
      const s = fresh((x) => {
        x.pets.posts = { 'post.cart': [rest(x, 'pet.puppy')] };
        addToInventory(x.inventory, chest.id, 5);
        x.pets.orders = { 'post.cart': chest.id };
      }, `cart${i}`);
      sold += 5 - count(sleep(s).inventory, chest.id);
    }
    expect(sold).toBeGreaterThan(5);
    const s = fresh((x) => {
      x.pets.posts = { 'post.cart': [rest(x, 'pet.crow')] };
      addToInventory(x.inventory, 'craft.dried_mackerel', 3, 0, 5);
      x.pets.orders = { 'post.cart': 'craft.dried_mackerel' };
    });
    expect(count(sleep(s).inventory, 'craft.dried_mackerel')).toBe(3);
  });

  it('가게 앞의 펫은 손님을 더 부른다', () => {
    const spot = data.shop.spots[0]!;
    const s = fresh();
    const more = fresh((x) => (x.pets.posts = { 'post.shop': [rest(x, 'pet.crow')] }));
    expect(shopCustomerRate(more, data, spot)).toBeCloseTo(
      shopCustomerRate(s, data, spot) * (1 + postPower(more, data, post('post.shop')) * 0.4),
    );
  });

  it('수레는 정해 준 물건을 다른 마을에 팔고, 귀한 것은 고를 수 없다', () => {
    const s = fresh((x) => {
      x.pets.posts = { 'post.cart': [rest(x, 'pet.crow')] };
      addToInventory(x.inventory, 'fish.mackerel', 50);
      addToInventory(x.inventory, 'supply.riceball', 5);
      const rare = data.items.find((i) => i.rarity && !i.keep)!;
      addToInventory(x.inventory, rare.id, 2);
    });
    expect(orderChoices(s, data, post('post.cart'))).toEqual(['fish.mackerel']);
    const set = act(s, { type: 'pet/order', post: 'post.cart', order: 'fish.mackerel' }).state;
    const next = sleep(set);
    const [line] = next.lastReport!.pets!.posts;
    expect(line!.money).toBeGreaterThan(0);
    expect(count(next.inventory, 'fish.mackerel')).toBe(38);
    expect(next.stats['income.pets']).toBe(line!.money);
  });

  it('순찰하던 펫이 알려 준 필드에는 그날 특이한 적이 꼭 있다', () => {
    const bamboo = data.fieldById['field.bamboo']!;
    const odd = data.trailById[bamboo.site]!.rooms.flatMap((r) =>
      r.kind === 'fight' && r.odd ? [r.id] : [],
    );
    let told = 0;
    for (let i = 0; i < 12; i++) {
      const s = fresh((x) => {
        x.pets.yard = 3;
        x.fields.days = {
          'field.bamboo': { day: 1, foes: [], nodes: [], rested: false, fed: false },
        };
        x.pets.posts = { 'post.patrol': [1, 2, 3].map(() => rest(x, 'pet.crow')) };
      }, `patrol${i}`);
      const next = structuredClone(sleep(s)) as GameState;
      const { field } = next.lastReport!.pets!.posts[0]!;
      if (!field) continue;
      told += 1;
      expect(next.pets.tip).toEqual({ day: next.clock.day, field });
      openField(next, structuredClone(next), data, bamboo);
      expect(next.fields.days['field.bamboo']!.foes.some((f) => odd.includes(f.room))).toBe(true);
    }
    expect(told).toBeGreaterThan(6);
  });

  it('창고가 가득 차면 멈추고, 둔 펫이 없으면 아무 일도 없다', () => {
    expect(sleep(fresh()).lastReport!.pets).toBeNull();
    const s = fresh((x) => {
      x.pets.posts = { 'post.fishery': [rest(x, 'pet.seal_pup')] };
      addToInventory(x.inventory, 'ore.iron', 5000);
    });
    expect(sleep(s).lastReport!.pets!.posts[0]).toMatchObject({ made: [], stopped: 'storage' });
    expect(postCrew(s, data, 'post.fishery')).toHaveLength(1);
  });
});
