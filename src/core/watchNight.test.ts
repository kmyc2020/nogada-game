/** 달 없는 밤: 언제 누구와 설 수 있는지, 이기면 무엇이 남는지 (M9-20c) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { moonOn } from './calendar';
import { roomPieces } from './fair';
import { addToInventory } from './inventory';
import { neighborRecord } from './neighbors';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { givenNow, nextNight, nightNear, stockOf } from './watchNight';

const data = getGameData();
const { watch } = data;
const DAY = nextNight(data, 20);
const base = (day = DAY, hour = watch.fromHour): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'night', now: 0 }));
  s.player.gradeId = 'grade.g5';
  // 살피까지 사귀었다
  s.stats['money.earned'] = 10_000;
  s.clock.day = day;
  s.clock.hour = hour;
  addToInventory(s.inventory, 'wood.pine', 20);
  return s;
};
const run = (s: GameState, action: Action) => reduce(s, action, data);
const why = (s: GameState, action: Action) =>
  run(s, action).events.find((e) => e.type === 'action/rejected');
const team = { neighbors: ['neighbor.salpi', 'neighbor.moru'], pets: [] };
const enter = { type: 'watch/enter', ...team } as const;

describe('달 없는 밤', () => {
  it('그믐 사흘 전부터 알린다', () => {
    expect(moonOn(data, DAY)).toBe('new');
    expect(nightNear(data, DAY)).toBe(0);
    expect(nightNear(data, DAY - watch.warnDays)).toBe(watch.warnDays);
    expect(nightNear(data, DAY - watch.warnDays - 1)).toBeNull();
  });

  it('목재를 보태면 미리 세울 것이 늘고, 다음 그믐에는 처음부터다', () => {
    let s = base(DAY - 2);
    for (let i = 1; i <= watch.giveMax; i++) {
      s = run(s, { type: 'watch/give' }).state;
      expect(givenNow(s, data)).toBe(i);
    }
    expect(stockOf(s, 'wood.pine')).toBe(20 - watch.giveMax * watch.give[0]!.qty);
    expect(why(s, { type: 'watch/give' })).toMatchObject({ reason: 'already-done' });
    s = { ...s, clock: { ...s.clock, day: DAY + 1 } };
    expect(givenNow(s, data)).toBe(0);
    expect(why(s, { type: 'watch/give' })).toMatchObject({ reason: 'nothing-here' });
  });

  it('그믐 저녁에만 오르고, 이웃은 둘까지다', () => {
    expect(why(base(DAY - 1), enter)).toMatchObject({ reason: 'nothing-here' });
    expect(why(base(DAY, 10), enter)).toMatchObject({ reason: 'too-early' });
    expect(
      why(base(), { ...enter, neighbors: [...team.neighbors, 'neighbor.dallae'] }),
    ).toMatchObject({ reason: 'locked' });
    expect(why(base(), { ...enter, pets: [77] })).toMatchObject({ reason: 'unknown-pet' });
    expect(run(base(), enter).state.clock.hour).toBe(watch.fromHour + watch.hours);
  });

  it('져도 잃는 것 없이 그날 다시 서고, 이기면 상을 받고 다음 밤이 거세진다', () => {
    const s0 = base();
    const lost = run(run(s0, enter).state, { type: 'watch/finish', lights: 0 });
    expect(lost.state.player.money).toBe(s0.player.money);
    expect(lost.state.inventory).toEqual(s0.inventory);
    const again = run(lost.state, enter).state;
    const won = run(again, { type: 'watch/finish', lights: 4 });
    expect(won.events).toContainEqual(
      expect.objectContaining({ type: 'watch/finished', first: true, level: 0, lights: 4 }),
    );
    const { money, prize } = watch.levels[0]!;
    expect(won.state.player.money).toBe(s0.player.money + (money * 4) / 5);
    expect(won.state.watch.wins).toBe(1);
    expect(roomPieces(won.state, data).find((p) => p.id === prize.id)!.owned).toBe(true);
    expect(neighborRecord(won.state, 'neighbor.salpi').bond).toBe(
      neighborRecord(s0, 'neighbor.salpi').bond + watch.hearts.lost + watch.hearts.won,
    );
    expect(why(won.state, enter)).toMatchObject({ reason: 'already-done' });
  });

  it('다 지킨 뒤에는 마지막 밤이 되풀이되고 돈은 더 받지 않는다', () => {
    const s = base();
    s.watch.wins = watch.levels.length;
    const r = run(run(s, enter).state, { type: 'watch/finish', lights: 5 });
    expect(r.state.player.money).toBe(s.player.money);
    expect(r.state.watch.wins).toBe(watch.levels.length + 1);
  });

  it('없는 등불 수는 받지 않는다', () => {
    const s = run(base(), enter).state;
    for (const lights of [-1, 6, 1.5])
      expect(why(s, { type: 'watch/finish', lights })).toMatchObject({ reason: 'invalid-result' });
  });
});
