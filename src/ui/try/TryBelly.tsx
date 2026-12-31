/** 맛보기: 큰 빙어의 뱃속(M9-62d). 주소 `?try=ice.belly`, 둘째·셋째 방부터는 `.2`·`.3` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { BellyPlan, BellyResult } from '../../minigames/belly';
import type { BellyRoom } from '../../minigames/belly/belly';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { bellyText as t } from '../bellyText';
import { installTestHooks } from '../testHooks';

export function TryBelly({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [round, setRound] = useState<{ n: number; plan: BellyPlan }>(() => {
    const at = Number((fieldId ?? '').split('.')[2]);
    return { n: 0, plan: { from: (at === 2 || at === 3 ? at - 1 : 0) as BellyRoom, seed: 'try0' } };
  });
  const [end, setEnd] = useState<BellyResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'belly', now: 0 })));
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (from: BellyRoom) => {
    setEnd(null);
    setRound({ n: round.n + 1, plan: { from, seed: `try${round.n + 1}` } });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.bellyMinigame}
        plan={round.plan}
        labels={withHow(t.labels, 'belly', round.n === 0)}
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
        <h2 class="dialog__title center">🐟 {end.won ? t.done : t.stopped}</h2>
        <p class="center">
          <strong>{end.won ? t.kit : ''}</strong>
        </p>
        <p class="small center">{t.score(Math.round(end.ms / 1000), end.turns, end.falls)}</p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          {t.parts.map((name, i) => (
            <button
              key={name}
              type="button"
              class={i === 0 ? 'button button--primary' : 'button'}
              onClick={() => go(i as BellyRoom)}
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
