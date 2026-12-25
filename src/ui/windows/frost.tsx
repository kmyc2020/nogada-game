/** 눈 고개 너머(M9-60d): 솔재에서 북쪽 얼음 고장에 다녀온다. 눈 고개에 가 본 적이 없으면 보이지 않는다 */
import { useState } from 'preact/hooks';
import { frostBlock, frostNext, frostOpen, frostStage } from '../../core/frost';
import { companions, petLook } from '../../core/pets';
import { FROST } from '../../data/frost';
import frostPrize from '../../data/frostPiece.json';
import type { FrostPlan } from '../../minigames/frost';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { frostText as t } from '../frostText';
import { Chip, Meter, useSay, type WindowProps } from '../village/kit';
import { landsShut, Shut } from './shut';

const FULL = FROST.stages.length;

export function FrostCard({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [plan, setPlan] = useState<FrostPlan | null>(null);
  if (!frostOpen(state)) return null;
  if (landsShut()) return state.frost.logs ? <Shut land="frost" /> : null;
  const stage = frostStage(state.frost.logs);
  const enter = () =>
    setPlan({
      seed: `${state.meta.seed}/${state.clock.day}`,
      day: state.clock.day,
      frost: state.frost,
      pets: companions(state, data)
        .slice(0, 3)
        .map((p) => petLook(data, p)),
      touch: window.matchMedia('(pointer: coarse)').matches,
    });
  const leave = () => {
    const prize =
      frostNext(plan!.frost.logs) !== null && frostNext(game.getState().frost.logs) === null
        ? frostPrize
        : null;
    setPlan(null);
    say(
      prize
        ? { message: t.bye, celebrate: true, lines: [`${prize.emoji} ${t.prize(prize.name)}`] }
        : t.bye,
    );
  };
  return (
    <section class="notice stack stack--tight" data-testid="frost">
      <strong>🏔️ {t.card.title}</strong>
      <span>{t.card.desc}</span>
      <button
        type="button"
        class="button button--primary button--go"
        disabled={frostBlock(state, data) !== null}
        onClick={enter}
        data-testid="frost-go"
      >
        🔥 {t.card.go}
      </button>
      <Meter value={stage} max={FULL} label={t.title} tone="good" />
      <div class="chips">
        <Chip testId="frost-stage">{t.card.logs(stage)}</Chip>
      </div>
      <small class="muted">{t.card.free}</small>
      {plan && (
        <ScenePlayer
          scene={(s) => s.frostMinigame}
          plan={plan}
          title={t.title}
          help={plan.touch ? t.help.touch : t.help.pointer}
          fluid
          noFinish
          tools={
            <button type="button" class="button" onClick={leave} data-testid="frost-out">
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
