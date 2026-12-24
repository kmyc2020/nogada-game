/** 은행: 지갑과 금고 사이로 돈을 옮긴다. 정기예금·대출은 옆 탭 */
import { useState } from 'preact/hooks';
import {
  capRoom,
  dailyInterest,
  depositCap,
  depositRoom,
  isTermUnlocked,
  termInterest,
  termMaturityDay,
} from '../../core/bank';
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
import { windowText } from '../windowText';
import {
  Amount,
  Chip,
  conditionText,
  Detail,
  Help,
  Meter,
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';
import { townText } from '../townText';

const t = townText.town;
const tb = windowText.bank;
const percentOf = (rate: number) => String(Math.round(rate * 1000) / 10);
const pct = (rate: number) => String(Math.round(rate * 10000) / 100);

type P = { state: GameState; data: GameData };

export function BankWindow({ state, data }: WindowProps) {
  const [tab, setTab] = useState<'deposit' | 'term' | 'loan'>('deposit');
  return (
    <>
      <Tabs
        tabs={[
          { id: 'deposit', emoji: '🐷', label: tb.tabs.deposit },
          { id: 'term', emoji: '⏳', label: tb.tabs.term },
          { id: 'loan', emoji: '📝', label: tb.tabs.loan },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'deposit' && <Deposit state={state} data={data} />}
      {tab === 'term' && <Term state={state} data={data} />}
      {tab === 'loan' && <Loan state={state} data={data} />}
    </>
  );
}

function Deposit({ state, data }: P) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [amount, setAmount] = useState(0);
  const cap = depositCap(state, data);
  const deposit = state.bank.deposit;
  const room = depositRoom(state, data);
  const max = Math.max(room, deposit);
  const n = Math.max(0, Math.floor(amount) || 0);
  const rates = data.bank.deposit.tiers
    .map((tier) =>
      tier.upTo === null
        ? t.rateRest(percentOf(tier.dailyRate))
        : t.rateUpTo(percentOf(tier.dailyRate), formatMoney(tier.upTo)),
    )
    .join(', ');
  const run = (type: 'bank/deposit' | 'bank/withdraw') => {
    if (rejected(game.dispatch({ type, amount: n }))) return;
    say(type === 'bank/deposit' ? t.deposited(formatMoney(n)) : t.withdrew(formatMoney(n)));
    setAmount(0);
  };
  return (
    <section class="stack" data-testid="bank-card">
      <div class="purses">
        <button type="button" class="purse" onClick={() => setAmount(room)} data-testid="fill-in">
          <span aria-hidden="true">👛</span>
          <small>{tb.purse}</small>
          <strong>{formatMoney(state.player.money)}</strong>
        </button>
        <span class="purses__arrow" aria-hidden="true">
          ⇄
        </span>
        <button
          type="button"
          class="purse"
          onClick={() => setAmount(deposit)}
          data-testid="fill-out"
        >
          <span aria-hidden="true">🏦</span>
          <small>{tb.vault}</small>
          <strong data-testid="bank-deposit-balance">{formatMoney(deposit)}</strong>
        </button>
      </div>
      <Meter value={deposit} max={cap} label={t.cap} tone="good" />
      <p class="muted small center">
        {t.cap} <span data-testid="bank-cap">{formatMoney(cap)}</span> ·{' '}
        {tb.interest(formatMoney(dailyInterest(data, deposit, cap)))}
      </p>
      <Amount
        value={n}
        min={0}
        max={Math.max(1, max)}
        wide
        onChange={setAmount}
        label={t.amount}
        testId="bank-amount"
      />
      <div class="button-row button-row--big">
        <button
          type="button"
          class="button button--primary"
          disabled={n <= 0 || n > room}
          onClick={() => run('bank/deposit')}
          data-testid="bank-deposit"
        >
          ⬇️ {t.depositButton}
        </button>
        <button
          type="button"
          class="button"
          disabled={n <= 0 || n > deposit}
          onClick={() => run('bank/withdraw')}
          data-testid="bank-withdraw"
        >
          ⬆️ {t.withdrawButton}
        </button>
      </div>
      <Help>
        <p>{t.rates(rates)}</p>
      </Help>
    </section>
  );
}

function Term({ state, data }: P) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const term = data.bank.term;
  const [productId, setProductId] = useState(term.products[0]?.id ?? '');
  const [amount, setAmount] = useState(term.minAmount);
  const [cancelling, setCancelling] = useState<number | null>(null);
  if (!isTermUnlocked(state, data))
    return (
      <p class="empty" data-testid="term-locked">
        🔒 {conditionText(data, term.unlock)}
      </p>
    );
  const product = data.termProductById[productId] ?? term.products[0]!;
  const n = Math.max(0, Math.floor(amount) || 0);
  const day = state.clock.day;
  const room = Math.min(capRoom(state, data), state.player.money);
  const full = state.bank.terms.length >= term.maxAccounts;
  const open = () => {
    const events = game.dispatch({ type: 'bank/term-open', productId: product.id, amount: n });
    if (rejected(events)) return;
    say(
      t.termOpened(
        product.name,
        formatMoney(n),
        termMaturityDay({ startDay: day, days: product.days }),
      ),
    );
    setAmount(term.minAmount);
  };
  const cancel = (termId: number) => {
    const target = state.bank.terms.find((x) => x.id === termId);
    const events = game.dispatch({ type: 'bank/term-cancel', termId });
    setCancelling(null);
    if (!rejected(events) && target) say(t.termCancelled(formatMoney(target.amount)));
  };
  return (
    <section class="stack" data-testid="term-card">
      <Tiles label={t.termPick} testId="term-products">
        {term.products.map((p) => (
          <Tile
            key={p.id}
            emoji="📜"
            name={p.name}
            sub={t.termProduct(percentOf(p.dailyRate))}
            tone="up"
            selected={p.id === product.id}
            onPick={() => setProductId(p.id)}
            testId={`term-product-${p.id}`}
          />
        ))}
      </Tiles>
      <Detail emoji="📜" title={product.name} still>
        <Amount
          value={n}
          min={term.minAmount}
          max={Math.max(term.minAmount, room)}
          wide
          onChange={setAmount}
          label={t.termAmount(formatMoney(term.minAmount))}
          testId="term-amount"
          allLabel={t.termFill}
        />
        <button
          type="button"
          class="button button--primary button--go"
          disabled={n < term.minAmount || n > room || full}
          onClick={open}
          data-testid="term-open"
        >
          {t.termOpen}
        </button>
        <p class="muted small center" data-testid="term-preview">
          {t.termPreview(
            termMaturityDay({ startDay: day, days: product.days }),
            formatMoney(
              termInterest({ amount: n, dailyRate: product.dailyRate, days: product.days }),
            ),
          )}
        </p>
      </Detail>
      <h3 class="section-title">{t.termAccounts(state.bank.terms.length, term.maxAccounts)}</h3>
      {state.bank.terms.length > 0 && (
        <ul class="notes" data-testid="term-list">
          {state.bank.terms.map((x) => {
            const due = termMaturityDay(x);
            return (
              <li key={x.id} class="note" data-testid={`term-${x.id}`}>
                <strong>
                  {t.termRow(
                    data.termProductById[x.productId]?.name ?? x.productId,
                    formatMoney(x.amount),
                  )}
                </strong>
                <span class="muted">
                  {t.termDue(due, Math.max(0, due - day), formatMoney(termInterest(x)))}
                </span>
                {cancelling === x.id ? (
                  <div class="button-row">
                    <button
                      type="button"
                      class="button button--danger"
                      onClick={() => cancel(x.id)}
                      data-testid={`term-cancel-confirm-${x.id}`}
                    >
                      {t.termCancelConfirm}
                    </button>
                    <button type="button" class="button" onClick={() => setCancelling(null)}>
                      {t.termCancelKeep}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    class="button"
                    onClick={() => setCancelling(x.id)}
                    data-testid={`term-cancel-${x.id}`}
                  >
                    {t.termCancel}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Help>
        <p>{t.termIntro}</p>
      </Help>
    </section>
  );
}

/** 대출(M3-08) */
function Loan({ state, data }: P) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [amount, setAmount] = useState(0);
  if (!isLoanUnlocked(state, data))
    return (
      <p class="empty" data-testid="loan-locked">
        🔒 {t.loanLocked}
      </p>
    );
  const loan = state.bank.loan;
  const owed = loanOwed(loan);
  const room = borrowRoom(state, data);
  const tier = creditTier(state, data);
  const n = Math.max(0, Math.floor(amount) || 0);
  const left = loan ? loan.dueDay - state.clock.day : 0;
  const borrow = () => {
    if (rejected(game.dispatch({ type: 'bank/borrow', amount: n }))) return;
    say(t.borrowed(formatMoney(n)));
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
    say(up ? `${t.repaid(formatMoney(n))} ${t.creditUp(up)}` : t.repaid(formatMoney(n)));
    setAmount(0);
  };
  return (
    <section class="stack" data-testid="loan-card">
      <div class="chips">
        <Chip>
          🤝 <span data-testid="loan-credit">{tier.name}</span>
        </Chip>
        <Chip>
          {t.loanRate} <span data-testid="loan-rate">{pct(loanRate(state, data))}%</span>
        </Chip>
        <Chip>
          {t.loanRoom} <span data-testid="loan-room">{formatMoney(room)}</span>
        </Chip>
      </div>
      {loan ? (
        <div class="note" data-testid="loan-status">
          <strong>
            {t.loanOwed} <span data-testid="loan-owed">{formatMoney(owed)}</span>
          </strong>
          <span class={left <= 1 ? 'down' : 'muted'} data-testid="loan-due">
            {t.loanDueDay(loan.dueDay, left)}
          </span>
          <span class="muted">
            {t.loanTonight} {formatMoney(nightlyLoanInterest(state, data))}
          </span>
          {loan.overdue && <p class="notice notice--warn">{t.loanOverdueNote}</p>}
        </div>
      ) : (
        <p class="muted center">{t.loanNone}</p>
      )}
      <Amount
        value={n}
        min={0}
        max={Math.max(1, room, Math.min(owed, state.player.money))}
        wide
        onChange={setAmount}
        label={t.amount}
        testId="loan-amount"
      />
      <div class="button-row">
        <button
          type="button"
          class="button"
          onClick={() => setAmount(room)}
          data-testid="loan-fill-borrow"
        >
          {t.fillBorrow}
        </button>
        {loan && (
          <button
            type="button"
            class="button"
            onClick={() => setAmount(Math.min(owed, Math.max(0, state.player.money)))}
            data-testid="loan-fill-repay"
          >
            {t.fillRepay}
          </button>
        )}
      </div>
      <div class="button-row button-row--big">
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
      <Help>
        <p>{t.loanHelp}</p>
        <p>
          {t.loanCap}: <span data-testid="loan-cap">{formatMoney(loanCap(state, data))}</span>.{' '}
          {t.loanCapHelp(pct(statValue(state, data, STAT.bankLoanRatio) * tier.capMul))}
          {tier.note ? ` ${tier.note}` : ''}
        </p>
        <p>{t.loanMin(formatMoney(data.bank.loan.minAmount))}</p>
        {loan && (
          <p>
            {t.loanPrincipal} {formatMoney(loan.principal)} · {t.loanInterest}{' '}
            {formatMoney(loan.interest)}
          </p>
        )}
      </Help>
    </section>
  );
}
