/** 부뚜막(M8-02b): 재료 셋을 솥에 넣고 불을 봐서 음식을 만들고, 하루에 하나 먹는다 */
import { useState } from 'preact/hooks';
import { canSwap } from '../../core/fame';
import {
  cookableLots,
  dishEffects,
  dishFor,
  dishOf,
  groupOf,
  makeFirePlan,
  picksValue,
  tierFor,
  todaysMeal,
  type CookResult,
  type Ingredient,
  type Swap,
} from '../../core/cooking';
import { isSpoiled } from '../../core/market';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { takePrefill } from '../village/prefill';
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
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';

const t = text.village.kitchen;

function Effects({ data, itemId, tier }: { data: GameData; itemId: string; tier: number }) {
  return (
    <div class="chips" data-testid="meal-effects">
      {dishEffects(dishOf(data, itemId)!, tier).map((e) => (
        <Chip key={e.stat} tone="good">
          {effectText(e, data)}
        </Chip>
      ))}
    </div>
  );
}

export function KitchenWindow(props: WindowProps) {
  const { state, data } = props;
  const [tab, setTab] = useState<'cook' | 'book'>('cook');
  const known = Object.keys(state.kitchen.known).length;
  return (
    <>
      <Tabs
        tabs={[
          { id: 'cook', emoji: '🍲', label: t.tabs.cook },
          { id: 'book', emoji: '📖', label: t.tabs.book(known, data.cooking.dishes.length) },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'cook' ? <Cook {...props} /> : <RecipeBook {...props} />}
    </>
  );
}

function Cook({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { slots, tiers } = data.cooking;
  const [pot, setPot] = useState<Ingredient[]>(() => takePrefill('pot') ?? []);
  /** 바꿔 넣기(M8-07d): 이 자리 재료를 다른 종류로 친다 */
  const [swap, setSwap] = useState<Swap | null>(null);
  const [playing, setPlaying] = useState(false);
  const [made, setMade] = useState<{ itemId: string; tier: number; fresh: boolean } | null>(null);
  const busy = !!state.jobs.active;

  const left = (l: { itemId: string; age: number; quality: number; qty: number }) =>
    l.qty - pot.filter((p) => lotKeyOf(p) === lotKeyOf(l)).length;
  const lots = sortLots(data, cookableLots(state, data));
  const full = pot.length === slots;
  const dish = full
    ? dishFor(
        data,
        pot.map((p) => p.itemId),
        swap ?? undefined,
      )
    : null;
  const known = !!dish && state.kitchen.known[dish.item] !== undefined;
  const value = picksValue(data, pot);
  const [low, high] = [tierFor(data, value, 0), tierFor(data, value, 1)];

  const cook = (result: CookResult | null) => {
    setPlaying(false);
    const events = game.dispatch({ type: 'cook/make', picks: pot, result, ...(swap && { swap }) });
    if (rejected(events)) return;
    setPot([]);
    setSwap(null);
    const e = events.find((x) => x.type === 'cook/made');
    if (e?.type === 'cook/made') setMade({ itemId: e.itemId, tier: e.tier, fresh: e.fresh });
  };
  const eat = (meal: Ingredient) => {
    setMade(null);
    if (rejected(game.dispatch({ type: 'meal/eat', ...meal }))) return;
    say({ message: t.ate(lotName(data, meal)), celebrate: true });
  };

  const meal = todaysMeal(state);
  const ready = sortLots(
    data,
    state.inventory.filter((l) => dishOf(data, l.itemId) && !isSpoiled(data, l.itemId, l.age)),
  );
  return (
    <div class="stack" data-testid="kitchen">
      {meal && (
        <div class="notice center" data-testid="todays-meal">
          <strong>
            {itemEmoji(data, meal.itemId)}{' '}
            {t.eaten(lotName(data, { itemId: meal.itemId, quality: meal.tier }))}
          </strong>
          <Effects data={data} itemId={meal.itemId} tier={meal.tier} />
        </div>
      )}
      {ready.length > 0 && <Meals lots={ready} data={data} blocked={!!meal || busy} onEat={eat} />}
      <h3 class="section-title">{t.pot(slots)}</h3>
      <div class="pot" data-testid="pot">
        {Array.from({ length: slots }, (_, i) => {
          const p = pot[i];
          return (
            <button
              key={i}
              type="button"
              class={`pot__slot${swap?.at === i ? ' is-swapped' : ''}`}
              disabled={!p}
              aria-label={p ? t.takeOut(lotName(data, p)) : t.emptySlot}
              onClick={() => {
                setPot(pot.filter((_, k) => k !== i));
                setSwap(null);
              }}
              data-testid={`pot-${i}`}
            >
              {p ? itemEmoji(data, p.itemId) : '＋'}
            </button>
          );
        })}
      </div>
      {dish && (
        <div class="stack stack--tight center" data-testid="pot-preview">
          <strong>
            {known
              ? `${itemEmoji(data, dish.item)} ${data.itemById[dish.item]!.name}`
              : `❔ ${t.unknown}`}
          </strong>
          <span class="muted small">
            {t.worth(formatMoney(Math.round(value)))} ·{' '}
            {low === high
              ? t.tier(tiers[low]!.name)
              : t.tierUp(tiers[low]!.name, tiers[high]!.name)}
          </span>
          {known && <Effects data={data} itemId={dish.item} tier={low} />}
          {canSwap(state, data) && (
            <SwapPicker data={data} pot={pot} swap={swap} onChange={setSwap} />
          )}
          <div class="button-row">
            {known && (
              <button
                type="button"
                class="button"
                disabled={busy}
                onClick={() => cook(null)}
                data-testid="cook-auto"
              >
                {t.auto}
              </button>
            )}
            <button
              type="button"
              class="button button--primary button--go"
              disabled={busy}
              onClick={() => setPlaying(true)}
              data-testid="cook-start"
            >
              🔥 {t.start}
            </button>
          </div>
        </div>
      )}
      {lots.length === 0 ? (
        <p class="empty" data-testid="no-ingredients">
          {t.none}
        </p>
      ) : (
        <Tiles label={t.ingredients} testId="ingredients">
          {lots.map((l) => {
            const group = groupOf(data, l.itemId)!;
            return (
              <Tile
                key={lotKeyOf(l)}
                emoji={itemEmoji(data, l.itemId)}
                grade={lotGrade(data, l)}
                name={lotName(data, l)}
                count={left(l)}
                sub={`${group.name} · ${formatMoney(Math.round(picksValue(data, [l])))}`}
                tone="muted"
                disabled={full || left(l) <= 0}
                onPick={() =>
                  setPot([...pot, { itemId: l.itemId, age: l.age, quality: l.quality }])
                }
                testId={`ingredient-${l.itemId}`}
              />
            );
          })}
        </Tiles>
      )}
      <Help>
        {t.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
      {playing && dish && (
        <ScenePlayer
          scene={(s) => s.cookingMinigame}
          plan={{
            ...makeFirePlan(state, data, dish.item),
            emojis: pot.map((p) => itemEmoji(data, p.itemId)),
          }}
          title={t.fireTitle}
          help={t.fireHelp}
          labels={t.labels}
          onFinish={cook}
        />
      )}
      {made && (
        <Dialog
          label={data.itemById[made.itemId]!.name}
          testId="cook-result"
          onClose={() => setMade(null)}
        >
          <h2 class="dialog__title center" data-testid="cook-dish" data-tier={made.tier}>
            <span class="cook-result__emoji" aria-hidden="true">
              {itemEmoji(data, made.itemId)}
            </span>
            {lotName(data, { itemId: made.itemId, quality: made.tier })}
          </h2>
          {made.fresh && <p class="center accent">📖 {t.newDish}</p>}
          <p class="muted center">{dishOf(data, made.itemId)!.desc}</p>
          <Effects data={data} itemId={made.itemId} tier={made.tier} />
          <div class="button-row">
            <button
              type="button"
              class="button"
              onClick={() => setMade(null)}
              data-testid="cook-keep"
            >
              {t.keep}
            </button>
            {!meal && (
              <button
                type="button"
                class="button button--primary"
                data-autofocus
                onClick={() => eat({ itemId: made.itemId, age: 0, quality: made.tier })}
                data-testid="cook-eat"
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

/** 바꿔 넣기(M8-07d 비법 행위): 재료를 하나 고르고, 어떤 종류로 칠지 고른다 */
function SwapPicker(p: {
  data: GameData;
  pot: Ingredient[];
  swap: Swap | null;
  onChange(swap: Swap | null): void;
}) {
  const { data, pot, swap, onChange } = p;
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div class="stack stack--tight" data-testid="swap">
      <span class="small">
        📜 <strong>{t.swap}</strong> {t.swapHelp}
      </span>
      <div class="button-row">
        {pot.map((x, i) => (
          <button
            key={i}
            type="button"
            class="button"
            aria-pressed={open === i || swap?.at === i}
            onClick={() => {
              setOpen(open === i ? null : i);
              onChange(null);
            }}
            data-testid={`swap-${i}`}
          >
            {swap?.at === i
              ? t.swapAs(
                  itemEmoji(data, x.itemId),
                  data.cooking.groups.find((g) => g.id === swap.group)!.name,
                )
              : itemEmoji(data, x.itemId)}
          </button>
        ))}
      </div>
      {open !== null && (
        <div class="button-row">
          {data.cooking.groups
            .filter((g) => g.id !== groupOf(data, pot[open]!.itemId)?.id)
            .map((g) => (
              <button
                key={g.id}
                type="button"
                class="button"
                onClick={() => {
                  onChange({ at: open, group: g.id });
                  setOpen(null);
                }}
                data-testid={`swap-as-${g.id}`}
              >
                {g.name}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

/** 만들어 둔 음식 */
function Meals(p: {
  lots: { itemId: string; age: number; quality: number; qty: number }[];
  data: GameData;
  blocked: boolean;
  onEat(meal: Ingredient): void;
}) {
  const { data } = p;
  const [picked, setPicked] = useState<string | null>(null);
  const lot = p.lots.find((l) => lotKeyOf(l) === picked);
  return (
    <>
      <h3 class="section-title">{t.ready}</h3>
      <Tiles label={t.ready} testId="meals">
        {p.lots.map((l) => (
          <Tile
            key={lotKeyOf(l)}
            emoji={itemEmoji(data, l.itemId)}
            grade={lotGrade(data, l)}
            name={lotName(data, l)}
            count={l.qty}
            selected={lotKeyOf(l) === picked}
            onPick={() => setPicked(lotKeyOf(l))}
            testId={`meal-${l.itemId}`}
          />
        ))}
      </Tiles>
      {lot && (
        <Detail
          emoji={itemEmoji(data, lot.itemId)}
          grade={lotGrade(data, lot)}
          title={lotName(data, lot)}
          testId="meal-panel"
        >
          <Effects data={data} itemId={lot.itemId} tier={lot.quality} />
          <button
            type="button"
            class="button button--primary button--go"
            disabled={p.blocked}
            onClick={() => p.onEat({ itemId: lot.itemId, age: lot.age, quality: lot.quality })}
            data-testid="meal-eat"
          >
            😋 {p.blocked ? t.full : t.eat}
          </button>
        </Detail>
      )}
    </>
  );
}

/** 만들어 본 음식 책: 아직 모르는 음식은 재료 종류 하나만 귀띔한다 */
function RecipeBook({ state, data }: WindowProps) {
  const { groups, tiers, dishes } = data.cooking;
  const [picked, setPicked] = useState<string | null>(null);
  const dish = dishes.find((d) => d.item === picked);
  const best = dish && state.kitchen.known[dish.item];
  const wayName = (id: string) => {
    const w = data.pets.ways.kinds.find((x) => x.id === id)!;
    return `${w.emoji} ${w.name}`;
  };
  const emojiOf = (id: string) => groups.find((g) => g.id === id)!.emoji;
  const needs = (d: (typeof dishes)[number]) =>
    Object.entries(d.needs).flatMap(([g, n]) => Array.from({ length: n }, () => emojiOf(g)));
  return (
    <div class="stack" data-testid="recipe-book">
      <Tiles label={t.tabs.book(0, dishes.length)}>
        {dishes.map((d) => {
          const tier = state.kitchen.known[d.item];
          const known = tier !== undefined;
          const list = needs(d);
          return (
            <Tile
              key={d.item}
              emoji={known ? itemEmoji(data, d.item) : '❔'}
              name={known ? data.itemById[d.item]!.name : t.unknown}
              sub={
                known
                  ? list.join('') || t.anything
                  : `${list[0] ?? '❔'}${'❔'.repeat(data.cooking.slots - 1)}`
              }
              tone={known ? 'up' : 'muted'}
              badge={known ? tiers[tier]!.name : undefined}
              disabled={!known}
              selected={picked === d.item}
              onPick={() => setPicked(d.item)}
              testId={`dish-${d.item}`}
            />
          );
        })}
      </Tiles>
      {dish && best !== undefined && (
        <Detail
          emoji={itemEmoji(data, dish.item)}
          grade={lotGrade(data, { itemId: dish.item })}
          title={data.itemById[dish.item]!.name}
        >
          <p class="muted">{dish.desc}</p>
          <p class="small" data-testid="dish-way">
            🐾 {t.way(tiers[data.pets.ways.minTier]!.name, wayName(dish.way))}
          </p>
          {tiers.map((x, i) => (
            <div key={x.name} class="dish-tier">
              <span>{x.name}</span>
              <Effects data={data} itemId={dish.item} tier={i} />
            </div>
          ))}
        </Detail>
      )}
    </div>
  );
}
