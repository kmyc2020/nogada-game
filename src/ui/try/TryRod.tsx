/** 맛보기: 낚싯바늘을 쓰는 막둥이(M9-113). 주소 `?try=rod`, 뒤 장면부터는 `.2`·`.3`·`.4` */
import { useEffect, useState } from 'preact/hooks';
import { setOverPlace } from '../../audio/cue';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { CatchId } from '../../data/rod';
import type { PartNo, RodPlan, RodResult } from '../../minigames/rod';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { rodText as t } from '../rodText';
import { installTestHooks } from '../testHooks';

export function TryRod({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [round, setRound] = useState<{ n: number; plan: RodPlan }>(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return { n: 0, plan: { seed: 'rod', from: (at >= 2 && at <= 4 ? at : 1) as PartNo } };
  });
  const [end, setEnd] = useState<RodResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'rod', now: 0 })));
    return () => setOverPlace(null);
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (from: PartNo, only = false) => {
    setEnd(null);
    setRound({ n: round.n + 1, plan: { seed: `rod${round.n + 1}`, from, only } });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.rodMinigame}
        plan={round.plan}
        labels={withHow(t.labels, 'rod', round.n === 0)}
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
        <h2 class="dialog__title center">🪝 {t.done}</h2>
        <div class="rod-line" aria-hidden="true">
          {(Object.entries(t.catches) as [CatchId, string][]).map(([id, icon]) => (
            <span key={id} class={end.bag.includes(id) ? 'rod-line__on' : ''}>
              {end.bag.includes(id) ? icon : '🪝'}
            </span>
          ))}
        </div>
        <p class="center">
          {t.time(Math.round(end.ms / 1000))}
          {t.casts(end.casts)}
          {end.at === 4 && ` · ${t.hats(end.hats)}`}
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => go(1)}
            data-testid="try-again"
          >
            {t.again}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
        <p class="small center">{t.only}</p>
        <div class="button-row">
          {t.parts.map((name, i) => (
            <button
              key={name}
              type="button"
              class="button"
              onClick={() => go((i + 1) as PartNo, true)}
              data-testid={`try-from-${i + 1}`}
            >
              {name}
            </button>
          ))}
        </div>
      </Dialog>
    </main>
  );
}
