/** 맛보기: 자라는 강아지(M9-71). 주소 `?try=grow2`, 갈래를 고르는 데부터는 `?try=grow2.2` */
import { useEffect, useState } from 'preact/hooks';
import { PUP_FORMS } from '../../core/pups';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { Branch, GrowPlan, GrowResult } from '../../minigames/grow';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { growText as t } from '../growText';
import { lateText } from '../lateText';
import { packText } from '../packText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const labels = { ...lateText.arena.labels, ...packText.labels, ...t.labels };

export function TryGrow({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [config] = useState(() => combatOf(data.combat));
  const make = (from: 1 | 4, tried: Branch | null = null): GrowPlan => ({
    seed: seed(),
    config,
    from,
    tried,
  });
  const [plan, setPlan] = useState(() => make((fieldId ?? '').endsWith('.2') ? 4 : 1));
  const [end, setEnd] = useState<GrowResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'grow', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  const again = (from: 1 | 4) => {
    const last = end?.forms.at(-1);
    setEnd(null);
    setPlan(make(from, last === 'guard' || last === 'sled' ? last : null));
  };
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.growMinigame}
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
        <h2 class="dialog__title center">{t.done}</h2>
        <p class="center">
          <strong>{t.grew(end.forms.map((f) => PUP_FORMS[f].name))}</strong>
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => again(4)}
            data-testid="try-other"
          >
            {t.other}
          </button>
          <button type="button" class="button" onClick={() => again(1)} data-testid="try-again">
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
