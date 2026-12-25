import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { DIARY } from '../data/diary';
import type { Action } from './actions';
import { DIARY_IDS, firstOf, keepDiary, pagesOn } from './diary';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { weatherOn } from './world';

const data = getGameData();
const start = () => structuredClone(createInitialState(data, { seed: 'diary', now: 0 }));
const run = (s: GameState, a: Action) => reduce(s, a, data);

describe('그림일기(M9-50a)', () => {
  it('서른 장의 글과 규칙이 짝이 맞고, 새 게임에는 모두 비어 있다', () => {
    expect(DIARY.map((d) => d.id).sort()).toEqual([...DIARY_IDS].sort());
    expect(DIARY).toHaveLength(30);
    const s = start();
    expect(DIARY_IDS.filter((id) => firstOf(s, data, id) !== null)).toEqual([]);
  });

  it('처음 해낸 순간의 날·날씨·옷·펫을 적고, 두 번째부터는 그대로 둔다', () => {
    const s = start();
    s.clock.day = 7;
    s.player.money = 1e6;
    s.player.gradeId = 'grade.g3';
    const set = data.outfits[0]!.id;
    s.outfit.worn = { hat: set };
    const spot = data.shop.spots[0]!.id;
    const r = run(s, { type: 'shop/rent', spotId: spot });
    expect(r.events[0]?.type).toBe('shop/rented');
    expect(r.state.diary.pages.shop).toEqual({
      day: 7,
      hour: s.clock.hour,
      weather: weatherOn(data, s.meta, 7).id,
      region: s.player.regionId,
      what: spot,
      wear: [set, null, null],
      pets: [],
    });
    expect(pagesOn(r.state, 7)).toEqual(['shop']);
    const slept = run(r.state, { type: 'day/sleep' }).state;
    expect(slept.diary.pages.shop).toBe(r.state.diary.pages.shop);
  });

  it('이미 해낸 일은 날짜를 지어내지 않는다', () => {
    const before = start();
    before.stats['caught.fish.goby'] = 3;
    const after = structuredClone(before);
    after.stats['caught.fish.goby'] = 4;
    expect(keepDiary(before, after, data).diary.pages).toEqual({});
    expect(firstOf(after, data, 'catch')).toBe('fish.goby');
  });

  it('자는 사이에 이룬 것은 잠들기 전날로 적는다', () => {
    const before = start();
    before.clock.day = 9;
    const after = structuredClone(before);
    after.clock.day = 10;
    after.pets.owned = [{ kind: 'pet.puppy' } as GameState['pets']['owned'][number]];
    expect(keepDiary(before, after, data).diary.pages.pet?.day).toBe(9);
  });
});
