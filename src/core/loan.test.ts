/** M3-08: 대출 — 한도(순자산 × 비율 × 신용), 단리 이자·이자 상한, 갚기(이자부터), 기한·연체·신용 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { borrowRoom, creditTier, loanCap, loanOwed, loanRate, nightlyLoanInterest } from './loan';
import { reduce } from './reducer';
import { netWorth } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const L = data.bank.loan;

const fresh = (money = 20_000, grade = 'grade.g3'): GameState => {
  const s = createInitialState(data, { seed: 'loan', now: 0 });
  s.player.gradeId = grade;
  s.player.money = money;
  return s;
};
const act = (s: GameState, a: Action) => reduce(s, a, data);
const run = (s: GameState, ...actions: Action[]) => actions.reduce((x, a) => act(x, a).state, s);
const reason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const sleep = (s: GameState, days = 1) => {
  let x = s;
  for (let i = 0; i < days; i++) x = act(x, { type: 'day/sleep' }).state;
  return x;
};

describe('빌리기', () => {
  it('G3 전에는 잠겨 있다', () => {
    expect(reason(act(fresh(20_000, 'grade.g2'), { type: 'bank/borrow', amount: 5000 }))).toBe(
      'locked',
    );
  });

  it('한도 = 순자산 × 비율 × 신용 배율이고, 빌려도 순자산·한도가 그대로다', () => {
    const s = fresh();
    const cap = loanCap(s, data);
    expect(cap).toBe(Math.floor(netWorth(s, data) * 0.5 * creditTier(s, data).capMul));
    const after = run(s, { type: 'bank/borrow', amount: 6000 });
    expect(after.player.money).toBe(26_000);
    expect(netWorth(after, data)).toBe(netWorth(s, data));
    expect(loanCap(after, data)).toBe(cap);
    expect(borrowRoom(after, data)).toBe(cap - 6000);
    expect(after.bank.loan).toMatchObject({ principal: 6000, interest: 0, startDay: 1 });
    expect(after.bank.loan!.dueDay).toBe(1 + L.termDays - 1);
    expect(after.today.earned).toBe(0);
  });

  it('한도를 넘거나 최소 금액보다 적으면 거부한다', () => {
    const s = fresh();
    expect(reason(act(s, { type: 'bank/borrow', amount: loanCap(s, data) + 1 }))).toBe('loan-cap');
    expect(reason(act(s, { type: 'bank/borrow', amount: L.minAmount - 1 }))).toBe('invalid-amount');
  });
});

describe('이자와 갚기', () => {
  it('밤마다 원금 × 이율(단리)이 이자로 쌓이고, 원금 × 상한까지만 붙는다', () => {
    const s = run(fresh(), { type: 'bank/borrow', amount: 10_000 });
    const one = sleep(s);
    const daily = Math.floor(10_000 * loanRate(s, data));
    expect(one.bank.loan!.interest).toBe(daily);
    expect(one.lastReport!.loanInterest).toBe(daily);
    expect(sleep(one).bank.loan!.interest).toBe(2 * daily);
    const long = sleep(s, 120);
    expect(long.bank.loan!.interest).toBe(Math.floor(10_000 * L.interestCap));
    expect(nightlyLoanInterest(long, data)).toBe(0);
  });

  it('갚을 때는 이자부터, 갚는 돈은 지출로 세지 않는다(이자는 붙는 밤에 셈). 다 갚으면 대출이 없어진다', () => {
    const s = sleep(run(fresh(), { type: 'bank/borrow', amount: 10_000 }), 2);
    const interest = s.bank.loan!.interest;
    const part = act(s, { type: 'bank/repay', amount: interest + 1000 }).state;
    expect(part.bank.loan).toMatchObject({ interest: 0, principal: 9000 });
    expect(part.today.spent).toBe(0);
    expect(part.player.money).toBe(s.player.money - interest - 1000);
    expect(reason(act(part, { type: 'bank/repay', amount: 9001 }))).toBe('invalid-amount');
    const done = act(part, { type: 'bank/repay', amount: 9000 });
    expect(done.state.bank.loan).toBeNull();
    expect(reason(act(done.state, { type: 'bank/repay', amount: 1 }))).toBe('no-loan');
  });

  it('현금이 모자라면 갚을 수 없다', () => {
    const s = structuredClone(run(fresh(), { type: 'bank/borrow', amount: 5000 }));
    s.player.money = 100;
    expect(reason(act(s, { type: 'bank/repay', amount: 500 }))).toBe('not-enough-money');
  });
});

describe('기한·신용', () => {
  it('기한 안에 다 갚으면 신용이 오르고(같은 날 갚으면 그대로), 한도·이율이 좋아진다', () => {
    const start = fresh();
    const same = run(
      start,
      { type: 'bank/borrow', amount: 5000 },
      { type: 'bank/repay', amount: 5000 },
    );
    expect(same.bank.credit).toBe(L.credit.start);
    const s = sleep(run(start, { type: 'bank/borrow', amount: 5000 }));
    const r = act(s, { type: 'bank/repay', amount: loanOwed(s.bank.loan) });
    expect(r.state.bank.credit).toBe(L.credit.start + 1);
    expect(r.events[0]).toMatchObject({ type: 'bank/repaid', creditUp: L.credit.start + 1 });
    expect(loanRate(r.state, data)).toBeLessThan(loanRate(start, data));
    expect(loanCap(r.state, data)).toBeGreaterThan(loanCap(start, data) * 0.99);
  });

  it('기한을 넘기면 신용이 내려가고 기한이 미뤄지며, 그 대출을 다 갚아도 신용이 오르지 않는다', () => {
    const s = run(fresh(), { type: 'bank/borrow', amount: 5000 });
    const due = s.bank.loan!.dueDay;
    const before = sleep(s, due - 1);
    expect(before.bank.credit).toBe(L.credit.start);
    const late = sleep(before);
    expect(late.lastReport!.loanOverdue).toBe(true);
    expect(late.bank.credit).toBe(L.credit.start - 1);
    expect(late.bank.loan).toMatchObject({ overdue: true, dueDay: due + L.termDays });
    const paid = act(late, { type: 'bank/repay', amount: loanOwed(late.bank.loan) }).state;
    expect(paid.bank.credit).toBe(L.credit.start - 1);
    expect(loanCap(paid, data)).toBeLessThan(loanCap(fresh(), data));
  });

  it('신용은 가장 낮은 단계 밑으로 내려가지 않는다(압류·게임 오버 없음)', () => {
    let s = run(fresh(), { type: 'bank/borrow', amount: 5000 });
    s = sleep(s, L.termDays * 5);
    expect(s.bank.credit).toBe(0);
    expect(s.bank.loan).not.toBeNull();
    expect(s.player.money).toBe(25_000);
  });
});
