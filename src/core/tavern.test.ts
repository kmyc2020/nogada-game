import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { tavernLines } from '../ui/tavernText';
import { secretKnown } from './cooking';
import { addToInventory } from './inventory';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import {
  dishTraits,
  isPatron,
  judgeDish,
  tavernGuests,
  tavernPay,
  tavernRumor,
  type Serving,
} from './tavern';

const data = getGameData();
const { tavern } = data;
const evening = (seed = 'tavern', day = 1): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.clock.day = day;
  s.clock.hour = tavern.fromHour;
  s.inventory = [];
  for (const d of data.cooking.dishes) addToInventory(s.inventory, d.item, 4, 0, 1);
  return s;
};
const plain = data.cooking.dishes.map((d) => d.item);
/** 딱 맞는 음식을 고른다 */
const right = (s: GameState): Serving[] =>
  tavernGuests(s, data).map(({ need }) => ({
    itemId: plain.find((id) => judgeDish(need, dishTraits(s, data, id)) === 2)!,
    quality: 1,
  }));

describe('저녁 주막(M9-30b)', () => {
  it('부탁마다 첫마디와 속말이 있고, 말 없는 부탁도 부탁 없는 말도 없다', () => {
    const ids = tavern.patrons.flatMap((p) => p.needs.map((n) => n.id));
    expect(Object.keys(tavernLines).sort()).toEqual([...ids].sort());
  });

  it('날마다 다른 네 사람이 오고, 같은 날은 늘 같다', () => {
    const s = evening();
    const days = [1, 2, 3, 4, 5, 6].map((d) =>
      tavernGuests(s, data, d)
        .map((g) => g.need.id)
        .join(),
    );
    expect(new Set(days).size).toBeGreaterThan(4);
    expect(tavernGuests(s, data, 1)).toEqual(tavernGuests(s, data, 1));
    expect(new Set(tavernGuests(s, data).map((g) => g.patron.id)).size).toBe(tavern.perDay);
  });

  it('바라는 결이 다 있으면 딱 맞고, 싫어하는 것이 들면 아니다', () => {
    const need = { id: 'x', want: ['hot', 'soup'], no: 'spicy' };
    expect(judgeDish(need, ['hot', 'soup', 'sea'])).toBe(2);
    expect(judgeDish(need, ['hot', 'soft'])).toBe(1);
    expect(judgeDish(need, ['hot', 'soup', 'spicy'])).toBe(0);
    expect(judgeDish(need, ['grill'])).toBe(0);
  });

  it('저녁에만, 음식이 있을 때만, 하루 한 번 차린다', () => {
    const s = evening();
    const why = (x: GameState) => reduce(x, { type: 'tavern/enter' }, data).events[0];
    expect(why({ ...s, clock: { ...s.clock, hour: 9 } })).toMatchObject({ reason: 'too-early' });
    expect(why({ ...s, inventory: [] })).toMatchObject({ reason: 'not-enough-items' });
    const on = reduce(s, { type: 'tavern/enter' }, data).state;
    expect(on.clock.hour).toBe(s.clock.hour + tavern.hours);
    expect(why(on)).toMatchObject({ reason: 'already-done' });
    const done = reduce(on, { type: 'tavern/finish', serves: right(s) }, data).state;
    expect(why(done)).toMatchObject({ reason: 'already-done' });
    expect(reduce(done, { type: 'tavern/finish', serves: right(s) }, data).events[0]).toMatchObject(
      { reason: 'nothing-here' },
    );
  });

  it('맞는 음식을 내면 값을 받고 음식이 줄고, 비법 재료 하나를 듣는다', () => {
    const s = evening();
    const on = reduce(s, { type: 'tavern/enter' }, data).state;
    const serves = right(s);
    const { state: done, events } = reduce(on, { type: 'tavern/finish', serves }, data);
    const e = events.find((x) => x.type === 'tavern/finished')!;
    const pay = tavernPay(data, 1, 2, false) * tavern.perDay;
    expect(e).toMatchObject({ hits: tavern.perDay, money: pay });
    expect(done.player.money).toBe(on.player.money + pay);
    const qty = (x: GameState) => x.inventory.reduce((n, l) => n + l.qty, 0);
    expect(qty(done)).toBe(qty(on) - tavern.perDay);
    const rumor = tavernRumor(on, data, 1)!;
    const secret = data.cooking.secrets.find((x) => x.item === rumor.dish)!;
    expect(secretKnown(on, data, secret) & rumor.bit).toBe(0);
    expect(secretKnown(done, data, secret) & rumor.bit).toBe(rumor.bit);
  });

  it('없는 음식이나 음식이 아닌 것은 못 낸다', () => {
    const s = evening();
    addToInventory(s.inventory, 'fish.goby', 5);
    const on = reduce(s, { type: 'tavern/enter' }, data).state;
    for (const bad of [
      { itemId: 'fish.goby', quality: 0 },
      { itemId: plain[0]!, quality: 3 },
    ])
      expect(
        reduce(on, { type: 'tavern/finish', serves: [bad, null, null, null] }, data).events[0],
      ).toMatchObject({ type: 'action/rejected' });
  });

  it('세 번 맞히면 단골이 되어 실마리를 풀어놓고, 그 뒤로 값을 더 낸다', () => {
    const s = evening();
    const { id } = tavernGuests(s, data)[0]!.patron;
    s.tavern.notes[id] = { met: 5, hits: tavern.regularAt - 1 };
    const on = reduce(s, { type: 'tavern/enter' }, data).state;
    const r = reduce(on, { type: 'tavern/finish', serves: right(s) }, data);
    expect(isPatron(r.state, data, id)).toBe(true);
    expect(r.events).toContainEqual(
      expect.objectContaining({ type: 'legend/clue', from: 'neighbor' }),
    );
    expect(tavernPay(data, 1, 2, true)).toBeGreaterThan(tavernPay(data, 1, 2, false));
  });

  it('말을 읽는 사람은 아무것이나 내는 사람보다 두 배 반 넘게 번다', () => {
    let read = 0;
    let blind = 0;
    for (let day = 1; day <= 60; day++) {
      const s = evening('bot', day);
      tavernGuests(s, data).forEach(({ need }, i) => {
        read += tavernPay(data, 1, 2, false);
        const any = plain[(day * 7 + i * 5) % plain.length]!;
        blind += tavernPay(data, 1, judgeDish(need, dishTraits(s, data, any)), false);
      });
    }
    expect(read).toBeGreaterThan(blind * 2.5);
  });
});
