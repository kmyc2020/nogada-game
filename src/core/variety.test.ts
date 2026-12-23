/** M8-02a: 하루 첫 판 덤 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { carryPlanFor, carryPay } from './jobs/carry';
import { firstRoundBonus, firstRoundRate } from './variety';

const data = getGameData();
const { rate } = data.mastery.firstRound;
const CARRY = data.jobs.carry.id;
const FISHING = data.jobs.fishing.id;
const fresh = (seed = 'first') => createInitialState(data, { seed, now: 0 });

const carryRound = (s0: GameState) => {
  const s = reduce(
    s0,
    { type: 'job/start', jobId: CARRY, zoneId: 'errand.rice_sacks' },
    data,
  ).state;
  const result = { delivered: 4, drops: [5000] };
  const pay = carryPay(carryPlanFor(s, data)!, result);
  const r = reduce(s, { type: 'job/complete', result }, data);
  const done = r.events.find((e) => e.type === 'job/completed');
  if (done?.type !== 'job/completed') throw new Error('판이 끝나지 않음');
  return { state: r.state, pay, done };
};

describe('하루 첫 판 덤', () => {
  it('노가다마다 그날 첫 판에만 붙고, 자고 나면 다시 붙는다', () => {
    const a = carryRound(fresh());
    const bonus = Math.floor(a.pay * rate[CARRY]!);
    expect(bonus).toBeGreaterThan(0);
    expect(a.done.first).toEqual({ items: [], money: bonus });
    expect(a.done.money).toBe(a.pay + bonus);
    expect(a.state.player.money).toBe(fresh().player.money + a.pay + bonus);
    expect(firstRoundRate(a.state, data, CARRY)).toBe(0);
    // 다른 노가다의 첫 판은 그대로 남아 있다
    expect(firstRoundRate(a.state, data, FISHING)).toBe(rate[FISHING]);

    const b = carryRound(a.state);
    expect(b.done.first).toBeUndefined();
    expect(b.done.money).toBe(b.pay);

    const next = reduce(b.state, { type: 'day/sleep' }, data).state;
    expect(next.today.jobs).toEqual({});
    expect(firstRoundRate(next, data, CARRY)).toBe(rate[CARRY]);
  });

  it('덤은 시드로 정해지고, 많이 재면 비율에 가깝다', () => {
    const one = [{ itemId: 'fish.rockfish', qty: 3 }];
    expect(firstRoundBonus(fresh(), data, FISHING, one, 0)).toEqual(
      firstRoundBonus(fresh(), data, FISHING, one, 0),
    );
    let extra = 0;
    const n = 400;
    for (let i = 0; i < n; i++)
      extra += firstRoundBonus(fresh(`s${i}`), data, FISHING, one, 0)?.items[0]?.qty ?? 0;
    expect(extra / n / 3).toBeCloseTo(rate[FISHING]!, 1);
  });

  it('희귀품과 간직하는 물건은 늘지 않는다', () => {
    const rare = data.items.filter((i) => i.keep || i.tags.includes('rare'));
    expect(rare.length).toBeGreaterThan(0);
    expect(
      firstRoundBonus(
        fresh(),
        data,
        FISHING,
        rare.map((i) => ({ itemId: i.id, qty: 10 })),
        0,
      ),
    ).toBeNull();
  });
});
