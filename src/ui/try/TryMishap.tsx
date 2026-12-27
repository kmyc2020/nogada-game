/** 맛보기: 낚시하다 배째 끌려가기(M9-83). 주소 `?try=mishap`, 끌려가기부터는 `.2`, 뱃전부터는 `.3` */
import { useEffect, useState } from 'preact/hooks';
import { setOverPlace } from '../../audio/cue';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { MishapFrom, MishapPlan, MishapResult } from '../../minigames/mishap';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { mishapText as t } from '../mishapText';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

export function TryMishap({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [plan, setPlan] = useState<MishapPlan>(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return { seed: seed(), from: (at === 2 || at === 3 ? at : 1) as MishapFrom };
  });
  /** 처음 여는 판에서만 설명이 나온다 */
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<MishapResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'mishap', now: 0 })));
    return () => setOverPlace(null);
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (from: MishapFrom) => {
    setEnd(null);
    setFirst(false);
    setPlan({ seed: seed(), from });
  };
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.mishapMinigame}
        plan={plan}
        labels={withHow(t.labels, 'mishap', first)}
        title={t.title}
        help={t.help}
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🎣 {end.won ? t.won : t.let}</h2>
        <p class="center">
          {end.won ? (
            <strong>
              {t.dragged(Math.round(end.ms / 1000))} · {t.falls(end.falls)}
            </strong>
          ) : (
            t.letNote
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
            {t.again}
          </button>
          <button type="button" class="button" onClick={() => go(2)} data-testid="try-from-2">
            {t.from}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
