/** 부뚜막(M8-02b): 재료 셋을 솥에 넣고 불을 봐서 음식을 만들고, 하루에 하나 먹는다 */
import { useState } from 'preact/hooks';
import type { BodyId } from '../../core/body';
import { canSwap } from '../../core/fame';
import { secretPicks } from '../../core/combos';
import {
  cookableLots,
  eatBlock,
  FULL_MATCH,
  dishOf,
  groupOf,
  makeFirePlan,
  picksValue,
  planCook,
  secretKnown,
  secretSkill,
  secretTitle,
  relished,
  tierFor,
  todaysMeals,
  type CookResult,
  type Ingredient,
  type Swap,
} from '../../core/cooking';
import { eggsOf, mealAttr, type Egg } from '../../core/eggs';
import type { GameEvent } from '../../core/events';
import { isSpoiled } from '../../core/market';
import { brewOf, potBody } from '../../core/mealBody';
import { itemCount } from '../../core/selectors';
import type { GameData, SecretDish } from '../../data';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import { Effects } from './mealEffects';
import { BodyLine, TodaysBody } from './mealBody';
import { OwnDishes } from './ownDish';
import { putPrefill, takePrefill } from '../village/prefill';
import {
  attrLook,
  Chip,
  Detail,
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

const t = windowText.kitchen;

export function KitchenWindow(props: WindowProps) {
  const { state, data } = props;
  const [tab, setTab] = useState<'cook' | 'own' | 'book' | 'secret'>('cook');
  const known = data.cooking.dishes.filter((d) => d.item in state.kitchen.known).length;
  return (
    <>
      <Tabs
        tabs={[
          { id: 'cook', emoji: '🍲', label: t.tabs.cook },
          { id: 'own', emoji: '🥘', label: t.own.tab },
          { id: 'book', emoji: '📖', label: t.tabs.book(known, data.cooking.dishes.length) },
          { id: 'secret', emoji: '📜', label: t.tabs.secret },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'cook' ? (
        <Cook {...props} />
      ) : tab === 'own' ? (
        <OwnDishes {...props} />
      ) : tab === 'book' ? (
        <RecipeBook {...props} />
      ) : (
        <SecretBook {...props} onFill={() => setTab('cook')} />
      )}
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
  const [made, setMade] = useState<{
    itemId: string;
    tier: number;
    fresh: boolean;
    bowls: number;
    hints?: { itemId: string; mask: number }[];
  } | null>(null);
  const busy = !!state.jobs.active;
  const eggs = eggsOf(state, data);
  const [hatched, setHatched] = useState<Extract<GameEvent, { type: 'pet/joined' }> | null>(null);

  const left = (l: { itemId: string; age: number; quality: number; qty: number }) =>
    l.qty - pot.filter((p) => lotKeyOf(p) === lotKeyOf(l)).length;
  const lots = sortLots(data, cookableLots(state, data));
  const full = pot.length === slots;
  const plan = full
    ? planCook(
        state,
        data,
        pot.map((p) => p.itemId),
        swap ?? undefined,
      )
    : null;
  const dish = plan && dishOf(data, plan.item)!;
  const known = !!dish && state.kitchen.known[dish.item] !== undefined;
  const value = picksValue(data, pot);
  const least = plan?.least ?? 0;
  const [low, high] = [
    relished(state, data, Math.max(least, tierFor(data, value, 0))),
    relished(state, data, Math.max(least, tierFor(data, value, 1))),
  ];

  const cook = (result: CookResult | null) => {
    setPlaying(false);
    const events = game.dispatch({ type: 'cook/make', picks: pot, result, ...(swap && { swap }) });
    if (rejected(events)) return;
    setPot([]);
    setSwap(null);
    const e = events.find((x) => x.type === 'cook/made');
    if (e?.type === 'cook/made') setMade(e);
  };
  const eat = (meal: Ingredient) => {
    setMade(null);
    if (rejected(game.dispatch({ type: 'meal/eat', ...meal }))) return;
    say({ message: t.ate(lotName(data, meal)), celebrate: true });
  };

  const eaten = todaysMeals(state);
  const ready = sortLots(
    data,
    state.inventory.filter((l) => dishOf(data, l.itemId) && !isSpoiled(data, l.itemId, l.age)),
  );
  return (
    <div class="stack" data-testid="kitchen">
      {eaten.map((meal) => (
        <div key={meal.itemId} class="notice center" data-testid="todays-meal">
          <strong>
            {itemEmoji(data, meal.itemId)}{' '}
            {t.eaten(lotName(data, { itemId: meal.itemId, quality: meal.tier }))}
          </strong>
          <Effects data={data} itemId={meal.itemId} tier={meal.tier} />
        </div>
      ))}
      <TodaysBody state={state} />
      {eggs.map((egg) => (
        <div key={egg.itemId} class="egg" data-testid={egg.itemId} data-bowls={egg.bowls}>
          <span class={`egg__shell is-${egg.bowls}`} aria-hidden="true">
            🥚
          </span>
          <span>
            <strong style={{ color: data.itemById[egg.itemId]!.color }}>
              {data.itemById[egg.itemId]!.name}
            </strong>{' '}
            <span aria-hidden="true">
              {egg.offer.length > 0
                ? egg.offer
                    .map((o) => `${itemEmoji(data, o.itemId)}${o.ok ? '✅' : '⬜'}`)
                    .join(' ')
                : Array.from({ length: egg.need }, (_, i) => (i < egg.bowls ? '🍲' : '▫️')).join(
                    '',
                  )}
            </span>
            <br />
            {egg.def.soar
              ? t.egg.offer(
                  egg.offer.filter((o) => !o.ok).map((o) => data.itemById[o.itemId]!.name),
                  data.cooking.tiers[egg.def.soar.tier]!.name,
                )
              : t.egg.warm(egg.need - egg.bowls)}
            {ready.length === 0 && !egg.def.soar && <span class="muted small"> {t.egg.how}</span>}
          </span>
        </div>
      ))}
      {ready.length > 0 && (
        <Meals
          lots={ready}
          data={data}
          eggs={eggs}
          onGive={(egg, meal) => {
            const events = game.dispatch({ type: 'pet/hatch', egg: egg.itemId, ...meal });
            if (rejected(events)) return;
            const born = events.find((e) => e.type === 'pet/joined');
            if (born?.type === 'pet/joined') return setHatched(born);
            say(t.egg.ate(egg.bowls + 1));
          }}
          blocked={(id) => eatBlock(state, data, id) !== null || busy}
          bodyOf={(id) => brewOf(state, id)}
          onEat={eat}
        />
      )}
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
          <BodyLine
            body={potBody(
              data,
              pot.map((p) => p.itemId),
            )}
            plain
          />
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
      {hatched && (
        <Dialog
          label={data.petById[hatched.petId]!.name}
          testId="egg-hatched"
          onClose={() => setHatched(null)}
        >
          <h2 class="dialog__title center">
            <span class="cook-result__emoji" aria-hidden="true">
              {data.petById[hatched.petId]!.emoji}
            </span>
            {t.egg.hatched(data.petById[hatched.petId]!.name)}
          </h2>
          <p class="center">
            {data.petById[hatched.petId]!.sound} {data.petById[hatched.petId]!.desc}
          </p>
          <ul class="stack stack--tight">
            <li>{data.petById[hatched.petId]!.help.desc}</li>
            {data.petById[hatched.petId]!.play.map((x) => (
              <li key={x.trick}>{x.desc}</li>
            ))}
          </ul>
          <p class="center accent">
            {data.petById[hatched.petId]!.soar
              ? t.egg.soar
              : hatched.follows
                ? t.egg.follow
                : t.egg.yard}
          </p>
          <button
            type="button"
            class="button button--primary button--go"
            data-autofocus
            onClick={() => setHatched(null)}
            data-testid="egg-close"
          >
            {text.village.close}
          </button>
        </Dialog>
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
          {made.bowls > 1 && <p class="center accent">{t.bowls(made.bowls)}</p>}
          <p class="muted center">{dishOf(data, made.itemId)!.desc}</p>
          {made.hints?.map((hint) => (
            <p key={hint.itemId} class="notice center" data-testid="cook-hint">
              📜{' '}
              {hint.mask === FULL_MATCH
                ? t.secret.skill(
                    data.itemById[hint.itemId]!.name,
                    secretTitle(
                      data,
                      data.cooking.secrets.find((x) => x.item === hint.itemId)!,
                    ),
                  )
                : t.secret.near(data.itemById[hint.itemId]!.name)}
            </p>
          ))}
          <Effects data={data} itemId={made.itemId} tier={made.tier} />
          <p class="center">
            <BodyLine body={brewOf(state, made.itemId)} />
          </p>
          <div class="button-row">
            <button
              type="button"
              class="button"
              onClick={() => setMade(null)}
              data-testid="cook-keep"
            >
              {t.keep}
            </button>
            {!eatBlock(state, data, made.itemId) && (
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
  blocked(itemId: string): boolean;
  bodyOf(itemId: string): BodyId | null;
  eggs: Egg[];
  onGive(egg: Egg, meal: Ingredient): void;
  onEat(meal: Ingredient): void;
}) {
  const { data } = p;
  const [picked, setPicked] = useState<string | null>(null);
  const lot = p.lots.find((l) => lotKeyOf(l) === picked);
  // 마지막 그릇이 타고나는 속성을 정한다(M8-06c)
  const attr = lot && mealAttr(data, lot.itemId);
  const light = attr ? `${attrLook(data, attr).emoji} ${attrLook(data, attr).name}빛` : '❔';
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
          <BodyLine body={p.bodyOf(lot.itemId)} />
          <button
            type="button"
            class="button button--primary button--go"
            disabled={p.blocked(lot.itemId)}
            onClick={() => p.onEat({ itemId: lot.itemId, age: lot.age, quality: lot.quality })}
            data-testid="meal-eat"
          >
            😋 {p.blocked(lot.itemId) ? t.full : t.eat}
          </button>
          {p.eggs.map((egg) => (
            <button
              key={egg.itemId}
              type="button"
              class="button button--go"
              disabled={egg.offer.some((o) => !o.ok) || lot.quality < (egg.def.soar?.tier ?? 0)}
              onClick={() => {
                if (lot.qty <= 1) setPicked(null);
                p.onGive(egg, { itemId: lot.itemId, age: lot.age, quality: lot.quality });
              }}
              data-testid={`give-${egg.itemId}`}
            >
              🥚 {p.eggs.length > 1 && `${data.itemById[egg.itemId]!.name} · `}
              {egg.def.soar ? t.egg.wake : t.egg.give(egg.bowls + 1 >= egg.need ? light : null)}
            </button>
          ))}
        </Detail>
      )}
    </>
  );
}

/** 비법 책(M8-10a): 실마리가 하나라도 있는 비법만 보인다. 모르는 재료는 ❔ */
function SecretBook({ state, data, onFill }: WindowProps & { onFill(): void }) {
  const { secrets } = data.cooking;
  const [picked, setPicked] = useState<string | null>(null);
  const list = secrets
    .map((s) => ({ s, mask: secretKnown(state, data, s) }))
    .filter((x) => x.mask > 0);
  const now = list.find((x) => x.s.item === picked);
  const made = (id: string) => state.kitchen.known[id] !== undefined;
  const part = (s: SecretDish, mask: number, i: number) =>
    mask & (1 << i) ? itemEmoji(data, s.items[i]!) : '❔';
  const picks = now?.mask === FULL_MATCH ? secretPicks(state, data, now.s) : null;
  const skilled = !!now && secretSkill(state, data, now.s);
  return (
    <div class="stack" data-testid="secret-book">
      <p class="center">
        <strong>
          {t.secret.found(secrets.filter((s) => made(s.item)).length, secrets.length)}
        </strong>
      </p>
      {list.length === 0 ? (
        <p class="empty">{t.secret.none}</p>
      ) : (
        <Tiles label={t.tabs.secret}>
          {list.map(({ s, mask }) => (
            <Tile
              key={s.item}
              emoji={itemEmoji(data, s.item)}
              grade={lotGrade(data, { itemId: s.item, quality: s.tier })}
              name={data.itemById[s.item]!.name}
              sub={[0, 1, 2].map((i) => part(s, mask, i)).join('')}
              tone={made(s.item) ? 'up' : 'muted'}
              badge={made(s.item) ? '✔' : undefined}
              selected={picked === s.item}
              onPick={() => setPicked(s.item)}
              testId={`secret-${s.item}`}
            />
          ))}
        </Tiles>
      )}
      {now && (
        <Detail
          emoji={itemEmoji(data, now.s.item)}
          grade={lotGrade(data, { itemId: now.s.item, quality: now.s.tier })}
          title={data.itemById[now.s.item]!.name}
          testId="secret-panel"
        >
          <p class="muted">{now.s.desc}</p>
          <div class="chips">
            {now.s.items.map((id, i) =>
              now.mask & (1 << i) ? (
                <Chip key={i} tone={itemCount(state, id) > 0 ? 'good' : 'warn'}>
                  {itemEmoji(data, id)} {data.itemById[id]!.name}
                </Chip>
              ) : (
                <Chip key={i}>❔</Chip>
              ),
            )}
          </div>
          <Effects data={data} itemId={now.s.item} tier={now.s.tier} />
          {!skilled ? (
            <p class="notice" data-testid="secret-locked">
              🔒 {t.secret.need(secretTitle(data, now.s))}
            </p>
          ) : now.mask === FULL_MATCH ? (
            <button
              type="button"
              class="button button--primary button--go"
              disabled={!picks}
              onClick={() => {
                putPrefill('pot', picks!);
                onFill();
              }}
              data-testid="secret-fill"
            >
              🍲 {picks ? t.secret.fill : t.secret.lacking}
            </button>
          ) : (
            <p class="muted small">{t.secret.guess}</p>
          )}
        </Detail>
      )}
      <Help>
        {t.secret.help.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Help>
    </div>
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
