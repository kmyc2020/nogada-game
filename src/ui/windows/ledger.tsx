/** 전설 장부(M8-06e): 엔딩 뒤에 채워 갈 것. 줄을 누르면 남은 것이 펼쳐진다 */
import { useState } from 'preact/hooks';
import { ledger, ledgerFull } from '../../core/ledger';
import { Help, Meter, type WindowProps } from '../village/kit';
import { windowText } from '../windowText';

const t = windowText.ledger;
const SHOWN = 12;

export function LedgerView({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = ledger(state, data);
  const full = ledgerFull(state, data);
  return (
    <section class="stack stack--tight" data-testid="ledger" data-full={full}>
      <h3 class="section-title">
        {full ? '📒✨' : '📒'} {full ? t.golden : t.title}
      </h3>
      {full && <p class="notice center accent">{t.done}</p>}
      {rows.map((r) => {
        const known = r.left.filter((x) => x !== null);
        const more = r.left.length - Math.min(known.length, SHOWN);
        const done = r.left.length === 0;
        return (
          <button
            key={r.id}
            type="button"
            class="ledger-row"
            aria-expanded={open === r.id}
            disabled={done}
            onClick={() => setOpen(open === r.id ? null : r.id)}
            data-testid={`ledger-${r.id}`}
          >
            <span class="ledger-row__head">
              <strong>
                {r.emoji} {t.rows[r.id]}
              </strong>
              <span>{done ? '✅' : `${r.found}/${r.total}`}</span>
            </span>
            <Meter value={r.found} max={r.total} label={t.rows[r.id]} />
            {open === r.id && (
              <small class="muted" data-testid="ledger-left">
                {known.slice(0, SHOWN).join(' · ')}
                {more > 0 &&
                  ` ${known.length > 0 ? t.more(more) : (t.unknown[r.id] ?? t.more(more))}`}
              </small>
            )}
          </button>
        );
      })}
      <Help>
        <p>{t.help}</p>
      </Help>
    </section>
  );
}
