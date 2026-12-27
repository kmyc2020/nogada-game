/** 맛보기: 넋 무기(M9-104). 주소 `?try=soul`, 뒤의 장면은 `?try=soul.2`(뒷마당)·`soul.3`(빈터)·`soul.4`(멧돼지) */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import type { SoulId } from '../../core/souls';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { SoulPlan, SoulResult, SoulStep } from '../../minigames/soul';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { soulText as t } from '../soulText';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

export function TrySoul({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [config] = useState(() => combatOf(data.combat));
  const make = (from: SoulStep, only = false): SoulPlan => ({
    seed: seed(),
    config,
    from,
    only,
  });
  const [plan, setPlan] = useState(() => {
    const at = Number((fieldId ?? '').split('.')[1]) - 1;
    return make(at === 1 || at === 2 || at === 3 ? at : 0);
  });
  /** 처음 여는 판에서만 설명이 나온다 */
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<SoulResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'soul', now: 0 }))),
    [],
  );
  const go = (next: SoulPlan) => {
    setEnd(null);
    setFirst(false);
    setPlan(next);
  };
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.soulMinigame}
        plan={plan}
        labels={withHow(t.labels, 'soul', first)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  const most = (Object.keys(end.held) as SoulId[]).reduce((a, b) =>
    end.held[b] > end.held[a] ? b : a,
  );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🗡️ {t.done}</h2>
        {end.held[most] > 0 && (
          <p class="center">
            <strong>{t.labels[`arm.${most}`]}</strong> · {t.most[most]}
          </p>
        )}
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
          <button
            type="button"
            class="button"
            onClick={() => go(make(2, true))}
            data-testid="try-lea"
          >
            {t.lea}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
