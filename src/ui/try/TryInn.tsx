/** 맛보기: 주막 씨름판(M9-03). 주소 `?try=inn` 또는 `?try=inn.3`처럼 몇째 장사와 바로 */
import { useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import type { InnRival } from '../../data/schema';
import type { InnPlan } from '../../minigames/fair';
import { fairText, innText } from '../fairText';
import { innScene } from '../windows/inn';

const t = innText.try;

export function TryInn({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const { rivals } = data.inn;
  const make = (rival: InnRival, told: boolean): InnPlan => ({
    kind: 'inn',
    setup: { seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!), rival, edge: 1 },
    rival,
    tip: told ? rival.tips[1] : null,
  });
  const [plan, setPlan] = useState<InnPlan | null>(() => {
    const r = rivals[Number((fieldId ?? '').split('.')[1]) - 1];
    return r ? make(r, false) : null;
  });
  const [last, setLast] = useState<boolean | null>(null);
  if (plan)
    return innScene(plan, (r) => {
      setLast(r.won);
      setPlan(null);
    });
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p class="muted small">{t.note}</p>
      {last !== null && (
        <p class="notice" role="status">
          {last ? fairText.try.won : fairText.try.lost}
        </p>
      )}
      {rivals.map((r, i) => (
        <section key={r.id}>
          <h2>
            {i + 1}. {r.name}
          </h2>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => setPlan(make(r, false))}
              data-testid={`inn-${i + 1}`}
            >
              {innText.go(1).replace(/ \(.*/, '')}
            </button>
            <button type="button" class="button" onClick={() => setPlan(make(r, true))}>
              {t.tips}
            </button>
          </div>
        </section>
      ))}
      <button
        type="button"
        class="button button--primary"
        onClick={() => location.assign(location.pathname)}
      >
        {fairText.try.back}
      </button>
    </main>
  );
}
