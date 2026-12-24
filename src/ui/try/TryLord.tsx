/** 맛보기: 물의 주인과 겨루기(M9-20a). 주소 `?try=lord` 또는 `?try=lord.2`처럼 몇째 주인과 바로 */
import { useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import type { LordDef } from '../../data/schema';
import type { LordPlan } from '../../minigames/lord';
import { lordText as t } from '../lordText';
import { lordPlan, lordScene } from '../windows/lord';

export function TryLord({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const { lords } = data.jobs.fishing;
  const make = (lord: LordDef): LordPlan => {
    const seed = seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
    return lordPlan(lord, seed, Math.round((lord.size[0] + lord.size[1]) / 2));
  };
  const [plan, setPlan] = useState<LordPlan | null>(() => {
    const lord = lords[Number((fieldId ?? '').split('.')[1]) - 1];
    return lord ? make(lord) : null;
  });
  const [last, setLast] = useState<boolean | null>(null);
  if (plan)
    return lordScene(plan, (r) => {
      setLast(r.won);
      setPlan(null);
    });
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p class="muted small">{t.tryNote}</p>
      {last !== null && (
        <p class="notice" role="status">
          {last ? t.tryWon : t.tryLost}
        </p>
      )}
      {lords.map((lord, i) => (
        <section key={lord.zone}>
          <h2>
            {i + 1}. {lord.name}
          </h2>
          <p class="muted small">{lord.desc}</p>
          <button
            type="button"
            class="button button--primary"
            onClick={() => setPlan(make(lord))}
            data-testid={`lord-${i + 1}`}
          >
            {t.tryGo}
          </button>
        </section>
      ))}
    </main>
  );
}
