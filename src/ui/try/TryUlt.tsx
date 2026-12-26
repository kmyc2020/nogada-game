/** 맛보기: 달을 찧는 토끼(M9-80b). 주소 `?try=ult`, 멈춘 때부터는 `?try=ult.now` */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { UltPlan, UltResult } from '../../minigames/pack/ult';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { lateText } from '../lateText';
import { packText } from '../packText';
import { installTestHooks } from '../testHooks';

const t = packText.ult;
const labels = { ...lateText.arena.labels, ...packText.labels };
const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

export function TryUlt({ data, fieldId }: { data: GameData; fieldId: string | null }) {
  const [plan, setPlan] = useState<UltPlan>(() => ({
    seed: seed(),
    config: combatOf(data.combat),
    now: fieldId === 'ult.now',
  }));
  const [end, setEnd] = useState<UltResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'ult', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.packUltMinigame}
        plan={plan}
        labels={labels}
        title={t.title}
        help={t.help}
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">{t.won}</h2>
        <p class="center">
          {t.most(end.most)}
          <br />
          {t.turned(end.turned)}
        </p>
        <p class="muted small center">{packText.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => {
              setEnd(null);
              setPlan({ ...plan, seed: seed(), now: false });
            }}
            data-testid="try-again"
          >
            {packText.again}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {packText.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
