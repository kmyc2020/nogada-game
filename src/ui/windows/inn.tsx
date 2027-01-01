/** 주막(M9-03): 저녁마다 버릇이 다른 장사 열둘을 한 명씩 꺾어 올라가는 씨름판 */
import { TodaysBody } from './mealBody';
import { EvePanel } from './together';
import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { innBlock, innEdge, innRival, innRung, innTips, nextRival } from '../../core/inn';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { InnRival } from '../../data/schema';
import type { InnPlan } from '../../minigames/fair';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { cardText, fairText, innText as t } from '../fairText';
import { formatMoney } from '../format';
import { Chip, Help, Tabs, useSay, type WindowProps } from '../village/kit';
import { CardsPanel } from './cards';
import { hasPup, PotPanel, potReady } from './pupPath';
import { growText } from '../growText';
import { TavernPanel } from './tavern';
import { tavernText } from '../tavernText';

type Ended = Extract<GameEvent, { type: 'inn/finished' }>;

export function innPlan(state: GameState, data: GameData, rival: InnRival): InnPlan {
  return {
    kind: 'inn',
    setup: {
      seed: `${state.meta.seed}/${state.inn.bouts}/${rival.id}`,
      rival,
      edge: innEdge(state, data),
    },
    rival,
    tip: innTips(state, data, rival).at(-1) ?? null,
  };
}

export const innScene = (
  plan: InnPlan,
  onFinish: (r: { won: boolean }) => void,
  title = fairText.labels['title.inn']!,
) => (
  <ScenePlayer
    key={plan.setup.seed}
    scene={(s) => s.fairMinigame}
    plan={plan}
    labels={{ ...fairText.labels, 'title.inn': title }}
    title={title}
    help={
      window.matchMedia('(pointer: coarse)').matches ? fairText.help.touch : fairText.help.pointer
    }
    onFinish={onFinish}
  />
);

/** 씨름판과 그림패 자리와 저녁상 */
export function InnWindow(props: WindowProps) {
  const [tab, setTab] = useState<'wrestle' | 'cards' | 'tavern' | 'pot'>(
    props.state.cards.at
      ? 'cards'
      : props.state.tavern.at === props.state.clock.day
        ? 'tavern'
        : potReady(props.state, props.data)
          ? 'pot'
          : 'wrestle',
  );
  return (
    <div class="stack">
      <EvePanel {...props} />
      <TodaysBody state={props.state} />
      <Tabs
        tabs={[
          { id: 'wrestle', emoji: '🤼', label: cardText.tabs.wrestle },
          { id: 'cards', emoji: '🎴', label: cardText.tabs.cards },
          { id: 'tavern', emoji: '🍲', label: tavernText.tab },
          ...(hasPup(props.state)
            ? [{ id: 'pot' as const, emoji: '🐶', label: growText.real.tab }]
            : []),
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'wrestle' && <WrestlePanel {...props} />}
      {tab === 'cards' && <CardsPanel {...props} />}
      {tab === 'tavern' && <TavernPanel {...props} />}
      {tab === 'pot' && <PotPanel {...props} />}
    </div>
  );
}

function WrestlePanel({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [plan, setPlan] = useState<InnPlan | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const { rivals, hours, fromHour } = data.inn;
  const next = nextRival(state, data);
  const at = state.inn.at && innRival(data, state.inn.at);
  const down = rivals.filter((r) => state.inn.wins[r.id]);

  const play = (rival: InnRival) => setPlan(innPlan(game.getState(), data, rival));
  const enter = (rival: InnRival) => {
    if (!rejected(game.dispatch({ type: 'inn/enter', who: rival.id }))) play(rival);
  };
  const finish = (r: { won: boolean }) => {
    const events = game.dispatch({ type: 'inn/finish', won: r.won });
    setPlan(null);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'inn/finished');
    if (e?.type === 'inn/finished') setEnded(e);
  };
  const goButton = (r: InnRival, main: boolean) => {
    const block = innBlock(state, data, r.id);
    return (
      <button
        type="button"
        class={`button${main ? ' button--primary button--go' : ''}`}
        disabled={!!block}
        onClick={() => enter(r)}
        data-testid={`inn-go-${r.id}`}
      >
        {block === 'too-early'
          ? t.early(fromHour)
          : block === 'not-enough-time'
            ? t.late
            : block === 'job-in-progress'
              ? t.busy
              : main
                ? t.go(hours)
                : t.again}
      </button>
    );
  };

  return (
    <div class="stack" data-testid="inn">
      <h3 class="section-title" data-testid="inn-rung">
        🤼 {t.rung(innRung(state, data), rivals.length)}
      </h3>
      {at && (
        <button
          type="button"
          class="button button--primary button--go"
          onClick={() => play(at)}
          data-testid="inn-resume"
        >
          {t.resume}
        </button>
      )}
      {next ? (
        <section class="notice stack stack--tight" data-testid="inn-next">
          <small class="muted">{t.next}</small>
          <strong>{next.name}</strong>
          <Tips state={state} data={data} rival={next} />
          <span>
            💰 {t.purse(formatMoney(next.money))}
            {next.prize && ` · ${next.prize.emoji} ${t.prize(next.prize.name)}`}
          </span>
          {goButton(next, true)}
        </section>
      ) : (
        <p class="notice">🚩 {t.allDown}</p>
      )}
      <p>
        <strong>{t.power(4 + innEdge(state, data))}</strong>
        <br />
        <small class="muted">{t.powerHelp}</small>
      </p>
      {down.length > 0 && (
        <section class="stack stack--tight" data-testid="inn-beaten">
          <h3 class="section-title">{t.beaten}</h3>
          {[...down].reverse().map((r) => (
            <div key={r.id} class="trait">
              <span class="trait__emoji" aria-hidden="true">
                {r.prize?.emoji ?? '🏅'}
              </span>
              <span class="stack stack--tight">
                <strong>{r.name}</strong>
                <small class="muted">{r.tips[1]}</small>
                {goButton(r, false)}
              </span>
            </div>
          ))}
        </section>
      )}
      <Help>
        <p>{t.help}</p>
      </Help>
      {plan && innScene(plan, finish)}
      {ended && <EndDialog event={ended} data={data} onClose={() => setEnded(null)} />}
    </div>
  );
}

function Tips({ state, data, rival }: { state: GameState; data: GameData; rival: InnRival }) {
  const tips = innTips(state, data, rival);
  if (tips.length === 0) return <small class="muted">{t.untold}</small>;
  return (
    <small data-testid="inn-tips">
      💡 {t.tip}: {tips.join(' ')}
    </small>
  );
}

function EndDialog(p: { event: Ended; data: GameData; onClose(): void }) {
  const { event: e, data } = p;
  const rival = innRival(data, e.who)!;
  const title = (e.won ? t.won : t.lost)(rival.name);
  const last = e.first && data.inn.rivals.at(-1) === rival;
  return (
    <Dialog label={title} testId="inn-result" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {e.won ? '🎉' : '🍲'} {title}
      </h2>
      {!e.won && (
        <p class="notice" data-testid="inn-heard">
          {e.tip ? t.heard(e.tip) : t.cheer}
        </p>
      )}
      {e.first && rival.prize && (
        <p class="center">
          <span class="cook-result__emoji" aria-hidden="true">
            {rival.prize.emoji}
          </span>
          <br />
          <strong>{t.room(rival.prize.name)}</strong>
        </p>
      )}
      {last && <p class="notice">{t.last}</p>}
      {e.won && (
        <div class="chips">
          {e.money > 0 && <Chip tone="good">💰 +{formatMoney(e.money)}</Chip>}
          <Chip tone="good">🪧 {t.fame(data.fameById[e.field]!.name, e.fame)}</Chip>
        </div>
      )}
      <button
        type="button"
        class="button button--primary"
        onClick={p.onClose}
        data-autofocus
        data-testid="inn-close"
      >
        {t.close}
      </button>
    </Dialog>
  );
}
