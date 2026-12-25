/** 내 배로 바다(M9-60a): 나루에서 작은 배를 띄운다 */
import { useMemo, useState } from 'preact/hooks';
import { canSail, dealBlock, dealToday } from '../../core/sail';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { SAIL, type Barter } from '../../data/sail';
import type { SailPlan } from '../../minigames/sail';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { ISLES, sailText as t } from '../sailText';
import { useSay } from '../village/kit';

type P = { state: GameState; data: GameData };

export function sailPlan(state: GameState, data: GameData): SailPlan {
  const thing = ([id, qty]: Barter) => {
    const { emoji, name } = data.itemById[id]!;
    return { emoji, name, qty };
  };
  return {
    seed: `${state.meta.seed}/${state.clock.day}`,
    fog: state.sail.fog,
    isles: SAIL.isles.map((def) => {
      const deal = dealToday(state, def.id);
      const prize = data.fete.isles.find((p) => p.isle === def.id);
      return {
        def,
        words: ISLES[def.id]!,
        open: state.sail.found.includes(def.id),
        won: state.sail.won.includes(def.id),
        gift: prize
          ? { emoji: prize.emoji, name: prize.name, qty: 1 }
          : def.gift
            ? thing(def.gift)
            : null,
        deal: deal && {
          want: thing(deal.want),
          give: thing(deal.give),
          why: dealBlock(state, data, def.id),
        },
      };
    }),
  };
}

export function SailRun({
  state,
  data,
  start,
  onDone,
}: P & { start?: string; onDone(message: string): void }) {
  const { game } = useGameContext();
  const plan = useMemo(() => ({ ...sailPlan(state, data), ...(start && { start }) }), []);
  const before = useMemo(() => state.sail.found.length, []);
  return (
    <ScenePlayer
      scene={(s) => s.sailMinigame}
      fluid
      plan={plan}
      labels={t.labels}
      title={t.title}
      help={t.help}
      onReport={(action) => ({
        ok: !game.dispatch(action).some((e) => e.type === 'action/rejected'),
      })}
      onFinish={() => {
        const { found } = game.getState().sail;
        onDone(t.got(found.length, found.length - before));
      }}
    />
  );
}

/** 나루터와 섬 가는 배의 창에 함께 놓인다 */
export function SailOpen({ state, data }: P) {
  const { say } = useSay();
  const [out, setOut] = useState(false);
  if (!canSail(state, data)) return null;
  return (
    <>
      <button
        type="button"
        class="button home-enter"
        onClick={() => setOut(true)}
        data-testid="sail-open"
      >
        <span class="home-enter__icon" aria-hidden="true">
          ⛵
        </span>
        <strong>{t.open}</strong>
        <small>
          {t.hint} {t.found(state.sail.found.length, SAIL.isles.length)}
        </small>
      </button>
      {out && (
        <SailRun
          state={state}
          data={data}
          onDone={(message) => {
            setOut(false);
            say({ message });
          }}
        />
      )}
    </>
  );
}
