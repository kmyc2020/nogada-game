/** 내가 여는 잔치(M9-40g): 차림을 고르고, 우리 집 마당에서 놀고, 누가 다녀갔는지 본다 */
import { useState } from 'preact/hooks';
import {
  FEAST_FOODS,
  feastBlock,
  feastFoods,
  feastFriends,
  feastGuests,
  feastLikes,
  feastPrice,
  feastWait,
  foodGroup,
  type FeastPlan,
} from '../../core/feast';
import { petLook, petOf } from '../../core/pets';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { FEAST } from '../../data/feast';
import type { FetePlan } from '../../minigames/fete';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { closer } from '../dallaeText';
import { FEAST_LINES, feastText as t } from '../feastText';
import { FETE_LABELS, feteText } from '../feteText';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { Chip, itemEmoji, Tile, Tiles, useSay } from '../village/kit';

type P = { state: GameState; data: GameData };
interface Party {
  plan: FeastPlan;
  guests: string[];
  first: string[];
}

/** 그 이웃이 이 차림을 보고 하는 말: 음식 → 놀이 → 꾸밈 차례로 마음에 든 것 */
function guestLine(data: GameData, id: string, plan: FeastPlan): string {
  const lines = FEAST_LINES[id]!;
  const like = feastLikes(data, id, plan);
  if (like.play && like.food.length < 2) return lines.play;
  if (like.food[0]) return lines.food(data.itemById[like.food[0]]!.name);
  return like.decor ? lines.decor : lines.plain;
}

function scenePlan(state: GameState, data: GameData, { plan, guests }: Party): FetePlan {
  const foods = plan.foods.map((id) => itemEmoji(data, id));
  return {
    kind: plan.play,
    people: guests.map((id) => {
      const { name, look } = data.neighborById[id]!;
      return { name, look, line: closer(state, guestLine(data, id, plan)) };
    }),
    pets: state.pets.with.slice(0, 4).flatMap((no) => {
      const p = petOf(state, data, no);
      return p ? [{ look: petLook(data, p), sound: p.def.sound }] : [];
    }),
    food: { emoji: foods[0]!, name: '' },
    yard: { foods, decor: plan.decor },
  };
}

export function FeastView({ state, data }: P) {
  const [step, setStep] = useState<'pick' | 'play' | 'end' | null>(null);
  const [party, setParty] = useState<Party | null>(null);
  if (state.player.regionId !== data.fete.region) return null;
  const wait = feastWait(state);
  const block = feastBlock(state, data, null);
  const close = () => setStep(null);
  return (
    <>
      <button
        type="button"
        class="button home-enter"
        disabled={block !== null}
        onClick={() => setStep('pick')}
        data-testid="feast-open"
      >
        <span class="home-enter__icon" aria-hidden="true">
          🥳
        </span>
        <strong>{t.open}</strong>
        <small>
          {block === 'locked'
            ? t.few
            : wait > 0
              ? t.wait(wait)
              : block
                ? text.reject[block]
                : t.hint}
        </small>
      </button>
      {step === 'pick' && (
        <FeastPick
          state={state}
          data={data}
          onClose={close}
          onGo={(p) => {
            setParty(p);
            setStep('play');
          }}
        />
      )}
      {step === 'play' && party && (
        <ScenePlayer
          scene={(s) => s.feteMinigame}
          plan={scenePlan(state, data, party)}
          labels={FETE_LABELS[party.plan.play]}
          title={`🥳 ${t.scene}`}
          help={
            window.matchMedia('(pointer: coarse)').matches
              ? feteText.playingTouch
              : feteText.playing
          }
          onFinish={() => setStep('end')}
        />
      )}
      {step === 'end' && party && (
        <FeastEnd state={state} data={data} party={party} onClose={close} />
      )}
    </>
  );
}

function FeastPick(p: P & { onClose(): void; onGo(party: Party): void }) {
  const { state, data } = p;
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [foods, setFoods] = useState<string[]>([]);
  const [play, setPlay] = useState(FEAST.plays[0]!.id);
  const [decor, setDecor] = useState(FEAST.decors[0]!.id);
  const have = feastFoods(state, data);
  const plan: FeastPlan = { foods, play, decor };
  const ready = foods.length === FEAST_FOODS;
  const block = feastBlock(state, data, plan);
  const toggle = (id: string) =>
    setFoods(
      foods.includes(id)
        ? foods.filter((f) => f !== id)
        : [...foods.slice(foods.length < FEAST_FOODS ? 0 : 1), id],
    );
  const go = () => {
    const events = game.dispatch({ type: 'feast/hold', plan });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'feast/held');
    if (e?.type === 'feast/held') p.onGo({ plan, guests: e.guests, first: e.first });
  };
  return (
    <Dialog label={t.title} testId="feast-pick" onClose={p.onClose}>
      <h2 class="dialog__title center">🥳 {t.title}</h2>
      <section class="stack stack--tight">
        <h3 class="section-title">{t.foods(foods.length)}</h3>
        <p class="muted small">
          {have.length < FEAST_FOODS ? t.noFood(FEAST.qty) : t.foodHelp(FEAST.qty)}
        </p>
        <Tiles label={t.foods(foods.length)}>
          {have.map((id) => {
            const group = foodGroup(data, id)!;
            return (
              <Tile
                key={id}
                emoji={itemEmoji(data, id)}
                name={data.itemById[id]!.name}
                sub={group.name}
                selected={foods.includes(id)}
                onPick={() => toggle(id)}
                testId={`feast-${id}`}
              />
            );
          })}
        </Tiles>
      </section>
      {(
        [
          [t.play, FEAST.plays, play, setPlay],
          [t.decor, FEAST.decors, decor, setDecor],
        ] as const
      ).map(([title, list, now, set]) => (
        <section class="stack stack--tight" key={title}>
          <h3 class="section-title">{title}</h3>
          <Tiles label={title}>
            {list.map((x) => (
              <Tile
                key={x.id}
                emoji={x.emoji}
                name={x.name}
                sub={formatMoney(x.price)}
                selected={x.id === now}
                onPick={() => (set as (id: string) => void)(x.id)}
                testId={`feast-${x.id}`}
              />
            ))}
          </Tiles>
        </section>
      ))}
      <section class="stack stack--tight" data-testid="feast-guests">
        <h3 class="section-title">{t.guests}</h3>
        {ready ? (
          <div class="chips">
            {feastGuests(state, data, plan).map((id) => (
              <Chip key={id} tone="good">
                {data.neighborById[id]!.emoji} {data.neighborById[id]!.name}
              </Chip>
            ))}
          </div>
        ) : (
          <p class="muted small">{t.pickFirst}</p>
        )}
      </section>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={!ready || block !== null}
          onClick={go}
          data-testid="feast-go"
        >
          {t.go(formatMoney(feastPrice(plan)))}
        </button>
        <button type="button" class="button" onClick={p.onClose} data-autofocus>
          {t.later}
        </button>
      </div>
      {ready && block && <p class="muted small center">{text.reject[block]}</p>}
    </Dialog>
  );
}

function FeastEnd({ state, data, party, onClose }: P & { party: Party; onClose(): void }) {
  const { guests, first } = party;
  const missed = feastFriends(state, data).filter((n) => !guests.includes(n.id));
  // 날마다 다른 두 사람의 말만 전한다
  const words = missed.map((_, i) => missed[(i + state.clock.day) % missed.length]!).slice(0, 2);
  const book = data.fete.guestbook;
  const count = state.feast.came.length;
  return (
    <Dialog label={t.end} testId="feast-end" onClose={onClose}>
      <h2 class="dialog__title center">🥳 {t.end}</h2>
      <section class="stack stack--tight">
        <h3 class="section-title">{t.came}</h3>
        <div class="chips">
          {guests.map((id) => (
            <Chip key={id} tone="good">
              {data.neighborById[id]!.emoji} {data.neighborById[id]!.name}
              {first.includes(id) && ' ✍️'}
            </Chip>
          ))}
        </div>
        <p class="muted small">
          💗 {t.bond}
          {first.length > 0 && ` · ✍️ ${t.first}`}
        </p>
      </section>
      {words.length > 0 && (
        <section class="stack stack--tight" data-testid="feast-missed">
          <h3 class="section-title">{t.missed}</h3>
          <ul class="plain-list stack stack--tight">
            {words.map((n) => (
              <li key={n.id}>
                {n.emoji} <strong>{n.name}</strong> “{closer(state, FEAST_LINES[n.id]!.missed)}”
              </li>
            ))}
          </ul>
        </section>
      )}
      <p class="center" data-testid="feast-book">
        {book.emoji} {count >= book.after ? t.bookDone(book.name) : t.book(count, book.after)}
      </p>
      <button
        type="button"
        class="button button--primary"
        onClick={onClose}
        data-autofocus
        data-testid="feast-close"
      >
        {t.close}
      </button>
    </Dialog>
  );
}
