/** 이웃과 이야기(M8-01): 얼굴을 보며 부탁을 듣고, 물건을 건네고, 다 들어주면 새 능력을 받는다 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isBirthday } from '../../core/fete';
import { companion } from '../../core/pets';
import {
  currentFavor,
  favorBlock,
  favorCounts,
  heartsOf,
  isFavorHeard,
  isNeighborDone,
  isNeighborMet,
  neighborRecord,
  showable,
  untoldHeart,
} from '../../core/neighbors';
import { callOf } from '../../core/talk';
import type { GameState } from '../../core/state';
import type { FavorDef, GameData, NeighborDef } from '../../data';
import { drawFigure, shadow } from '../../gfx/figure';
import { useGame, useGameContext } from '../../store/useGame';
import { backBlock, backedStage, shopOf } from '../../core/trade';
import { Dialog } from '../components/Dialog';
import { BirthdayDialog } from './fete';
import { BragCall } from './brag';
import { RivalDialog } from './rival';
import { rivalText } from '../rivalText';
import { stallCalls } from '../../core/folk';
import { folkData } from '../../data/folk';
import { rivalNow } from '../../core/rivals';
import { formatMoney } from '../format';
import { BACKED, backText as tb } from '../tradeText';
import { text } from '../text.ko';
import { Chip, itemEmoji, lotGrade, lotName, Tile, Tiles } from '../village/kit';

const t = text.village.neighbor;
const W = 132;
const H = 118;

/** 이웃의 모습. 기뻐하면 폴짝인다 */
export function Portrait({ def, happy }: { def: NeighborDef; happy: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#cfe3b4';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#a9c98a';
    g.fillRect(0, 92, W, H);
    g.translate(W / 2, 66);
    g.scale(2.4, 2.4);
    shadow(g, 0, 14, 12);
    if (happy) g.translate(0, -3);
    drawFigure(g, def.look, { step: happy ? 0.8 : 0, blink: happy });
  }, [def, happy]);
  return <canvas ref={ref} class="talk__face" aria-hidden="true" />;
}

/** 부탁하는 물건과 가진 수 */
export function FavorNeeds(p: {
  state: GameState;
  data: GameData;
  favor: FavorDef;
  center?: boolean;
}) {
  const { state, data, favor } = p;
  const counts = favorCounts(state, data, favor);
  const friend = companion(state, data);
  return (
    <div class={`chips${p.center ? ' chips--center' : ''}`} data-testid="favor-needs">
      {favor.needs.map((need, i) => (
        <Chip key={i} tone={counts[i]! >= need.qty ? 'good' : 'warn'}>
          {need.items.map((x) => `${itemEmoji(data, x)} ${data.itemById[x]!.name}`).join(t.or)}{' '}
          <strong>
            {counts[i]}/{need.qty}
          </strong>
        </Chip>
      ))}
      {favor.withPet && (
        <Chip tone={friend ? 'good' : 'warn'}>
          {friend?.def.emoji ?? '🐾'} {t.withPet}
        </Chip>
      )}
    </div>
  );
}

/** 호감 하트(M8-07e). 글 없이도 얼마나 친한지 보인다 */
export function Hearts(p: { state: GameState; data: GameData; id: string }) {
  const { hearts } = p.data.neighbors.bond;
  const full = heartsOf(p.state, p.data, p.id);
  return (
    <span
      class="hearts"
      role="img"
      aria-label={t.hearts(full, hearts.length)}
      data-testid="hearts"
      data-hearts={full}
    >
      {'❤️'.repeat(full)}
      {'🤍'.repeat(hearts.length - full)}
    </span>
  );
}

function Gift(p: { emoji: string; name: string; children?: ComponentChildren }) {
  return (
    <div class="talk__gift" data-testid="neighbor-reward">
      <span class="talk__emoji" aria-hidden="true">
        {p.emoji}
      </span>
      <span>
        <strong>{p.name}</strong>
        <br />
        {p.children}
      </span>
    </div>
  );
}

/** 지금 듣고 있는 말: 하트 이야기, 방금 들어준 부탁, 방금 보여 준 것. 없으면 부탁 */
type Talk =
  | { kind: 'heart'; index: number }
  | { kind: 'helped'; favor: FavorDef; finished: boolean }
  | { kind: 'shown'; line: string };

/** 가게에 밑천 대기(M9-30f, IDEAS 15다). 대 본 적이 없고 아직 멀면 말을 꺼내지 않는다 */
function Backing(p: {
  state: GameState;
  data: GameData;
  id: string;
  onLine: (line: string) => void;
}) {
  const { state, data, id } = p;
  const { game } = useGameContext();
  const { stages } = data.trade;
  const stage = backedStage(state, id);
  const next = stages[stage];
  const block = backBlock(state, data, id);
  if (!shopOf(data, id) || (stage === 0 && block === 'locked')) return null;
  return (
    <section class="paper stack stack--tight" data-testid="backing">
      <span>
        🏮 <strong>{tb.title}</strong>{' '}
        <span class="muted small">{tb.stage(stage, stages.length)}</span>
      </span>
      {stage > 0 && <span class="small up">{tb.share(formatMoney(stages[stage - 1]!.share))}</span>}
      {!next ? (
        <span class="muted small">{tb.full}</span>
      ) : block === 'locked' ? (
        <span class="muted small">{tb.needHeart(next.hearts)}</span>
      ) : (
        <button
          type="button"
          class="button"
          disabled={block !== null}
          onClick={() => {
            const e = game.dispatch({ type: 'neighbor/back', id })[0];
            if (e?.type === 'neighbor/backed') p.onLine(BACKED[id]![e.stage - 1]!);
          }}
          data-testid="neighbor-back"
        >
          {tb.give(formatMoney(next.money))} <small>{tb.share(formatMoney(next.share))}</small>
        </button>
      )}
    </section>
  );
}

export function NeighborDialog(p: { id: string; onClose(): void }) {
  const { game, data } = useGameContext();
  // 생일이면 축하부터(M9-40c). 하던 이야기는 그다음에
  const met = isNeighborMet(game.getState(), data, data.neighborById[p.id]!);
  const [cake, setCake] = useState(() => met && isBirthday(game.getState(), data, p.id));
  // 아직 모르는 사이인 맞수는 겨루기부터 한다(M9-82)
  const [duel, setDuel] = useState(() => !met && rivalNow(game.getState(), p.id) !== null);
  // 할 이야기가 있어 부른 것이면 그것부터(M9-111)
  const [calls] = useState(() => p.id === folkData.stall.neighbor && stallCalls(game.getState()));
  if (calls) return <BragCall onClose={p.onClose} />;
  return cake ? (
    <BirthdayDialog
      def={data.neighborById[p.id]!}
      onTalk={() => setCake(false)}
      onClose={p.onClose}
    />
  ) : duel ? (
    <RivalDialog {...p} />
  ) : (
    <TalkDialog {...p} onDuel={() => setDuel(true)} />
  );
}

function TalkDialog({ id, onClose, onDuel }: { id: string; onClose(): void; onDuel(): void }) {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const def = data.neighborById[id]!;
  const [talk, setTalk] = useState<Talk | null>(null);
  const favor = currentFavor(state, def);
  const untold = untoldHeart(state, data, def);
  const proud = showable(state, data, def);

  /** 다음에 할 이야기로: 하트 이야기가 먼저, 그다음 부탁 */
  const next = () => {
    const now = game.getState();
    const heart = untoldHeart(now, data, def);
    if (heart !== null) {
      game.dispatch({ type: 'neighbor/listen', id });
      setTalk({ kind: 'heart', index: heart });
      return;
    }
    setTalk(null);
    const f = currentFavor(now, def);
    if (f && !isFavorHeard(now, def)) game.dispatch({ type: 'neighbor/hear', id });
  };
  useEffect(next, []);

  const give = () => {
    const e = game
      .dispatch({ type: 'neighbor/help', id })
      .find((x) => x.type === 'neighbor/helped');
    if (favor && e?.type === 'neighbor/helped')
      setTalk({ kind: 'helped', favor, finished: e.finished });
  };
  const show = (itemId: string, quality: number) => {
    const e = game
      .dispatch({ type: 'neighbor/show', id, itemId, quality })
      .find((x) => x.type === 'neighbor/shown');
    if (e) setTalk({ kind: 'shown', line: t.wow[proud.length % t.wow.length]! });
  };

  const heart = talk?.kind === 'heart' ? def.hearts[talk.index]! : null;
  const asking = !talk && favor !== null;
  const ready = asking && favorBlock(state, data, favor) === null;
  const more =
    talk !== null &&
    (untold !== null || favor !== null || proud.length > 0 || backBlock(state, data, id) === null);
  const bond = neighborRecord(state, id).bond;
  const toNext = data.neighbors.bond.hearts.find((min) => min > bond);
  const { reward } = def;
  const call = callOf(state, id);
  return (
    <Dialog label={def.name} testId="neighbor" onClose={onClose}>
      <div class="talk">
        <Portrait def={def} happy={talk !== null} />
        <div class="talk__who">
          <h2 class="dialog__title">
            {def.emoji} {def.name}
          </h2>
          <Hearts state={state} data={data} id={id} />
          <p class="muted">
            {def.title} · {t.step(neighborRecord(state, id).step, def.favors.length)}
          </p>
          {toNext !== undefined && <p class="muted small">{t.nextHeart(toNext - bond)}</p>}
        </div>
      </div>
      <p class="talk__say" data-testid="neighbor-say">
        {!talk && call && (
          <>
            <strong data-testid="neighbor-call">{call}</strong>
            <br />
          </>
        )}
        {talk?.kind === 'helped'
          ? talk.favor.thanks
          : talk?.kind === 'shown'
            ? talk.line
            : heart
              ? heart.text
              : favor
                ? favor.ask
                : isNeighborDone(state, def)
                  ? def.friend.join(' ')
                  : def.later.join(' ')}
      </p>
      {heart?.gift && (
        <Gift emoji="🎁" name={heart.gift.name}>
          {t.regular}
        </Gift>
      )}
      {talk?.kind === 'helped' && talk.finished && (
        <Gift emoji={reward.emoji} name={reward.name}>
          {reward.text}
        </Gift>
      )}
      {asking && (
        <>
          <FavorNeeds state={state} data={data} favor={favor} center />
          {favor.lost && !ready && (
            <p class="muted center">{t.lost(data.trailById[favor.lost.site]!.name)}</p>
          )}
        </>
      )}
      {!talk && proud.length > 0 && (
        <section class="stack stack--tight" data-testid="neighbor-show">
          <h3 class="section-title">✨ {t.showTitle}</h3>
          <Tiles label={t.showTitle}>
            {proud.map((l) => (
              <Tile
                key={l.key}
                emoji={itemEmoji(data, l.itemId)}
                grade={lotGrade(data, l)}
                name={lotName(data, l)}
                sub={`💗 +${data.neighbors.bond.show}`}
                tone="up"
                onPick={() => show(l.itemId, l.quality)}
              />
            ))}
          </Tiles>
          <p class="muted small center">{t.showHelp}</p>
        </section>
      )}
      {!talk && (
        <Backing
          state={state}
          data={data}
          id={id}
          onLine={(line) => setTalk({ kind: 'shown', line })}
        />
      )}
      <div class="button-row">
        {asking && (
          <button
            type="button"
            class="button button--primary button--go"
            disabled={!ready}
            onClick={give}
            data-testid="neighbor-give"
          >
            🎁 {t.hand}
          </button>
        )}
        {more && (
          <button
            type="button"
            class="button button--primary"
            onClick={next}
            data-testid="neighbor-more"
          >
            💬 {t.more}
          </button>
        )}
        {rivalNow(state, id)?.ready && (
          <button type="button" class="button" onClick={onDuel} data-testid="neighbor-duel">
            {def.emoji} {rivalText.go}
          </button>
        )}
        <button
          type="button"
          class="button"
          onClick={onClose}
          data-autofocus
          data-testid="neighbor-close"
        >
          {asking ? t.later : t.bye}
        </button>
      </div>
    </Dialog>
  );
}
