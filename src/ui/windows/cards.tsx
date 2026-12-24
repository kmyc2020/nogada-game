/** 주막의 그림패 자리(M9-20d): 이웃 여덟과 두는 속임수 놀이와 내 묶음 짜기 */
import { useState } from 'preact/hooks';
import { spread } from '../../core/cardPlay';
import {
  cardBlock,
  cardDeck,
  cardRival,
  cardRivals,
  cardTips,
  isDeckReady,
  nextCardRival,
  ownCards,
} from '../../core/cards';
import type { GameEvent } from '../../core/events';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { CardRival } from '../../data/schema';
import type { CardsPlan } from '../../minigames/fair';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { cardText as t, fairText } from '../fairText';
import { Chip, Help, useSay, type WindowProps } from '../village/kit';

type Ended = Extract<GameEvent, { type: 'card/finished' }>;
type Deck = Readonly<Record<string, number>>;

const personOf = (data: GameData, r: CardRival) =>
  data.neighbors.people.find((n) => n.id === r.who)!;

export function cardsPlan(
  data: GameData,
  rival: CardRival,
  deck: Deck,
  seed: string,
  tip: string | null,
): CardsPlan {
  const { cards, beans, rounds } = data.cards;
  const { name, look } = personOf(data, rival);
  return {
    kind: 'cards',
    setup: { seed, cards, deck: spread(deck), rival, beans, rounds },
    rival: { name, look },
    tip,
  };
}

export const cardsScene = (plan: CardsPlan, onFinish: (r: { won: boolean }) => void) => (
  <ScenePlayer
    key={plan.setup.seed}
    scene={(s) => s.fairMinigame}
    plan={plan}
    labels={fairText.labels}
    title={fairText.labels['title.cards']!}
    help={
      window.matchMedia('(pointer: coarse)').matches ? fairText.help.touch : fairText.help.pointer
    }
    onFinish={onFinish}
  />
);

/** 묶음을 그림으로 적는다: 🐰3 🐢3 */
export const deckLine = (data: GameData, deck: Deck): string =>
  data.cards.cards
    .filter((c) => deck[c.id])
    .map((c) => `${c.emoji}${deck[c.id]}`)
    .join(' ');

export function CardsPanel({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [plan, setPlan] = useState<CardsPlan | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const { cards } = data;
  const here = cardRivals(state, data);
  const next = nextCardRival(state, data);
  // 다 못 채운 묶음. 이대로는 마주 앉지 않는다(옛 묶음으로 두게 되면 놀란다)
  const [draft, setDraft] = useState<Deck | null>(null);
  const at = state.cards.at && cardRival(data, state.cards.at);
  const down = cards.rivals.filter((r) => state.cards.wins[r.id]);

  const play = (r: CardRival) => {
    const s = game.getState();
    const seed = `${s.meta.seed}/${s.cards.bouts}/${r.id}`;
    setPlan(cardsPlan(data, r, cardDeck(s, data), seed, cardTips(s, data, r).at(-1) ?? null));
  };
  const enter = (r: CardRival) => {
    if (!rejected(game.dispatch({ type: 'card/enter', who: r.id }))) play(r);
  };
  const finish = ({ won }: { won: boolean }) => {
    const events = game.dispatch({ type: 'card/finish', won });
    setPlan(null);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'card/finished');
    if (e?.type === 'card/finished') setEnded(e);
  };
  const goButton = (r: CardRival, main: boolean) => {
    const block = cardBlock(state, data, r.id);
    return (
      <button
        type="button"
        class={`button${main ? ' button--primary button--go' : ''}`}
        disabled={!!block || !!draft}
        onClick={() => enter(r)}
        data-testid={`cards-go-${r.id}`}
      >
        {block === 'too-early'
          ? t.early(cards.fromHour)
          : block === 'not-enough-time'
            ? t.late
            : block === 'job-in-progress'
              ? t.busy
              : draft
                ? t.unfinished
                : main
                  ? t.go(cards.hours)
                  : t.again}
      </button>
    );
  };

  return (
    <div class="stack" data-testid="cards">
      <h3 class="section-title" data-testid="cards-rung">
        🎴 {t.rung(down.length, cards.rivals.length)}
      </h3>
      {at && (
        <button
          type="button"
          class="button button--primary button--go"
          onClick={() => play(at)}
          data-testid="cards-resume"
        >
          {t.resume}
        </button>
      )}
      {next ? (
        <section class="notice stack stack--tight" data-testid="cards-next">
          <small class="muted">{t.next}</small>
          <strong>
            {personOf(data, next).emoji} {personOf(data, next).name}
          </strong>
          <RivalNotes state={state} data={data} rival={next} />
          <span>{t.prize(deckLine(data, next.prize))}</span>
          {next.piece && (
            <span>
              {next.piece.emoji} {t.room(next.piece.name)}
            </span>
          )}
          {goButton(next, true)}
        </section>
      ) : (
        <p class="notice">
          {here.length === 0
            ? t.noOne
            : down.length < cards.rivals.length
              ? t.wait
              : `🎴 ${t.allDown}`}
        </p>
      )}
      {!at && <DeckEditor state={state} data={data} draft={draft} onDraft={setDraft} />}
      {down.length > 0 && (
        <section class="stack stack--tight" data-testid="cards-beaten">
          <h3 class="section-title">{t.beaten}</h3>
          {[...down].reverse().map((r) => (
            <div key={r.id} class="trait">
              <span class="trait__emoji" aria-hidden="true">
                {personOf(data, r).emoji}
              </span>
              <span class="stack stack--tight">
                <strong>{personOf(data, r).name}</strong>
                <small class="muted">{r.tips[1]}</small>
                {goButton(r, false)}
              </span>
            </div>
          ))}
        </section>
      )}
      <Help>
        {t.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
      {plan && cardsScene(plan, finish)}
      {ended && <EndDialog event={ended} data={data} onClose={() => setEnded(null)} />}
    </div>
  );
}

function RivalNotes({
  state,
  data,
  rival,
}: {
  state: GameState;
  data: GameData;
  rival: CardRival;
}) {
  const tips = cardTips(state, data, rival);
  return (
    <>
      <small>{t.his(deckLine(data, rival.deck))}</small>
      <small class={tips.length ? '' : 'muted'} data-testid="cards-tips">
        {tips.length ? `💡 ${t.tip}: ${tips.join(' ')}` : t.untold}
      </small>
    </>
  );
}

/** 가진 패에서 열 장을 고른다. 둘 수 있는 묶음이 되면 바로 저장한다 */
function DeckEditor({
  state,
  data,
  draft,
  onDraft,
}: {
  state: GameState;
  data: GameData;
  draft: Deck | null;
  onDraft(d: Deck | null): void;
}) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const deck = draft ?? cardDeck(state, data);
  const { cards } = data;
  const own = ownCards(state, data);
  const mine = cards.cards.filter((c) => own[c.id]);
  const size = Object.values(deck).reduce((a, b) => a + b, 0);
  const kinds = Object.keys(deck).length;
  const put = (id: string, n: number) => {
    const { [id]: _old, ...rest } = deck;
    const to: Deck = n > 0 ? { ...rest, [id]: n } : rest;
    const saved =
      isDeckReady(state, data, to) &&
      !rejected(game.dispatch({ type: 'card/deck', deck: { ...to } }));
    onDraft(saved ? null : to);
  };
  return (
    <section class="stack stack--tight" data-testid="cards-deck">
      <h3 class="section-title">
        {t.deck}{' '}
        <small class={size === cards.deck ? 'muted' : 'down'} data-testid="cards-size">
          {t.size(size, cards.deck)}
        </small>
      </h3>
      <small class="muted">{t.deckNote(cards.deck, cards.kinds)}</small>
      {mine.map((c) => {
        const n = deck[c.id] ?? 0;
        return (
          <div key={c.id} class="trait">
            <span class="trait__emoji" aria-hidden="true">
              {c.emoji}
            </span>
            <span class="stack stack--tight grow">
              <strong>
                {c.name}{' '}
                <small class="muted">
                  {c.wild ? '✨' : fairText.labels['c.risk']!.replace('{n}', String(c.risk))}
                </small>
              </strong>
              <small class="muted">{c.say}</small>
            </span>
            <span class="card-count">
              <button
                type="button"
                class="button"
                aria-label={t.drop(c.name)}
                disabled={n === 0}
                onClick={() => put(c.id, n - 1)}
                data-testid={`drop-${c.id}`}
              >
                −
              </button>
              <b>
                {n}/{own[c.id]}
              </b>
              <button
                type="button"
                class="button"
                aria-label={t.add(c.name)}
                disabled={n >= own[c.id]!}
                onClick={() => put(c.id, n + 1)}
                data-testid={`add-${c.id}`}
              >
                +
              </button>
            </span>
          </div>
        );
      })}
      {draft && (
        <div class="button-row">
          <span class="notice grow" role="status" data-testid="cards-problem">
            {size !== cards.deck
              ? t.problem.size(cards.deck - size)
              : kinds > cards.kinds
                ? t.problem.kinds(cards.kinds)
                : t.problem.say}
          </span>
          <button
            type="button"
            class="button"
            onClick={() => onDraft(null)}
            data-testid="cards-undo"
          >
            {t.undo}
          </button>
        </div>
      )}
    </section>
  );
}

function EndDialog(p: { event: Ended; data: GameData; onClose(): void }) {
  const { event: e, data } = p;
  const rival = cardRival(data, e.who)!;
  const { name } = personOf(data, rival);
  const title = (e.won ? t.won : t.lost)(name);
  return (
    <Dialog label={title} testId="cards-result" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {e.won ? '🎉' : '🍵'} {title}
      </h2>
      {!e.won && (
        <p class="notice" data-testid="cards-heard">
          {e.tip ? t.heard(e.tip) : t.cheer}
        </p>
      )}
      {e.first && (
        <p class="center" data-testid="cards-prize">
          <span class="cook-result__emoji" aria-hidden="true">
            {deckLine(data, rival.prize)}
          </span>
          <br />
          <strong>{t.got}</strong>
          {rival.piece && (
            <>
              <br />
              {rival.piece.emoji} {t.room(rival.piece.name)}
            </>
          )}
        </p>
      )}
      {e.hearts > 0 && (
        <div class="chips chips--center">
          <Chip tone="good">❤️ {t.hearts(name, e.hearts)}</Chip>
        </div>
      )}
      <button
        type="button"
        class="button button--primary"
        onClick={p.onClose}
        data-autofocus
        data-testid="cards-close"
      >
        {t.close}
      </button>
    </Dialog>
  );
}
