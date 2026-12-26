/** 맛보기: 펫 내보내기(M9-70). 주소 `?try=pack`, 둘째·셋째 싸움부터는 `?try=pack.2`·`?try=pack.3`.
 * `?try=pack.tame`은 조련 고렙: 펫이 죽지 않고 체력 1로 후퇴한다. `?try=pack.max`는 다 키운 전설 넷 */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { PackPlan, PackResult } from '../../minigames/pack';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { lateText } from '../lateText';
import { packText as t } from '../packText';
import { installTestHooks } from '../testHooks';
import { TryPackMax } from './TryPackMax';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const labels = { ...lateText.arena.labels, ...t.labels };

export function TryPack({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [config] = useState(() => {
    const base = combatOf(data.combat);
    return {
      ...base,
      enemies: base.enemies.map((e) => (e.id === 'foe.boar' ? { ...e, name: t.boar } : e)),
    };
  });
  const [, part, more] = (fieldId ?? '').split('.');
  const from = Number(part) - 1;
  const retreat = part === 'tame';
  const [plan, setPlan] = useState<PackPlan>(() => ({
    seed: seed(),
    config,
    from: from === 1 || from === 2 ? from : 0,
    retreat,
  }));
  const [end, setEnd] = useState<PackResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'pack', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  if (part === 'max')
    return <TryPackMax data={data} from={more === '3' ? 2 : 0} seed={seed} home={home} />;
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.packMinigame}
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
          {t.team(end.team)}
          <br />
          {t.links(end.links)}
          <br />
          {t.clean(end.clean)}
          <br />
          {retreat ? t.fled(end.fled) : t.down(end.down)}
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => {
              setEnd(null);
              setPlan({ seed: seed(), config, from: 0, retreat });
            }}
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
