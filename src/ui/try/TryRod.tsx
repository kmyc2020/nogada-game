/** 맛보기: 낚싯바늘을 쓰는 막둥이(M9-113). 주소 `?try=rod`, 뒤 장면부터는 `.2`·`.3`·`.4` */
import { useEffect, useState } from 'preact/hooks';
import { setOverPlace } from '../../audio/cue';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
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
  const go = (from: PartNo) => {
    setEnd(null);
    setRound({ n: round.n + 1, plan: { seed: `rod${round.n + 1}`, from } });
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
        <p class="center">
          {t.time(Math.round(end.ms / 1000))}
          {t.casts(end.casts)}
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          {t.parts.map((name, i) => (
            <button
              key={name}
              type="button"
              class={i === 0 ? 'button button--primary' : 'button'}
              onClick={() => go((i + 1) as PartNo)}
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
