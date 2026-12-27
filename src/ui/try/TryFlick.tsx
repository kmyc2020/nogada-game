/** 맛보기: 얼음 알까기(M9-117). 주소 `?try=flick`, 뒤의 상대는 `?try=flick.2`(꼬마)·`?try=flick.3`(곰) */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { FlickPlan } from '../../minigames/flick';
import type { Kind } from '../../minigames/flick/rules';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { flickText as t } from '../flickText';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const FOES = ['granpa', 'kid', 'bear'] as const;
const PRIZES: readonly Kind[] = ['flat', 'bouncy', 'ember'];

export function TryFlick({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const make = (from: number, won = PRIZES.slice(0, from), only = false): FlickPlan => ({
    seed: seed(),
    from,
    won,
    only,
  });
  const [plan, setPlan] = useState(() => {
    const at = Number((fieldId ?? '').split('.')[1]) - 1;
    return make(at === 1 || at === 2 ? at : 0);
  });
  /** 처음 여는 판에서만 설명이 나온다 */
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState(false);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'flick', now: 0 }))),
    [],
  );
  const go = (next: FlickPlan) => {
    setEnd(false);
    setFirst(false);
    setPlan(next);
  };
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.flickMinigame}
        plan={plan}
        labels={withHow(t.labels, 'flick', first)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={() => setEnd(true)}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🧊 {t.done}</h2>
        <p class="center">{t.sub}</p>
        <p class="small center">{t.only}</p>
        <div class="button-row">
          {FOES.map((f, i) => (
            <button
              key={f}
              type="button"
              class="button"
              onClick={() => go(make(i, PRIZES.slice(), true))}
              data-testid={`try-only-${i + 1}`}
            >
              {t.labels[f]}
            </button>
          ))}
        </div>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => go(make(0))}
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
