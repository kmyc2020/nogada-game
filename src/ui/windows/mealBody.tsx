/** 먹으면 바뀌는 몸(M9-107): 솥의 김 속에 비치는 모습과, 바뀐 몸을 되돌리는 물 한 바가지 */
import type { BodyId } from '../../core/body';
import { bodyToday } from '../../core/mealBody';
import type { GameState } from '../../core/state';
import { useGameContext } from '../../store/useGame';
import { useSay } from '../village/kit';
import { windowText } from '../windowText';

const t = windowText.kitchen.body;

/** 이 솥(음식)을 먹으면 되는 몸 한 줄. 여느 몸이면 plain일 때만 말한다 */
export function BodyLine({ body, plain }: { body: BodyId | null; plain?: boolean }) {
  if (!body) return plain ? <span class="muted small">{t.none}</span> : null;
  const { emoji, name, desc } = t.list[body];
  return (
    <span class="small" data-testid="body-line" data-body={body}>
      {emoji} <strong>{t.turns(name)}</strong> {desc}
    </span>
  );
}

export function TodaysBody({ state }: { state: GameState }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const body = bodyToday(state);
  if (!body) return null;
  const { emoji, name, desc } = t.list[body];
  return (
    <div class="notice center" data-testid="todays-body">
      <strong>
        {emoji} {t.now(name)}
      </strong>
      <br />
      <span class="small">{desc}</span>
      <br />
      <button
        type="button"
        class="button"
        disabled={!!state.jobs.active}
        onClick={() => {
          if (!rejected(game.dispatch({ type: 'meal/water' }))) say(t.back);
        }}
        data-testid="drink-water"
      >
        💧 {t.water}
      </button>
    </div>
  );
}
