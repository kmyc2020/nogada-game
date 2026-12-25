/** 저녁 주막(M9-30b): 오늘 올 네 손님의 첫마디, 내가 가진 음식의 결, 손님 수첩 */
import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import type { GameState } from '../../core/state';
import {
  dishTraits,
  isPatron,
  tavernBlock,
  tavernGuests,
  trayOf,
  type Serving,
} from '../../core/tavern';
import type { GameData } from '../../data';
import type { TavernPlan } from '../../minigames/fair';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { fairText } from '../fairText';
import { formatMoney } from '../format';
import { tavernLines, tavernText as t } from '../tavernText';
import { Chip, Help, useSay, type WindowProps } from '../village/kit';

type Ended = Extract<GameEvent, { type: 'tavern/finished' }>;

const tagsOf = (state: GameState, data: GameData, itemId: string) => {
  const has = dishTraits(state, data, itemId);
  return data.tavern.tags.filter((x) => has.includes(x.id));
};

export function tavernPlan(state: GameState, data: GameData): TavernPlan {
  // 같은 음식은 묵은 정도가 달라도 한 자리에
  const tray = new Map<string, TavernPlan['setup']['tray'][number]>();
  for (const l of trayOf(state, data)) {
    const key = `${l.itemId}/${l.quality}`;
    const { name, emoji } = data.itemById[l.itemId]!;
    const bowl = tray.get(key) ?? {
      itemId: l.itemId,
      quality: l.quality,
      qty: 0,
      name,
      emoji,
      tier: data.cooking.tiers[l.quality]?.name ?? '',
      traits: tagsOf(state, data, l.itemId),
    };
    tray.set(key, { ...bowl, qty: bowl.qty + l.qty });
  }
  return {
    kind: 'tavern',
    setup: {
      asks: data.tavern.asks,
      seats: tavernGuests(state, data).map(({ patron, need }) => ({
        name: patron.name,
        look: patron.look,
        need,
        lines: tavernLines[need.id]!,
        regular: isPatron(state, data, patron.id),
      })),
      tray: [...tray.values()].sort((a, b) => b.quality - a.quality),
    },
  };
}

export const tavernScene = (
  plan: TavernPlan,
  onFinish: (r: { serves?: Serving[] }) => void,
  key: string,
) => (
  <ScenePlayer
    key={key}
    scene={(s) => s.fairMinigame}
    plan={plan}
    labels={{ ...fairText.labels, ...t.labels }}
    title={t.labels['title.tavern']!}
    help={
      window.matchMedia('(pointer: coarse)').matches ? fairText.help.touch : fairText.help.pointer
    }
    onFinish={onFinish}
  />
);

export function TavernPanel({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [plan, setPlan] = useState<TavernPlan | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const { tavern } = data;
  const { day } = state.clock;
  const over = state.tavern.done === day;
  const resuming = state.tavern.at === day;
  const block = tavernBlock(state, data);
  const mine = [...new Set(trayOf(state, data).map((l) => l.itemId))];
  const known = tavern.patrons.filter((p) => state.tavern.notes[p.id]);

  const play = () => setPlan(tavernPlan(game.getState(), data));
  const enter = () => {
    if (resuming || !rejected(game.dispatch({ type: 'tavern/enter' }))) play();
  };
  const finish = ({ serves }: { serves?: Serving[] }) => {
    const events = game.dispatch({
      type: 'tavern/finish',
      serves: serves ?? tavernGuests(game.getState(), data).map(() => null),
    });
    setPlan(null);
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'tavern/finished');
    if (e?.type === 'tavern/finished') setEnded(e);
  };

  return (
    <div class="stack" data-testid="tavern">
      {over ? (
        <p class="notice">🌙 {t.over}</p>
      ) : (
        <section class="notice stack stack--tight" data-testid="tavern-today">
          <h3 class="section-title">🏮 {t.title}</h3>
          {tavernGuests(state, data).map(({ patron, need }) => {
            const [first, second] = tavernLines[need.id]!;
            const steady = isPatron(state, data, patron.id);
            return (
              <div key={patron.id} class="trait">
                <span class="trait__emoji" aria-hidden="true">
                  {patron.emoji}
                </span>
                <span class="stack stack--tight">
                  <strong>
                    {steady && '⭐ '}
                    {patron.name}
                  </strong>
                  <small>“{first}”</small>
                  {steady && <small>“{second}”</small>}
                </span>
              </div>
            );
          })}
          <button
            type="button"
            class="button button--primary button--go"
            disabled={!resuming && !!block}
            onClick={enter}
            data-testid="tavern-go"
          >
            {resuming
              ? t.resume
              : block === 'too-early'
                ? t.early(tavern.fromHour)
                : block === 'not-enough-items'
                  ? t.empty
                  : block === 'not-enough-time'
                    ? t.late
                    : block === 'job-in-progress'
                      ? t.busy
                      : t.go(tavern.hours)}
          </button>
        </section>
      )}
      <p class="muted small">{t.note}</p>
      <section class="stack stack--tight" data-testid="tavern-tray">
        <h3 class="section-title">🍲 {t.mine}</h3>
        {mine.length === 0 && <small class="muted">{t.none}</small>}
        {mine.map((id) => (
          <div key={id} class="trait">
            <span class="trait__emoji" aria-hidden="true">
              {data.itemById[id]!.emoji}
            </span>
            <span class="stack stack--tight">
              <strong>{data.itemById[id]!.name}</strong>
              <small class="muted">
                {tagsOf(state, data, id)
                  .map((x) => `${x.emoji} ${x.name}`)
                  .join(' · ')}
              </small>
            </span>
          </div>
        ))}
      </section>
      {known.length > 0 && (
        <section class="stack stack--tight" data-testid="tavern-book">
          <h3 class="section-title">
            📖 {known.length}/{tavern.patrons.length}
          </h3>
          <div class="chips">
            {known.map((p) => (
              <Chip key={p.id} {...(isPatron(state, data, p.id) && { tone: 'good' as const })}>
                {p.emoji} {p.name}{' '}
                {isPatron(state, data, p.id)
                  ? `⭐ ${t.regular}`
                  : t.hits(state.tavern.notes[p.id]!.hits, tavern.regularAt)}
              </Chip>
            ))}
          </div>
        </section>
      )}
      <Help>
        {t.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
      {plan && tavernScene(plan, finish, `${state.meta.seed}/${day}`)}
      {ended && <EndDialog event={ended} data={data} onClose={() => setEnded(null)} />}
    </div>
  );
}

function EndDialog({ event, data, onClose }: { event: Ended; data: GameData; onClose(): void }) {
  const who = (id: string) => data.tavern.patrons.find((p) => p.id === id)!;
  const { rumor } = event;
  return (
    <Dialog
      label={event.hits >= data.tavern.rumorAt ? t.ended.good : t.ended.bad}
      testId="tavern-ended"
      onClose={onClose}
    >
      <div class="stack" data-testid="tavern-end">
        <h2>{event.hits >= data.tavern.rumorAt ? t.ended.good : t.ended.bad}</h2>
        {event.guests.map((g) => (
          <div key={g.id} class="trait">
            <span class="trait__emoji" aria-hidden="true">
              {who(g.id).emoji}
            </span>
            <span class="stack stack--tight">
              <strong>{who(g.id).name}</strong>
              <small>
                {g.verdict === null ? t.skipped : t.verdict[g.verdict]}
                {g.money > 0 && ` +${formatMoney(g.money)}`}
              </small>
            </span>
          </div>
        ))}
        {event.guests
          .filter((g) => g.regular)
          .map((g) => (
            <p key={g.id} class="notice">
              {t.became(who(g.id).name)}
            </p>
          ))}
        {rumor && (
          <p class="notice" data-testid="tavern-rumor">
            {t.rumor(data.itemById[rumor.dish]!.name, data.itemById[rumor.item]!.name)}
          </p>
        )}
        <p>
          <strong>{t.money(formatMoney(event.money))}</strong>
        </p>
        <button
          type="button"
          class="button button--primary"
          onClick={onClose}
          data-testid="tavern-close"
        >
          {t.close}
        </button>
      </div>
    </Dialog>
  );
}
