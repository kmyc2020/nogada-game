/** 맛보기: 업혀 내려오는 밤(M9-76d). 주소 `?try=lantern` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { LanternResult } from '../../minigames/together/lanternScene';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';
import { lanternText as t } from '../togetherText';

export function TryLantern({ data }: { data: GameData }) {
  const [round, setRound] = useState({ n: 0, how: true });
  const [end, setEnd] = useState<LanternResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'lantern', now: 0 })));
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (how: boolean) => {
    setEnd(null);
    setRound({ n: round.n + 1, how });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.lanternMinigame}
        plan={{}}
        labels={withHow(t.labels, 'lantern', round.how)}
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
        <h2 class="dialog__title center">🏮 {end.won ? t.done : t.stopped}</h2>
        {end.won && (
          <p class="center">
            <strong>{t.after}</strong>
          </p>
        )}
        <p class="small center">{t.score(Math.round(end.ms / 1000), end.scared, end.falls)}</p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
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
