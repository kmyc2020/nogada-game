import { storageCapacity, storageUsed } from '../../core/storage';
import { jsonEqual, useGame } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';

/** PC 오른쪽 패널: 가진 물건과 어제 정산 요약 */
export function SidePanel() {
  const v = useGame(
    (s, data) => ({
      lots: s.inventory.map((lot) => {
        const item = data.itemById[lot.itemId];
        return {
          key: `${lot.itemId}|${lot.age}|${lot.quality}`,
          label: `${item?.emoji ?? '❔'} ${item?.name ?? lot.itemId}`,
          qty: lot.qty,
          age: lot.age,
          perish: item?.perish !== undefined,
        };
      }),
      used: storageUsed(s, data),
      cap: storageCapacity(s, data),
      report: s.lastReport && { earned: s.lastReport.earned, spent: s.lastReport.spent },
    }),
    jsonEqual,
  );
  return (
    <aside class="panel" aria-label={text.panel.label}>
      <section class="card">
        <h2 class="card__title">{text.panel.inventory}</h2>
        <p class={v.used >= v.cap ? 'notice notice--warn' : 'muted'} data-testid="panel-storage">
          {text.panel.storage(v.used, v.cap)}
        </p>
        {v.lots.length === 0 ? (
          <p class="muted">{text.panel.inventoryEmpty}</p>
        ) : (
          <ul class="plain-list">
            {v.lots.map((lot) => (
              <li key={lot.key} class="row">
                <span>{lot.label}</span>
                <span class="muted">
                  {text.panel.qty(lot.qty)}
                  {lot.perish ? ` · ${text.panel.age(lot.age)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {v.report && (
        <section class="card">
          <h2 class="card__title">{text.panel.lastReport}</h2>
          <p class="row">
            <span>{text.panel.earned}</span>
            <span>{formatMoney(v.report.earned)}</span>
          </p>
          <p class="row">
            <span>{text.panel.spent}</span>
            <span>{formatMoney(v.report.spent)}</span>
          </p>
        </section>
      )}
    </aside>
  );
}
