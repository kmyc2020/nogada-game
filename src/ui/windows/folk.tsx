/** 마을 사람이 나를 부를 때의 창(M9-91): 다가갈지 고르고, 판을 하고, 가져온 것을 본다. 규칙은 core/folk */
import { useState } from 'preact/hooks';
import { withOnce } from '../howText';
import { folkCall, stallCalls } from '../../core/folk';
import { FOLK_GOAL } from '../../world/happening';
import { neighborGoal } from '../../world/scene';
import { folkData } from '../../data/folk';
import type { WallPlan, WallResult } from '../../minigames/folk/wall';
import { useGame, useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { callText as t, wallText } from '../folkText';
import { close } from '../router';
import { walkWorldTo, warpWorldTo } from '../testHooks';
import { text } from '../text.ko';

export function FolkWindow({ onClose }: { onClose(): void }) {
  const { game } = useGameContext();
  const call = useGame(folkCall);
  const [plan, setPlan] = useState<WallPlan | null>(null);
  const [got, setGot] = useState<{ got: number; left: number } | null>(null);
  const loud = (call?.put ?? 0) > 0;

  if (got)
    return (
      <Dialog label={wallText.title} testId="folk-result" onClose={onClose}>
        <h2 class="dialog__title center">{wallText.got(got.left)}</h2>
        <p class="center">
          {got.got > 0 && t.stored(got.got)}
          {got.got < got.left && ` ${t.full(got.left - got.got)}`}
        </p>
        <p class="center">🌱 {t.seed}</p>
        <button
          type="button"
          class="button button--primary button--go"
          onClick={onClose}
          data-autofocus
          data-testid="folk-close"
        >
          {t.close}
        </button>
      </Dialog>
    );
  if (plan)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.wallMinigame}
        plan={plan}
        labels={withOnce(wallText.labels, 'wall')}
        title={wallText.title}
        help={wallText.help}
        onFinish={(r: WallResult) => {
          // 도중에 그만두면 없던 일이다. 그 밤에 다시 부른다
          if (!r.done) return onClose();
          const left = Math.min(folkData.wall.most, r.left);
          const events = game.dispatch({ type: 'folk/wall', strings: left });
          const e = events.find((x) => x.type === 'folk/walled');
          if (e?.type !== 'folk/walled') return onClose();
          // 씨를 묻은 집 앞에서 깨어난다
          warpWorldTo('place.home');
          setGot({ got: e.got, left });
        }}
      />
    );
  if (!call) return null;
  return (
    <Dialog label={t.title} testId="folk-call" onClose={onClose}>
      <h2 class="dialog__title">🤫 {t.title}</h2>
      <p>{loud ? t.loud : t.quiet}</p>
      <p class="muted small">{t.long}</p>
      <div class="button-row button-row--big">
        <button
          type="button"
          class="button button--primary"
          onClick={() => setPlan({ seed: `${call.id}/${game.getState().clock.day}`, from: 0 })}
          data-autofocus
          data-testid="folk-go"
        >
          {t.go}
        </button>
        <button
          type="button"
          class="button"
          onClick={() => {
            game.dispatch({ type: 'folk/later' });
            onClose();
          }}
          data-testid="folk-later"
        >
          {t.later}
        </button>
      </div>
    </Dialog>
  );
}

/** 집 창의 알림: 자려는데 밖에서 부른다 */
export function CallNotice() {
  const call = useGame((s) => folkCall(s) !== null);
  const stall = useGame(stallCalls);
  if (!call) return null;
  return (
    <section class="notice stack stack--tight" data-testid="folk-notice">
      <strong>
        {stall ? '📣' : '🤫'} {text.village.folk.home}
      </strong>
      <button
        type="button"
        class="button"
        onClick={() => {
          close();
          // 창이 닫히고 마을이 다시 움직인 뒤에 걷는다
          setTimeout(
            () => walkWorldTo(stall ? neighborGoal(folkData.stall.neighbor) : FOLK_GOAL),
            60,
          );
        }}
        data-testid="folk-out"
      >
        {text.village.folk.out}
      </button>
    </section>
  );
}
