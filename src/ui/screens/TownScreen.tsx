import { useState } from 'preact/hooks';
import {
  capRoom,
  dailyInterest,
  depositCap,
  depositRoom,
  isBankUnlocked,
  isTermUnlocked,
  termInterest,
  termMaturityDay,
} from '../../core/bank';
import type { GameEvent } from '../../core/events';
import { referencePrice } from '../../core/market';
import { deliverableQty, isQuestBoardUnlocked, openOffers } from '../../core/quests';
import { nextReputationTier, reputationTier } from '../../core/reputation';
import {
  conditionProgress,
  currentGrade,
  isUnlocked,
  nextGrade,
  promotionBlock,
  unlocksBetween,
  type ConditionProgress,
  type Unlocks,
} from '../../core/progression';
import type { GameState } from '../../core/state';
import type { Condition, Effect, GameData, ToolDef } from '../../data';
import { jsonEqual, useGame, useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { text } from '../text.ko';
import { ScreenFrame } from './Screens';
import { WorkersCard } from '../components/WorkersCard';
import { ShopCard } from '../components/ShopCard';
import { LoanCard } from '../components/LoanCard';
import { TradeLink } from './TradeScreen';

const t = text.town;

type Notice = { message: string; lines?: string[]; celebrate?: boolean };

/** 마을: 등급 심사, 의뢰 게시판, 가게, 도구점, 은행(자유예금·정기예금·대출) */
export function TownScreen() {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  const [notice, setNotice] = useState<Notice | null>(null);

  /** 거부면 문구를 보여 주고 true */
  const rejected = (events: GameEvent[]) => {
    const r = events.find((e) => e.type === 'action/rejected');
    if (r) setNotice({ message: text.reject[r.reason] });
    return !!r;
  };

  return (
    <ScreenFrame route="town">
      {notice && (
        <div
          class={`notice${notice.celebrate ? ' notice--celebrate' : ''}`}
          role="status"
          data-testid="town-notice"
        >
          <p>{notice.celebrate ? <strong>{notice.message}</strong> : notice.message}</p>
          {notice.lines && notice.lines.length > 0 && (
            <ul class="plain-list" data-testid="unlock-list">
              {notice.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <GradeCard state={state} data={data} rejected={rejected} onNotice={setNotice} />
      <TradeLink state={state} data={data} />
      <QuestCard state={state} data={data} rejected={rejected} onNotice={setNotice} />
      <ShopCard state={state} data={data} rejected={rejected} onNotice={setNotice} />
      <WorkersCard state={state} data={data} rejected={rejected} onNotice={setNotice} />
      <ToolShop state={state} data={data} rejected={rejected} onNotice={setNotice} />
      <SupplyShop state={state} data={data} rejected={rejected} onNotice={setNotice} />
      <BankCard state={state} data={data} rejected={rejected} onNotice={setNotice} />
      <TermCard state={state} data={data} rejected={rejected} onNotice={setNotice} />
      <LoanCard state={state} data={data} rejected={rejected} onNotice={setNotice} />
    </ScreenFrame>
  );
}

interface CardProps {
  state: GameState;
  data: GameData;
  rejected(events: GameEvent[]): boolean;
  onNotice(notice: Notice | null): void;
}

// ── 등급 심사 ──────────────────────────────────────────────

function GradeCard({ state, data, rejected, onNotice }: CardProps) {
  const { game } = useGameContext();
  const grade = currentGrade(state, data);
  const next = nextGrade(state, data);
  const block = promotionBlock(state, data);

  const promote = () => {
    const events = game.dispatch({ type: 'grade/promote' });
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'grade/promoted');
    if (done?.type !== 'grade/promoted') return;
    onNotice({
      message: t.promoted(data.gradeById[done.gradeId]?.name ?? done.gradeId),
      lines: describeUnlocks(done.unlocks, data),
      celebrate: true,
    });
  };

  return (
    <section class="card stack" data-testid="grade-card">
      <h2 class="card__title">{t.gradeTitle}</h2>
      <dl class="kv">
        <dt>{t.gradeNow}</dt>
        <dd data-testid="grade-now">{grade.name}</dd>
        {next && (
          <>
            <dt>{t.gradeNext}</dt>
            <dd data-testid="grade-next">{next.name}</dd>
          </>
        )}
      </dl>
      {!next ? (
        <p class="muted">{t.gradeTop}</p>
      ) : (
        <>
          <h3 class="section-title">{t.requirements}</h3>
          <ConditionLines lines={conditionProgress(state, data, next.requires)} data={data} />
          <dl class="kv">
            <dt>{t.fee}</dt>
            <dd>{formatMoney(next.fee)}</dd>
          </dl>
          <p class="muted">{t.feeHelp}</p>
          <NextUnlocks state={state} data={data} nextGradeId={next.id} />
          {block && block !== 'max-grade' && (
            <p class="muted" data-testid="promote-blocked">
              {t.blocked[block]}
            </p>
          )}
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              disabled={block !== null}
              onClick={promote}
              data-testid="promote"
            >
              {t.promote(formatMoney(next.fee))}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function ConditionLines({ lines, data }: { lines: ConditionProgress[]; data: GameData }) {
  if (lines.length === 0) return <p class="muted">{t.noRequirements}</p>;
  return (
    <ul class="plain-list stack" data-testid="requirements">
      {lines.map((line, i) => (
        <li key={i} class="progress-line">
          {'current' in line ? (
            <>
              <div class="row row--wrap">
                <span>{conditionLabel(line, data)}</span>
                <span class={line.met ? 'accent' : 'muted'}>
                  {t.progress(formatAmount(line), formatTarget(line))}
                </span>
              </div>
              <progress
                class="progress"
                max={line.target}
                value={Math.max(0, Math.min(line.current, line.target))}
                aria-label={conditionLabel(line, data)}
              />
            </>
          ) : (
            <div class="row row--wrap">
              <span>{conditionLabel(line, data)}</span>
              <span class={line.met ? 'accent' : 'muted'}>{line.met ? t.met : '—'}</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function conditionLabel(line: ConditionProgress, data: GameData): string {
  switch (line.kind) {
    case 'netWorth':
      return t.netWorth;
    case 'money':
      return t.money;
    case 'reputation':
      return t.reputationAtLeast;
    case 'stat':
      return data.statById[line.statId]?.name ?? line.statId;
    case 'record':
      return t.records[line.recordId] ?? line.recordId;
    case 'grade':
      return t.gradeAtLeast(data.gradeById[line.gradeId]?.name ?? line.gradeId);
    case 'flag':
      return t.flag;
    default:
      return t.other;
  }
}

const isMoneyLine = (line: ConditionProgress) => line.kind === 'netWorth' || line.kind === 'money';
const formatAmount = (line: ConditionProgress) =>
  'current' in line
    ? isMoneyLine(line)
      ? formatKoreanNumber(Math.floor(line.current))
      : formatStat(line.current)
    : '';
const formatTarget = (line: ConditionProgress) =>
  'target' in line ? (isMoneyLine(line) ? formatMoney(line.target) : formatStat(line.target)) : '';

function NextUnlocks({
  state,
  data,
  nextGradeId,
}: {
  state: GameState;
  data: GameData;
  nextGradeId: string;
}) {
  const after: GameState = { ...state, player: { ...state.player, gradeId: nextGradeId } };
  const lines = describeUnlocks(unlocksBetween(state, after, data), data);
  if (lines.length === 0) return null;
  return (
    <>
      <h3 class="section-title">{t.opens}</h3>
      <ul class="plain-list" data-testid="next-unlocks">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </>
  );
}

/** 새로 열린 것 → 알림 문구 줄 */
export function describeUnlocks(u: Unlocks, data: GameData): string[] {
  return [
    ...u.regions.map((id) => t.unlockRegion(data.regionById[id]?.name ?? id)),
    ...u.jobs.map((id) => t.unlockJob(data.jobById[id]?.name ?? id)),
    ...u.zones.map((id) => {
      if (data.layerById[id]) return t.unlockLayer(data.layerById[id].name);
      if (data.errandById[id]) return t.unlockErrand(data.errandById[id].name);
      if (data.stallById[id]) return t.unlockStall(data.stallById[id].name);
      return t.unlockZone(data.zoneById[id]?.name ?? id);
    }),
    ...u.tools.map((id) => t.unlockTool(data.toolById[id]?.name ?? id)),
    ...u.features.map((id) => t.unlockNewFeature(t.unlockFeature[id])),
    ...u.stats.map(({ statId, from, to }) => {
      const stat = data.statById[statId];
      const fmt = stat?.unit === '냥' ? formatMoney : formatStat;
      return t.unlockStat(stat?.name ?? statId, fmt(from), fmt(to));
    }),
  ];
}

/** 능력치 값: 정수는 그대로, 아니면 소수 둘째 자리까지 */
function formatStat(value: number): string {
  return Number.isInteger(value)
    ? formatKoreanNumber(value)
    : String(Math.round(value * 100) / 100);
}

// ── 도구점 ─────────────────────────────────────────────────

function ToolShop({ state, data, rejected, onNotice }: CardProps) {
  const { game } = useGameContext();
  const buy = (tool: ToolDef) => {
    const events = game.dispatch({ type: 'tool/buy', toolId: tool.id, equip: true });
    if (!rejected(events)) onNotice({ message: t.bought(tool.name) });
  };
  const equip = (tool: ToolDef) => {
    const events = game.dispatch({ type: 'tool/equip', toolId: tool.id });
    if (!rejected(events)) onNotice({ message: t.equippedNotice(tool.name) });
  };

  return (
    <section class="stack" data-testid="tool-shop">
      <h2 class="section-title">{t.shopTitle}</h2>
      <p class="muted">{t.shopHelp}</p>
      {data.slots.map((slot) => (
        <div key={slot.id} class="stack" data-testid={`tool-slot-${slot.id}`}>
          <h3 class="slot-title">{slot.name}</h3>
          <p class="muted" data-testid="slot-desc">
            {usedFor(slot.job, data)} · {slot.desc}
          </p>
          {data.tools
            .filter((tool) => tool.slot === slot.id)
            .filter((tool) => !tool.deprecated || state.tools.owned.includes(tool.id))
            .sort((a, b) => a.tier - b.tier)
            .map((tool) => (
              <ToolRow
                key={tool.id}
                tool={tool}
                state={state}
                data={data}
                onBuy={() => buy(tool)}
                onEquip={() => equip(tool)}
              />
            ))}
        </div>
      ))}
    </section>
  );
}

/** 소모품(화약 등): 1개·5개씩 산다 */
function SupplyShop({ state, data, rejected, onNotice }: CardProps) {
  const { game } = useGameContext();
  const supplies = data.supplies.filter((sp) => !sp.deprecated);
  if (supplies.length === 0) return null;
  const busy = !!state.jobs.active;
  return (
    <section class="stack" data-testid="supply-shop">
      <h2 class="section-title">{t.suppliesTitle}</h2>
      <p class="muted">{t.suppliesHelp}</p>
      {supplies.map((sp) => {
        const item = data.itemById[sp.item]!;
        const have = state.inventory
          .filter((l) => l.itemId === sp.item)
          .reduce((n, l) => n + l.qty, 0);
        const unlocked = isUnlocked(state, data, sp.unlock);
        const buy = (qty: number) => {
          const events = game.dispatch({ type: 'supply/buy', itemId: sp.item, qty });
          if (!rejected(events)) onNotice({ message: t.boughtSupply(item.name, qty) });
        };
        return (
          <article key={sp.item} class="card stack" data-testid={`supply-${sp.item}`}>
            <div class="row row--wrap">
              <strong>
                {item.emoji} {item.name}
              </strong>
              <span class="muted" data-testid="supply-have">
                {t.haveQty(have)}
              </span>
            </div>
            <p class="tool-desc" data-testid="supply-desc">
              {sp.desc}
            </p>
            <p class="muted">{usedFor(sp.job, data)}</p>
            {!unlocked ? (
              <span class="muted">{lockLabel(sp.unlock, data)}</span>
            ) : (
              <div class="button-row">
                {[1, 5].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    class="button"
                    disabled={busy || state.player.money < sp.price * qty}
                    onClick={() => buy(qty)}
                    data-testid={`supply-buy-${qty}`}
                  >
                    {t.buySupply(qty, formatMoney(sp.price * qty))}
                  </button>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

function ToolRow({
  tool,
  state,
  data,
  onBuy,
  onEquip,
}: {
  tool: ToolDef;
  state: GameState;
  data: GameData;
  onBuy(): void;
  onEquip(): void;
}) {
  const owned = state.tools.owned.includes(tool.id);
  const equipped = state.tools.equipped[tool.slot] === tool.id;
  const unlocked = isUnlocked(state, data, tool.unlock);
  const affordable = state.player.money >= tool.price;
  const busy = !!state.jobs.active;
  return (
    <article class="card stack" data-testid={`tool-${tool.id}`}>
      <div class="row row--wrap">
        <strong>
          {tool.emoji} {tool.name}
        </strong>
        <span class="muted">{t.tier(tool.tier)}</span>
      </div>
      <p class="tool-desc" data-testid="tool-desc">
        {tool.desc}
      </p>
      <p class="muted tool-effects">
        {t.effectsHead} · {effectsLabel(tool.effects, data)}
      </p>
      <div class="row row--wrap">
        <span>{owned ? t.owned : formatMoney(tool.price)}</span>
        {equipped ? (
          <span class="badge badge--accent" data-testid="tool-equipped">
            {t.equipped}
          </span>
        ) : owned ? (
          <button type="button" class="button" disabled={busy} onClick={onEquip}>
            {t.equip}
          </button>
        ) : !unlocked ? (
          <span class="muted" data-testid="tool-locked">
            {lockLabel(tool.unlock, data)}
          </span>
        ) : (
          <button
            type="button"
            class="button button--primary"
            disabled={!affordable || busy}
            onClick={onBuy}
            data-testid="tool-buy"
          >
            {affordable ? t.buy(formatMoney(tool.price)) : t.noMoney}
          </button>
        )}
      </div>
    </article>
  );
}

/** 도구 칸·소모품을 쓰는 노가다: 데이터의 노가다 이름(없으면 모든 노가다) */
function usedFor(jobId: string | undefined, data: GameData): string {
  const job = jobId ? data.jobById[jobId] : undefined;
  return job ? t.usedFor(`${job.emoji} ${job.name}`) : t.usedForAll;
}

function effectsLabel(effects: Effect[], data: GameData): string {
  if (effects.length === 0) return t.noEffect;
  return effects
    .map((e) => {
      const name = data.statById[e.stat]?.name ?? e.stat;
      return 'add' in e ? `${name} ${e.add >= 0 ? '+' : ''}${e.add}` : `${name} ×${e.mul}`;
    })
    .join(' · ');
}

function lockLabel(condition: Condition, data: GameData): string {
  if ('grade' in condition) {
    const grade = data.gradeById[condition.grade];
    if (grade) return t.lockedUntil(grade.name);
  }
  return t.locked;
}

// ── 은행 ───────────────────────────────────────────────────

function BankCard({ state, data, rejected, onNotice }: CardProps) {
  const { game } = useGameContext();
  const [amount, setAmount] = useState(0);
  if (!isBankUnlocked(state, data)) {
    return (
      <section class="card stack" data-testid="bank-card">
        <h2 class="card__title">{t.bankTitle}</h2>
        <p class="muted">{t.bankLocked}</p>
      </section>
    );
  }
  const cap = depositCap(state, data);
  const deposit = state.bank.deposit;
  const n = Math.max(0, Math.floor(amount) || 0);
  const rates = data.bank.deposit.tiers
    .map((tier) => {
      const pct = String(Math.round(tier.dailyRate * 1000) / 10);
      return tier.upTo === null ? t.rateRest(pct) : t.rateUpTo(pct, formatMoney(tier.upTo));
    })
    .join(', ');

  const run = (type: 'bank/deposit' | 'bank/withdraw') => {
    const events = game.dispatch({ type, amount: n });
    if (rejected(events)) return;
    onNotice({
      message: type === 'bank/deposit' ? t.deposited(formatMoney(n)) : t.withdrew(formatMoney(n)),
    });
    setAmount(0);
  };

  return (
    <section class="card stack" data-testid="bank-card">
      <h2 class="card__title">{t.bankTitle}</h2>
      <dl class="kv">
        <dt>{t.deposit}</dt>
        <dd data-testid="bank-deposit-balance">{formatMoney(deposit)}</dd>
        <dt>{t.cap}</dt>
        <dd data-testid="bank-cap">{formatMoney(cap)}</dd>
        <dt>{t.tonight}</dt>
        <dd>{formatMoney(dailyInterest(data, deposit, cap))}</dd>
      </dl>
      <p class="muted">{t.rates(rates)}</p>
      <label class="field" for="bank-amount">
        <span class="field__label">{t.amount}</span>
      </label>
      <div class="stepper">
        <input
          id="bank-amount"
          class="stepper__input stepper__input--wide"
          type="number"
          inputMode="numeric"
          min={0}
          value={n}
          data-testid="bank-amount"
          onInput={(e) => setAmount(Number(e.currentTarget.value))}
        />
        <button type="button" class="button" onClick={() => setAmount(depositRoom(state, data))}>
          {t.fillDeposit}
        </button>
        <button type="button" class="button" onClick={() => setAmount(deposit)}>
          {t.fillWithdraw}
        </button>
      </div>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={n <= 0}
          onClick={() => run('bank/deposit')}
          data-testid="bank-deposit"
        >
          {t.depositButton}
        </button>
        <button
          type="button"
          class="button"
          disabled={n <= 0}
          onClick={() => run('bank/withdraw')}
          data-testid="bank-withdraw"
        >
          {t.withdrawButton}
        </button>
      </div>
    </section>
  );
}

// ── 정기예금 ───────────────────────────────────────────────

const percentOf = (rate: number) => String(Math.round(rate * 1000) / 10);

function TermCard({ state, data, rejected, onNotice }: CardProps) {
  const { game } = useGameContext();
  const term = data.bank.term;
  const [productId, setProductId] = useState(term.products[0]?.id ?? '');
  const [amount, setAmount] = useState(term.minAmount);
  const [cancelling, setCancelling] = useState<number | null>(null);
  if (!isBankUnlocked(state, data)) return null;
  if (!isTermUnlocked(state, data)) {
    const grade = 'grade' in term.unlock ? data.gradeById[term.unlock.grade]?.name : undefined;
    return (
      <section class="card stack" data-testid="term-card">
        <h2 class="card__title">{t.termTitle}</h2>
        <p class="muted" data-testid="term-locked">
          {grade ? t.termLocked(grade) : t.locked}
        </p>
      </section>
    );
  }

  const product = data.termProductById[productId] ?? term.products[0]!;
  const n = Math.max(0, Math.floor(amount) || 0);
  const day = state.clock.day;
  const room = Math.min(capRoom(state, data), state.player.money);
  const full = state.bank.terms.length >= term.maxAccounts;
  const preview = { amount: n, dailyRate: product.dailyRate, days: product.days };

  const open = () => {
    const events = game.dispatch({ type: 'bank/term-open', productId: product.id, amount: n });
    if (rejected(events)) return;
    onNotice({
      message: t.termOpened(
        product.name,
        formatMoney(n),
        termMaturityDay({ startDay: day, days: product.days }),
      ),
    });
    setAmount(term.minAmount);
  };
  const cancel = (termId: number) => {
    const target = state.bank.terms.find((x) => x.id === termId);
    const events = game.dispatch({ type: 'bank/term-cancel', termId });
    setCancelling(null);
    if (rejected(events) || !target) return;
    onNotice({ message: t.termCancelled(formatMoney(target.amount)) });
  };

  return (
    <section class="card stack" data-testid="term-card">
      <h2 class="card__title">{t.termTitle}</h2>
      <p class="muted">{t.termIntro}</p>

      <fieldset class="choice" data-testid="term-products">
        <legend class="field__label">{t.termPick}</legend>
        {term.products.map((p) => (
          <label key={p.id} class="choice__item">
            <input
              type="radio"
              name="term-product"
              checked={p.id === product.id}
              onChange={() => setProductId(p.id)}
              data-testid={`term-product-${p.id}`}
            />
            <span class="choice__text">
              <span>
                {p.name} · {t.termProduct(percentOf(p.dailyRate))}
              </span>
              <span class="choice__detail">
                {t.termExample(
                  formatMoney(
                    termInterest({ amount: 10_000, dailyRate: p.dailyRate, days: p.days }),
                  ),
                )}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <label class="field" for="term-amount">
        <span class="field__label">{t.termAmount(formatMoney(term.minAmount))}</span>
      </label>
      <div class="stepper">
        <input
          id="term-amount"
          class="stepper__input stepper__input--wide"
          type="number"
          inputMode="numeric"
          min={term.minAmount}
          value={n}
          data-testid="term-amount"
          onInput={(e) => setAmount(Number(e.currentTarget.value))}
        />
        <button type="button" class="button" onClick={() => setAmount(room)}>
          {t.termFill}
        </button>
      </div>
      <p class="muted" data-testid="term-preview">
        {t.termPreview(
          termMaturityDay({ startDay: day, days: product.days }),
          formatMoney(termInterest(preview)),
        )}
      </p>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={n < term.minAmount || full}
          onClick={open}
          data-testid="term-open"
        >
          {t.termOpen}
        </button>
      </div>

      <h3 class="section-title">{t.termAccounts(state.bank.terms.length, term.maxAccounts)}</h3>
      {state.bank.terms.length === 0 ? (
        <p class="muted">{t.termNone}</p>
      ) : (
        <ul class="plain-list stack" data-testid="term-list">
          {state.bank.terms.map((x) => {
            const due = termMaturityDay(x);
            const name = data.termProductById[x.productId]?.name ?? x.productId;
            return (
              <li key={x.id} class="stack quest" data-testid={`term-${x.id}`}>
                <div class="row">
                  <span>{t.termRow(name, formatMoney(x.amount))}</span>
                  {cancelling !== x.id && (
                    <button
                      type="button"
                      class="button"
                      onClick={() => setCancelling(x.id)}
                      data-testid={`term-cancel-${x.id}`}
                    >
                      {t.termCancel}
                    </button>
                  )}
                </div>
                <span class="muted">
                  {t.termDue(due, Math.max(0, due - day), formatMoney(termInterest(x)))}
                </span>
                {cancelling === x.id && (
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
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ── 의뢰 게시판 ────────────────────────────────────────────

function QuestCard({ state, data, rejected, onNotice }: CardProps) {
  const { game } = useGameContext();
  const [abandoning, setAbandoning] = useState<number | null>(null);
  if (!isQuestBoardUnlocked(state, data)) {
    return (
      <section class="card stack" data-testid="quest-card">
        <h2 class="card__title">{t.questTitle}</h2>
        <p class="muted">{t.questLocked}</p>
      </section>
    );
  }
  const q = data.quests;
  const day = state.clock.day;
  const offers = openOffers(state, data);
  const active = state.quests.active;
  const full = active.length >= q.maxActive;
  const away = state.player.regionId !== q.region;
  const itemLabel = (itemId: string) => {
    const item = data.itemById[itemId];
    return item ? `${item.emoji} ${item.name}` : itemId;
  };
  const clientLabel = (clientId: string) => {
    const c = data.questClientById[clientId];
    return c ? `${c.emoji} ${c.name}` : clientId;
  };
  const clientName = (clientId: string) => data.questClientById[clientId]?.name ?? clientId;

  const accept = (key: string, clientId: string, days: number) => {
    const events = game.dispatch({ type: 'quest/accept', key });
    if (rejected(events)) return;
    onNotice({ message: t.questAccepted(clientName(clientId), day + days - 1) });
  };
  const deliver = (questId: number) => {
    const events = game.dispatch({ type: 'quest/deliver', questId });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'quest/delivered');
    if (e?.type === 'quest/delivered') {
      onNotice({ message: t.questDelivered(formatMoney(e.reward), e.reputation) });
    }
  };
  const abandon = (questId: number) => {
    const events = game.dispatch({ type: 'quest/abandon', questId });
    setAbandoning(null);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'quest/abandoned');
    if (e?.type === 'quest/abandoned') onNotice({ message: t.questAbandoned(e.reputation) });
  };

  return (
    <section class="card stack" data-testid="quest-card">
      <div class="row">
        <h2 class="card__title">{t.questTitle}</h2>
        <span class="badge" data-testid="reputation">
          {t.reputation(state.player.reputation)}
        </span>
      </div>
      <p class="muted">{t.questIntro}</p>
      {away && (
        <p class="notice" data-testid="quest-away">
          {text.trade.questAway(data.regionById[q.region]?.name ?? '')}
        </p>
      )}
      <ReputationLine />

      <h3 class="section-title">{t.questBoardTitle}</h3>
      {offers.length === 0 ? (
        <p class="muted">{t.questNoOffers}</p>
      ) : (
        <ul class="plain-list stack" data-testid="quest-offers">
          {offers.map((o) => {
            const market = o.qty * referencePrice(state, data, q.region, o.itemId);
            const vs = market > 0 ? Math.round((o.reward / market - 1) * 100) : 0;
            return (
              <li key={o.key} class="stack quest" data-testid={`offer-${o.templateId}`}>
                <div class="row">
                  <span>
                    <span class="muted">{clientLabel(o.clientId)}</span>
                    <br />
                    <strong>{t.questOffer(itemLabel(o.itemId), o.qty)}</strong>
                  </span>
                  <button
                    type="button"
                    class="button button--primary"
                    disabled={full || away}
                    onClick={() => accept(o.key, o.clientId, o.days)}
                    data-testid="offer-accept"
                  >
                    {t.questAccept}
                  </button>
                </div>
                <span class="muted">
                  {t.questTerms(o.days, day + o.days - 1, formatMoney(o.reward))} ·{' '}
                  {t.questVsMarket(vs)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {full && offers.length > 0 && <p class="muted">{t.questFull}</p>}

      <h3 class="section-title">{t.questActiveTitle(active.length, q.maxActive)}</h3>
      {active.length === 0 ? (
        <p class="muted">{t.questNone}</p>
      ) : (
        <ul class="plain-list stack" data-testid="quest-active">
          {active.map((quest) => {
            const have = deliverableQty(state, data, quest.itemId);
            const ready = have >= quest.qty;
            const left = Math.max(0, quest.dueDay - day);
            return (
              <li key={quest.id} class="stack quest" data-testid={`quest-${quest.id}`}>
                <span>
                  <span class="muted">{clientLabel(quest.clientId)}</span>
                  <br />
                  <strong>{t.questOffer(itemLabel(quest.itemId), quest.qty)}</strong>
                </span>
                <span class={left === 0 ? 'accent' : 'muted'} data-testid="quest-due">
                  {t.questDue(quest.dueDay, left)} ·{' '}
                  {t.questHave(Math.min(have, quest.qty), quest.qty)}
                </span>
                {abandoning === quest.id ? (
                  <div class="button-row">
                    <button
                      type="button"
                      class="button button--danger"
                      onClick={() => abandon(quest.id)}
                      data-testid="quest-abandon-confirm"
                    >
                      {t.questAbandonConfirm}
                    </button>
                    <button type="button" class="button" onClick={() => setAbandoning(null)}>
                      {t.questKeep}
                    </button>
                  </div>
                ) : (
                  <div class="button-row">
                    <button
                      type="button"
                      class="button button--primary"
                      disabled={!ready || away}
                      onClick={() => deliver(quest.id)}
                      data-testid="quest-deliver"
                    >
                      {t.questDeliver(formatMoney(quest.reward))}
                    </button>
                    <button
                      type="button"
                      class="button"
                      onClick={() => setAbandoning(quest.id)}
                      data-testid="quest-abandon"
                    >
                      {t.questAbandon}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** 평판 단계와 그 효과, 다음 단계까지 남은 평판(M2-09) */
function ReputationLine() {
  const { data } = useGameContext();
  const v = useGame((s, d) => {
    const tier = reputationTier(s, d);
    const next = nextReputationTier(s, d);
    return {
      name: tier.name,
      note: tier.note ?? null,
      next: next ? { name: next.name, need: next.min - s.player.reputation } : null,
    };
  }, jsonEqual);
  const gouge = Math.round((data.jobs.haggle.params.gouge.ratio - 1) * 100);
  return (
    <div class="stack" data-testid="reputation-tier">
      <p>
        <strong>{t.reputationTier(v.name)}</strong> · {v.note ?? t.reputationPlain}
      </p>
      <p class="muted" data-testid="reputation-next">
        {v.next ? t.reputationNext(v.next.name, v.next.need) : t.reputationTop}
      </p>
      <p class="muted">{t.reputationHow(gouge)}</p>
    </div>
  );
}
