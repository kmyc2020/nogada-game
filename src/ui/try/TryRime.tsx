/** 맛보기: 눈 마을과 첫날 밤(M9-64c). 주소 `?try=rime` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { RimePlan, RimeResult } from '../../minigames/rime';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { rimeText as t } from '../rimeText';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';

export function TryRime({ data }: { data: GameData }) {
  const [round, setRound] = useState({ n: 0, how: true });
  const [end, setEnd] = useState<RimeResult | null>(null);
  const [plan] = useState<RimePlan>(() => ({ walk: data.maps.walk }));
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'rime', now: 0 })));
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
        scene={(s) => s.rimeMinigame}
        plan={plan}
        labels={withHow(t.labels, 'rime', round.how)}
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
        <h2 class="dialog__title center">🔥 {t.done}</h2>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => location.assign(`${location.pathname}?try=ice`)}
            data-testid="rime-river"
          >
            {t.river}
          </button>
          <button type="button" class="button" onClick={() => go(false)} data-testid="try-again">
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
