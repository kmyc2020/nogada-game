/**
 * 대출 (M3-08, PLAN §대출).
 *   한도 = 순자산 × 능력치 bank.loanRatio(등급) × 신용 배율. 빌린 돈은 순자산에서 빠지므로 빌려도 한도가 늘지 않는다.
 *   하루 이자 = 원금 × (이율 + 신용 가산), 단리, 내림. 쌓인 이자는 원금 × interestCap까지만 붙는다(빚이 끝없이 불지 않음).
 *   갚을 때는 이자부터. 이자는 붙는 밤에 비용(정산 리포트)으로 세고, 갚는 돈은 현금 이동.
 *   기한(빌린 날부터 termDays번째 정산)까지 다 갚지 않으면 신용 한 단계 내림·기한을 termDays 미룸. 압류·게임 오버 없음.
 *   기한 안에 다 갚으면(하룻밤 이상 빌렸을 때) 신용 한 단계 오름.
 */
import type { CreditTier, GameData } from '../data';
import { isUnlocked, statValue } from './progression';
import { netWorth } from './selectors';
import type { GameState, Loan } from './state';
import { STAT } from './statIds';
import type { SettleStep } from './time';

export function isLoanUnlocked(state: GameState, data: GameData): boolean {
  return isUnlocked(state, data, data.bank.loan.unlock);
}

export function creditTier(state: GameState, data: GameData): CreditTier {
  const tiers = data.bank.loan.credit.tiers;
  return tiers[Math.max(0, Math.min(tiers.length - 1, state.bank.credit))]!;
}

/** 지금 신용의 하루 이율 */
export function loanRate(state: GameState, data: GameData): number {
  return Math.max(0, data.bank.loan.dailyRate + creditTier(state, data).rateAdd);
}

/** 갚을 돈(원금 + 쌓인 이자) */
export function loanOwed(loan: Loan | null): number {
  return loan ? loan.principal + loan.interest : 0;
}

/** 대출 한도(갚을 돈 합계의 상한, 냥) */
export function loanCap(state: GameState, data: GameData): number {
  const base = Math.max(0, netWorth(state, data));
  return Math.floor(
    base * statValue(state, data, STAT.bankLoanRatio) * creditTier(state, data).capMul,
  );
}

/** 지금 더 빌릴 수 있는 돈 */
export function borrowRoom(state: GameState, data: GameData): number {
  return Math.max(0, loanCap(state, data) - loanOwed(state.bank.loan));
}

/** 오늘 밤 붙을 이자(이자 상한 반영) */
export function nightlyLoanInterest(state: GameState, data: GameData): number {
  const loan = state.bank.loan;
  if (!loan || loan.principal <= 0) return 0;
  const room = Math.max(0, Math.floor(loan.principal * data.bank.loan.interestCap) - loan.interest);
  return Math.min(room, Math.floor(loan.principal * loanRate(state, data)));
}

/** 정산 5단계(예금 이자 다음): 대출 이자, 기한 넘김 */
export const loanStep: SettleStep = {
  order: 5,
  name: '대출 이자',
  run(draft, { data, report }) {
    const loan = draft.bank.loan;
    if (!loan) return;
    const interest = nightlyLoanInterest(draft, data);
    if (interest > 0) {
      loan.interest += interest;
      report.loanInterest = interest;
      draft.stats['spent.loanInterest'] = (draft.stats['spent.loanInterest'] ?? 0) + interest;
    }
    if (report.day >= loan.dueDay && loanOwed(loan) > 0) {
      draft.bank.credit = Math.max(0, draft.bank.credit - 1);
      loan.dueDay = report.day + data.bank.loan.termDays;
      loan.overdue = true;
      report.loanOverdue = true;
      draft.stats['loan.overdue'] = (draft.stats['loan.overdue'] ?? 0) + 1;
    }
  },
};
