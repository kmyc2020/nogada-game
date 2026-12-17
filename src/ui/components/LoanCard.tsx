import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import {
  borrowRoom,
  creditTier,
  isLoanUnlocked,
  loanCap,
  loanOwed,
  loanRate,
  nightlyLoanInterest,
} from '../../core/loan';
import { statValue } from '../../core/progression';
import type { GameState } from '../../core/state';
import { STAT } from '../../core/statIds';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';

const t = text.town;
const pct = (rate: number) => String(Math.round(rate * 10000) / 100);

/** 대출 카드(M3-08): 신용·한도·이율, 빌린 돈·기한, 빌리기·갚기 */
export function LoanCard({
  state,
  data,
  rejected,
  onNotice,
}: {
  state: GameState;
  data: GameData;
  rejected(events: GameEvent[]): boolean;
  onNotice(notice: { message: string } | null): void;
}) {
  const { game } = useGameContext();
  const [amount, setAmount] = useState(0);
  if (!isLoanUnlocked(state, data)) {
    return (
      <section class="card stack" data-testid="loan-card">
        <h2 class="card__title">{t.loanTitle}</h2>
        <p class="muted">{t.loanLocked}</p>
      </section>
    );
  }
  const loan = state.bank.loan;
  const owed = loanOwed(loan);
  const room = borrowRoom(state, data);
  const tier = creditTier(state, data);
  const n = Math.max(0, Math.floor(amount) || 0);

  const borrow = () => {
    const events = game.dispatch({ type: 'bank/borrow', amount: n });
    if (rejected(events)) return;
    onNotice({ message: t.borrowed(formatMoney(n)) });
    setAmount(0);
  };
  const repay = () => {
    const events = game.dispatch({ type: 'bank/repay', amount: n });
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'bank/repaid');
    const up =
      done?.type === 'bank/repaid' && done.creditUp !== undefined
        ? data.bank.loan.credit.tiers[done.creditUp]?.name
        : undefined;
    onNotice({
      message: up ? `${t.repaid(formatMoney(n))} ${t.creditUp(up)}` : t.repaid(formatMoney(n)),
    });
    setAmount(0);
  };

  return (
    <section class="card stack" data-testid="loan-card">
      <h2 class="card__title">{t.loanTitle}</h2>
      <p class="muted">{t.loanHelp}</p>
      <dl class="kv">
        <dt>{t.credit}</dt>
        <dd data-testid="loan-credit">{tier.name}</dd>
        <dt>{t.loanRate}</dt>
        <dd data-testid="loan-rate">{pct(loanRate(state, data))}%</dd>
        <dt>{t.loanCap}</dt>
        <dd data-testid="loan-cap">{formatMoney(loanCap(state, data))}</dd>
        <dt>{t.loanRoom}</dt>
        <dd data-testid="loan-room">{formatMoney(room)}</dd>
      </dl>
      <p class="muted">
        {t.loanCapHelp(pct(statValue(state, data, STAT.bankLoanRatio) * tier.capMul))}
        {tier.note ? ` ${tier.note}` : ''}
      </p>
      {loan ? (
        <dl class="kv" data-testid="loan-status">
          <dt>{t.loanPrincipal}</dt>
          <dd>{formatMoney(loan.principal)}</dd>
          <dt>{t.loanInterest}</dt>
          <dd>{formatMoney(loan.interest)}</dd>
          <dt>{t.loanOwed}</dt>
          <dd data-testid="loan-owed">
            <strong>{formatMoney(owed)}</strong>
          </dd>
          <dt>{t.loanDue}</dt>
          <dd data-testid="loan-due">{t.loanDueDay(loan.dueDay, loan.dueDay - state.clock.day)}</dd>
          <dt>{t.loanTonight}</dt>
          <dd>{formatMoney(nightlyLoanInterest(state, data))}</dd>
        </dl>
      ) : (
        <p class="muted">{t.loanNone}</p>
      )}
      {loan?.overdue && <p class="notice notice--warn">{t.loanOverdueNote}</p>}
      <label class="field" for="loan-amount">
        <span class="field__label">{t.amount}</span>
      </label>
      <div class="stepper">
        <input
          id="loan-amount"
          class="stepper__input stepper__input--wide"
          type="number"
          inputMode="numeric"
          min={0}
          value={n}
          data-testid="loan-amount"
          onInput={(e) => setAmount(Number(e.currentTarget.value))}
        />
        <button type="button" class="button" onClick={() => setAmount(room)}>
          {t.fillBorrow}
        </button>
        {loan && (
          <button
            type="button"
            class="button"
            onClick={() => setAmount(Math.min(owed, Math.max(0, state.player.money)))}
          >
            {t.fillRepay}
          </button>
        )}
      </div>
      <p class="muted">{t.loanMin(formatMoney(data.bank.loan.minAmount))}</p>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={n < data.bank.loan.minAmount || n > room}
          onClick={borrow}
          data-testid="loan-borrow"
        >
          {t.borrowButton}
        </button>
        <button
          type="button"
          class="button"
          disabled={!loan || n <= 0 || n > owed}
          onClick={repay}
          data-testid="loan-repay"
        >
          {t.repayButton}
        </button>
      </div>
    </section>
  );
}
