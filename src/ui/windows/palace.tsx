/** 용궁 문(M9-60b): 섬의 깊은 자리에서 거북을 타고 산호 마을로 들어간다. 문에 들어가 본 적이 없으면 보이지 않는다 */
import { useState } from 'preact/hooks';
import { askingOn, helpedToday, isPalaceOpen, palaceBlock } from '../../core/palace';
import type { PalacePlan } from '../../minigames/palace';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { palaceText as t } from '../palaceText';
import { Chip, Meter, useSay, type WindowProps } from '../village/kit';
import { landsShut, Shut } from './shut';

export function PalaceGate({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [plan, setPlan] = useState<PalacePlan | null>(null);
  if (!isPalaceOpen(state)) return null;
  if (landsShut()) return state.palace.lit ? <Shut land="palace" /> : null;
  const { after, name, emoji } = data.fete.palace;
  const { lit, helped } = state.palace;
  const done = helpedToday(state);
  const enter = () =>
    setPlan({
      seed: `${state.meta.seed}/${state.clock.day}`,
      day: state.clock.day,
      lit,
      all: after,
      helped,
      asking: askingOn(state.clock.day).map((f) => f.id),
      done,
      touch: window.matchMedia('(pointer: coarse)').matches,
    });
  const leave = () => {
    setPlan(null);
    const now = game.getState().palace.lit;
    const prize = plan!.lit < after && now >= after;
    say(prize ? { message: t.bye, celebrate: true, lines: [`${emoji} ${t.prize(name)}`] } : t.bye);
  };
  return (
    <section class="notice stack stack--tight" data-testid="palace">
      <strong>🐢 {t.title}</strong>
      <span>{t.invite}</span>
      <button
        type="button"
        class="button button--primary button--go"
        disabled={palaceBlock(state, null) !== null}
        onClick={enter}
        data-testid="palace-go"
      >
        🐢 {t.go}
      </button>
      <Meter value={lit} max={after} label={t.title} tone="good" />
      <div class="chips">
        <Chip testId="palace-lit">{t.lit(lit, after)}</Chip>
        <Chip>{done ? t.done : t.todo}</Chip>
      </div>
      <small class="muted">{t.free}</small>
      {plan && (
        <ScenePlayer
          scene={(s) => s.palaceMinigame}
          plan={plan}
          title={t.title}
          help={plan.touch ? t.help.touch : t.help.pointer}
          fluid
          noFinish
          tools={
            <button type="button" class="button" onClick={leave} data-testid="palace-out">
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
