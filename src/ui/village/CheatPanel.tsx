/** 치트(M9-32): 바쁠 때 빨리 밀어 보는 창. 설정에서 연다 */
import { useState } from 'preact/hooks';
import type { Action } from '../../core/actions';
import { CHEATS, cheatOn, type Cheat } from '../../core/cheats';
import { selfLevel } from '../../core/growth';
import { currentGrade, nextGrade } from '../../core/progression';
import { useGame, useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { windowText } from '../windowText';

const t = windowText.cheat;
const MONEY = [10_000, 100_000, 1_000_000, 10_000_000] as const;
const LEVELS = [1, 10] as const;
const DAYS = [1, 5, 20] as const;

export function CheatPanel() {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const items = data.items.filter((i) => !i.deprecated && !i.keep);
  const [itemId, setItemId] = useState(items[0]!.id);
  const [qty, setQty] = useState(10);
  const [message, setMessage] = useState<string | null>(null);
  const next = nextGrade(state, data);
  const { earnMul, xpMul, attackMul, walkMul } = data.game.cheats;
  const times: Record<Cheat, number> = {
    earn: earnMul,
    learn: xpMul,
    strong: attackMul,
    open: 0,
    time: 0,
    walk: walkMul,
  };
  const allOn = CHEATS.every((id) => cheatOn(state, id));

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
    <>
      <p class="muted">{t.warning}</p>
      <section class="card stack">
        <h2 class="card__title">{t.switches}</h2>
        {CHEATS.map((id) => {
          const [label, help] = t.names[id](times[id]);
          return (
            <label key={id} class="check">
              <input
                type="checkbox"
                checked={cheatOn(state, id)}
                onChange={(e) => run({ type: 'debug/cheat', id, on: e.currentTarget.checked })}
                data-testid={`cheat-${id}`}
              />
              <span>
                <strong>{label}</strong>
                <br />
                <span class="muted small">{help}</span>
              </span>
            </label>
          );
        })}
        <button
          type="button"
          class="button button--primary"
          onClick={() =>
            run(...CHEATS.map((id): Action => ({ type: 'debug/cheat', id, on: !allOn })))
          }
          data-testid="cheat-all"
        >
          {allOn ? t.none : t.all}
        </button>
      </section>

      <section class="card stack">
        <h2 class="card__title">{t.money}</h2>
        <div class="button-row">
          {MONEY.map((money) => (
            <button
              key={money}
              type="button"
              class="button"
              onClick={() => run({ type: 'debug/grant', money })}
              data-testid={`cheat-money-${money}`}
            >
              +{formatMoney(money)}
            </button>
          ))}
        </div>
      </section>

      <section class="card stack">
        <h2 class="card__title">{t.grade}</h2>
        <p>{t.gradeNow(currentGrade(state, data).name)}</p>
        {next ? (
          <button
            type="button"
            class="button"
            onClick={() => run({ type: 'debug/set-grade', gradeId: next.id })}
            data-testid="cheat-grade"
          >
            {t.gradeUp(next.name)}
          </button>
        ) : (
          <p class="muted">{t.gradeTop}</p>
        )}
      </section>

      <section class="card stack">
        <h2 class="card__title">{t.level}</h2>
        <p data-testid="cheat-level-now">{t.levelNow(selfLevel(state, data))}</p>
        <div class="button-row">
          {LEVELS.map((levels) => (
            <button
              key={levels}
              type="button"
              class="button"
              onClick={() => run({ type: 'debug/level', levels })}
              data-testid={`cheat-level-${levels}`}
            >
              {t.levelUp(levels)}
            </button>
          ))}
        </div>
      </section>

      <section class="card stack">
        <h2 class="card__title">{t.days}</h2>
        <div class="button-row">
          {DAYS.map((n) => (
            <button
              key={n}
              type="button"
              class="button"
              onClick={() =>
                run(...Array.from({ length: n }, (): Action => ({ type: 'day/sleep' })))
              }
              data-testid={`cheat-sleep-${n}`}
            >
              {t.sleep(n)}
            </button>
          ))}
        </div>
      </section>

      <section class="card stack">
        <h2 class="card__title">{t.item}</h2>
        <div class="debug-row">
          <label class="field">
            <span class="field__label">{t.itemLabel}</span>
            <select
              class="select"
              value={itemId}
              onChange={(e) => setItemId(e.currentTarget.value)}
              data-testid="cheat-item"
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
              max={999}
              value={qty}
              onInput={(e) =>
                setQty(Math.min(999, Math.max(1, Math.floor(Number(e.currentTarget.value) || 1))))
              }
              data-testid="cheat-qty"
            />
          </label>
          <button
            type="button"
            class="button"
            onClick={() => run({ type: 'debug/grant', items: [{ itemId, qty }] })}
            data-testid="cheat-give"
          >
            {t.give}
          </button>
        </div>
      </section>
      {message && (
        <p class="notice cheat-said" role="status" data-testid="cheat-message">
          {message}
        </p>
      )}
    </>
  );
}
