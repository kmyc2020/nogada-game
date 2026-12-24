/** 맛보기: 달 없는 밤(M9-20c). 주소 `?try=watch` 또는 `?try=watch.3`처럼 몇째 밤과 바로 */
import { useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import type { WatchPlan } from '../../minigames/fair';
import { fairText, watchText as t } from '../fairText';
import {
  FoeChips,
  NeighborPick,
  neighborHelper,
  petHelper,
  watchPlan,
  watchScene,
} from '../windows/watch';

export function TryWatch({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const { watch } = data;
  const [who, setWho] = useState(['neighbor.salpi', 'neighbor.moru']);
  const make = (level: number): WatchPlan =>
    watchPlan(
      data,
      level,
      level + 1,
      seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      watch.prep + 1,
      [
        ...who.map((id) => neighborHelper(data, id)),
        petHelper('pet.1', t.try.pets[0]!, '🐶', 1),
        petHelper('pet.2', t.try.pets[1]!, '🐯', 2),
      ],
    );
  const [plan, setPlan] = useState<WatchPlan | null>(() => {
    const level = Number((fieldId ?? '').split('.')[1]) - 1;
    return watch.levels[level] ? make(level) : null;
  });
  const [last, setLast] = useState<string | null>(null);
  if (plan)
    return watchScene(plan, (r) => {
      setLast(r.won ? `${t.wonTitle} ${t.lights(r.lights ?? 0)}` : t.lostTitle);
      setPlan(null);
    });
  return (
    <main class="try-pal">
      <h1>{t.try.title}</h1>
      <p class="muted small">{t.try.note}</p>
      {last && (
        <p class="notice" role="status">
          {last}
        </p>
      )}
      <NeighborPick
        data={data}
        ids={watch.helpers.map((h) => h.who)}
        picked={who}
        onPick={setWho}
      />
      {watch.levels.map((_, i) => (
        <section key={i} class="stack stack--tight">
          <FoeChips data={data} level={i} />
          <button
            type="button"
            class="button button--primary"
            onClick={() => setPlan(make(i))}
            data-testid={`try-watch-${i + 1}`}
          >
            {t.night(i + 1)}
          </button>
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
