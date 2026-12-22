import { useState } from 'preact/hooks';
import { isUnlocked } from '../../core/progression';
import { displayPrice } from '../../core/market';
import {
  estimateSale,
  isItemKnown,
  knownPrice,
  newsletterDay,
  newsletterItems,
  planTrip,
  stockAt,
  tripBlock,
  type CargoLot,
} from '../../core/region';
import { storageCapacity, storageUsed } from '../../core/storage';
import type { GameState, Lot } from '../../core/state';
import type { GameData } from '../../data';
import { useGame, useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { hrefOf } from '../router';
import { text } from '../text.ko';
import { ScreenFrame } from './Screens';

const t = text.trade;
const lotKey = (l: { itemId: string; age: number; quality: number }) =>
  `${l.itemId}|${l.age}|${l.quality}`;

function lotLabel(data: GameData, lot: Lot): string {
  const item = data.itemById[lot.itemId];
  const q = lot.quality > 0 ? ` (${data.market.quality[lot.quality]?.name ?? ''})` : '';
  return `${item?.emoji ?? ''} ${item?.name ?? lot.itemId}${q}`.trim();
}

/** 갈 수 있는 지역이 하나라도 열렸는지(보따리 장사 입구를 보일지) */
export function isTradeOpen(state: GameState, data: GameData): boolean {
  return data.regions.some(
    (r) => r.id !== data.game.start.regionId && !r.deprecated && isUnlocked(state, data, r.unlock),
  );
}

/** 마을·장터에서 여는 길 떠나기 입구 */
export function TradeLink({ state, data }: { state: GameState; data: GameData }) {
  if (!isTradeOpen(state, data)) return null;
  return (
    <section class="card stack" data-testid="trade-link-card">
      <h2 class="card__title">🧭 {text.screens.trade.title}</h2>
      <p class="muted">
        {t.here(data.regionById[state.player.regionId]?.name ?? state.player.regionId)}
      </p>
      <div class="button-row">
        <a class="button" href={hrefOf('trade')} data-testid="trade-link">
          {t.open}
        </a>
      </div>
    </section>
  );
}

/** 보따리 장사(M4-01): 갈 곳과 실을 짐을 골라 떠난다. 메뉴에는 없고 마을·장터에서 연다 */
export function TradeScreen() {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  const [notice, setNotice] = useState<string | null>(null);
  const open = isTradeOpen(state, data);
  return (
    <ScreenFrame route="trade">
      {notice && (
        <p class="notice" role="status" data-testid="trade-notice">
          {notice}
        </p>
      )}
      {open ? (
        // 지역이 바뀌면 고른 짐을 처음부터 다시 고른다
        <TripPlanner key={state.player.regionId} state={state} data={data} onNotice={setNotice} />
      ) : (
        <p class="card muted" data-testid="trade-locked">
          {t.locked}
        </p>
      )}
      {open && <PriceCompare state={state} data={data} />}
      {open && <DepotList state={state} data={data} />}
      <div class="button-row">
        <a class="button" href={hrefOf('town')}>
          {t.toTown}
        </a>
        <a class="button" href={hrefOf('market')}>
          {t.toMarket}
        </a>
      </div>
    </ScreenFrame>
  );
}

function TripPlanner({
  state,
  data,
  onNotice,
}: {
  state: GameState;
  data: GameData;
  onNotice(message: string | null): void;
}) {
  const { game } = useGameContext();
  const here = data.regionById[state.player.regionId];
  const routes = (here?.travel ?? []).filter((r) => {
    const region = data.regionById[r.to];
    return region && !region.deprecated && isUnlocked(state, data, region.unlock);
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const [load, setLoad] = useState<Record<string, number>>({});
  const to = routes.find((r) => r.to === chosen)?.to ?? routes[0]?.to;
  const lots = state.inventory.filter((l) => data.itemById[l.itemId]);
  const cargo: CargoLot[] = lots.flatMap((l) => {
    const qty = Math.min(l.qty, load[lotKey(l)] ?? 0);
    return qty > 0 ? [{ itemId: l.itemId, age: l.age, quality: l.quality, qty }] : [];
  });
  if (!to) return <p class="card muted">{t.noRoute}</p>;
  const plan = planTrip(state, data, to, cargo)!;
  const block = tripBlock(state, data, to, cargo);
  const nameOf = (id: string) => data.regionById[id]?.name ?? id;
  const sale = estimateSale(state, data, to, cargo);

  const setQty = (lot: Lot, qty: number) =>
    setLoad({
      ...load,
      [lotKey(lot)]: Math.max(0, Math.min(lot.qty, Math.floor(qty) || 0)),
    });
  /** 남은 자리에 실을 수 있는 만큼 */
  const fill = (lot: Lot) => {
    const volume = data.itemById[lot.itemId]?.volume ?? 1;
    const already = Math.min(lot.qty, load[lotKey(lot)] ?? 0);
    setQty(lot, already + Math.floor(Math.max(0, plan.capacity - plan.volume) / volume));
  };
  const go = () => {
    const events = game.dispatch({ type: 'travel/go', to, cargo });
    const rejected = events.find((e) => e.type === 'action/rejected');
    if (rejected) return onNotice(text.reject[rejected.reason]);
    const done = events.find((e) => e.type === 'travel/arrived');
    if (done?.type === 'travel/arrived') {
      onNotice(t.arrived(nameOf(done.to), done.hours, formatMoney(done.fare), done.units));
    }
  };

  return (
    <section class="card stack" data-testid="trip">
      <h2 class="card__title">
        {here?.emoji} {t.here(here?.name ?? '')}
      </h2>
      <fieldset class="choice">
        <legend class="field__label">{t.where}</legend>
        {routes.map((r) => {
          const region = data.regionById[r.to]!;
          const p = planTrip(state, data, r.to)!;
          return (
            <label key={r.to} class="choice__item">
              <input
                type="radio"
                name="trip-to"
                checked={r.to === to}
                onChange={() => setChosen(r.to)}
                data-testid={`trip-to-${r.to}`}
              />
              <span class="choice__text">
                <span>
                  {region.emoji} {region.name} · {t.hours(p.hours)}
                </span>
                <span class="choice__detail">{region.description}</span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <h3 class="section-title">{t.cargoTitle}</h3>
      <p class="muted">{t.cargoHelp}</p>
      {lots.length === 0 ? (
        <p class="muted">{t.noGoods}</p>
      ) : (
        <ul class="plain-list stack" data-testid="cargo-list">
          {lots.map((lot) => {
            const key = lotKey(lot);
            const qty = Math.min(lot.qty, load[key] ?? 0);
            return (
              <li key={key} class="stack stack--tight quest" data-testid={`cargo-${lot.itemId}`}>
                <div class="row row--wrap">
                  <span>{lotLabel(data, lot)}</span>
                  <span class="muted">
                    {t.have(lot.qty)}
                    {data.itemById[lot.itemId]?.perish ? ` · ${text.panel.age(lot.age)}` : ''}
                  </span>
                </div>
                <span class="muted" data-testid="cargo-known">
                  {knownLabel(state, data, to, lot.itemId)}
                </span>
                <div class="stepper">
                  <button
                    type="button"
                    class="button"
                    aria-label={text.market.less}
                    disabled={qty <= 0}
                    onClick={() => setQty(lot, qty - 1)}
                  >
                    −
                  </button>
                  <input
                    class="stepper__input"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={lot.qty}
                    value={qty}
                    aria-label={t.qtyOf(lotLabel(data, lot))}
                    onInput={(e) => setQty(lot, Number(e.currentTarget.value))}
                    data-testid="cargo-qty"
                  />
                  <button
                    type="button"
                    class="button"
                    aria-label={text.market.more}
                    disabled={qty >= lot.qty}
                    onClick={() => setQty(lot, qty + 1)}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    class="button"
                    onClick={() => fill(lot)}
                    data-testid="cargo-fill"
                  >
                    {t.fill}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <dl class="kv">
        <dt>{t.load}</dt>
        <dd class={plan.volume > plan.capacity ? 'down' : ''} data-testid="trip-load">
          {t.loadValue(plan.volume, plan.capacity)}
        </dd>
        <dt>{t.time}</dt>
        <dd data-testid="trip-hours">{t.hours(plan.hours)}</dd>
        <dt>{t.fare}</dt>
        <dd data-testid="trip-fare">{formatMoney(plan.fare)}</dd>
        {cargo.length > 0 && (
          <>
            <dt>{t.estimate}</dt>
            <dd data-testid="trip-estimate">
              {t.estimateValue(formatMoney(sale.revenue), sale.unknown)}
            </dd>
          </>
        )}
        <dt>{t.depotAt(nameOf(to))}</dt>
        <dd>{t.loadValue(storageUsed(state, data, to), storageCapacity(state, data, to))}</dd>
      </dl>
      {block && (
        <p class="notice notice--warn" data-testid="trip-block">
          {text.reject[block]}
        </p>
      )}
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          disabled={block !== null}
          onClick={go}
          data-testid="trip-go"
        >
          {t.go(nameOf(to), plan.hours)}
        </button>
      </div>
      <p class="muted">{t.note}</p>
    </section>
  );
}

/** '솔재에서 본 값 42냥 (3일 전)' */
function knownLabel(state: GameState, data: GameData, regionId: string, itemId: string): string {
  const name = data.regionById[regionId]?.name ?? regionId;
  const known = knownPrice(state, data, regionId, itemId);
  if (!known) return t.knownNone(name);
  return t.known(name, formatMoney(known.price), state.clock.day - known.day);
}

/** 두 곳 시세 견주기(M4-03): 여기 오늘 값과 그곳에서 마지막으로 본 값(또는 소식지) */
function PriceCompare({ state, data }: { state: GameState; data: GameData }) {
  const here = data.regionById[state.player.regionId]!;
  const issued = newsletterDay(data, state.clock.day);
  const next =
    data.market.newsletter.interval - (state.clock.day % data.market.newsletter.interval);
  return (
    <>
      {here.travel
        .map((r) => data.regionById[r.to]!)
        .filter((r) => !r.deprecated && isUnlocked(state, data, r.unlock))
        .map((there) => {
          const news = new Set(newsletterItems(state, data, there.id));
          const rows = data.items
            .filter((i) => !i.deprecated && isItemKnown(state, data, i.id))
            .flatMap((item) => {
              const known = knownPrice(state, data, there.id, item.id);
              if (!known) return [];
              const now = displayPrice(state, data, here.id, item.id);
              return [{ item, now, known, diff: now > 0 ? known.price / now - 1 : 0 }];
            })
            .sort((a, b) => b.diff - a.diff);
          return (
            <section key={there.id} class="card stack" data-testid={`compare-${there.id}`}>
              <h2 class="card__title">
                {there.emoji} {t.compareTitle(there.name)}
              </h2>
              <p class="muted">{t.compareHelp(there.name)}</p>
              <p class="muted" data-testid="newsletter">
                📰 {issued === null ? t.newsNone(next) : t.news(issued, news.size, next)}
              </p>
              {rows.length === 0 ? (
                <p class="muted">{t.compareNone(there.name)}</p>
              ) : (
                <table class="prices">
                  <thead>
                    <tr>
                      <th scope="col">{text.market.colItem}</th>
                      <th scope="col">{t.colHere}</th>
                      <th scope="col">{t.colThere}</th>
                      <th scope="col">{t.colDiff}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ item, now, known, diff }) => (
                      <tr key={item.id} data-testid={`compare-row-${item.id}`}>
                        <th scope="row">
                          {item.emoji} {item.name}
                          <span class="prices__flooded">
                            {t.seen(state.clock.day - known.day)}
                            {known.source === 'news' ? ' 📰' : ''}
                          </span>
                        </th>
                        <td>{formatKoreanNumber(now)}</td>
                        <td>{formatKoreanNumber(known.price)}</td>
                        <td class={diff > 0 ? 'up' : diff < 0 ? 'down' : ''}>
                          {diff > 0 ? '+' : diff < 0 ? '−' : ''}
                          {Math.abs(Math.round(diff * 100))}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          );
        })}
    </>
  );
}

/** 다른 지역 창고에 둔 물건 */
function DepotList({ state, data }: { state: GameState; data: GameData }) {
  const others = data.regions.filter(
    (r) => r.id !== state.player.regionId && stockAt(state, r.id).length > 0,
  );
  if (others.length === 0) return null;
  return (
    <section class="card stack" data-testid="depots">
      <h2 class="card__title">{t.depotsTitle}</h2>
      <p class="muted">{t.depotsHelp}</p>
      {others.map((r) => (
        <div key={r.id} class="stack stack--tight" data-testid={`depot-${r.id}`}>
          <h3 class="section-title">
            {r.emoji} {r.name}
          </h3>
          <ul class="plain-list">
            {stockAt(state, r.id).map((lot) => (
              <li key={lotKey(lot)} class="row">
                <span>{lotLabel(data, lot)}</span>
                <span class="muted">{text.panel.qty(lot.qty)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
