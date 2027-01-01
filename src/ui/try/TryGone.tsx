/** 맛보기: 달래가 사라지는 아침(M9-65). 주소 `?try=gone` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { GonePlan, GoneResult } from '../../minigames/gone';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { goneText as t } from '../goneText';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';

export function TryGone({ data }: { data: GameData }) {
  const [round, setRound] = useState({ n: 0, how: true });
  const [end, setEnd] = useState<GoneResult | null>(null);
  const [plan] = useState<GonePlan>(() => ({
    region: data.maps.maps.find((m) => m.region === 'region.mulbitnaru')!,
    walk: data.maps.walk,
  }));
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'gone', now: 0 })));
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
        scene={(s) => s.goneMinigame}
        plan={plan}
        labels={withHow(t.labels, 'gone', round.how)}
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
        <h2 class="dialog__title center">🏔️ {t.done}</h2>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => location.assign(`${location.pathname}?try=sled`)}
            data-testid="gone-sled"
          >
            {t.sled}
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
