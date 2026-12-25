/** 도깨비 야시장(M9-30i): 며칠에 한 번, 자기 전에 집에서 나서는 밤 장터 */
import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { innEdge } from '../../core/inn';
import { nightBlock, nightRival, nightStalls, type NightDeal } from '../../core/night';
import { affairHave } from '../../core/affairs';
import type { GameState } from '../../core/state';
import { storageFree } from '../../core/storage';
import type { GameData } from '../../data';
import type { InnPlan, NightPlan } from '../../minigames/fair';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { fairText } from '../fairText';
import { formatMoney } from '../format';
import { nightLabels, nightLines, nightText as t } from '../nightText';
import { useSay, type WindowProps } from '../village/kit';
import { innScene } from './inn';

type Ended = Extract<GameEvent, { type: 'night/finished' }>;

export function nightPlan(state: GameState, data: GameData): NightPlan {
  const stalls = nightStalls(state, data);
  const ids = stalls.flatMap((s) => [s.want.itemId, s.give.itemId]);
  return {
    kind: 'night',
    setup: {
      stalls: stalls.map((s) => ({
        ...s,
        say: nightLines[s.temper][s.line]!,
        have: affairHave(state, data, s.want.itemId),
      })),
      items: Object.fromEntries(ids.map((id) => [id, data.itemById[id]!])),
      free: storageFree(state, data),
      rival: nightRival(state, data),
    },
  };
}

function wrestlePlan(state: GameState, data: GameData): InnPlan {
  const rival = nightRival(state, data);
  const { wins } = state.night;
  return {
    kind: 'inn',
    setup: {
      seed: `${state.meta.seed}/night/${state.clock.day}`,
      rival,
      edge: innEdge(state, data),
    },
    rival,
    tip: rival.tips[Math.min(wins, rival.tips.length - 1)] ?? null,
  };
}

const worthOf = (data: GameData, l: { itemId: string; qty: number }) =>
  data.itemById[l.itemId]!.basePrice * l.qty;

/** 집의 잠자기 단추 위에 뜨는 알림. 야시장이 서지 않는 밤에는 아무것도 없다 */
export function NightNotice({ state, data, onSleep }: WindowProps & { onSleep(): void }) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [plan, setPlan] = useState<NightPlan | null>(null);
  const [bout, setBout] = useState<{ plan: InnPlan; deals: NightDeal[] } | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const block = nightBlock(state, data);

  const enter = () => {
    const back = state.night.at === state.clock.day;
    if (back || !rejected(game.dispatch({ type: 'night/enter' })))
      setPlan(nightPlan(game.getState(), data));
  };
  const finish = (deals: NightDeal[], won: boolean | null) => {
    const events = game.dispatch({ type: 'night/finish', deals, won });
    setPlan(null);
    setBout(null);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'night/finished');
    if (e?.type === 'night/finished') setEnded(e);
  };
  if (ended)
    return (
      <EndDialog
        event={ended}
        data={data}
        onSleep={() => {
          setEnded(null);
          onSleep();
        }}
        onClose={() => setEnded(null)}
      />
    );
  if (block === 'nothing-here') return null;
  if (block === 'already-done') return <p class="notice">🏮 {t.gone}</p>;
  return (
    <section class="notice stack stack--tight" data-testid="night">
      <strong>🏮 {t.sign}</strong>
      <small class="muted">{t.how}</small>
      <button
        type="button"
        class="button"
        disabled={block !== null}
        onClick={enter}
        data-testid="night-go"
      >
        {state.night.at === state.clock.day ? t.back : t.go}
      </button>
      {plan && !bout && (
        <ScenePlayer
          key={state.clock.day}
          scene={(s) => s.fairMinigame}
          plan={plan}
          labels={{ ...fairText.labels, ...nightLabels }}
          title={nightLabels['title.night']!}
          help={t.help}
          onFinish={(r: { deals?: NightDeal[]; wrestle?: boolean }) => {
            const deals = r.deals ?? [];
            if (r.wrestle) setBout({ plan: wrestlePlan(game.getState(), data), deals });
            else finish(deals, null);
          }}
        />
      )}
      {bout && innScene(bout.plan, ({ won }) => finish(bout.deals, won), t.bout)}
    </section>
  );
}

function EndDialog(p: { event: Ended; data: GameData; onSleep(): void; onClose(): void }) {
  const { event: e, data } = p;
  const chip = ({ itemId, qty }: { itemId: string; qty: number }) => {
    const { emoji, name } = data.itemById[itemId]!;
    return `${emoji} ${name} ${qty}`;
  };
  const sum = (list: { itemId: string; qty: number }[]) =>
    formatMoney(list.reduce((n, l) => n + worthOf(data, l), 0));
  const prize = data.night.rivals.find((r) => r.prize.id === e.prize)?.prize;
  return (
    <Dialog label={t.over} testId="night-result" onClose={p.onClose}>
      <h2 class="dialog__title">🏮 {t.over}</h2>
      {e.won !== null && (
        <p data-testid="night-bout">
          <strong>🤼 {e.won ? t.won : t.lost}</strong>
        </p>
      )}
      {prize && <p>{t.prize(prize.emoji, prize.name)}</p>}
      {e.gift && <span class="chip">🎁 {chip(e.gift)}</span>}
      {e.deals.length === 0 ? (
        <p>{t.none}</p>
      ) : (
        <>
          {e.deals.map((d) => (
            <p key={d.want.itemId}>
              {chip(d.want)} → <strong>{chip(d.give)}</strong>
            </p>
          ))}
          <p class="muted" data-testid="night-worth">
            {t.worth(sum(e.deals.map((d) => d.want)), sum(e.deals.map((d) => d.give)))}
          </p>
        </>
      )}
      <div class="stack">
        <button
          type="button"
          class="button button--primary"
          onClick={p.onSleep}
          data-autofocus
          data-testid="night-sleep"
        >
          🌙 {t.sleep}
        </button>
        <button type="button" class="button button--quiet" onClick={p.onClose}>
          {t.stay}
        </button>
      </div>
    </Dialog>
  );
}
