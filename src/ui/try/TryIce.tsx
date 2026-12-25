/** 맛보기: 빙판 밀치기(M9-61). 주소 `?try=ice`, 셋째 판부터는 `?try=ice.3` */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { IcePlan, IceResult } from '../../minigames/ice';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { iceText as t } from '../iceText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const clock = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`;
};

export function TryIce({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const from = Number((fieldId ?? '').split('.')[1]) - 1;
  const [plan, setPlan] = useState<IcePlan>(() => ({
    seed: seed(),
    lap: 0,
    wave: from >= 0 && from < 5 ? from : 0,
  }));
  const [end, setEnd] = useState<IceResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'ice', now: 0 }))),
    [],
  );
  const go = (lap: number) => {
    setEnd(null);
    setPlan({ seed: seed(), lap, wave: 0 });
  };
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.iceMinigame}
        plan={plan}
        labels={t.labels}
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
        <h2 class="dialog__title center">🧊 {t.won(clock(end.ms))}</h2>
        <p class="center">
          {t.best(end.best)}
          <br />
          {t.wet(end.wet)}
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => go(end.lap + 1)}
            data-testid="try-again"
          >
            {t.again(end.lap + 1)}
          </button>
          <button type="button" class="button" onClick={() => go(0)}>
            {t.retry}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
