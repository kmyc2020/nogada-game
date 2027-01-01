/** 맛보기: 달래와 소금 붓기(M9-76b). 주소 `?try=salt` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { SaltResult } from '../../minigames/together/saltScene';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';
import { saltText as t } from '../togetherText';

export function TrySalt({ data }: { data: GameData }) {
  const [round, setRound] = useState({ n: 0, how: true, from: 0 });
  const [end, setEnd] = useState<SaltResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'salt', now: 0 })));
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
        scene={(s) => s.saltMinigame}
        plan={{ seed: `${Date.now()}`, from: round.from }}
        labels={withHow(t.labels, 'salt', round.how)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  const back = !end.won && end.stage > 0;
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🧂 {end.won ? t.done(end.saved) : t.lost}</h2>
        <p class="center">{end.won ? <strong>{t.after}</strong> : t.tip}</p>
        <p class="small center">{t.score(end.caught, end.scooped)}</p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          {back && (
            <button
              type="button"
              class="button button--primary"
              onClick={() => go(false, end.stage)}
              data-testid="try-retry"
            >
              {t.retry(t.vessels[end.stage]!)}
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
