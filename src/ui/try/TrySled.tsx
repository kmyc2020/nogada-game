/** 맛보기: 눈사태 썰매(M9-63). 주소 `?try=sled`, 개울·둔덕·벼랑부터는 `.2`·`.3`·`.4` */
import { useEffect, useState } from 'preact/hooks';
import { setOverPlace } from '../../audio/cue';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { SledPlan, SledResult } from '../../minigames/sled';
import type { Part } from '../../minigames/sled/run';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { HAT_NAMES, sledText as t } from '../sledText';
import { installTestHooks } from '../testHooks';

export function TrySled({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [round, setRound] = useState<{ n: number; plan: SledPlan }>(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return { n: 0, plan: { from: (at >= 2 && at <= 4 ? at - 1 : 0) as Part } };
  });
  const [end, setEnd] = useState<SledResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'sled', now: 0 })));
    return () => setOverPlace(null);
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (from: Part) => {
    setEnd(null);
    setRound({ n: round.n + 1, plan: { from } });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.sledMinigame}
        plan={round.plan}
        labels={withHow(t.labels, 'sled', round.n === 0)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🛷 {end.landed ? t.done : t.stopped}</h2>
        <p class="center">
          <strong>{t.time(Math.round(end.ms / 1000))}</strong> · {t.hits(end.bumps, end.buried)}
        </p>
        {end.hats.length > 0 && (
          <p class="small center">{t.hats([...new Set(end.hats)].map((h) => HAT_NAMES[h]))}</p>
        )}
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          {t.parts.map((name, i) => (
            <button
              key={name}
              type="button"
              class={i === 0 ? 'button button--primary' : 'button'}
              onClick={() => go(i as Part)}
              data-testid={`try-from-${i + 1}`}
            >
              {name}
            </button>
          ))}
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
