/** 맛보기: 펫 겨루기(M9-06). 주소 `?try=ring` 또는 `?try=ring.3`처럼 몇째 고수와 바로 */
import { useState } from 'preact/hooks';
import { masterTeam } from '../../core/petRing';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import type { RingMaster } from '../../data/schema';
import type { RingPlan } from '../../minigames/petring';
import { ringText } from '../ringText';
import { ringPlan, ringScene } from '../windows/ring';

const t = ringText.try;

export function TryRing({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const { masters } = data.ring;
  // 다른 고수의 펫을 고수의 기량 없이 빌린다. 힘이 비슷한 이웃 고수의 것이라 어울린다
  const make = (master: RingMaster, told: boolean): RingPlan => {
    const i = masters.indexOf(master);
    const lender = masters[Math.min(i + 1, masters.length - 1)]!;
    return ringPlan(
      data,
      master,
      masterTeam(data, { ...lender, craft: 1 }),
      seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      told ? master.tips.at(-1)! : null,
    );
  };
  const [plan, setPlan] = useState<RingPlan | null>(() => {
    const m = masters[Number((fieldId ?? '').split('.')[1]) - 1];
    return m ? make(m, false) : null;
  });
  const [last, setLast] = useState<boolean | null>(null);
  if (plan)
    return ringScene(plan, (r) => {
      setLast(r.won);
      setPlan(null);
    });
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p class="muted small">{t.note}</p>
      {last !== null && (
        <p class="notice" role="status">
          {last ? t.won : t.lost}
        </p>
      )}
      {masters.map((m, i) => (
        <section key={m.id}>
          <h2>
            {i + 1}. {m.name} {m.pets.map((p) => data.petById[p.pet]!.emoji).join('')}
          </h2>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => setPlan(make(m, false))}
              data-testid={`ring-${i + 1}`}
            >
              {t.go}
            </button>
            <button type="button" class="button" onClick={() => setPlan(make(m, true))}>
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
        {t.back}
      </button>
    </main>
  );
}
