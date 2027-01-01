/**
 * 일일 정산 단계 목록 (PLAN §4.2). 번호 순서대로 실행한다.
 * 1 가게 자동 판매(M3) · 2 일꾼 생산(M4), 설비 생산(M6) · 3 작물 성장(M3) · 4 신선도 · 5 이자(M1-08)
 * 6 임대료·임금(M3~) · 7 시세 갱신 · 8 날씨·소문(M2) · 9 의뢰(M2) · 10 리포트(settleDay 끝)
 */
import { interestStep } from './bank';
import { loanStep } from './loan';
import { cropStep } from './farm';
import { marketStep } from './market';
import { questStep } from './quests';
import { shopSalesStep, shopUpkeepStep } from './shop';
import { tradeStep } from './trade';
import { workersStep, workersWageStep } from './workers';
import { worksMakeStep, worksMoneyStep } from './works';
import { petSlotStep } from './pets';
import { postStep } from './postWork';
import { innStep } from './together';
import { freshnessStep, type SettleStep } from './time';

export const SETTLE_STEPS: readonly SettleStep[] = [
  innStep,
  shopSalesStep,
  workersStep,
  worksMakeStep,
  postStep,
  petSlotStep,
  cropStep,
  freshnessStep,
  interestStep,
  loanStep,
  shopUpkeepStep,
  workersWageStep,
  worksMoneyStep,
  tradeStep,
  marketStep,
  questStep,
];
