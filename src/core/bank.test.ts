import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { dailyInterest, depositCap, depositRoom } from './bank';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const fresh = (money = 10_000): GameState => {
  const s = createInitialState(data, { seed: 'b', now: 0 });
  s.player.money = money;
  return s;
};
const deposit = (amount: number) => ({ type: 'bank/deposit' as const, amount });
const withdraw = (amount: number) => ({ type: 'bank/withdraw' as const, amount });

describe('이자 계산', () => {
  it('구간별 이율(1만 냥까지 0.5%, 그 위 0.3%)을 합하고 내림한다', () => {
    expect(dailyInterest(data, 5000, 1e9)).toBe(25);
    expect(dailyInterest(data, 10_000, 1e9)).toBe(50);
    expect(dailyInterest(data, 20_000, 1e9)).toBe(50 + 30);
    expect(dailyInterest(data, 100, 1e9)).toBe(0);
    expect(dailyInterest(data, 0, 1e9)).toBe(0);
  });

  it('한도를 넘는 잔액에는 이자가 없다', () => {
    expect(dailyInterest(data, 8000, 5000)).toBe(25);
  });
});

describe('예금 한도', () => {
  it('G1 5천, G2 3만', () => {
    const s = fresh();
    expect(depositCap(s, data)).toBe(5000);
    s.player.gradeId = 'grade.g2';
    expect(depositCap(s, data)).toBe(30_000);
  });

  it('더 넣을 수 있는 금액 = min(한도 − 잔액, 현금)', () => {
    const s = fresh(3000);
    expect(depositRoom(s, data)).toBe(3000);
    s.bank.deposit = 4000;
    expect(depositRoom(s, data)).toBe(1000);
  });
});

describe('입출금', () => {
  it('넣고 빼면 현금과 예금이 옮겨지고 하루 수입·지출에는 들어가지 않는다', () => {
    let s = fresh(1000);
    s = reduce(s, deposit(600), data).state;
    expect([s.player.money, s.bank.deposit]).toEqual([400, 600]);
    const r = reduce(s, withdraw(100), data);
    expect([r.state.player.money, r.state.bank.deposit]).toEqual([500, 500]);
    expect(r.state.today).toEqual({ earned: 0, spent: 0 });
    expect(r.events).toEqual([{ type: 'bank/withdrew', amount: 100, balance: 500 }]);
  });

  it.each([
    ['0냥 넣기', deposit(0), 'invalid-amount'],
    ['소수 넣기', deposit(1.5), 'invalid-amount'],
    ['현금보다 많이', deposit(20_000), 'not-enough-money'],
    ['한도 초과', deposit(5001), 'deposit-cap'],
    ['예금보다 많이 빼기', withdraw(1), 'not-enough-deposit'],
    ['음수 빼기', withdraw(-5), 'invalid-amount'],
  ] as const)('거부: %s', (_, action, reason) => {
    const s0 = fresh();
    const { state, events } = reduce(s0, action, data);
    expect(state).toBe(s0);
    expect(events[0]).toMatchObject({ type: 'action/rejected', reason });
  });
});

describe('정산 이자', () => {
  it('자고 나면 이자가 예금에 붙고 리포트·통계에 남는다', () => {
    let s = fresh();
    s = reduce(s, deposit(5000), data).state;
    s = reduce(s, { type: 'day/sleep' }, data).state;
    expect(s.bank.deposit).toBe(5025);
    expect(s.lastReport?.interest).toBe(25);
    expect(s.lastReport?.earned).toBe(25);
    expect(s.lastReport?.deposit).toBe(5025);
    expect(s.stats['income.interest']).toBe(25);
  });

  it('이자로 한도를 넘을 수는 있지만, 넘은 부분에는 이자가 붙지 않는다', () => {
    let s = fresh();
    s = reduce(s, deposit(5000), data).state;
    s = reduce(s, { type: 'day/sleep' }, data).state;
    s = reduce(s, { type: 'day/sleep' }, data).state;
    expect(s.bank.deposit).toBe(5050);
    // 한도가 찼으므로 더 넣을 수 없다
    expect(reduce(s, deposit(1), data).events[0]).toMatchObject({ reason: 'deposit-cap' });
  });
});
