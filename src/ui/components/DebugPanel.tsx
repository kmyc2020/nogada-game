import { useState } from 'preact/hooks';
import type { Action } from '../../core/actions';
import { MARKET_FROZEN_FLAG } from '../../core/market';
import { useGame, useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { Dialog } from './Dialog';

const t = text.debug;
const MONEY_STEPS = [1_000, 10_000, 100_000] as const;
const DAY_STEPS = [1, 5] as const;

/** 주소에 ?debug=1 이 있을 때만 디버그 패널을 쓴다 */
export function isDebugMode(): boolean {
  return new URLSearchParams(location.search).get('debug') === '1';
}

/**
 * 디버그 패널(PLAN M1-17): 돈·물건 주기, 날 넘기기, 시세 변동 멈추기, 등급 바꾸기.
 * 날 넘기기는 보통 잠자기와 같다. 나머지를 쓰면 저장에 디버그 사용 표시가 남는다.
 */
export function DebugPanel() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        class="button debug-fab"
        onClick={() => setOpen(true)}
        data-testid="debug-open"
      >
        {t.open}
      </button>
      {open && <DebugDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function DebugDialog({ onClose }: { onClose(): void }) {
  const { game, data } = useGameContext();
  const v = useGame((s) => ({
    frozen: !!s.flags[MARKET_FROZEN_FLAG],
    used: s.meta.debugUsed,
    gradeId: s.player.gradeId,
    day: s.clock.day,
  }));
  const items = data.items;
  const [itemId, setItemId] = useState(items[0]?.id ?? '');
  const [qty, setQty] = useState(10);
  const [gradeId, setGradeId] = useState(v.gradeId);
  const [message, setMessage] = useState<string | null>(null);

  const run = (...actions: Action[]) => {
    for (const action of actions) {
      const rejected = game.dispatch(action).find((e) => e.type === 'action/rejected');
      if (rejected?.type === 'action/rejected') {
        setMessage(text.reject[rejected.reason]);
        return;
      }
    }
    setMessage(t.done);
  };

  return (
    <Dialog label={t.title} testId="debug-panel" onClose={onClose}>
      <h2 class="dialog__title">{t.title}</h2>
      <p class="notice notice--warn">{t.warning}</p>
      {v.used && (
        <p class="muted" data-testid="debug-used">
          {t.used}
        </p>
      )}

      <h3 class="section-title">{t.money}</h3>
      <div class="button-row">
        {MONEY_STEPS.map((amount) => (
          <button
            key={amount}
            type="button"
            class="button"
            onClick={() => run({ type: 'debug/grant', money: amount })}
            data-testid={`debug-money-${amount}`}
          >
            {t.giveMoney(formatMoney(amount))}
          </button>
        ))}
      </div>

      <h3 class="section-title">{t.item}</h3>
      <div class="debug-row">
        <label class="field">
          <span class="field__label">{t.itemLabel}</span>
          <select
            class="select"
            value={itemId}
            onChange={(e) => setItemId(e.currentTarget.value)}
            data-testid="debug-item"
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.emoji} {item.name}
              </option>
            ))}
          </select>
        </label>
        <label class="field">
          <span class="field__label">{t.qtyLabel}</span>
          <input
            class="stepper__input"
            type="number"
            inputMode="numeric"
            min={1}
            value={qty}
            onInput={(e) => setQty(Math.max(1, Math.floor(Number(e.currentTarget.value) || 1)))}
            data-testid="debug-qty"
          />
        </label>
        <button
          type="button"
          class="button"
          onClick={() => run({ type: 'debug/grant', items: [{ itemId, qty }] })}
          data-testid="debug-give-item"
        >
          {t.giveItem}
        </button>
      </div>

      <h3 class="section-title">{t.days}</h3>
      <div class="button-row">
        {DAY_STEPS.map((n) => (
          <button
            key={n}
            type="button"
            class="button"
            onClick={() => run(...Array.from({ length: n }, (): Action => ({ type: 'day/sleep' })))}
            data-testid={`debug-sleep-${n}`}
          >
            {t.skipDays(n)}
          </button>
        ))}
      </div>

      <h3 class="section-title">{t.market}</h3>
      <label class="check">
        <input
          type="checkbox"
          checked={v.frozen}
          onChange={(e) => run({ type: 'debug/market-freeze', frozen: e.currentTarget.checked })}
          data-testid="debug-freeze"
        />
        <span>{t.freeze}</span>
      </label>

      <h3 class="section-title">{t.grade}</h3>
      <div class="debug-row">
        <label class="field">
          <span class="field__label">{t.gradeLabel}</span>
          <select
            class="select"
            value={gradeId}
            onChange={(e) => setGradeId(e.currentTarget.value)}
            data-testid="debug-grade"
          >
            {data.grades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          class="button"
          onClick={() => run({ type: 'debug/set-grade', gradeId })}
          data-testid="debug-set-grade"
        >
          {t.setGrade}
        </button>
      </div>

      {message && (
        <p class="notice" role="status" data-testid="debug-message">
          {message}
        </p>
      )}
      <div class="button-row">
        <button type="button" class="button button--primary" onClick={onClose} data-autofocus>
          {t.close}
        </button>
      </div>
    </Dialog>
  );
}
