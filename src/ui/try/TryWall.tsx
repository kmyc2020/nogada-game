/** 맛보기: 곶감 서리(M9-91). 주소 `?try=wall`, 뒷골목은 `?try=wall.2`, 장독은 `?try=wall.3` */
import { withHow } from '../howText';
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { WallPlan, WallResult } from '../../minigames/folk/wall';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { wallText as t } from '../folkText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

export function TryWall({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [plan, setPlan] = useState<WallPlan>(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return { seed: seed(), from: at === 1 || at === 2 || at === 3 ? at : 0 };
  });
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<WallResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'wall', now: 0 }))),
    [],
  );
  const go = (from: WallPlan['from']) => {
    setEnd(null);
    setFirst(false);
    setPlan({ seed: seed(), from });
  };
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.wallMinigame}
        plan={plan}
        labels={withHow(t.labels, 'wall', first)}
        title={t.title}
        help={t.help}
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">{t.got(end.left)}</h2>
        <p class="center">
          {t.picked(end.got)}
          {end.most > 0 && (
            <>
              <br />
              {t.most(end.most)}
            </>
          )}
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => go(1)}
            data-testid="try-again"
          >
            {t.more}
          </button>
          <button type="button" class="button" onClick={() => go(0)}>
            {t.again}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
