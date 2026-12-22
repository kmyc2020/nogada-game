import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { isSpoiled, qualityMultiplier, referencePrice } from '../../core/market';
import {
  currentSpot,
  isShopUnlocked,
  maxShopPrice,
  shopCustomerRate,
  shopStock,
  shopUpkeep,
} from '../../core/shop';
import { stockAt } from '../../core/region';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';

const t = text.shop;

/** 진열할 수 있는 물건(물건·품질) 열쇠 */
const keyOf = (itemId: string, quality: number) => `${itemId}|${quality}`;
const parseKey = (key: string) => {
  const [itemId = '', q = '0'] = key.split('|');
  return { itemId, quality: Number(q) };
};

/** 가게 카드(M3-06): 자리 빌리기, 진열 칸(물건·값), 점원, 판매 보고서 */
export function ShopCard({
  state,
  data,
  rejected,
  onNotice,
}: {
  state: GameState;
  data: GameData;
  rejected(events: GameEvent[]): boolean;
  onNotice(notice: { message: string } | null): void;
}) {
  const { game } = useGameContext();
  const [editing, setEditing] = useState<number | null>(null);
  const [itemKey, setItemKey] = useState('');
  const [price, setPrice] = useState(0);

  if (!isShopUnlocked(state, data)) {
    return (
      <section class="card stack" data-testid="shop-card">
        <h2 class="card__title">🏪 {t.title}</h2>
        <p class="muted">{t.locked}</p>
      </section>
    );
  }

  const spot = currentSpot(state, data);
  const itemLabel = (itemId: string, quality: number) => {
    const item = data.itemById[itemId];
    const q = quality > 0 ? ` (${data.market.quality[quality]?.name ?? ''})` : '';
    return `${item?.emoji ?? ''} ${item?.name ?? itemId}${q}`.trim();
  };
  const dispatch = (action: Parameters<typeof game.dispatch>[0], message?: string) => {
    const events = game.dispatch(action);
    if (rejected(events)) return false;
    if (message) onNotice({ message });
    return true;
  };

  if (!spot) {
    const spots = data.shop.spots.filter((s) => !s.deprecated);
    return (
      <section class="card stack" data-testid="shop-card">
        <h2 class="card__title">🏪 {t.title}</h2>
        <p class="muted">{t.help}</p>
        <h3 class="section-title">{t.spotsTitle}</h3>
        <ul class="plain-list stack">
          {spots.map((s) => {
            const here = s.region === state.player.regionId;
            const rate = Math.round(shopCustomerRate(state, data, s));
            return (
              <li key={s.id} class="stack stack--tight" data-testid={`shop-spot-${s.id}`}>
                <strong>{s.name}</strong>
                <span class="muted">{s.desc}</span>
                <span>{t.spotInfo(formatMoney(s.rent), s.slots, rate)}</span>
                <div class="button-row">
                  <button
                    type="button"
                    class="button button--primary"
                    disabled={!here}
                    onClick={() => dispatch({ type: 'shop/rent', spotId: s.id }, t.rented(s.name))}
                    data-testid={`shop-rent-${s.id}`}
                  >
                    {t.rent}
                  </button>
                  {!here && <span class="muted">{t.otherRegion}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  const upkeep = shopUpkeep(state, data);
  const tendStall = data.jobs.haggle.stalls.find((s) => s.shop === spot.id) ?? null;
  const marketOf = (itemId: string, quality: number) =>
    referencePrice(state, data, spot.region, itemId) * qualityMultiplier(data, quality);

  // 진열할 수 있는 물건: 창고에 있는 상하지 않은 물건·품질
  const options: { key: string; itemId: string; quality: number }[] = [];
  for (const lot of stockAt(state, spot.region)) {
    if (isSpoiled(data, lot.itemId, lot.age)) continue;
    const key = keyOf(lot.itemId, lot.quality);
    if (!options.some((o) => o.key === key))
      options.push({ key, itemId: lot.itemId, quality: lot.quality });
  }

  const startEdit = (index: number) => {
    const current = state.shop.slots[index];
    const first = current ? keyOf(current.itemId, current.quality) : (options[0]?.key ?? '');
    const { itemId, quality } = parseKey(first);
    setEditing(index);
    setItemKey(first);
    setPrice(current?.price ?? Math.max(1, Math.round(marketOf(itemId, quality))));
  };
  const chooseItem = (key: string) => {
    const { itemId, quality } = parseKey(key);
    setItemKey(key);
    setPrice(Math.max(1, Math.round(marketOf(itemId, quality))));
  };
  const put = (index: number) => {
    const { itemId, quality } = parseKey(itemKey);
    const ok = dispatch(
      { type: 'shop/set-slot', slot: index, itemId, quality, price: Math.floor(price) },
      t.slotSet(index + 1),
    );
    if (ok) setEditing(null);
  };

  const report = state.lastReport?.shop?.spotId === spot.id ? state.lastReport.shop : null;

  return (
    <section class="card stack" data-testid="shop-card">
      <h2 class="card__title">🏪 {spot.name}</h2>
      <p class="muted">{t.help}</p>
      <dl class="kv">
        <dt>{t.rentLabel}</dt>
        <dd>{formatMoney(spot.rent)}</dd>
        <dt>{t.clerkLabel}</dt>
        <dd data-testid="shop-clerk">
          {state.shop.clerk ? t.clerkYes(formatMoney(data.shop.clerk.wage)) : t.clerkNo}
        </dd>
        <dt>{t.customersLabel}</dt>
        <dd>{t.customers(Math.round(shopCustomerRate(state, data, spot)))}</dd>
        <dt>{t.upkeepLabel}</dt>
        <dd data-testid="shop-upkeep">{formatMoney(upkeep.rent + upkeep.wage)}</dd>
      </dl>
      <p class="muted">{t.upkeepNote}</p>
      {tendStall && (
        <p class="muted" data-testid="shop-tend-note">
          {t.tendNote(tendStall.name)}
        </p>
      )}
      <div class="button-row">
        {state.shop.clerk ? (
          <button
            type="button"
            class="button"
            onClick={() => dispatch({ type: 'shop/fire' }, t.fired)}
            data-testid="shop-fire"
          >
            {t.fire}
          </button>
        ) : (
          <button
            type="button"
            class="button button--primary"
            onClick={() => dispatch({ type: 'shop/hire' }, t.hired)}
            data-testid="shop-hire"
          >
            {t.hire(formatMoney(data.shop.clerk.wage))}
          </button>
        )}
        <button
          type="button"
          class="button"
          onClick={() => {
            if (window.confirm(t.closeConfirm)) dispatch({ type: 'shop/close' }, t.closed);
          }}
          data-testid="shop-close"
        >
          {t.close}
        </button>
      </div>

      <h3 class="section-title">{t.slotsTitle}</h3>
      <ul class="plain-list stack">
        {state.shop.slots.map((slot, i) => (
          <li key={i} class="stack stack--tight" data-testid={`shop-slot-${i}`}>
            <strong>{t.slot(i + 1)}</strong>
            {slot ? (
              <>
                <span>{itemLabel(slot.itemId, slot.quality)}</span>
                <span class="muted" data-testid={`shop-slot-info-${i}`}>
                  {t.slotInfo(
                    formatMoney(slot.price),
                    shopStock(state, data, slot.itemId, slot.quality),
                    formatMoney(Math.round(marketOf(slot.itemId, slot.quality))),
                  )}
                </span>
              </>
            ) : (
              <span class="muted">{t.emptySlot}</span>
            )}
            {editing === i ? (
              options.length === 0 && !slot ? (
                <p class="muted">{t.noStock}</p>
              ) : (
                <div class="stack stack--tight">
                  <label class="field">
                    <span class="field__label">{t.item}</span>
                    <select
                      class="select"
                      value={itemKey}
                      onChange={(e) => chooseItem(e.currentTarget.value)}
                      data-testid="shop-item"
                    >
                      {slot && !options.some((o) => o.key === keyOf(slot.itemId, slot.quality)) && (
                        <option value={keyOf(slot.itemId, slot.quality)}>
                          {itemLabel(slot.itemId, slot.quality)}
                        </option>
                      )}
                      {options.map((o) => (
                        <option key={o.key} value={o.key}>
                          {itemLabel(o.itemId, o.quality)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label class="field" for={`shop-price-${i}`}>
                    <span class="field__label">
                      {t.price} ·{' '}
                      {t.priceMax(
                        formatMoney(
                          maxShopPrice(data, parseKey(itemKey).itemId, parseKey(itemKey).quality),
                        ),
                      )}
                    </span>
                  </label>
                  <div class="stepper">
                    <input
                      id={`shop-price-${i}`}
                      class="stepper__input stepper__input--wide"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={price}
                      onInput={(e) => setPrice(Number(e.currentTarget.value) || 0)}
                      data-testid="shop-price"
                    />
                    <button
                      type="button"
                      class="button"
                      onClick={() => chooseItem(itemKey)}
                      data-testid="shop-price-market"
                    >
                      {t.marketPrice}
                    </button>
                  </div>
                  <div class="button-row">
                    <button
                      type="button"
                      class="button button--primary"
                      disabled={!itemKey || price < 1}
                      onClick={() => put(i)}
                      data-testid="shop-put"
                    >
                      {t.put}
                    </button>
                    <button type="button" class="button" onClick={() => setEditing(null)}>
                      {t.cancel}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div class="button-row">
                <button
                  type="button"
                  class="button"
                  onClick={() => startEdit(i)}
                  data-testid={`shop-edit-${i}`}
                >
                  {t.edit}
                </button>
                {slot && (
                  <button
                    type="button"
                    class="button"
                    onClick={() => dispatch({ type: 'shop/clear-slot', slot: i })}
                    data-testid={`shop-clear-${i}`}
                  >
                    {t.clear}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      <h3 class="section-title">{t.reportTitle}</h3>
      <div class="stack stack--tight" data-testid="shop-report">
        {!report ? (
          <p class="muted">{t.reportNone}</p>
        ) : !report.open ? (
          <p class="muted">{t.reportClosed}</p>
        ) : (
          <>
            <p data-testid="shop-report-customers">
              {t.reportCustomers(report.customers, report.browsed)}
            </p>
            <ul class="plain-list stack stack--tight">
              {report.slots.map((r, i) => (
                <li key={i} class="stack stack--tight" data-testid="shop-report-row">
                  <span>
                    {itemLabel(r.itemId, r.quality)} · {formatMoney(r.price)}
                  </span>
                  <span>{t.reportRow(r.visitors, r.sold, formatMoney(r.revenue))}</span>
                  <span class="muted">{t.reportMissed(r.missedPrice, r.missedStock)}</span>
                </li>
              ))}
            </ul>
            <p data-testid="shop-report-total">
              {t.reportTotal(formatMoney(report.revenue), formatMoney(report.rent + report.wage))}
            </p>
            {report.reputation !== 0 && <p class="muted">{t.reportRep(report.reputation)}</p>}
          </>
        )}
      </div>
    </section>
  );
}
