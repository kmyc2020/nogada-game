/** 장날 무대의 두 탭: 철마다 사흘 넉살과 장사 겨루기(M9-30c), 철마다 두 번 궤짝 경매(M9-30d) */
import { useState } from 'preact/hooks';
import { seasonOf } from '../../core/calendar';
import type { GameEvent, RejectReason } from '../../core/events';
import {
  auctionBlock,
  auctionSeed,
  daysUntil,
  feudBlock,
  isAuctionDay,
  pickLots,
  warDay,
  warScore,
  warSeason,
} from '../../core/feud';
import { habitsOn } from '../../core/feudPlay';
import { seedToString } from '../../core/rng';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { AuctionPlan, FairResult, FeudPlan } from '../../minigames/fair';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { fairText } from '../fairText';
import { feudText as t } from '../feudText';
import { formatMoney } from '../format';
import { Help, useSay, type WindowProps } from '../village/kit';

type Panel = Pick<WindowProps, 'state' | 'data'>;
type WarEnd = Extract<GameEvent, { type: 'feud/finished' }>;
type AuctionEnd = Extract<GameEvent, { type: 'auction/finished' }>;

const neoksal = (data: GameData) => data.neighbors.people.find((n) => n.id === data.feud.who)!;
export const anySeed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

export function feudPlan(data: GameData, seed: string, day: number, practice = false): FeudPlan {
  const { no, id } = warSeason(data, day);
  const { name, look } = neoksal(data);
  return {
    kind: 'feud',
    rival: { name, look },
    setup: {
      // 연습은 날마다의 버릇을 미리 알려 주지 않게 씨앗을 달리한다
      seed: `${seed}/${practice ? 'practice' : day}`,
      habits: habitsOn(seed, no, Math.max(0, warDay(data, day))),
      goods: data.feud.war.seasons.find((s) => s.season === id)!.goods,
    },
  };
}

export function auctionPlan(
  data: GameData,
  seed: string,
  lots: readonly string[],
  money: number,
): AuctionPlan {
  const { name, look } = neoksal(data);
  return {
    kind: 'auction',
    setup: {
      seed,
      money,
      peeks: data.feud.auction.peeks,
      lots: lots.map((id) => {
        const { emoji, name: label, basePrice } = data.itemById[id]!;
        return { emoji, name: label, unit: basePrice };
      }),
      people: [
        { name: t.people.wary, look: { shirt: '#4d8a7a', hat: 'scarf' } },
        { name, look },
        { name: t.people.hot, look: { shirt: '#a8543a', hat: 'none', beard: true } },
      ],
    },
  };
}

export const feudScene = (plan: FeudPlan | AuctionPlan, onFinish: (r: FairResult) => void) => (
  <ScenePlayer
    key={plan.setup.seed}
    scene={(s) => s.fairMinigame}
    plan={plan}
    labels={{ ...fairText.labels, ...t.labels }}
    title={t.labels[`title.${plan.kind}`]!}
    help={
      window.matchMedia('(pointer: coarse)').matches ? fairText.help.touch : fairText.help.pointer
    }
    onFinish={onFinish}
  />
);

const blockText = (block: RejectReason | null, go: string) =>
  block === 'not-enough-time'
    ? t.late
    : block === 'job-in-progress'
      ? t.busy
      : block === 'not-enough-money'
        ? t.poor
        : go;

export function WarPanel({ state, data }: Panel) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [plan, setPlan] = useState<{ plan: FeudPlan; practice: boolean } | null>(null);
  const [ended, setEnded] = useState<WarEnd | null>(null);
  const { war } = data.feud;
  const { day } = state.clock;
  const { at, done } = state.feud;
  const left = daysUntil(day, (d) => warDay(data, d) >= 0);
  const season = war.seasons.find((s) => s.season === seasonOf(data, day + left).id)!;
  const { wins, losses } = warScore(state, data);

  const play = (practice: boolean) => {
    const s = game.getState();
    setPlan({
      practice,
      plan: practice
        ? feudPlan(data, anySeed(), day, true)
        : feudPlan(data, s.meta.seed, s.feud.at),
    });
  };
  const enter = () => {
    if (at || !rejected(game.dispatch({ type: 'feud/enter' }))) play(false);
  };
  const finish = ({ score }: FairResult) => {
    const practice = plan?.practice;
    setPlan(null);
    if (practice || !score) return;
    const events = game.dispatch({ type: 'feud/finish', mine: score[0], his: score[1] });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'feud/finished');
    if (e?.type === 'feud/finished') setEnded(e);
  };

  return (
    <div class="stack" data-testid="feud">
      <h3 class="section-title">🪭 {t.war.title}</h3>
      <p class="muted">{t.war.note(war.days, war.toWin)}</p>
      <section class="notice stack stack--tight">
        <strong data-testid="feud-when">
          {left === 0 ? t.war.day(warDay(data, day) + 1) : t.in(left)}
        </strong>
        {left === 0 && <span data-testid="feud-score">{t.war.score(wins, losses)}</span>}
        <span>
          {season.prize.emoji} {t.prize(season.prize.name)}
        </span>
        {state.feud.won[season.season] && <small class="muted">{t.had}</small>}
        {(at > 0 || (left === 0 && done !== day)) && (
          <button
            type="button"
            class="button button--primary button--go"
            disabled={!at && !!feudBlock(state, data)}
            onClick={enter}
            data-testid="feud-go"
          >
            {at ? t.resume : blockText(feudBlock(state, data), t.war.go(war.hours))}
          </button>
        )}
        {done === day && <p>{t.war.done}</p>}
        <button type="button" class="button" onClick={() => play(true)} data-testid="feud-practice">
          {t.practice}
        </button>
        <small class="muted">{t.practiceNote}</small>
      </section>
      <Help>
        {t.war.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
      {plan && feudScene(plan.plan, finish)}
      {ended && (
        <Dialog
          label={ended.won ? t.war.ended.won : t.war.ended.lost}
          testId="feud-ended"
          onClose={() => setEnded(null)}
        >
          <div class="stack" data-testid="feud-end">
            <h2>{ended.won ? t.war.ended.won : t.war.ended.lost}</h2>
            <p>{t.war.tally(ended.mine, ended.his)}</p>
            <p>
              {neoksal(data).emoji} {ended.won ? t.war.said.won : t.war.said.lost}
            </p>
            {ended.season && (
              <p class="notice">
                {war.seasons
                  .filter((s) => s.season === ended.season)
                  .map(({ prize }) => `${prize.emoji} ${t.war.season(prize.name)}`)}
              </p>
            )}
            <strong>{t.war.money(formatMoney(ended.money))}</strong>
            <button
              type="button"
              class="button button--primary"
              onClick={() => setEnded(null)}
              data-testid="feud-close"
            >
              {t.close}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export function AuctionPanel({ state, data }: Panel) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [plan, setPlan] = useState<{ plan: AuctionPlan; practice: boolean } | null>(null);
  const [ended, setEnded] = useState<AuctionEnd | null>(null);
  const { auction } = data.feud;
  const { day } = state.clock;
  const { at, done, best } = state.feud.auction;
  const left = daysUntil(day, (d) => isAuctionDay(data, d));

  const play = (practice: boolean) => {
    const s: GameState = game.getState();
    const { auction: now } = s.feud;
    setPlan({
      practice,
      plan: practice
        ? auctionPlan(data, anySeed(), auction.pool.slice(0, 3), 100_000)
        : auctionPlan(data, auctionSeed(s, now.at), now.lots, s.player.money),
    });
  };
  const enter = () => {
    if (at || !rejected(game.dispatch({ type: 'auction/enter' }))) play(false);
  };
  const finish = ({ bids }: FairResult) => {
    const practice = plan?.practice;
    setPlan(null);
    if (practice || !bids) return;
    const events = game.dispatch({ type: 'auction/finish', bids });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'auction/finished');
    if (e?.type === 'auction/finished') setEnded(e);
  };

  return (
    <div class="stack" data-testid="auction">
      <h3 class="section-title">🔨 {t.auction.title}</h3>
      <p class="muted">{t.auction.note}</p>
      <section class="notice stack stack--tight">
        <strong data-testid="auction-when">{t.in(left)}</strong>
        {left === 0 && !at && done !== day && (
          <span>
            🧰{' '}
            {pickLots(state, data)
              .map((id) => `${data.itemById[id]!.emoji} ${data.itemById[id]!.name}`)
              .join(' · ')}
          </span>
        )}
        {(at > 0 || (left === 0 && done !== day)) && (
          <button
            type="button"
            class="button button--primary button--go"
            disabled={!at && !!auctionBlock(state, data)}
            onClick={enter}
            data-testid="auction-go"
          >
            {at ? t.resume : blockText(auctionBlock(state, data), t.auction.go(auction.hours))}
          </button>
        )}
        {done === day && <p>{t.auction.done}</p>}
        {best > 0 && <small class="muted">{t.auction.best(formatMoney(best))}</small>}
        <button
          type="button"
          class="button"
          onClick={() => play(true)}
          data-testid="auction-practice"
        >
          {t.practice}
        </button>
        <small class="muted">{t.practiceNote}</small>
      </section>
      <Help>
        {t.auction.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
      {plan && feudScene(plan.plan, finish)}
      {ended && <AuctionDialog event={ended} data={data} onClose={() => setEnded(null)} />}
    </div>
  );
}

function AuctionDialog({
  event: { lots, gain },
  data,
  onClose,
}: {
  event: AuctionEnd;
  data: GameData;
  onClose(): void;
}) {
  const w = t.auction;
  const title = lots.every((l) => l.price === null)
    ? w.ended.none
    : gain > 0
      ? w.ended.good
      : gain < 0
        ? w.ended.bad
        : w.ended.even;
  return (
    <Dialog label={title} testId="auction-ended" onClose={onClose}>
      <div class="stack" data-testid="auction-end">
        <h2>{title}</h2>
        {lots.map((l) => (
          <div key={l.itemId} class="trait">
            <span class="trait__emoji" aria-hidden="true">
              {data.itemById[l.itemId]!.emoji}
            </span>
            <span class="stack stack--tight">
              <strong>{data.itemById[l.itemId]!.name}</strong>
              <small>{l.price === null ? w.missed(l.inside) : w.got(l.inside, l.price)}</small>
            </span>
          </div>
        ))}
        {gain !== 0 && (
          <strong>{gain > 0 ? w.gain(formatMoney(gain)) : w.loss(formatMoney(-gain))}</strong>
        )}
        <button
          type="button"
          class="button button--primary"
          onClick={onClose}
          data-testid="auction-close"
        >
          {t.close}
        </button>
      </div>
    </Dialog>
  );
}
