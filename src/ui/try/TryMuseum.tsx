/** 맛보기: 걸어 들어가는 전시관(M9-40e). 주소 `?try=museum`, 다 채운 판은 `?try=museum.full` */
import { useState } from 'preact/hooks';
import { collectibles } from '../../core/collection';
import { museum } from '../../core/museum';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { MuseumPlan } from '../../minigames/museum';
import { museumText as t } from '../museumText';
import { MuseumWalk, museumPlan } from '../windows/museum';

const FILLS = { first: 0.02, half: 0.5, full: 1 } as const;
type Fill = keyof typeof FILLS;

function planOf(data: GameData, fill: Fill): MuseumPlan {
  const s = createInitialState(data, { seed: `museum-${fill}`, now: 0 });
  const share = FILLS[fill];
  /** 앞에서부터가 아니라 고르게 빠지게 */
  const has = (i: number) => (i * 0.618 + 0.01) % 1 < share;
  collectibles(data).forEach((it, i) => {
    if (has(i)) s.stats[`found.${it.id}`] = 1 + ((i * 7) % 23);
  });
  data.pets.pets.forEach((p, i) => {
    if (has(i)) s.stats[`pets.sent.${p.id}`] = 1;
  });
  data.jobs.fishing.lords.forEach((l, i) => {
    if (!has(i)) return;
    s.lords.wins[l.zone] = 1;
    s.lords.best[l.zone] = l.size[1];
  });
  data.jobs.explore.sites.forEach((x, i) => {
    if (has(i)) s.explore[x.id] = { wins: 3 } as (typeof s.explore)[string];
  });
  return museumPlan(s, data, museum(s, data));
}

export function TryMuseum({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [plan, setPlan] = useState<MuseumPlan | null>(() => {
    const fill = (fieldId ?? '').split('.')[1] as Fill | undefined;
    return fill && fill in FILLS ? planOf(data, fill) : null;
  });
  if (plan) return <MuseumWalk plan={plan} onLeave={() => setPlan(null)} />;
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p class="muted small">{t.trying.note}</p>
      {(Object.keys(FILLS) as Fill[]).map((fill) => (
        <section key={fill}>
          <button
            type="button"
            class="button button--primary"
            onClick={() => setPlan(planOf(data, fill))}
            data-testid={`museum-${fill}`}
          >
            {t.trying[fill]}
          </button>
        </section>
      ))}
    </main>
  );
}
