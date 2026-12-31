/** 내 요리(M9-20a): 재료 셋의 맛을 섞어 새 음식을 짓고, 마음에 들면 이름을 붙여 남긴다 */
import { useState } from 'preact/hooks';
import {
  cookableLots,
  dishEffects,
  eatBlock,
  makeFirePlan,
  picksValue,
  relished,
  tierFor,
  type CookResult,
  type Ingredient,
} from '../../core/cooking';
import {
  forgetBlock,
  freeOwnSlot,
  OWN_FIRE,
  OWN_NAME_MAX,
  ownEffects,
  ownPicks,
  ownSlotOf,
  tasteOf,
  tastePairs,
  tastesIn,
} from '../../core/ownDish';
import { potBody } from '../../core/mealBody';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import {
  Chip,
  Detail,
  effectText,
  Help,
  itemEmoji,
  lotGrade,
  lotKeyOf,
  lotName,
  sortLots,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';
import { windowText } from '../windowText';
import { BodyLine } from './mealBody';
import { Effects } from './mealEffects';

const t = windowText.kitchen;
const to = t.own;

export function OwnDishes({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { slots, tiers, own } = data.cooking;
  const [pot, setPot] = useState<Ingredient[]>([]);
  const [playing, setPlaying] = useState(false);
  const [made, setMade] = useState<{
    slot: number;
    tier: number;
    fresh: boolean;
    bowls: number;
  } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const busy = !!state.jobs.active;

  const ids = pot.map((p) => p.itemId);
  const full = pot.length === slots;
  const slot = full ? ownSlotOf(state, ids) : -1;
  const noRoom = full && slot < 0 && freeOwnSlot(state, data) < 0;
  const value = picksValue(data, pot);
  const [low, high] = [0, 1].map((s) => relished(state, data, tierFor(data, value, s))) as [
    number,
    number,
  ];
  const knows = (id: string) => state.kitchen.tasted.includes(id);
  const allKnown = ids.every(knows);
  const lots = sortLots(data, cookableLots(state, data));
  const left = (l: { itemId: string; age: number; quality: number; qty: number }) =>
    l.qty - pot.filter((p) => lotKeyOf(p) === lotKeyOf(l)).length;
  const dish = picked === null ? null : state.kitchen.own[picked];

  const cook = (result: CookResult | null) => {
    setPlaying(false);
    const events = game.dispatch({ type: 'cook/own', picks: pot, result });
    if (rejected(events)) return;
    setPot([]);
    setPicked(null);
    const e = events.find((x) => x.type === 'cook/made');
    if (e?.type === 'cook/made')
      setMade({ slot: own.items.indexOf(e.itemId), tier: e.tier, fresh: e.fresh, bowls: e.bowls });
  };

  return (
    <div class="stack" data-testid="own-dishes">
      {state.kitchen.own.some(Boolean) && (
        <>
          <h3 class="section-title">
            {to.mine(state.kitchen.own.filter(Boolean).length, own.items.length)}
          </h3>
          <Tiles label={to.tab}>
            {state.kitchen.own.map(
              (d, i) =>
                d && (
                  <Tile
                    key={i}
                    emoji={d.emoji}
                    name={d.name}
                    sub={d.items.map((id) => itemEmoji(data, id)).join('')}
                    tone="up"
                    selected={picked === i}
                    onPick={() => setPicked(picked === i ? null : i)}
                    testId={`own-${i}`}
                  />
                ),
            )}
          </Tiles>
          {dish && (
            <OwnPanel
              key={picked}
              state={state}
              data={data}
              slot={picked!}
              onFill={(picks) => {
                setPot(picks);
                setPicked(null);
              }}
              onForgot={() => setPicked(null)}
            />
          )}
        </>
      )}
      <h3 class="section-title">{to.pot}</h3>
      <div class="pot" data-testid="own-pot">
        {Array.from({ length: slots }, (_, i) => {
          const p = pot[i];
          return (
            <button
              key={i}
              type="button"
              class="pot__slot"
              disabled={!p}
              aria-label={p ? t.takeOut(lotName(data, p)) : t.emptySlot}
              onClick={() => setPot(pot.filter((_, k) => k !== i))}
              data-testid={`own-pot-${i}`}
            >
              {p ? itemEmoji(data, p.itemId) : '＋'}
            </button>
          );
        })}
      </div>
      {pot.length > 0 && (
        <div class="stack stack--tight center" data-testid="own-preview">
          <div class="chips">
            {tastesIn(data, ids.filter(knows)).map(({ taste, n }) => (
              <Chip key={taste.id}>
                {taste.emoji} {taste.name}
                {n > 1 && ` ×${n}`}
              </Chip>
            ))}
            {!allKnown && <Chip tone="warn">❔ {to.untasted}</Chip>}
            {tastePairs(data, ids.filter(knows)).map((p) => (
              <Chip key={p.name} tone="good" testId="own-pair">
                ✨ {p.name}
              </Chip>
            ))}
          </div>
          {full && (
            <>
              <span class="muted small">
                {t.worth(formatMoney(Math.round(value)))} ·{' '}
                {low === high
                  ? t.tier(tiers[low]!.name)
                  : t.tierUp(tiers[low]!.name, tiers[high]!.name)}
              </span>
              {allKnown && (
                <div class="chips" data-testid="own-effects">
                  {dishEffects({ effects: ownEffects(data, ids) }, high).map((e, i) => (
                    <Chip key={i} tone="good">
                      {effectText(e, data)}
                    </Chip>
                  ))}
                </div>
              )}
              <BodyLine body={potBody(data, ids)} plain />
              {noRoom && <p class="notice">{to.noRoom}</p>}
              <div class="button-row">
                {slot >= 0 && (
                  <button
                    type="button"
                    class="button"
                    disabled={busy}
                    onClick={() => cook(null)}
                    data-testid="own-auto"
                  >
                    {t.auto}
                  </button>
                )}
                <button
                  type="button"
                  class="button button--primary button--go"
                  disabled={busy || noRoom}
                  onClick={() => setPlaying(true)}
                  data-testid="own-start"
                >
                  🔥 {t.start}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {lots.length === 0 ? (
        <p class="empty">{t.none}</p>
      ) : (
        <Tiles label={t.ingredients}>
          {lots.map((l) => {
            const taste = tasteOf(data, l.itemId);
            return (
              <Tile
                key={lotKeyOf(l)}
                emoji={itemEmoji(data, l.itemId)}
                grade={lotGrade(data, l)}
                name={lotName(data, l)}
                count={left(l)}
                sub={
                  taste && knows(l.itemId) ? `${taste.emoji} ${taste.name}` : `❔ ${to.untasted}`
                }
                tone="muted"
                disabled={full || left(l) <= 0}
                onPick={() =>
                  setPot([...pot, { itemId: l.itemId, age: l.age, quality: l.quality }])
                }
                testId={`own-ingredient-${l.itemId}`}
              />
            );
          })}
        </Tiles>
      )}
      <Help>
        {to.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <ul class="stack stack--tight">
          {own.tastes.map((x) => (
            <li key={x.id}>
              {x.emoji} {x.name}: {data.statById[x.effect.stat]!.name}
            </li>
          ))}
        </ul>
      </Help>
      {playing && (
        <ScenePlayer
          scene={(s) => s.cookingMinigame}
          plan={{
            ...makeFirePlan(state, data, OWN_FIRE),
            emojis: ids.map((id) => itemEmoji(data, id)),
          }}
          title={t.fireTitle}
          help={t.fireHelp}
          labels={t.labels}
          onFinish={cook}
        />
      )}
      {made && state.kitchen.own[made.slot] && (
        <Dialog label={to.done} testId="own-result" onClose={() => setMade(null)}>
          <h2 class="dialog__title center" data-tier={made.tier}>
            <span class="cook-result__emoji" aria-hidden="true">
              {state.kitchen.own[made.slot]!.emoji}
            </span>
            {lotName(data, { itemId: own.items[made.slot]!, quality: made.tier })}
          </h2>
          {made.bowls > 1 && <p class="center accent">{t.bowls(made.bowls)}</p>}
          <Effects data={data} itemId={own.items[made.slot]!} tier={made.tier} />
          {made.fresh && (
            <>
              <p class="center accent">📖 {to.fresh}</p>
              <NameForm key={made.slot} state={state} data={data} slot={made.slot} />
            </>
          )}
          <div class="button-row">
            <button
              type="button"
              class="button"
              onClick={() => setMade(null)}
              data-testid="own-keep"
            >
              {t.keep}
            </button>
            {!eatBlock(state, data, own.items[made.slot]) && (
              <button
                type="button"
                class="button button--primary"
                onClick={() => {
                  const meal = { itemId: own.items[made.slot]!, age: 0, quality: made.tier };
                  setMade(null);
                  if (rejected(game.dispatch({ type: 'meal/eat', ...meal }))) return;
                  say({ message: t.ate(lotName(data, meal)), celebrate: true });
                }}
                data-testid="own-eat"
              >
                😋 {t.eatNow}
              </button>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** 이름과 그림 고르기 */
function NameForm({ state, data, slot }: Pick<WindowProps, 'state' | 'data'> & { slot: number }) {
  const { game } = useGameContext();
  const dish = state.kitchen.own[slot]!;
  const [name, setName] = useState(dish.name);
  const save = (emoji = dish.emoji) => game.dispatch({ type: 'cook/name', slot, name, emoji });
  return (
    <form
      class="stack stack--tight"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div class="pet-name">
        <input
          type="text"
          maxLength={OWN_NAME_MAX}
          value={name}
          aria-label={to.name}
          onInput={(e) => setName(e.currentTarget.value)}
          onBlur={() => save()}
          data-testid="own-name"
        />
        <button type="submit" class="button button--primary" data-testid="own-rename">
          {to.rename}
        </button>
      </div>
      <div class="own-emojis" role="group" aria-label={to.look}>
        {data.cooking.own.emojis.map((x) => (
          <button
            key={x}
            type="button"
            class="button own-emojis__one"
            aria-pressed={dish.emoji === x}
            onClick={() => save(x)}
            data-testid={`own-emoji-${x}`}
          >
            {x}
          </button>
        ))}
      </div>
    </form>
  );
}

/** 지어 둔 요리 하나: 등급마다의 힘, 솥에 넣기, 이름 고치기, 지우기 */
function OwnPanel(
  p: Pick<WindowProps, 'state' | 'data'> & {
    slot: number;
    onFill(picks: Ingredient[]): void;
    onForgot(): void;
  },
) {
  const { state, data, slot } = p;
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [sure, setSure] = useState(false);
  const dish = state.kitchen.own[slot]!;
  const itemId = data.cooking.own.items[slot]!;
  const picks = ownPicks(state, data, dish);
  return (
    <Detail
      emoji={dish.emoji}
      grade={lotGrade(data, { itemId })}
      title={dish.name}
      testId="own-panel"
    >
      <p class="muted center">
        {dish.items.map((id) => `${itemEmoji(data, id)} ${data.itemById[id]!.name}`).join(' · ')}
      </p>
      {data.cooking.tiers.map((x, i) => (
        <div key={x.name} class="dish-tier">
          <span>{x.name}</span>
          <Effects data={data} itemId={itemId} tier={i} />
        </div>
      ))}
      <button
        type="button"
        class="button button--primary button--go"
        disabled={!picks}
        onClick={() => p.onFill(picks!)}
        data-testid="own-fill"
      >
        🍲 {picks ? t.secret.fill : t.secret.lacking}
      </button>
      <NameForm state={state} data={data} slot={slot} />
      <button
        type="button"
        class="button"
        disabled={forgetBlock(state, data, slot) !== null}
        onClick={() => {
          if (!sure) return setSure(true);
          if (!rejected(game.dispatch({ type: 'cook/forget', slot }))) p.onForgot();
        }}
        data-testid="own-forget"
      >
        {sure ? to.sure : to.forget}
      </button>
      {forgetBlock(state, data, slot) !== null && <p class="muted small">{to.inUse}</p>}
    </Detail>
  );
}
