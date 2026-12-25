/** 낙타 행렬(M9-60c): 솔재의 나루 가는 길에서 모래 고장으로 다녀온다. 하루 첫걸음에만 시간이 든다 */
import { useState } from 'preact/hooks';
import { canCarry, RUINS, sandBlock, wentToday } from '../../core/sand';
import { SAND } from '../../data/sand';
import type { SandPlan } from '../../minigames/sand';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { sandText as t } from '../sandText';
import { Chip, useSay, type WindowProps } from '../village/kit';
import { landsShut, Shut } from './shut';

export function SandCard({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [plan, setPlan] = useState<SandPlan | null>(null);
  const block = sandBlock(state, data);
  if (landsShut()) return state.sand.day ? <Shut land="sand" /> : null;
  const go = () => {
    if (game.dispatch({ type: 'sand/go' }).some((e) => e.type === 'action/rejected')) return;
    const now = game.getState();
    setPlan({
      seed: `${now.meta.seed}/${now.clock.day}`,
      sand: now.sand,
      room: canCarry(now, data),
      touch: window.matchMedia('(pointer: coarse)').matches,
    });
  };
  const leave = () => {
    setPlan(null);
    say(t.bye);
  };
  return (
    <section class="notice stack stack--tight" data-testid="sand">
      <strong>🐪 {t.card.title}</strong>
      <span>{t.card.desc}</span>
      {block === 'locked' ? (
        <small class="muted">🔒 {t.card.locked}</small>
      ) : (
        <>
          <button
            type="button"
            class="button button--primary button--go"
            disabled={block !== null}
            onClick={go}
            data-testid="sand-go"
          >
            🐪{' '}
            {block === 'not-enough-time'
              ? t.card.late
              : wentToday(state)
                ? t.card.again
                : t.card.go(SAND.hours)}
          </button>
          <Chip testId="sand-count">{t.card.count(state.sand.dug, RUINS, state.sand.water)}</Chip>
        </>
      )}
      {plan && (
        <ScenePlayer
          scene={(s) => s.sandMinigame}
          plan={plan}
          title={t.title}
          help={plan.touch ? t.help.touch : t.help.pointer}
          fluid
          noFinish
          tools={
            <button type="button" class="button" onClick={leave} data-testid="sand-out">
              {t.out}
            </button>
          }
          onReport={(action) => ({
            ok: !game.dispatch(action).some((e) => e.type === 'action/rejected'),
          })}
          onFinish={leave}
        />
      )}
    </section>
  );
}
