/** 큰 날씨를 마을과 함께 준비하는 창(M9-50a): 짧은 이야기 → 이미 있는 짧은 판 → 고맙다는 말. 규칙은 core/bigWeather */
import { useState } from 'preact/hooks';
import { bigToHelp } from '../../core/bigWeather';
import { useGame, useGameContext } from '../../store/useGame';
import { bigText as t } from '../bigText';
import { Chip } from '../village/kit';
import { Dialog } from '../components/Dialog';
import { choreScene } from './happening';

export function BigWindow({ onClose }: { onClose(): void }) {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const [step, setStep] = useState<'ask' | 'play' | 'thanks'>('ask');
  // 거들고 나면 상태에서 사라지므로 열 때의 것을 쥐고 있는다
  const [big] = useState(() => bigToHelp(state, data));
  const words = big && t.kinds[big.def.id];
  if (!big || !words) return null;
  const { def, start } = big;
  if (step === 'play')
    return choreScene(
      {
        board: def.board,
        skin: def.skin,
        seed: `${state.meta.seed}/big/${start}`,
        hard: false,
        title: words.title,
      },
      ({ won }) => {
        if (!won) return onClose();
        game.dispatch({ type: 'big/ready' });
        setStep('thanks');
      },
    );
  const done = step === 'thanks';
  return (
    <Dialog label={words.title} testId="big" onClose={onClose}>
      <h2 class="dialog__title center">
        {def.emoji} {words.title}
      </h2>
      <p class="talk__say" role="status" data-testid="big-say">
        {done ? words.thanks : words.ask[big.phase === 'now' ? 1 : 0]}
      </p>
      {done ? (
        <p class="center">
          <Chip tone="good">{t.fame(data.world.big.reputation)}</Chip>
        </p>
      ) : (
        <p class="muted center">{t.free}</p>
      )}
      <div class="stack stack--tight">
        {!done && (
          <button
            type="button"
            class="button button--primary"
            onClick={() => setStep('play')}
            data-autofocus
            data-testid="big-help"
          >
            {words.go}
          </button>
        )}
        <button
          type="button"
          class={`button${done ? ' button--primary' : ''}`}
          onClick={onClose}
          data-testid="big-close"
          {...(done && { 'data-autofocus': true })}
        >
          {done ? t.bye : t.later}
        </button>
      </div>
    </Dialog>
  );
}
