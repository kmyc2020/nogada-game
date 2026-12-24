/** 맛보기: 떠돌이 고수와 칼 맞대기(M9-20c). 주소 `?try=blade` 또는 `?try=blade.3`처럼 몇째 고수와 바로 */
import { useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import type { WandererDef } from '../../data/schema';
import type { BladePlan } from '../../minigames/fair';
import { bladeScene } from '../field/blade';
import { bladeText, fairText } from '../fairText';

const t = bladeText.try;

export function TryBlade({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const { people } = data.wanderers;
  /** 여기서 채운 수첩. 다시 겨뤄도 남는다 */
  const [notes, setNotes] = useState<Record<string, number>>({});
  const make = (foe: WandererDef, all: boolean): BladePlan => ({
    kind: 'blade',
    setup: {
      seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      foe,
      edge: 1,
      known: all ? 2 ** foe.forms.length - 1 : (notes[foe.id] ?? 0),
    },
    rival: foe,
    tip: foe.tips[0],
  });
  const [play, setPlay] = useState<{ id: string; plan: BladePlan } | null>(() => {
    const w = people[Number((fieldId ?? '').split('.')[1]) - 1];
    return w ? { id: w.id, plan: make(w, false) } : null;
  });
  const [last, setLast] = useState<boolean | null>(null);
  if (play)
    return bladeScene(play.plan, (r) => {
      setNotes({ ...notes, [play.id]: (notes[play.id] ?? 0) | (r.known ?? 0) });
      setLast(r.won);
      setPlay(null);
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
      {people.map((w, i) => (
        <section key={w.id}>
          <h2>
            {i + 1}. {w.name}
          </h2>
          <p class="muted small">“{w.says}”</p>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => setPlay({ id: w.id, plan: make(w, false) })}
              data-testid={`blade-${i + 1}`}
            >
              {bladeText.go(1).replace(/ \(.*/, '')}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => setPlay({ id: w.id, plan: make(w, true) })}
            >
              {t.known}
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
