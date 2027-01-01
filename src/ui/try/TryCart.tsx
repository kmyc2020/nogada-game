/** 맛보기: 수레 길(M9-84). 주소 `?try=cart`, 둘째·셋째 길부터는 `?try=cart.2`·`?try=cart.3` */
import { withHow } from '../howText';
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { fillFieldProps } from '../../data/fieldProps';
import { combatOf } from '../../data/foes';
import type { CartPlan, CartResult } from '../../minigames/cart';
import { createGameStore } from '../../store/gameStore';
import { cartText as t } from '../cartText';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { lateText } from '../lateText';
import { packText } from '../packText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const labels = { ...lateText.arena.labels, ...packText.labels, ...t.labels };

export function TryCart({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  fillFieldProps(data);
  const [config] = useState(() => combatOf(data.combat));
  const make = (from: 1 | 2 | 3): CartPlan => ({
    seed: seed(),
    config,
    field: data.fields.fields.find((f) => f.id === 'field.bamboo')!,
    from,
  });
  const part = Number((fieldId ?? '').split('.')[1]);
  const [plan, setPlan] = useState(() => make(part === 2 || part === 3 ? part : 1));
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<CartResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'cart', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  const again = (from: 1 | 3) => {
    setEnd(null);
    setFirst(false);
    setPlan(make(from));
  };
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.cartMinigame}
        plan={plan}
        labels={withHow(labels, 'cart', first)}
        title={t.title}
        help={t.help}
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">{t.done}</h2>
        <p class="center">
          <strong>{t.money(end.earned)}</strong>
          <br />
          {t.spilled(end.spilled)}
          <br />
          {t.regained(end.regained)}
          <br />
          {t.gone(end.lost)}
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => again(1)}
            data-testid="try-again"
          >
            {t.again}
          </button>
          <button type="button" class="button" onClick={() => again(3)} data-testid="try-third">
            {t.third}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
