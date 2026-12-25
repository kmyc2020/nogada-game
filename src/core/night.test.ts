import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { addToInventory } from './inventory';
import { fairDeals, isNightOn, nightBlock, nightRival, nightStalls } from './night';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { storageFree } from './storage';

const data = getGameData();
const { every, fromDay, rivals, wants, goods } = data.night;
const night = (seed: string, edit?: (s: GameState) => void) => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.clock.day = fromDay;
  while (!isNightOn(data, seed, s.clock.day)) s.clock.day += 1;
  edit?.(s);
  return s;
};
const enter = (s: GameState) => reduce(s, { type: 'night/enter' }, data).state;
const owned = (s: GameState, id: string) =>
  s.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);
const rich = (s: GameState) => {
  for (const id of wants) addToInventory(s.inventory, id, 5);
};

describe('도깨비 야시장 (M9-30i)', () => {
  it(`fromDay부터 ${every}일에 한 번씩 선다`, () => {
    const days = Array.from({ length: every * 20 }, (_, i) => i + 1).filter((d) =>
      isNightOn(data, 'n', d),
    );
    expect(days[0]).toBeGreaterThanOrEqual(fromDay);
    expect(days.length).toBeGreaterThanOrEqual(18);
  });

  it('하루에 한 번만 들르고, 다음 날에는 문이 닫힌다', () => {
    const s = night('a');
    expect(nightBlock(s, data)).toBeNull();
    const inside = enter(s);
    expect(nightBlock(inside, data)).toBeNull();
    const out = reduce(inside, { type: 'night/finish', deals: [], won: null }, data).state;
    expect(nightBlock(out, data)).toBe('already-done');
    expect(reduce(inside, { type: 'day/sleep' }, data).state.night.at).toBeNull();
  });

  it('바꾼 만큼 나가고 들어온다. 시간과 돈은 그대로다', () => {
    for (let i = 0; i < 25; i++) {
      const s = enter(night(`t${i}`, rich));
      const stalls = nightStalls(s, data);
      expect(new Set(stalls.map((v) => v.name)).size).toBe(stalls.length);
      for (const { want, give } of stalls) {
        expect(owned(s, want.itemId)).toBeGreaterThanOrEqual(want.qty);
        expect(goods).toContain(give.itemId);
        expect(give.itemId).not.toBe(want.itemId);
      }
      const deals = [{ stall: 0, asked: true }];
      const [deal] = fairDeals(s, data, deals);
      const { state } = reduce(s, { type: 'night/finish', deals, won: null }, data);
      expect(state.clock).toEqual(s.clock);
      expect(state.player.money).toBe(s.player.money);
      const { want, give, more } = stalls[0]!;
      expect(deal === undefined).toBe(more === null);
      expect(owned(state, want.itemId)).toBe(owned(s, want.itemId) - (deal ? want.qty : 0));
      expect(owned(state, give.itemId)).toBe(owned(s, give.itemId) + (deal ? give.qty + more! : 0));
    }
  });

  it('가진 것이 모자라거나 같은 도깨비와 두 번은 바꾸지 못하고, 창고를 넘지 않는다', () => {
    const poor = enter(night('p'));
    const all = [0, 1, 2, 3].map((stall) => ({ stall, asked: false }));
    expect(fairDeals(poor, data, all)).toEqual([]);
    const s = enter(night('p', rich));
    expect(fairDeals(s, data, [all[0]!, all[0]!]).length).toBeLessThanOrEqual(1);
    for (let i = 0; i < 20; i++) {
      const full = enter(
        night(`f${i}`, (x) => {
          rich(x);
          addToInventory(x.inventory, 'junk.driftwood', storageFree(x, data));
        }),
      );
      const { state } = reduce(full, { type: 'night/finish', deals: all, won: true }, data);
      expect(storageFree(state, data)).toBeGreaterThanOrEqual(0);
    }
  });

  it('통 큰 도깨비는 늘 더 주고, 욱하는 도깨비는 늘 판을 걷는다', () => {
    for (let i = 0; i < 40; i++)
      for (const { temper, more } of nightStalls(night(`m${i}`, rich), data)) {
        if (temper === 'big') expect(more).toBeGreaterThan(0);
        if (temper === 'hot') expect(more).toBeNull();
      }
  });

  it('씨름을 이길 때마다 더 센 도깨비가 나오고, 처음 이기면 집 장식을 준다', () => {
    rivals.forEach((r, i) => {
      const s = enter(night('w', (x) => (x.night.wins = i)));
      expect(nightRival(s, data).id).toBe(r.id);
      const { state, events } = reduce(s, { type: 'night/finish', deals: [], won: true }, data);
      expect(state.night.wins).toBe(i + 1);
      expect(events).toContainEqual(
        expect.objectContaining({ type: 'night/finished', prize: r.prize.id, gift: null }),
      );
    });
    const s = enter(night('w', (x) => (x.night.wins = rivals.length)));
    const { events } = reduce(s, { type: 'night/finish', deals: [], won: true }, data);
    const e = events.find((v) => v.type === 'night/finished');
    expect(e).toMatchObject({ prize: null, gift: { qty: expect.any(Number) } });
  });
});
