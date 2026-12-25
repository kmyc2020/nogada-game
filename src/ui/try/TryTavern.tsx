/** 맛보기: 저녁 주막(M9-30b). 주소 `?try=tavern` */
import { useState } from 'preact/hooks';
import { deriveRng, seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import { judgeDish, type Serving } from '../../core/tavern';
import type { GameData } from '../../data';
import type { TavernPlan } from '../../minigames/fair';
import { fairText } from '../fairText';
import { tavernText as t } from '../tavernText';
import { tavernPlan, tavernScene } from '../windows/tavern';

/** 비법을 모르는 사람도 만들 수 있는 음식 여덟 */
function sample(data: GameData): { plan: TavernPlan; seed: string } {
  const seed = seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
  const state = structuredClone(createInitialState(data, { seed, now: 0 }));
  const rng = deriveRng(seed, 'try', 1, 0);
  const pool = data.cooking.dishes.map((d) => d.item);
  while (pool.length > 8) pool.splice(rng.int(0, pool.length - 1), 1);
  state.inventory = pool.map((itemId) => ({ itemId, qty: 1, age: 0, quality: rng.int(0, 2) }));
  return { plan: tavernPlan(state, data), seed };
}

export function TryTavern({ data }: { data: GameData }) {
  const [now, setNow] = useState<{ plan: TavernPlan; seed: string } | null>(null);
  const [last, setLast] = useState<string | null>(null);
  if (now) {
    const { seats } = now.plan.setup;
    const tags = (s: NonNullable<Serving>) => data.tavern.traits[s.itemId]!;
    return tavernScene(
      now.plan,
      ({ serves }) => {
        const n = seats.filter((x, i) => {
          const s = serves?.[i];
          return s && judgeDish(x.need, tags(s)) === 2;
        }).length;
        setLast(t.hits(n, seats.length));
        setNow(null);
      },
      now.seed,
    );
  }
  return (
    <main class="try-pal">
      <h1>{t.try.title}</h1>
      <p class="muted small">{t.try.note}</p>
      {t.help.map((line) => (
        <p key={line} class="small">
          {line}
        </p>
      ))}
      {last !== null && (
        <p class="notice" role="status">
          {last}
        </p>
      )}
      <button
        type="button"
        class="button button--primary"
        onClick={() => setNow(sample(data))}
        data-testid="tavern-start"
      >
        {t.tab}
      </button>
      <button type="button" class="button" onClick={() => location.assign(location.pathname)}>
        {fairText.try.back}
      </button>
    </main>
  );
}
