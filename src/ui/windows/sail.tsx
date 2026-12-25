/** 내 배로 바다(M9-60a): 나루에서 작은 배를 띄운다 */
import { useMemo, useState } from 'preact/hooks';
import {
  canSail,
  cargoBlock,
  cargoPay,
  cargoToday,
  dealBlock,
  dealToday,
  isEbb,
  type CargoOrder,
} from '../../core/sail';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { SAIL, type Barter } from '../../data/sail';
import type { SailPlan } from '../../minigames/sail';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import { ISLES, sailText as t } from '../sailText';
import { useSay } from '../village/kit';
import { landsShut, Shut } from './shut';

type P = { state: GameState; data: GameData };

export function sailPlan(state: GameState, data: GameData, order?: CargoOrder): SailPlan {
  const thing = ([id, qty]: Barter) => {
    const { emoji, name } = data.itemById[id]!;
    return { emoji, name, qty };
  };
  return {
    seed: `${state.meta.seed}/${state.clock.day}`,
    fog: state.sail.fog,
    ebb: isEbb(state.clock.day),
    ...(order && {
      cargo: {
        to: order.isle.id,
        kind: order.kind,
        boxes: SAIL.cargo.boxes,
        pay: Array.from({ length: SAIL.cargo.boxes }, (_, i) =>
          formatMoney(cargoPay(state, data, order.isle.id, i + 1)),
        ),
      },
    }),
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
  order,
  onDone,
}: P & { start?: string; order?: CargoOrder; onDone(message: string): void }) {
  const { game } = useGameContext();
  const plan = useMemo(() => ({ ...sailPlan(state, data, order), ...(start && { start }) }), []);
  const before = useMemo(() => state.sail.found.length, []);
  return (
    <ScenePlayer
      scene={(s) => s.sailMinigame}
      fluid
      plan={plan}
      labels={t.labels}
      title={t.title}
      help={order ? t.cargo.help : t.help}
      onReport={(action) => ({
        ok: !game.dispatch(action).some((e) => e.type === 'action/rejected'),
      })}
      onFinish={({ delivered }) => {
        if (delivered !== null) return onDone(t.cargo.got(delivered, SAIL.cargo.boxes));
        const { found } = game.getState().sail;
        onDone(t.got(found.length, found.length - before));
      }}
    />
  );
}

/** 나루터와 섬 가는 배의 창에 함께 놓인다 */
export function SailOpen({ state, data }: P) {
  const { say } = useSay();
  const [out, setOut] = useState<'sea' | CargoOrder | null>(null);
  const [picking, setPicking] = useState(false);
  if (!canSail(state, data)) return null;
  if (landsShut()) return state.sail.found.length ? <Shut land="sail" /> : null;
  const block = cargoBlock(state, data);
  const c = t.cargo;
  return (
    <>
      <button
        type="button"
        class="button home-enter"
        onClick={() => setOut('sea')}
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
      {block !== 'nothing-here' && (
        <button
          type="button"
          class="button home-enter"
          disabled={block !== null}
          onClick={() => setPicking(true)}
          data-testid="sail-cargo"
        >
          <span class="home-enter__icon" aria-hidden="true">
            📦
          </span>
          <strong>{c.open}</strong>
          <small>
            {block === null
              ? c.hint(SAIL.cargo.minutes)
              : block === 'already-done'
                ? c.done
                : c.late}
          </small>
        </button>
      )}
      {picking && (
        <Dialog label={c.pick} testId="sail-orders" onClose={() => setPicking(false)}>
          <h2 class="dialog__title">📦 {c.pick}</h2>
          <p class="muted">{c.ask}</p>
          {cargoToday(state).map((o) => (
            <button
              key={o.kind.id}
              type="button"
              class="button home-enter"
              onClick={() => {
                setPicking(false);
                setOut(o);
              }}
              data-testid={`sail-order-${o.kind.id}`}
            >
              <span class="home-enter__icon" aria-hidden="true">
                {o.kind.emoji}
              </span>
              <strong>
                {o.isle.emoji} {o.isle.name} · {o.kind.name}
              </strong>
              <small>
                {c.pay(formatMoney(cargoPay(state, data, o.isle.id, SAIL.cargo.boxes)))}.{' '}
                {c.weak[o.kind.weak]}
              </small>
            </button>
          ))}
          <div class="button-row">
            <button type="button" class="button" onClick={() => setPicking(false)}>
              {c.back}
            </button>
          </div>
        </Dialog>
      )}
      {out && (
        <SailRun
          state={state}
          data={data}
          {...(out !== 'sea' && { order: out })}
          onDone={(message) => {
            setOut(null);
            say({ message });
          }}
        />
      )}
    </>
  );
}
