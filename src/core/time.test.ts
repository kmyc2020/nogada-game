import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  dayInSeason,
  daysUntilMarketDay,
  isMarketDay,
  seasonIndex,
  seasonOf,
  yearOf,
} from './calendar';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { SETTLE_STEPS } from './settlement';
import { canSpendHours, earn, settleDay, spend, spendHours, type SettleStep } from './time';

const data = getGameData();
const fresh = (seed = 't') => createInitialState(data, { seed, now: 0 });
const sleep = (s: GameState) => reduce(s, { type: 'day/sleep' }, data);

describe('달력', () => {
  it('계절은 20일마다 바뀌고 80일이 1년', () => {
    expect(seasonIndex(data, 1)).toBe(0);
    expect(seasonIndex(data, 20)).toBe(0);
    expect(seasonIndex(data, 21)).toBe(1);
    expect(seasonOf(data, 61).id).toBe('season.winter');
    expect(seasonIndex(data, 81)).toBe(0);
    expect(dayInSeason(data, 21)).toBe(1);
    expect(dayInSeason(data, 40)).toBe(20);
    expect(yearOf(data, 80)).toBe(1);
    expect(yearOf(data, 81)).toBe(2);
  });

  it('장날은 5일마다(5, 10, 15 …)', () => {
    expect([1, 2, 3, 4, 5, 6, 10, 15].map((d) => isMarketDay(data, d))).toEqual([
      false,
      false,
      false,
      false,
      true,
      false,
      true,
      true,
    ]);
    expect([1, 4, 5, 6, 9, 10].map((d) => daysUntilMarketDay(data, d))).toEqual([4, 1, 0, 4, 1, 0]);
  });
});

describe('활동 시간과 돈 흐름', () => {
  it('남은 시간 안에서만 쓸 수 있다', () => {
    const s = fresh();
    expect(canSpendHours(s, data, 12)).toBe(true);
    expect(canSpendHours(s, data, 13)).toBe(false);
    spendHours(s, data, 11);
    expect(s.clock.hour).toBe(19);
    expect(() => spendHours(s, data, 2)).toThrow();
  });

  it('earn·spend는 현금과 오늘 누계를 함께 바꾸고 냥 단위로 내림한다', () => {
    const s = fresh();
    earn(s, 100.9);
    spend(s, 30.2);
    earn(s, -5);
    expect(s.player.money).toBe(data.game.start.money + 100 - 30);
    expect(s.today).toEqual({
      earned: 100,
      spent: 30,
      jobs: {},
      fame: {},
      nightBoat: false,
      graft: false,
      named: false,
    });
  });
});

describe('잠자기와 일일 정산', () => {
  it('다음 날 아침으로 넘어가고 리포트를 남긴다', () => {
    const s0 = fresh();
    s0.clock.hour = 15;
    earn(s0, 500);
    spend(s0, 120);
    const { state, events } = sleep(s0);
    expect(state.clock).toEqual({ day: 2, hour: data.game.calendar.dayStartHour, minute: 0 });
    expect(state.today).toEqual({
      earned: 0,
      spent: 0,
      jobs: {},
      fame: {},
      nightBoat: false,
      graft: false,
      named: false,
    });
    expect(state.lastReport).toMatchObject({
      day: 1,
      earned: 500,
      spent: 120,
      spoiled: [],
      money: data.game.start.money + 380,
      next: { day: 2, seasonId: 'season.spring', isMarketDay: false },
    });
    expect(events).toEqual([{ type: 'day/settled', report: state.lastReport }]);
    expect(state.log.at(-1)).toEqual(events[0]);
  });

  it('남은 시간이 있어도 언제든 잘 수 있다', () => {
    expect(sleep(fresh()).state.clock.day).toBe(2);
  });

  it('진행 중인 판이 있으면 잘 수 없다', () => {
    const s0 = fresh();
    s0.jobs.active = { jobId: 'job.fishing', zoneId: 'zone.dock', day: 1, hour: 8 };
    const { state, events } = sleep(s0);
    expect(state).toBe(s0);
    expect(events[0]).toMatchObject({ type: 'action/rejected', reason: 'job-in-progress' });
  });

  it('신선도: 생선은 하루씩 늙고 4일째 상해서 버려진다. 잡동사니는 그대로', () => {
    const s0 = fresh();
    s0.inventory = [
      { itemId: 'fish.mackerel', qty: 3, age: 3, quality: 0 },
      { itemId: 'fish.mackerel', qty: 2, age: 0, quality: 0 },
      { itemId: 'fish.goby', qty: 4, age: 3, quality: 0 },
      { itemId: 'junk.driftwood', qty: 1, age: 0, quality: 0 },
    ];
    const { state } = sleep(s0);
    expect(state.inventory).toEqual([
      { itemId: 'fish.mackerel', qty: 2, age: 1, quality: 0 },
      { itemId: 'junk.driftwood', qty: 1, age: 0, quality: 0 },
    ]);
    expect(state.lastReport?.spoiled).toEqual([
      { itemId: 'fish.mackerel', qty: 3 },
      { itemId: 'fish.goby', qty: 4 },
    ]);
  });

  it('정산 뒤 같은 묶음이 생기면 합친다', () => {
    const s = fresh();
    s.inventory = [
      { itemId: 'junk.driftwood', qty: 1, age: 0, quality: 0 },
      { itemId: 'fish.goby', qty: 1, age: 1, quality: 0 },
    ];
    settleDay(s, data, SETTLE_STEPS); // 망둥어 1 → 2일
    // 같은 2일짜리가 따로 들어온 상황(예: 이후 작업의 다른 경로)
    s.inventory.push({ itemId: 'fish.goby', qty: 2, age: 2, quality: 0 });
    settleDay(s, data, SETTLE_STEPS);
    expect(s.inventory.filter((l) => l.itemId === 'fish.goby')).toEqual([
      { itemId: 'fish.goby', qty: 3, age: 3, quality: 0 },
    ]);
  });

  it('정산 단계는 목록 순서와 무관하게 번호 순서로 실행된다', () => {
    const order: string[] = [];
    const step = (n: number): SettleStep => ({
      order: n,
      name: `s${n}`,
      run: () => void order.push(`s${n}`),
    });
    settleDay(fresh(), data, [step(7), step(1), step(5)]);
    expect(order).toEqual(['s1', 's5', 's7']);
  });

  it('결정론: 같은 시드 → 같은 결과, 다른 시드·다른 날 → 다른 난수', () => {
    const sample: SettleStep = {
      order: 7,
      name: 'sample',
      run: (draft, ctx) => {
        draft.stats[`roll.${ctx.day}`] = ctx.rng('sample', 'k').next();
      },
    };
    const run = (seed: string) => {
      const s = fresh(seed);
      for (let i = 0; i < 5; i++) settleDay(s, data, [sample]);
      return s;
    };
    expect(run('same')).toEqual(run('same'));
    expect(run('same').stats).not.toEqual(run('other').stats);
    const rolls = Object.values(run('same').stats);
    expect(new Set(rolls).size).toBe(rolls.length);
  });

  it('기본 정산을 여러 날 돌려도 같은 시드면 상태가 같다', () => {
    const run = () => {
      let s = fresh('det');
      s.inventory = [{ itemId: 'fish.goby', qty: 5, age: 0, quality: 0 }];
      for (let i = 0; i < 10; i++) s = sleep(s).state;
      return s;
    };
    expect(JSON.stringify(run())).toBe(JSON.stringify(run()));
    expect(run().clock.day).toBe(11);
  });
});
