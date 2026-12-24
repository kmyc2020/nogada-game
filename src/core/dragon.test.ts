/** M8-06e: 새끼 용. 알 깨우기·늘 함께하기·용 울음·하늘길·일터 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { skyOn } from './calendar';
import { sendAllBlock } from './essence';
import { doorBoss } from './field';
import { addToInventory } from './inventory';
import { legendChance } from './legends';
import { addPet, bestTeam, petChances, roundHelp, soarOf } from './pets';
import { arrangePosts, postPower } from './posts';
import { reduce } from './reducer';
import { planTrip } from './region';
import { crossMinOf, warpFee } from './road';
import { statValue } from './progression';
import { itemCount } from './selectors';
import { STAT } from './statIds';
import { createInitialState, type GameState } from './state';
import { storageCapacity, storageFree, storageUsed } from './storage';
import { weatherOn } from './world';

const data = getGameData();
const DRAGON = 'pet.baby_dragon';
const EGG = 'loot.egg_dragon';
const RAGING = 'foe.raging_dragon';
const def = data.petById[DRAGON]!;
const soar = def.soar!;
const fresh = (edit?: (s: GameState) => void): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'dragon', now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  edit?.(s);
  return s;
};
const withDragon = (edit?: (s: GameState) => void) =>
  fresh((s) => {
    addPet(s, data, DRAGON);
    edit?.(s);
  });
const act = (s: GameState, a: Action) => {
  const r = reduce(s, a, data);
  const no = r.events.find((e) => e.type === 'action/rejected');
  return { state: r.state, no: no?.type === 'action/rejected' ? no.reason : null };
};

describe('용의 알', () => {
  const odds = (s: GameState) => petChances(s, data, RAGING).map((c) => c.chance);

  it('20%에서 못 얻을 때마다 20%씩 오르고, 알이나 용이 있으면 더 나오지 않는다', () => {
    expect(odds(fresh())[0]).toBeCloseTo(0.2);
    expect(odds(fresh((s) => void (s.pets.misses[DRAGON] = 20)))[0]).toBeCloseTo(0.4);
    expect(odds(fresh((s) => void (s.pets.misses[DRAGON] = 80)))[0]).toBeCloseTo(1);
    expect(odds(withDragon())).toEqual([]);
    expect(odds(fresh((s) => addToInventory(s.inventory, EGG, 1)))).toEqual([]);
    const away = { itemId: EGG, qty: 1, age: 0, quality: 0 };
    expect(odds(fresh((s) => void (s.depots['region.soljae'] = [away])))).toEqual([]);
  });

  it('재료 다섯과 천하일미 한 그릇이 모두 있어야 깨어나고, 하나씩 쓴다', () => {
    const MEAL = 'meal.herb_soup';
    const kitchen = (lacks: number, quality: number) =>
      fresh((s) => {
        for (const id of [EGG, ...soar.offer.slice(lacks)]) addToInventory(s.inventory, id, 1);
        addToInventory(s.inventory, MEAL, 1, 0, quality);
      });
    const feed = (s: GameState, quality: number) =>
      act(s, { type: 'pet/hatch', egg: EGG, itemId: MEAL, age: 0, quality });
    expect(feed(kitchen(1, soar.tier), soar.tier).no).toBe('egg-offer');
    expect(feed(kitchen(0, soar.tier - 1), soar.tier - 1).no).toBe('egg-meal');
    const { state, no } = feed(kitchen(0, soar.tier), soar.tier);
    expect(no).toBeNull();
    expect(soarOf(state, data)).not.toBeNull();
    for (const id of [EGG, MEAL, ...soar.offer]) expect(itemCount(state, id), id).toBe(0);
  });
});

describe('하늘에서 늘 함께한다', () => {
  it('자리를 쓰지 않고도 돕고, 데려가거나 일터에 보내거나 떠나보내지 않는다', () => {
    const s = withDragon();
    const { no } = s.pets.owned[0]!;
    expect(s.pets.with).toEqual([]);
    expect(roundHelp(s, data, 'job.carry', 'zone', [], 1_000)[0]?.money).toBe(29_000);
    for (const type of ['pet/take', 'pet/join'] as const)
      expect(act(s, { type, pet: no }).no).toBe('already-done');
    expect(act(s, { type: 'pet/post', pet: no, post: 'post.fishery' }).no).toBe('already-done');
    expect(sendAllBlock(s, data, [no], null)).toBe('pet-with');
    expect(bestTeam(s, data)).not.toContain(no);
    expect(Object.values(arrangePosts(s, data)).flat()).not.toContain(no);
  });

  it('레어와 에픽의 운이 두 배고, 전설은 조건이 맞은 첫 판에 나온다', () => {
    const [a, b] = [fresh(), withDragon()];
    expect(statValue(b, data, STAT.luckMul)).toBeCloseTo(statValue(a, data, STAT.luckMul) * 2);
    const legend = data.legends.legends.find(
      (l) => !l.sure && data.itemById[l.item]!.rarity === 'legend',
    )!;
    expect(legendChance(a, data, legend)).toBeLessThan(1);
    expect(legendChance(b, data, legend)).toBe(1);
  });

  it('열린 일터마다 열네 명 몫을 하고, 자고 나면 거둔 것이 있다', () => {
    const s = withDragon();
    const fishery = data.pets.posts.find((p) => p.id === 'post.fishery')!;
    expect(postPower(s, data, fishery)).toBe(soar.work);
    expect(postPower(fresh(), data, fishery)).toBe(0);
    const { state } = act(s, { type: 'day/sleep' });
    expect(state.stats['pets.made']).toBeGreaterThan(0);
    const early = withDragon((x) => void (x.player.gradeId = 'grade.g1'));
    const vein = data.pets.posts.find((p) => p.id === 'post.vein')!;
    expect(postPower(early, data, vein)).toBe(0);
  });

  it('하늘길: 삯이 없고, 짐이 없으면 시간도 들지 않는다', () => {
    const s = withDragon((x) => addToInventory(x.inventory, 'supply.riceball', 3));
    const lot = { itemId: 'supply.riceball', qty: 3, age: 0, quality: 0 };
    expect(planTrip(s, data, 'region.soljae')).toMatchObject({ hours: 0, fare: 0 });
    expect(planTrip(s, data, 'region.soljae', [lot])).toMatchObject({ hours: soar.hours, fare: 0 });
    const gone = act(s, { type: 'travel/go', to: 'region.soljae' });
    expect(gone.no).toBeNull();
    expect(gone.state.clock).toEqual(s.clock);
    expect(gone.state.player.money).toBe(s.player.money);
    const door = data.fields.fields.flatMap((f) => f.doors).find((d) => d.fee > 0)!;
    expect(warpFee(fresh(), data, door)).toBe(door.fee);
    expect(warpFee(s, data, door)).toBe(0);
    expect(crossMinOf(s, data, null)).toBe(0);
  });
});

describe('용 울음', () => {
  const cry = (s: GameState, sky: string) => act(s, { type: 'pet/cry', sky });

  it('고른 하늘이 이튿날에 오고, 스무 날 뒤에 다시 부른다', () => {
    const s = withDragon();
    expect(skyOn(data, s.meta, 2)).toEqual([]);
    const { state, no } = cry(s, 'sky.lunar');
    expect(no).toBeNull();
    expect(skyOn(data, state.meta, 2).map((k) => k.id)).toContain('sky.lunar');
    expect(skyOn(data, state.meta, 3)).toEqual([]);
    expect(cry(state, 'weather.snow').no).toBe('cry-rest');
    const at = (day: number) => ({ ...state, clock: { ...state.clock, day } });
    expect(cry(at(soar.cryDays), 'weather.snow').no).toBe('cry-rest');
    const later = cry(at(1 + soar.cryDays), 'weather.snow');
    expect(later.no).toBeNull();
    expect(weatherOn(data, later.state.meta, 2 + soar.cryDays).id).toBe('weather.snow');
  });

  it('용이 없거나, 없는 하늘이거나, 저절로 올 하늘이면 부르지 않는다', () => {
    expect(cry(fresh(), 'sky.lunar').no).toBe('unknown-pet');
    const s = withDragon();
    expect(cry(s, 'sky.none').no).toBe('unknown-item');
    expect(cry(s, weatherOn(data, s.meta, 2).id).no).toBe('already-done');
    expect(s.meta.called).toBeNull();
  });

  it('부른 월식에도 성난 용이 나온다', () => {
    const { field, door } = data.fields.fields
      .flatMap((f) => f.doors.map((d) => ({ field: f, door: d })))
      .find((x) => x.door.id === 'door.water_dragon')!;
    const called = cry(
      withDragon((s) => void (s.fields.doors[door.id] = 1)),
      'sky.lunar',
    ).state;
    const next = { ...called, clock: { ...called.clock, day: 2 } };
    expect(doorBoss(next, data, field, door).foeId).toBe(RAGING);
  });
});

describe('용의 밤일과 부른 하늘이 하루를 막지 않는다', () => {
  const night = (s: GameState) => {
    const r = reduce(s, { type: 'day/sleep' }, data);
    return { state: r.state, posts: r.state.lastReport!.pets?.posts ?? [] };
  };

  it('용 혼자 모으는 일터는 창고를 절반 비워 둔다', () => {
    let s = withDragon();
    for (let i = 0; i < 3; i++) {
      const { state, posts } = night(s);
      expect(posts.map((p) => p.stopped).filter(Boolean)).toEqual([]);
      s = state;
      for (const region of ['region.mulbitnaru', 'region.soljae']) {
        const half = storageCapacity(s, data, region) / 2;
        expect(storageFree(s, data, region)).toBeGreaterThanOrEqual(Math.floor(half));
        expect(storageUsed(s, data, region)).toBeGreaterThan(0);
      }
    }
  });

  it('일을 막는 날씨가 올 날에 하늘의 날을 부르면 날이 갠다', () => {
    const s = withDragon();
    const shut = (d: number) => (weatherOn(data, s.meta, d).closes ?? []).length > 0;
    const day = Array.from({ length: 400 }, (_, i) => i + 2).find(shut)!;
    const sky = data.world.sky.kinds.find((k) => k.look !== 'searoad')!.id;
    const called = { ...s.meta, called: { day, id: sky } };
    expect(weatherOn(data, called, day).closes ?? []).toEqual([]);
    // 폭풍을 일부러 부른 것은 그대로 온다
    const storm = weatherOn(data, s.meta, day).id;
    expect(weatherOn(data, { ...s.meta, called: { day, id: storm } }, day).id).toBe(storm);
  });
});
