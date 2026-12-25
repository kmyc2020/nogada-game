/** 장날 무대(M8-04): 다음 큰 장날과 준비, 그날의 겨루기, 먼 고장의 명인. 연습은 언제든 */
import { useState } from 'preact/hooks';
import {
  contestOn,
  daysToFair,
  fairBlock,
  fairEdge,
  fairLevel,
  fairToday,
  hasMythicPet,
  isFairDay,
  isMasterOpen,
  isPrepared,
  matchOf,
} from '../../core/fair';
import type { GameEvent } from '../../core/events';
import { seedToString } from '../../core/rng';
import type { GameState } from '../../core/state';
import type { ContestDef, FairPrep, GameData } from '../../data';
import type { FairPlan } from '../../minigames/fair';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { fairText } from '../fairText';
import { feudText } from '../feudText';
import { isAuctionDay, warDay } from '../../core/feud';
import { AuctionPanel, WarPanel } from './feud';
import { feteOn } from '../../core/fete';
import { feteText } from '../feteText';
import { FetePanel } from './fete';
import { Chip, Help, Tabs, useSay, type WindowProps } from '../village/kit';

const t = fairText.window;
const tr = fairText.result;
const BEST = { shirt: '#6b5a52', hat: 'none', beard: true } as const;

/** 상대의 이름과 생김새 */
function rivalFor(state: GameState, data: GameData, contest: ContestDef, who: string) {
  const master = data.fair.masters.find((m) => m.id === who);
  if (master) return { name: master.name, look: master.look };
  const level = fairLevel(state, data, contest);
  if (level === 2) return { name: t.best, look: BEST };
  const people = data.neighbors.people;
  const p = people.find((n) => n.id === (level ? 'neighbor.neoksal' : contest.host))!;
  return { name: p.name, look: p.look };
}

function planFor(state: GameState, data: GameData, who: string): FairPlan {
  const { day } = state.clock;
  const { contest, master } = matchOf(data, day, who)!;
  return {
    kind: contest.kind,
    level: master ? 3 : fairLevel(state, data, contest),
    edge: fairEdge(state, data, contest),
    seed: `${state.meta.seed}/${day}/${who}/${fairToday(state).tries}`,
    rival: rivalFor(state, data, contest, who),
  };
}

interface Ended {
  plan: FairPlan;
  won: boolean;
  /** 연습이면 null */
  event: Extract<GameEvent, { type: 'fair/finished' }> | null;
}

export function FairWindow(props: WindowProps) {
  const { state, data } = props;
  const { day } = state.clock;
  const { at, auction } = state.feud;
  // 오늘 열린 것, 하다 만 것부터 보인다
  const [tab, setTab] = useState<'fete' | 'contest' | 'war' | 'auction'>(
    feteOn(data, day)
      ? 'fete'
      : at || warDay(data, day) >= 0
        ? 'war'
        : auction.at || isAuctionDay(data, day)
          ? 'auction'
          : 'contest',
  );
  return (
    <>
      <Tabs
        tabs={[
          { id: 'contest', emoji: '🎏', label: feudText.tabs.contest },
          { id: 'war', emoji: '🪭', label: feudText.tabs.war },
          { id: 'auction', emoji: '🔨', label: feudText.tabs.auction },
          { id: 'fete', emoji: '🏮', label: feteText.tab },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'fete' ? (
        <FetePanel state={state} data={data} />
      ) : tab === 'contest' ? (
        <ContestPanel {...props} />
      ) : tab === 'war' ? (
        <WarPanel state={state} data={data} />
      ) : (
        <AuctionPanel state={state} data={data} />
      )}
    </>
  );
}

function ContestPanel({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [playing, setPlaying] = useState<{ plan: FairPlan; practice: boolean } | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const { day } = state.clock;
  const contest = contestOn(data, day);
  const today = isFairDay(data, day);
  const left = daysToFair(data, day);
  const { at, won, tries } = fairToday(state);
  const { hours } = data.fair;

  const enter = (who: string) => {
    if (rejected(game.dispatch({ type: 'fair/enter', who }))) return;
    setPlaying({ plan: planFor(game.getState(), data, who), practice: false });
  };
  const practice = () =>
    setPlaying({
      practice: true,
      plan: {
        ...planFor(state, data, contest.id),
        seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      },
    });
  const finish = (r: { won: boolean }) => {
    if (!playing) return;
    const events = playing.practice ? [] : game.dispatch({ type: 'fair/finish', won: r.won });
    setPlaying(null);
    if (rejected(events)) return;
    const event = events.find((e) => e.type === 'fair/finished');
    setEnded({
      plan: playing.plan,
      won: r.won,
      event: event?.type === 'fair/finished' ? event : null,
    });
  };
  /** 나가는 단추. 하던 것이 있으면 그것부터 */
  const goButton = (who: string, main: boolean) => {
    const block = fairBlock(state, data, who);
    return won.includes(who) ? (
      <Chip tone="good">✔ {t.beaten}</Chip>
    ) : (
      <button
        type="button"
        class={`button${main ? ' button--primary button--go' : ''}`}
        disabled={!!at || !!block}
        onClick={() => enter(who)}
        data-testid={`fair-go-${who}`}
      >
        {block === 'not-enough-time' ? t.noTime : main && tries > 0 ? t.again(hours) : t.go(hours)}
      </button>
    );
  };

  const rival = rivalFor(state, data, contest, contest.id);
  const mythic = hasMythicPet(state, data);
  return (
    <div class="stack" data-testid="fair">
      <h3 class="section-title" data-testid="fair-when">
        {today ? t.today : t.left(left, day + left)}
      </h3>
      {!today && <p class="muted">{t.lanterns}</p>}
      {at && (
        <button
          type="button"
          class="button button--primary button--go"
          onClick={() => setPlaying({ plan: planFor(state, data, at), practice: false })}
          data-testid="fair-resume"
        >
          {t.resume}
        </button>
      )}
      <section class="notice stack stack--tight">
        <strong>
          {contest.emoji} {contest.name} · {t.rival(rival.name)}
        </strong>
        <small class="muted">{t.why(data.fameById[contest.field]!.name)}</small>
        <span>
          {contest.prize.emoji} {t.prize(contest.prize.name)}
        </span>
        {state.fair.wins[contest.id] && <small class="muted">{t.had}</small>}
        <strong>
          {t.prep(fairEdge(state, data, contest))} · {t.gives[contest.id]}
        </strong>
        <ul class="plain-list" data-testid="fair-prep">
          {contest.prep.map((p) => (
            <li key={p.kind}>
              {isPrepared(state, data, p) ? '✅' : '⬜'} {prepText(data, contest, p)}
            </li>
          ))}
        </ul>
        <small class="muted">{t.prepHelp}</small>
        {today && goButton(contest.id, true)}
        {won.includes(contest.id) && <p>{t.won}</p>}
        <button type="button" class="button" onClick={practice} data-testid="fair-practice">
          {t.practice}
        </button>
        <small class="muted">{t.practiceNote}</small>
      </section>
      <section class="stack stack--tight" data-testid="fair-masters">
        <h3 class="section-title">🏮 {t.masters}</h3>
        <p class="muted">{mythic ? t.mastersNote : t.mastersShut}</p>
        {mythic &&
          data.fair.masters.map((m) => {
            const { contest: c } = matchOf(data, day, m.id)!;
            const open = isMasterOpen(state, data, m);
            return (
              <div key={m.id} class="trait">
                <span class="trait__emoji" aria-hidden="true">
                  {state.fair.wins[m.id] ? m.prize.emoji : c.emoji}
                </span>
                <span class="stack stack--tight">
                  <strong>
                    {m.name} · {c.name}
                  </strong>
                  <small class="muted">{open ? t.prize(m.prize.name) : t.allShut}</small>
                  {today && open && goButton(m.id, false)}
                </span>
              </div>
            );
          })}
      </section>
      <Help>
        <p>{t.help}</p>
      </Help>
      {playing && (
        <ScenePlayer
          key={playing.plan.seed}
          scene={(s) => s.fairMinigame}
          plan={playing.plan}
          labels={fairText.labels}
          title={fairText.labels[`title.${playing.plan.kind}`]!}
          help={
            window.matchMedia('(pointer: coarse)').matches
              ? fairText.help.touch
              : fairText.help.pointer
          }
          onFinish={finish}
        />
      )}
      {ended && <EndDialog {...ended} data={data} onClose={() => setEnded(null)} />}
    </div>
  );
}

function prepText(data: GameData, contest: ContestDef, p: FairPrep): string {
  switch (p.kind) {
    case 'tool':
      return t.need.tool(data.slotById[p.slot]!.name, p.tier);
    case 'items':
      return t.need.items(t.goods[contest.id]!, p.qty);
    case 'meal':
      return t.need.meal;
    case 'pets':
      return t.need.pets(p.count);
    case 'level':
      return t.need.level(p.min);
  }
}

function EndDialog(p: Ended & { data: GameData; onClose(): void }) {
  const { data, event, won } = p;
  const title = (won ? tr.won : tr.lost)(p.plan.rival.name);
  const master = event && data.fair.masters.find((m) => m.id === event.who);
  const prize = (master || (event && data.fair.contests.find((c) => c.id === event.who)))?.prize;
  return (
    <Dialog label={title} testId="fair-result" onClose={p.onClose}>
      <h2 class="dialog__title center">
        {won ? '🎉' : '🍡'} {title}
      </h2>
      {!event && <p class="center">{tr.practice}</p>}
      {event && !won && <p class="center">{tr.cake}</p>}
      {event?.first && prize && (
        <p class="center" data-testid="fair-prize">
          <span class="cook-result__emoji" aria-hidden="true">
            {prize.emoji}
          </span>
          <br />
          <strong>{tr.prize(prize.name)}</strong>
        </p>
      )}
      {event?.first && fairText.story[event.who] && (
        <p class="notice">{fairText.story[event.who]}</p>
      )}
      {event && (
        <div class="chips">
          {event.fame > 0 && (
            <Chip tone="good">🪧 {tr.fame(data.fameById[event.field]!.name, event.fame)}</Chip>
          )}
          {won && master && <Chip tone="good">🔶 {tr.essence}</Chip>}
        </div>
      )}
      <button
        type="button"
        class="button button--primary"
        onClick={p.onClose}
        data-autofocus
        data-testid="fair-close"
      >
        {tr.close}
      </button>
    </Dialog>
  );
}
