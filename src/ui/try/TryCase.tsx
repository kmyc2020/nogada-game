/** 맛보기: 수상한 사건(M9-40f). 주소 `?try=case`, 바로 한 편은 `?try=case.bell` 꼴 */
import { useState } from 'preact/hooks';
import type { GameData } from '../../data';
import type { CaseDef } from '../../data/schema';
import { CASES, caseText as t } from '../caseText';
import { Dialog } from '../components/Dialog';
import { CaseRun, CaseStory } from '../windows/cases';

export function TryCase({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const { list } = data.cases;
  const [def, setDef] = useState<CaseDef | null>(() => list.find((c) => c.id === fieldId) ?? null);
  const [end, setEnd] = useState<{ def: CaseDef; stars: number } | null>(null);
  if (def)
    return (
      <CaseRun
        def={def}
        seed="try"
        onDone={(r) => {
          setDef(null);
          if (r.solved) setEnd({ def, stars: r.stars });
        }}
      />
    );
  return (
    <main class="try-pal">
      <h1>{t.try}</h1>
      <p class="muted small">{t.tryNote}</p>
      {list.map((c) => (
        <section key={c.id}>
          <button
            type="button"
            class="button button--primary"
            onClick={() => setDef(c)}
            data-testid={c.id}
          >
            {c.emoji} {c.name}
          </button>
          <p class="muted small">{CASES[c.id]!.ask[0]}</p>
        </section>
      ))}
      {end && (
        <Dialog label={end.def.name} testId="case" onClose={() => setEnd(null)}>
          <h2 class="dialog__title">
            {end.def.emoji} {end.def.name}
          </h2>
          <CaseStory
            def={end.def}
            data={data}
            got={{
              type: 'case/solved',
              id: end.def.id,
              stars: end.stars,
              first: true,
              friend: null,
              reputation: 0,
            }}
            best={end.stars}
          />
          <button
            type="button"
            class="button button--primary"
            onClick={() => setEnd(null)}
            data-autofocus
            data-testid="case-close"
          >
            {t.close}
          </button>
        </Dialog>
      )}
    </main>
  );
}
