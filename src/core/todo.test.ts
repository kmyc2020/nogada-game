/** MV-02: 마을의 할 일 안내 — 급한 것부터, 상태만 읽는다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { ripeDay } from './farm';
import { createInitialState, type GameState } from './state';
import { firstSteps, noRoundLeft, spoilingTomorrow, todos } from './todo';

const data = getGameData();
const fresh = (): GameState => createInitialState(data, { seed: 'todo', now: 0 });
const kinds = (s: GameState) => todos(s, data).map((t) => t.kind);
const give = (s: GameState, itemId: string, qty: number, age = 0) =>
  s.inventory.push({ itemId, qty, age, quality: 0 });

/** 하루만 더 지나면 상하는 나이 */
function lastDayAge(itemId: string): number {
  const s = fresh();
  for (let age = 0; age < 60; age++) {
    s.inventory = [{ itemId, qty: 1, age, quality: 0 }];
    if (spoilingTomorrow(s, data) === 1) return age;
  }
  throw new Error('상하지 않는 물건입니다');
}

describe('할 일 안내', () => {
  it('새 게임은 낚시부터 하라고 하고, 한 판이라도 하면 사라진다', () => {
    const s = fresh();
    expect(todos(s, data)).toEqual([{ kind: 'first-job', at: 'fishing', count: 1 }]);
    s.stats['rounds.job.fishing'] = 1;
    expect(todos(s, data)).toEqual([]);
  });

  it('팔 물건이 있으면 장터로, 내일 상하는 물건이 있으면 그것을 먼저 알린다', () => {
    const s = fresh();
    give(s, 'fish.mackerel', 3);
    expect(todos(s, data)[0]).toEqual({ kind: 'sell', at: 'market', count: 3 });
    give(s, 'fish.mackerel', 2, lastDayAge('fish.mackerel'));
    expect(todos(s, data)[0]).toEqual({ kind: 'spoil', at: 'market', count: 2 });
    expect(kinds(s)).not.toContain('sell');
  });

  it('미끼 같은 소모품은 팔 물건으로 세지 않는다', () => {
    const s = fresh();
    give(s, 'supply.worm', 5);
    expect(kinds(s)).not.toContain('sell');
  });

  it('승급 조건을 채우면 장터 조합으로 부른다', () => {
    const s = fresh();
    s.player.money = 1_000_000;
    expect(todos(s, data)[0]).toEqual({ kind: 'promote', at: 'hall', count: 1 });
  });

  it('해가 지면 집으로, 다 자란 작물이 있으면 밭으로', () => {
    const s = fresh();
    s.clock.hour = data.game.calendar.dayEndHour;
    expect(noRoundLeft(s, data)).toBe(true);
    expect(todos(s, data).find((t) => t.kind === 'day-over')?.at).toBe('home');
    s.player.gradeId = 'grade.g3';
    s.farm.plantings.push({
      id: 1,
      cropId: 'crop.radish',
      sownDay: 1,
      care: [],
      find: null,
      strain: 0,
    });
    expect(kinds(s)).not.toContain('ripe');
    s.clock.day = ripeDay(data, s.farm.plantings[0]!);
    expect(todos(s, data).find((t) => t.kind === 'ripe')).toMatchObject({ at: 'farm', count: 1 });
  });

  it('대출 기한이 하루 남으면 은행으로 부른다', () => {
    const s = fresh();
    s.bank.loan = { principal: 1000, interest: 10, startDay: 1, dueDay: 9, overdue: false };
    s.clock.day = 7;
    expect(kinds(s)).not.toContain('loan-due');
    s.clock.day = 8;
    expect(todos(s, data).find((t) => t.kind === 'loan-due')?.at).toBe('bank');
  });

  it('산길이 열리면 무기부터, 무기가 있으면 탐험을 권하고, 다녀오면 사라진다', () => {
    const s = fresh();
    s.stats['rounds.job.fishing'] = 1;
    expect(kinds(s)).not.toContain('weapon');
    s.player.gradeId = 'grade.g2';
    expect(todos(s, data).at(-1)).toEqual({ kind: 'weapon', at: 'smith', count: 1 });
    s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
    expect(todos(s, data).at(-1)).toEqual({
      kind: 'explore',
      at: 'field',
      site: 'field.bamboo',
      count: 1,
    });
    s.explore['trail.backhill'] = { trips: 1, best: 0, dry: 0, wins: 0, tired: 0 };
    expect(kinds(s)).not.toContain('explore');
  });

  it('탐험 재료는 팔라고 하지 않는다', () => {
    const s = fresh();
    give(s, 'loot.fur', 5);
    expect(kinds(s)).not.toContain('sell');
  });
});

describe('첫걸음(M7-02)', () => {
  const steps = (s: GameState) => firstSteps(s, data).map((t) => t.kind);
  const afterFishing = () => {
    const s = fresh();
    s.stats[`rounds.${data.jobs.fishing.id}`] = 1;
    return s;
  };

  it('낚시 뒤에는 뒷산, 돈이 모이면 도구점과 은행을 권하고, 해 본 것은 사라진다', () => {
    expect(steps(fresh())).toEqual([]);
    const s = afterFishing();
    expect(steps(s)).toEqual(['second-job', 'more']);
    s.stats[`rounds.${data.jobs.mining.id}`] = 1;
    s.player.money = 1000;
    expect(steps(s)).toEqual(['first-tool', 'first-bank', 'more']);
    s.stats['spent.tools'] = 100;
    s.bank.deposit = 100;
    expect(steps(s)).toEqual(['more']);
  });

  it('날이 저물었거나 처음 며칠이 지나면 권하지 않는다', () => {
    const night = afterFishing();
    night.clock.hour = 20;
    expect(steps(night)).toEqual([]);
    const later = afterFishing();
    later.clock.day = data.world.calm.days + 1;
    expect(steps(later)).toEqual([]);
  });
});
