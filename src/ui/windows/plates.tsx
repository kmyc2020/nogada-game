/** 집 문 앞 명패 (M8-07d): 여섯 분야에서 얻은 이름이 나무 명패로 걸린다 */
import { useState } from 'preact/hooks';
import { fameOf, fameTier, fameTitle } from '../../core/fame';
import type { WindowProps } from '../village/kit';
import { Help, Meter } from '../village/kit';
import { text } from '../text.ko';

const t = text.village.plates;

export function PlatesView({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { fields, tiers } = data.fame;
  const best = [...fields].sort((a, b) => fameOf(state, b.id) - fameOf(state, a.id))[0]!;
  const [picked, setPicked] = useState(best.id);
  const field = data.fameById[picked]!;
  const points = fameOf(state, picked);
  const tier = fameTier(state, data, picked);
  const next = tiers[tier];
  return (
    <div class="stack" data-testid="plates">
      <div class="plates">
        {fields.map((f) => {
          const n = fameTier(state, data, f.id);
          return (
            <button
              key={f.id}
              type="button"
              class={`plate${n > 0 ? ' is-named' : ''}${f.id === picked ? ' is-on' : ''}`}
              style={{ '--plate': f.color }}
              aria-pressed={f.id === picked}
              onClick={() => setPicked(f.id)}
              data-testid={`plate-${f.id}`}
              data-tier={n}
            >
              <span class="plate__emoji" aria-hidden="true">
                {f.emoji}
              </span>
              <strong>{fameTitle(data, f, n) ?? f.name}</strong>
              <span class="plate__stars" aria-hidden="true">
                {'★'.repeat(n)}
                {'☆'.repeat(tiers.length - n)}
              </span>
            </button>
          );
        })}
      </div>
      <section class="mirror__detail" data-testid="plate-detail">
        <Meter
          value={next ? points : 1}
          max={next?.min ?? 1}
          label={t.fame(field.name, points)}
          tone="good"
        />
        <p data-testid="plate-next">
          {t.fame(field.name, points)}
          {next && ` · ${t.next(fameTitle(data, field, tier + 1)!, next.min - points)}`}
        </p>
        {field.tricks.map((trick, i) => (
          <p key={trick.name} class={tier > i ? '' : 'muted'} data-testid={`plate-trick-${i + 1}`}>
            <strong>
              {tier > i ? '📜' : '🔒'} {trick.name}
            </strong>{' '}
            {trick.desc}
            {tier <= i && ` ${t.locked(fameTitle(data, field, i + 1)!)}`}
          </p>
        ))}
        <p class="muted">{t.how[field.id]}</p>
      </section>
      <Help>
        <p>{t.help}</p>
      </Help>
    </div>
  );
}
