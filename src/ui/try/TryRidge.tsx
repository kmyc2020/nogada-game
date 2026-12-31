/** 맛보기: 눈보라 능선(M9-64 가). 주소 `?try=ridge`, 바람 부는 등성이와 눈거인부터는 `.2`·`.3` */
import { useEffect, useState } from 'preact/hooks';
import { setOverPlace } from '../../audio/cue';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { RidgePlan, RidgeResult } from '../../minigames/ridge';
import type { RidgeRoom } from '../../minigames/ridge/ball';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { ridgeText as t } from '../ridgeText';
import { installTestHooks } from '../testHooks';

export function TryRidge({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [round, setRound] = useState<{ n: number; plan: RidgePlan }>(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return { n: 0, plan: { from: (at === 2 || at === 3 ? at - 1 : 0) as RidgeRoom, seed: 'try0' } };
  });
  const [end, setEnd] = useState<RidgeResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'ridge', now: 0 })));
    return () => setOverPlace(null);
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (from: RidgeRoom) => {
    setEnd(null);
    setRound({ n: round.n + 1, plan: { from, seed: `try${round.n + 1}` } });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.ridgeMinigame}
        plan={round.plan}
        labels={withHow(t.labels, 'ridge', round.n === 0)}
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
        <h2 class="dialog__title center">☃️ {end.won ? t.done : t.stopped}</h2>
        <p class="center">
          <strong>{t.size(end.best)}</strong>
        </p>
        <p class="small center">{t.score(end.eaten, end.falls, Math.round(end.ms / 1000))}</p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          {t.parts.map((name, i) => (
            <button
              key={name}
              type="button"
              class={i === 0 ? 'button button--primary' : 'button'}
              onClick={() => go(i as RidgeRoom)}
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
