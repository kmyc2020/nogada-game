/** 맛보기: 달래와 의자 고치기(M9-76b). 주소 `?try=chair` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { ChairResult } from '../../minigames/together/chairScene';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';
import { chairText as t } from '../togetherText';

export function TryChair({ data }: { data: GameData }) {
  const [round, setRound] = useState({ n: 0, how: true, from: 0 });
  const [end, setEnd] = useState<ChairResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'chair', now: 0 })));
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (how: boolean, from = 0) => {
    setEnd(null);
    setRound({ n: round.n + 1, how, from });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.chairMinigame}
        plan={{ seed: `${Date.now()}`, from: round.from }}
        labels={withHow(t.labels, 'chair', round.how)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  const back = !end.won && end.who > 0;
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🪑 {end.won ? t.done(end.falls) : t.lost}</h2>
        <p class="center">{end.won ? <strong>{t.after}</strong> : t.tip}</p>
        <p class="small center">{t.score(end.perfect, end.closes)}</p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          {back && (
            <button
              type="button"
              class="button button--primary"
              onClick={() => go(false, end.who)}
              data-testid="try-retry"
            >
              {t.retry(t.chairs[end.who]!)}
            </button>
          )}
          <button
            type="button"
            class={back ? 'button' : 'button button--primary'}
            onClick={() => go(false)}
            data-testid="try-again"
          >
            {t.again}
          </button>
          <button type="button" class="button" onClick={() => go(true)} data-testid="try-how">
            {t.how}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
