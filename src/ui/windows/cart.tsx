/** 수레 터(M9-84): 갈 곳과 수레를 고르고 창고의 물건을 싣고 떠난다. 닿으면 판 돈이 들어온다 */
import { useMemo, useState } from 'preact/hooks';
import { withOnce } from '../howText';
import { seasonOf } from '../../core/calendar';
import {
  CART_MARKET,
  cartBlock,
  cartItems,
  cartPicked,
  cartRoutes,
  cartTeam,
  ownedCarts,
  packCart,
  pullerOf,
  sackOf,
  type CartRoute,
} from '../../core/cart';
import { petLook, petName, type Pet } from '../../core/pets';
import { deriveRng } from '../../core/rng';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { cartData, type CartDef } from '../../data/cart';
import { fillFieldProps } from '../../data/fieldProps';
import type { CartResult, RealCart, TripPet } from '../../minigames/cart';
import { COURSES, turnBack } from '../../minigames/cart/course';
import { useGameContext } from '../../store/useGame';
import { cartText, cartWindowText as t } from '../cartText';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { formatMoney, withJosa } from '../format';
import { lateText } from '../lateText';
import { packText } from '../packText';
import { open } from '../router';
import { putPrefill, takePrefill, type Prefills } from '../village/prefill';
import { Chip, itemEmoji, Tile, Tiles, useSay, type WindowProps } from '../village/kit';

type Ended = Prefills['cart'];
const labels = { ...lateText.arena.labels, ...packText.labels, ...cartText.labels };
/** 빼 두기로 한 물건과 더 싣기로 한 물건. 켜 둔 동안 기억한다 */
const mine = new Map<string, boolean>();

const petFor = (data: GameData, pet: Pet, more = 0): TripPet => {
  const look = petLook(data, pet);
  return { ...look, size: 26 + look.rank * 3 + look.form * 3 + more };
};
const nameOf = (data: GameData, to: string) =>
  to === CART_MARKET ? t.market : data.regionById[to]!.name;

function tripPlan(
  state: GameState,
  data: GameData,
  route: CartRoute,
  cart: CartDef,
  items: readonly string[],
): RealCart {
  fillFieldProps(data);
  const goods = packCart(state, data, route, cart.layers, items);
  const team = cartTeam(state, data, cart.pull);
  const tries = state.stats['cart.tries'] ?? 0;
  // 첫 나들이에는 첫 숲에서 만난다
  const raid =
    tries === 0
      ? 0
      : deriveRng(state.meta.seed, 'cart', tries, 0, route.to).int(0, route.fields.length - 1);
  const voice = { none: 1, cower: 1, hold: 2, block: 2, sweep: 3, bow: 3 } as const;
  const lead = team.guards[0];
  const pet = lead ? petName(lead) : '';
  return {
    seed: `${state.meta.seed}/cart/${tries}/${route.to}`,
    trip: {
      title: nameOf(data, route.to),
      sub: team.puller ? t.sub.pet(withJosa(petName(team.puller), '이', '가')) : t.sub.me,
      goods: goods.map((b) => ({ worth: b.worth, mark: itemEmoji(data, b.itemId) })),
      least: Math.min(cartData.least, goods.length),
      start: Math.min(goods.length, state.stats['cart.layers'] ?? 0),
      packed: false,
      roads: route.fields.map((id, i) => {
        const field = data.fieldById[id]!;
        const course = COURSES[id]!;
        return {
          field,
          course: route.back ? turnBack(course) : course,
          raid: i === raid,
          title: field.name,
          sub: t.nth(i + 1, route.fields.length),
        };
      }),
      season: seasonOf(data, state.clock.day).id,
      power: team.power,
      voice: voice[team.power],
      wagon: team.puller && petFor(data, team.puller, 4),
      lone: team.lone && team.puller !== null,
      guards: team.guards.map((p) => petFor(data, p)),
      grabMs: cartData.grabMs,
      sacks: true,
      sack: sackOf,
      bell: false,
      hint: tries < 2,
      words: {
        'sal.pet.1': t.words.scared(withJosa(pet, '이다', '다')),
        'deop.hit.2': t.words.strong(withJosa(pet, '을', '를')),
        'kku.pet.3': t.words.seen(pet),
        'fly.3': t.words.flown,
        ...(tries === 0 && { 'deop.out.2': t.words.first }),
      },
      money: formatMoney,
    },
  };
}

export function CartWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [playing, setPlaying] = useState<{ plan: RealCart; items: string[] } | null>(null);
  const [ended, setEnded] = useState<Ended | null>(() => takePrefill('cart') ?? null);
  const routes = cartRoutes(state, data);
  const carts = ownedCarts(state);
  const puller = pullerOf(state, data);
  const usable = (c: CartDef) => !c.pull || puller !== null;
  const [to, setTo] = useState(routes[0]?.to);
  const [cartId, setCart] = useState(() => {
    const last = cartData.carts[state.stats['cart.last'] ?? -1];
    const best = carts.filter((c) => !c.pull).at(-1)!;
    return last && carts.includes(last) && usable(last) ? last.id : best.id;
  });
  const [, redraw] = useState(0);
  const cart = carts.find((c) => c.id === cartId)!;
  const route = routes.find((r) => r.to === to) ?? routes[0];
  const all = cartItems(state, data);
  const usual = cartPicked(state, data);
  const items = all.filter((id) => mine.get(id) ?? usual.includes(id));
  const chosen = items.join();
  const worths = useMemo(
    () =>
      routes.map((r) =>
        packCart(state, data, r, cart.layers, items).reduce((n, b) => n + b.worth, 0),
      ),
    [state, cartId, chosen],
  );
  const team = cartTeam(state, data, cart.pull);

  const finish = (r: CartResult) => {
    const { items: loaded } = playing!;
    setPlaying(null);
    // 싣다가 그만두었다
    if (r.loaded === 0) return;
    const events = game.dispatch({
      type: 'cart/finish',
      to: route!.to,
      cart: cart.id,
      items: loaded,
      layers: r.loaded,
      kept: r.kept,
      sacks: r.sacks,
      done: r.done,
    });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'cart/finished');
    if (e?.type !== 'cart/finished') return;
    if (!e.to) return setEnded(e);
    // 이 창은 떠난 고장의 것이라 닫힌다. 닿은 곳의 수레 터를 연다
    const there = data.maps.maps.find((m) => m.region === e.to)!;
    putPrefill('cart', e);
    open({ kind: 'at', placeId: there.places.find((p) => p.window.type === 'cart')!.id });
  };

  if (!route) return null;
  const block = cartBlock(state, data, route.to, cart.id);
  const who = team.guards.map(petName).join('·');
  const chips = (list: Ended['sold']) => (
    <div class="chips">
      {list.map(({ itemId, qty }) => (
        <Chip key={itemId}>
          {itemEmoji(data, itemId)} {data.itemById[itemId]!.name} {qty}
        </Chip>
      ))}
    </div>
  );

  return (
    <div class="stack" data-testid="cart">
      {routes.length > 1 && (
        <section class="stack stack--tight">
          <h3 class="section-title">🏕️ {t.where}</h3>
          <Tiles label={t.where}>
            {routes.map((r, i) => (
              <Tile
                key={r.to}
                emoji={r.to === CART_MARKET ? '🏮' : r.back ? '🏘️' : '⛰️'}
                name={nameOf(data, r.to)}
                sub={t.time(r.minutes)}
                selected={r.to === route.to}
                onPick={() => setTo(r.to)}
                testId={`cart-to-${i}`}
              />
            ))}
          </Tiles>
        </section>
      )}
      {carts.length > 1 && (
        <section class="stack stack--tight">
          <h3 class="section-title">🛒 {t.cart}</h3>
          <Tiles label={t.cart}>
            {carts.map((c) => (
              <Tile
                key={c.id}
                emoji={c.emoji}
                name={c.name}
                count={t.layers(c.layers)}
                sub={
                  !c.pull
                    ? t.byMe
                    : puller
                      ? t.byPet(withJosa(petName(puller), '이', '가'))
                      : t.noPuller
                }
                selected={c.id === cart.id}
                disabled={!usable(c)}
                onPick={() => setCart(c.id)}
                testId={`cart-${c.id}`}
              />
            ))}
          </Tiles>
          {!puller && carts.some((c) => c.pull) && <small class="muted">{t.pullerHelp}</small>}
        </section>
      )}
      <p class="notice" data-testid="cart-way">
        <strong>
          {nameOf(data, route.to)} · {t.time(route.minutes)}
        </strong>
        <br />
        {items.length > 0 && (
          <>
            💰 {t.worth(formatMoney(worths[routes.indexOf(route)]!))}
            <br />
          </>
        )}
        🌲 {t.way(route.fields.map((id) => data.fieldById[id]!.name).join(' → '))}
        <br />
        🏁 {route.to === CART_MARKET ? t.back : t.stay(nameOf(data, route.to))}
        <br />
        <span data-testid="cart-guards">
          🐾{' '}
          {team.power === 'none' ? t.guards.none : t.guards[team.power](withJosa(who, '이', '가'))}
          {team.lone && team.puller && team.power !== 'bow' && ` ${t.lone}`}
        </span>
      </p>
      <button
        type="button"
        class="button button--primary button--go"
        disabled={!!block || items.length === 0}
        onClick={() => setPlaying({ plan: tripPlan(state, data, route, cart, items), items })}
        data-testid="cart-go"
      >
        {all.length === 0
          ? t.empty
          : items.length === 0
            ? t.noneIn
            : block === 'not-enough-time'
              ? t.late
              : block
                ? t.busy
                : t.go}
      </button>
      {all.length > 0 && (
        <section class="stack stack--tight">
          <h3 class="section-title">📦 {t.load}</h3>
          <small class="muted">{t.loadHelp}</small>
          <Tiles label={t.load}>
            {all.map((id) => (
              <Tile
                key={id}
                emoji={itemEmoji(data, id)}
                name={data.itemById[id]!.name}
                sub={t.count(
                  state.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0),
                )}
                selected={items.includes(id)}
                onPick={() => {
                  mine.set(id, !items.includes(id));
                  redraw((n) => n + 1);
                }}
                testId={`cart-item-${id}`}
              />
            ))}
          </Tiles>
        </section>
      )}
      {playing && (
        <ScenePlayer
          key={playing.plan.seed}
          scene={(s) => s.cartMinigame}
          plan={playing.plan}
          labels={withOnce(labels, 'cart')}
          title={cartText.title}
          help={cartText.help}
          onFinish={finish}
        />
      )}
      {ended && (
        <Dialog label={cartText.title} testId="cart-result" onClose={() => setEnded(null)}>
          <h2 class="dialog__title center">{ended.done ? t.done : t.turned}</h2>
          {ended.money > 0 && (
            <p class="center">
              <strong>💰 {t.earned(formatMoney(ended.money))}</strong>
              {ended.sacks > 0 && (
                <>
                  <br />
                  <small class="muted">{t.sacks(formatMoney(ended.sacks))}</small>
                </>
              )}
              {ended.best && (
                <>
                  <br />
                  🎉 {t.best}
                </>
              )}
            </p>
          )}
          {ended.sold.length > 0 && (
            <div class="stack stack--tight">
              <small class="muted">{t.sold}</small>
              {chips(ended.sold)}
            </div>
          )}
          {ended.lost.length > 0 ? (
            <div class="stack stack--tight">
              <small class="muted">{t.lost}</small>
              {chips(ended.lost)}
            </div>
          ) : (
            <p class="center">{t.noLoss}</p>
          )}
          {!ended.done && <p class="center">{t.kept}</p>}
          {ended.to && <p class="center">🏁 {t.arrived(nameOf(data, ended.to))}</p>}
          <button
            type="button"
            class="button button--primary"
            onClick={() => setEnded(null)}
            data-testid="cart-ok"
          >
            {t.ok}
          </button>
        </Dialog>
      )}
    </div>
  );
}
