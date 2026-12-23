/** 떠돌이 장수(M8-01): 물건을 물건으로만 바꾸는 작은 창. 앞에서 받은 것을 다음 거래에 낼 수 있다 */
import { useState } from 'preact/hooks';
import { barterDeals, happeningHere, type Deal } from '../../core/happenings';
import { isSpoiled } from '../../core/market';
import { useGame, useGameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { text } from '../text.ko';
import { itemEmoji } from '../village/kit';

const t = text.village.happening;

export function BarterDialog({ onClose }: { onClose(): void }) {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const [problem, setProblem] = useState<string | null>(null);
  const def = happeningHere(state, data);
  if (def?.play.kind !== 'barter') return null;
  const swap = (part: number) => {
    const no = game
      .dispatch({ type: 'happening/do', part })
      .find((e) => e.type === 'action/rejected');
    setProblem(no?.type === 'action/rejected' ? text.reject[no.reason] : null);
  };
  const deals = barterDeals(state, data, def.play);
  const have = (itemId: string) =>
    state.inventory
      .filter((l) => l.itemId === itemId && !isSpoiled(data, l.itemId, l.age))
      .reduce((n, l) => n + l.qty, 0);
  const side = (x: Deal['give'], owned?: number) => (
    <span class="swap__side">
      <span class="swap__emoji" aria-hidden="true">
        {itemEmoji(data, x.itemId)}
      </span>
      <strong>
        {data.itemById[x.itemId]?.name} {x.qty}
      </strong>
      {owned !== undefined && (
        <small class={owned < x.qty ? 'down' : 'muted'}>{t.have(owned)}</small>
      )}
    </span>
  );
  return (
    <Dialog label={def.name} testId="barter" onClose={onClose}>
      <h2 class="dialog__title">
        {def.emoji} {def.name}
      </h2>
      <p class="muted">{t.barterHello}</p>
      <ul class="plain-list stack">
        {deals.map((d, part) => {
          const done = state.happening.done.includes(part);
          const owned = have(d.give.itemId);
          return (
            <li key={part} class={`swap${done ? ' is-done' : ''}`}>
              {side(d.give, done ? undefined : owned)}
              <span aria-hidden="true">➡️</span>
              {side(d.get)}
              <button
                type="button"
                class="button button--primary"
                disabled={done || owned < d.give.qty}
                onClick={() => swap(part)}
                data-testid={`swap-${part}`}
              >
                {done ? '✔' : t.swap}
              </button>
            </li>
          );
        })}
      </ul>
      {problem && (
        <p class="notice notice--warn" role="alert">
          {problem}
        </p>
      )}
      <button
        type="button"
        class="button"
        onClick={onClose}
        data-autofocus
        data-testid="barter-close"
      >
        {text.village.close}
      </button>
    </Dialog>
  );
}
