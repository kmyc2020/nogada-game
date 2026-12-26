/** 맛보기: 용의 숨결(M9-80b). 주소 `?try=breath`, 둘째 싸움부터는 `?try=breath.2`, 1,000레벨 싸움은 `?try=breath.3` */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { BreathPlan, BreathResult } from '../../minigames/pack/breath';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { lateText } from '../lateText';
import { packText } from '../packText';
import { installTestHooks } from '../testHooks';

const t = packText.breath;
const labels = { ...lateText.arena.labels, ...packText.labels };
const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

export function TryBreath({ data, fieldId }: { data: GameData; fieldId: string | null }) {
  const [plan, setPlan] = useState<BreathPlan>(() => ({
    seed: seed(),
    config: combatOf(data.combat),
    from: fieldId === 'breath.3' ? 2 : fieldId === 'breath.2' ? 1 : 0,
  }));
  const [end, setEnd] = useState<BreathResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'breath', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.packBreathMinigame}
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
          {t.joint(end.joint)}
          <br />
          {t.most(end.most, end.share)}
        </p>
        <p class="muted small center">{packText.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => {
              setEnd(null);
              setPlan({ ...plan, seed: seed(), from: 0 });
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
