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
    expect(r.state.today).toEqual({
      earned: 0,
      spent: 0,
      jobs: {},
      fame: {},
      nightBoat: false,
      graft: false,
      named: false,
    });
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

describe('정기예금 (M2-07)', () => {
  const g2 = (money = 50_000): GameState => {
    const s = fresh(money);
    s.player.gradeId = 'grade.g2';
    return s;
  };
  const open = (productId: string, amount: number) => ({
    type: 'bank/term-open' as const,
    productId,
    amount,
  });
  const sleepN = (s: GameState, n: number) => {
    for (let i = 0; i < n; i++) s = reduce(s, { type: 'day/sleep' }, data).state;
    return s;
  };

  it('좌판상부터 가입할 수 있고, 최소 금액·계좌 수·현금을 확인한다', () => {
    expect(reduce(fresh(), open('term.week', 1000), data).events[0]).toMatchObject({
      reason: 'locked',
    });
    const s = g2();
    expect(reduce(s, open('term.week', 999), data).events[0]).toMatchObject({
      reason: 'invalid-amount',
    });
    expect(reduce(s, open('term.nope', 1000), data).events[0]).toMatchObject({
      reason: 'unknown-term',
    });
    expect(reduce(g2(500), open('term.week', 1000), data).events[0]).toMatchObject({
      reason: 'not-enough-money',
    });
    let t = s;
    for (let i = 0; i < data.bank.term.maxAccounts; i++)
      t = reduce(t, open('term.week', 1000), data).state;
    expect(reduce(t, open('term.week', 1000), data).events[0]).toMatchObject({
      reason: 'term-limit',
    });
  });

  it('자유예금과 정기예금 원금의 합이 예금 한도를 넘을 수 없다', () => {
    let s = g2(100_000);
    const cap = depositCap(s, data);
    s = reduce(s, deposit(cap - 5000), data).state;
    expect(reduce(s, open('term.month', 6000), data).events[0]).toMatchObject({
      reason: 'deposit-cap',
    });
    s = reduce(s, open('term.month', 5000), data).state;
    expect(depositRoom(s, data)).toBe(0);
    expect(reduce(s, deposit(1), data).events[0]).toMatchObject({ reason: 'deposit-cap' });
  });

  it('만기 정산에서 원금 + 단리 이자를 현금으로 받고, 이자는 수입·리포트에 들어간다', () => {
    const product = data.termProductById['term.week']!;
    let s = reduce(g2(), open('term.week', 10_000), data).state;
    expect(s.player.money).toBe(40_000);
    expect(s.bank.terms).toEqual([
      {
        id: 1,
        productId: 'term.week',
        amount: 10_000,
        dailyRate: product.dailyRate,
        days: product.days,
        startDay: 1,
      },
    ]);
    s = sleepN(s, product.days - 1);
    expect(s.bank.terms).toHaveLength(1);
    expect(s.player.money).toBe(40_000);
    s = reduce(s, { type: 'day/sleep' }, data).state;
    const interest = Math.floor(10_000 * product.dailyRate * product.days);
    expect(s.bank.terms).toHaveLength(0);
    expect(s.player.money).toBe(40_000 + 10_000 + interest);
    expect(s.lastReport!.termsMatured).toEqual([
      { productId: 'term.week', amount: 10_000, interest },
    ]);
    expect(s.lastReport!.interest).toBe(interest);
    expect(s.lastReport!.earned).toBe(interest);
    expect(s.stats['income.interest']).toBe(interest);
  });

  it('길게 묶을수록 이율이 높고, 같은 기간이면 자유예금보다 더 받는다', () => {
    const products = data.bank.term.products;
    for (let i = 1; i < products.length; i++) {
      expect(products[i]!.dailyRate).toBeGreaterThanOrEqual(products[i - 1]!.dailyRate);
    }
    // 1만 냥을 7일: 자유예금(복리, 첫 구간) vs 7일 정기예금
    let free = reduce(g2(), deposit(10_000), data).state;
    free = sleepN(free, 7);
    let term = reduce(g2(), open('term.week', 10_000), data).state;
    term = sleepN(term, 7);
    expect(term.player.money + term.bank.deposit).toBeGreaterThan(
      free.player.money + free.bank.deposit,
    );
  });

  it('중도 해지는 원금만 돌려주고, 계좌 번호는 다시 쓰지 않는다', () => {
    let s = reduce(g2(), open('term.month', 5000), data).state;
    s = sleepN(s, 10);
    const before = s.player.money;
    const r = reduce(s, { type: 'bank/term-cancel', termId: 1 }, data);
    expect(r.events[0]).toMatchObject({ type: 'bank/term-cancelled', amount: 5000 });
    expect(r.state.player.money).toBe(before + 5000);
    expect(r.state.bank.terms).toHaveLength(0);
    expect(reduce(r.state, { type: 'bank/term-cancel', termId: 1 }, data).events[0]).toMatchObject({
      reason: 'unknown-term',
    });
    const again = reduce(r.state, open('term.week', 1000), data).state;
    expect(again.bank.terms[0]!.id).toBe(2);
  });

  it('가입한 뒤 데이터 이율이 바뀌어도 이미 든 계좌는 가입 때 이율로 받는다', () => {
    let s = reduce(g2(), open('term.week', 10_000), data).state;
    const changed = structuredClone(data) as typeof data;
    (changed.termProductById['term.week'] as { dailyRate: number }).dailyRate = 0.05;
    for (let i = 0; i < 7; i++) s = reduce(s, { type: 'day/sleep' }, changed).state;
    expect(s.lastReport!.termsMatured[0]!.interest).toBe(
      Math.floor(10_000 * data.termProductById['term.week']!.dailyRate * 7),
    );
  });
});
