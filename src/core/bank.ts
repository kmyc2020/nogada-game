/**
 * 은행: 자유예금 (PLAN §4.4)·정기예금(M2-07). 대출은 M3.
 *   한도(능력치 bank.depositCap)는 자유예금 + 정기예금 원금의 합에 걸린다.
 *   정기예금: 원금 × 하루 이율 × 일수(단리, 내림)를 만기 정산 때 원금과 함께 현금으로. 중도 해지는 원금만.
 *   이자 = Σ_k 구간 이율_k × (구간 k에 속한 잔액),  한도(능력치 bank.depositCap)를 넘는 잔액에는 이자 없음
 *   이자는 예금에 붙는다(복리). 냥 단위로 내림.
 */
import type { GameData } from '../data';
import { isUnlocked, statValue } from './progression';
import type { GameState, TermDeposit } from './state';
import { STAT } from './statIds';
import type { SettleStep } from './time';

export function isBankUnlocked(state: GameState, data: GameData): boolean {
  return isUnlocked(state, data, data.bank.deposit.unlock);
}

/** 현재 등급의 예금 한도(냥) */
export function depositCap(state: GameState, data: GameData): number {
  return Math.floor(statValue(state, data, STAT.bankDepositCap));
}

/** 정기예금 원금 합 */
export function termTotal(state: GameState): number {
  return state.bank.terms.reduce((n, t) => n + t.amount, 0);
}

/** 한도 안에서 더 맡길 수 있는 금액(현금은 보지 않음) */
export function capRoom(state: GameState, data: GameData): number {
  return Math.max(0, depositCap(state, data) - state.bank.deposit - termTotal(state));
}

/** 지금 자유예금에 더 넣을 수 있는 금액(현금과 한도 중 작은 쪽) */
export function depositRoom(state: GameState, data: GameData): number {
  return Math.max(0, Math.min(capRoom(state, data), state.player.money));
}

export function isTermUnlocked(state: GameState, data: GameData): boolean {
  return isUnlocked(state, data, data.bank.term.unlock);
}

/** 정기예금 만기 이자(냥, 내림) */
export function termInterest(term: Pick<TermDeposit, 'amount' | 'dailyRate' | 'days'>): number {
  return Math.floor(term.amount * term.dailyRate * term.days);
}

/** 이날의 정산에서 만기된다 */
export function termMaturityDay(term: Pick<TermDeposit, 'startDay' | 'days'>): number {
  return term.startDay + term.days - 1;
}

/** 잔액에 대한 하루 이자(냥, 내림) */
export function dailyInterest(data: GameData, balance: number, cap: number): number {
  let left = Math.max(0, Math.min(balance, cap));
  let floor = 0;
  let total = 0;
  for (const tier of data.bank.deposit.tiers) {
    if (left <= 0) break;
    const width = tier.upTo === null ? left : Math.max(0, tier.upTo - floor);
    const inTier = Math.min(left, width);
    total += inTier * tier.dailyRate;
    left -= inTier;
    if (tier.upTo !== null) floor = tier.upTo;
  }
  return Math.floor(total);
}

/** 5. 이자: 예금 이자를 예금에 더하고 리포트에 적는다 */
export const interestStep: SettleStep = {
  order: 5,
  name: '이자',
  run(draft, { data, report }) {
    const interest = dailyInterest(data, draft.bank.deposit, depositCap(draft, data));
    if (interest > 0) {
      draft.bank.deposit += interest;
      draft.stats['income.interest'] = (draft.stats['income.interest'] ?? 0) + interest;
      report.interest += interest;
    }
    // 정기예금 만기: 원금 + 이자를 현금으로
    const due = draft.bank.terms.filter((t) => termMaturityDay(t) <= report.day);
    if (due.length === 0) return;
    draft.bank.terms = draft.bank.terms.filter((t) => termMaturityDay(t) > report.day);
    for (const term of due) {
      const earned = termInterest(term);
      draft.player.money += term.amount + earned;
      draft.stats['income.interest'] = (draft.stats['income.interest'] ?? 0) + earned;
      report.interest += earned;
      report.termsMatured.push({
        productId: term.productId,
        amount: term.amount,
        interest: earned,
      });
    }
  },
};
