/** 맛보기: 넉살과 값 싸움(M9-82). 주소 `?try=price`, 둘째 판은 `?try=price.2` */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { PricePlan, PriceResult } from '../../minigames/rival/priceScene';
import type { Round } from '../../minigames/rival/price';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { priceText as t } from '../priceText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

export function TryPrice({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [plan, setPlan] = useState<PricePlan>(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return { seed: seed(), from: (at === 2 ? 2 : 1) as Round, learn: at !== 2 };
  });
  const [end, setEnd] = useState<PriceResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'price', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  const go = (from: Round) => {
    setEnd(null);
    setPlan({ seed: seed(), from });
  };
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.priceMinigame}
        plan={plan}
        labels={t.labels}
        title={t.title}
        help={t.help}
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🪭 {t.done}</h2>
        <p class="center">
          <strong>{t.kept(end.me, end.him)}</strong> · <strong>{t.baited(end.baited)}</strong>
        </p>
        <div class="button-row">
          {([2] as const).map((n) => (
            <button
              key={n}
              type="button"
              class="button"
              onClick={() => go(n)}
              data-testid={`try-from-${n}`}
            >
              {t.round(n)}
            </button>
          ))}
        </div>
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
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
