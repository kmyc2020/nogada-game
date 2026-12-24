/** M8-06c: 전설 펫의 알과 재주 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { eggsOf, mealAttr } from './eggs';
import { canGrow, freePlots } from './farm';
import { crossMinOf } from './road';
import { makeFarmcarePlan } from './jobs/farmcare';
import { biteFor, herded, makeFishingPlan } from './jobs/fishing';
import { makeMiningPlan, replayMining } from './jobs/mining';
import { makeWorkshopPlan } from './jobs/workshop';
import { natureOf, prepsFor, huntDoors, traceNeed } from './hunts';
import { addPet, petAttrs, petChance, petOf, roundHelp } from './pets';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { facilityBatch } from './workshop';

const data = getGameData();
const { grades, pets, promote } = data.pets;
const legends = pets.filter((p) => p.rarity === 'legend');
const fresh = (seed = 'egg'): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g5';
  return s;
};
const withPet = (id?: string): GameState => {
  const s = fresh();
  if (id) addPet(s, data, id);
  return s;
};
const add = (s: GameState, itemId: string, qty = 1, quality = 0) =>
  s.inventory.push({ itemId, qty, age: 0, quality });

describe('최종 보스가 남기는 알', () => {
  const PIG = 'pet.charcoal_pig';
  const { field, door } = huntDoors(data).find((x) => x.door.id === 'door.charcoal')!;
  const beat = (misses: number, seed: string) => {
    let s = fresh(seed);
    s.tools.owned.push('tool.weapon.sword4');
    s.tools.equipped['slot.weapon'] = 'tool.weapon.sword4';
    s.fields.traces[door.id] = { found: traceNeed(data, door), missed: 0 };
    s.pets.misses[PIG] = misses;
    s = reduce(s, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 }, data).state;
    s = reduce(s, { type: 'field/go', to: field.id }, data).state;
    const result = { outcome: 'won', hp: 1, ate: 0, bombs: 0 } as const;
    return reduce(s, { type: 'field/door', door: door.id, result }, data);
  };

  it('25%에서 시작해 못 얻을 때마다 15%씩 오르고, 물빛 용은 남기지 않는다', () => {
    const s = fresh();
    expect(petChance(s, data, 'foe.charcoal')!.chance).toBeCloseTo(0.25);
    s.pets.misses[PIG] = 2;
    expect(petChance(s, data, 'foe.charcoal')!.chance).toBeCloseTo(0.55);
    expect(petChance(s, data, 'foe.water_dragon')).toBeNull();
    s.player.gradeId = 'grade.g4';
    expect(petChance(s, data, 'foe.charcoal')!.chance).toBe(0);
  });

  it('얻으면 전리품과 함께 집에 오고, 못 얻으면 다음 확률이 오른다', () => {
    const { state: won, events } = beat(5, 'sure');
    const state = structuredClone(won);
    expect(events).toContainEqual({
      type: 'pet/egg',
      petId: PIG,
      itemId: 'loot.egg_charcoal_pig',
    });
    expect(state.pets.owned).toEqual([]);
    expect(state.pets.misses[PIG]).toBeUndefined();
    add(state, data.fields.params.scroll);
    state.fields.out!.belt = [];
    const home = reduce(state, { type: 'field/scroll' }, data).state;
    expect(eggsOf(home, data).map((e) => e.def.id)).toEqual([PIG]);
    const seeds = Array.from({ length: 40 }, (_, i) => beat(0, `egg-${i}`));
    const got = seeds.filter((r) => r.events.some((e) => e.type === 'pet/egg'));
    expect(got.length).toBeGreaterThan(2);
    expect(got.length).toBeLessThan(20);
    const none = seeds.find((r) => !got.includes(r))!;
    expect(none.state.pets.misses[PIG]).toBe(1);
  });
});

describe('부뚜막에서 품기', () => {
  const give = (s: GameState, itemId: string, egg = 'loot.egg_white_cub') =>
    reduce(s, { type: 'pet/hatch', egg, itemId, age: 0, quality: 1 }, data);

  it('음식 세 그릇이면 깨어나고, 마지막 그릇이 속성을 정한다', () => {
    let s = fresh();
    add(s, 'loot.egg_white_cub', 2);
    add(s, 'meal.sea_stew', 2, 1);
    add(s, 'meal.herb_soup', 2, 1);
    expect(give(s, 'meal.sea_stew').events).toEqual([
      { type: 'pet/warmed', petId: 'pet.white_cub', bowls: 1 },
    ]);
    s = give(give(s, 'meal.sea_stew').state, 'meal.sea_stew').state;
    expect(s.inventory.some((l) => l.itemId === 'meal.sea_stew')).toBe(false);
    expect(eggsOf(s, data)[0]!.bowls).toBe(promote.bowls - 1);
    const born = give(s, 'meal.herb_soup');
    expect(born.events[0]).toMatchObject({ type: 'pet/joined', attr: 'wind', follows: true });
    const [own] = born.state.pets.owned;
    expect(own).toMatchObject({ kind: 'pet.white_cub', attr: 'wind', locked: true, exp: 0 });
    // 둘째 알은 처음부터 품는다
    expect(eggsOf(born.state, data)).toMatchObject([{ itemId: 'loot.egg_white_cub', bowls: 0 }]);
  });

  it('알이 없거나 음식이 아니면 받지 않는다', () => {
    const s = fresh();
    add(s, 'meal.sea_stew', 1, 1);
    expect(give(s, 'meal.sea_stew').events[0]).toMatchObject({ reason: 'unknown-pet' });
    add(s, 'loot.egg_white_cub');
    add(s, 'fish.mackerel', 1, 1);
    expect(give(s, 'fish.mackerel').events[0]).toMatchObject({ reason: 'not-enough-items' });
  });

  it('음식마다의 빛은 큰 사냥의 준비와 같은 짝이다', () => {
    expect(
      ['meal.sea_stew', 'meal.herb_soup', 'meal.herb_bibim', 'meal.ginseng_porridge'].map((id) =>
        mealAttr(data, id),
      ),
    ).toEqual(['water', 'wind', 'earth', 'light']);
  });
});

describe('전설 펫의 힘', () => {
  it('속성을 둘 지녀 두 성질의 준비가 된다', () => {
    const s = fresh();
    const { no } = addPet(s, data, 'pet.white_cub', { attr: 'light' });
    expect(petAttrs(data, petOf(s, data, no)!)).toEqual(['light', 'wind']);
    const ok = huntDoors(data)
      .flatMap((x) => natureOf(data, x.door) ?? [])
      .filter((n) => prepsFor(s, data, n).some((p) => p.kind === 'pet' && p.ok));
    expect([...new Set(ok.map((n) => n.id))].sort()).toEqual(['mist', 'shadow']);
  });

  it('늘어난 몫은 명품으로 와서 수는 적고 값은 세 배다', () => {
    const s = withPet('pet.little_imugi');
    const zone = data.jobs.fishing.zones[0]!.id;
    const items = [{ itemId: 'fish.mackerel', qty: 1000 }];
    const [help] = roundHelp(s, data, 'job.fishing', zone, items, 0);
    const [got] = help!.items;
    expect(got!.quality).toBe(grades.legend.fine);
    expect(got!.qty).toBeLessThan(1200);
    expect(got!.qty * data.market.quality[got!.quality]!.mul).toBeCloseTo(2000, -1);
    // 이미 더 좋은 것을 깎지 않는다
    const [best] = roundHelp(s, data, 'job.fishing', zone, items, 0, 4)[0]!.items;
    expect(best).toMatchObject({ quality: 4, qty: 2000 });
  });

  it('꼬마 거미가 거둔 명품은 거둔 소식에도 따로 나온다', () => {
    let s = withPet('pet.tiny_spider');
    s.player.money = 100_000;
    s.stats['money.earned'] = 1500;
    const plots = freePlots(s, data);
    const crop = data.farm.crops.find((c) => canGrow(s, data, c))!;
    s = structuredClone(reduce(s, { type: 'farm/sow', cropId: crop.id, plots }, data).state);
    s.clock.day += crop.growthDays;
    s.clock.hour = data.game.calendar.dayStartHour;
    const { state, events } = reduce(s, { type: 'farm/harvest' }, data);
    const e = events.find((x) => x.type === 'farm/harvested');
    const fine = (l: { itemId: string; quality: number }) =>
      l.itemId === crop.item && l.quality === grades.legend.fine;
    const kept = state.inventory.find(fine)!.qty;
    expect(kept).toBeGreaterThan(0);
    expect(e?.type === 'farm/harvested' && e.items.find(fine)?.qty).toBe(kept);
  });

  it('숯돼지는 단단한 돌 셋을 한꺼번에 녹이고, 나머지는 한 번에 깬다', () => {
    const layer = data.jobs.mining.layers.at(-1)!.id;
    const plan = makeMiningPlan(withPet('pet.charcoal_pig'), data, layer, 1, 8);
    const hard = plan.cells.flatMap((c, i) => (c.hard ? [i] : []));
    expect(hard.length).toBeGreaterThan(3);
    const r = replayMining(plan, [hard[0]!]);
    if (!r.ok) throw new Error(r.problem);
    expect(r.replay).toMatchObject({ melted: 3, strokesUsed: 0 });
    expect(r.replay.helped[0]).toBe(hard[0]);
    expect(r.replay.dug.filter(Boolean)).toHaveLength(plan.revealed.length + 3);
    const next = hard.find((i) => !r.replay.dug[i])!;
    const more = replayMining(plan, [hard[0]!, next]);
    expect(more.ok && more.replay).toMatchObject({ melted: 3, strokesUsed: 1 });
    expect(more.ok && more.replay.dug[next]).toBe(true);
  });

  it('숯돼지가 있으면 화덕의 쇠가 저절로 식지 않는다', () => {
    const recipe = data.jobs.workshop.recipes.find((r) => r.facility === 'slot.forge')!;
    const drifts = (id?: string) => makeWorkshopPlan(withPet(id), data, recipe, 1, 8).drifts;
    expect(Math.max(...drifts())).toBeLessThan(0);
    expect(Math.min(...drifts('pet.charcoal_pig'))).toBeGreaterThanOrEqual(0);
    expect(drifts('pet.tiny_spider')).toEqual(drifts());
  });

  it('꼬마 거미는 벌레를 모두 막고, 건조대가 있으면 한 묶음 더 넌다', () => {
    const field = data.jobs.farmcare.fields[0]!.id;
    for (const day of [1, 2, 3, 4])
      expect(
        makeFarmcarePlan(withPet('pet.tiny_spider'), data, field, day, 8).start.bugs,
      ).toHaveLength(0);
    const batch = (id: string | undefined, rack: boolean) => {
      const s = withPet(id);
      if (rack) {
        s.tools.owned.push('tool.rack.bamboo');
        s.tools.equipped['slot.rack'] = 'tool.rack.bamboo';
      }
      return facilityBatch(s, data, 'slot.rack');
    };
    expect(batch('pet.tiny_spider', false)).toBe(0);
    expect(batch('pet.tiny_spider', true)).toBe(batch(undefined, true) + 1);
  });

  it('새끼 이무기는 어디에 던져도 가장 귀한 그림자를 물게 한다', () => {
    const zone = data.jobs.fishing.zones[0]!.id;
    const plan = makeFishingPlan(withPet('pet.little_imugi'), data, zone, 1, 8);
    const seen = plan.casts.filter((c) => c.shadows?.length);
    expect(seen.length).toBeGreaterThanOrEqual(3);
    for (const c of seen) {
      const far = [0, 0.5, 1].find((d) =>
        c.shadows!.every((s) => Math.abs(s.distance - d) > s.reach),
      );
      if (far === undefined) continue;
      expect(biteFor(plan, c, far).itemId).toBe(herded(plan, c)!.itemId);
    }
    expect(herded({ ...plan, pals: [] }, seen[0]!)).toBeUndefined();
  });

  it('흰 범 새끼와 함께면 짐이 없을 때 다음 숲까지 20분이다', () => {
    expect(crossMinOf(withPet(), data, null, false)).toBe(30);
    expect(crossMinOf(withPet('pet.white_cub'), data, null, false)).toBe(20);
    expect(crossMinOf(withPet('pet.white_cub'), data, 'field.bamboo', true)).toBe(
      crossMinOf(withPet(), data, 'field.bamboo', true),
    );
  });

  it('네 분야에 하나씩 있고, 알의 물건은 팔리지 않는다', () => {
    expect(legends.map((p) => p.field).sort()).toEqual(['farm', 'mine', 'road', 'sea']);
    for (const p of legends) expect(data.itemById[p.from!.egg!]!.keep).toBe(true);
  });
});
