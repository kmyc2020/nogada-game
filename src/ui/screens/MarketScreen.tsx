import { seasonPriceMultiplier } from '../../core/calendar';
import { useState } from 'preact/hooks';
import { daysUntilMarketDay, isMarketDay } from '../../core/calendar';
import {
  freshnessMultiplier,
  isBuyable,
  isSpoiled,
  marketCell,
  marketDepth,
  quoteBuy,
  quoteSale,
} from '../../core/market';
import { isUnlocked } from '../../core/progression';
import { storageCapacity, storageFree, storageUsed } from '../../core/storage';
import { isItemKnown } from '../../core/region';
import type { GameState, Lot } from '../../core/state';
import type { GameData } from '../../data';
import { useGame, useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { NewsList, SeasonLine } from '../components/WorldNews';
import { ScreenFrame } from './Screens';
import { TradeLink } from './TradeScreen';

const t = text.market;

const lotKey = (lot: Lot) => `${lot.itemId}|${lot.age}|${lot.quality}`;
const percent = (x: number) => Math.round(x * 100);

/** 장터: 오늘 시세·7일 추이, 신선도별 재고, 수량을 골라 팔기(예상 수입 미리보기) */
export function MarketScreen() {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  const regionId = state.player.regionId;
  const day = state.clock.day;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lots = state.inventory.filter((lot) => data.itemById[lot.itemId]);

  return (
    <ScreenFrame route="market">
      <section class="card stack">
        <h2 class="card__title">{t.where(data.regionById[regionId]?.name ?? regionId)}</h2>
        <p class={isMarketDay(data, day) ? 'accent' : 'muted'} data-testid="market-day">
          {isMarketDay(data, day) ? t.marketDayToday : t.marketDayIn(daysUntilMarketDay(data, day))}
        </p>
        <p class="muted">{t.fee(percent(data.market.fee))}</p>
        <p
          class={storageFree(state, data) <= 0 ? 'notice notice--warn' : 'muted'}
          data-testid="market-storage"
        >
          {t.storage(storageUsed(state, data), storageCapacity(state, data))}
          {storageFree(state, data) <= 0 && (
            <>
              <br />
              {t.storageFull}
            </>
          )}
        </p>
      </section>

      <section class="card stack" data-testid="market-news">
        <h2 class="card__title">{text.world.newsTitle}</h2>
        <p class="muted">{text.world.newsHelp}</p>
        <SeasonLine data={data} day={day} />
        <NewsList data={data} seed={state.meta.seed} day={day} />
      </section>

      {notice && (
        <p class="notice" role="status" data-testid="market-notice">
          {notice}
        </p>
      )}

      <section class="stack" data-testid="sell-list">
        <h2 class="section-title">{t.sellTitle}</h2>
        {lots.length === 0 ? (
          <p class="card muted">{t.nothingToSell}</p>
        ) : (
          lots.map((lot) => (
            <LotCard
              key={lotKey(lot)}
              lot={lot}
              state={state}
              data={data}
              open={openKey === lotKey(lot)}
              onToggle={() => {
                setNotice(null);
                setOpenKey(openKey === lotKey(lot) ? null : lotKey(lot));
              }}
              onSold={(message) => {
                setNotice(message);
                setOpenKey(null);
              }}
            />
          ))
        )}
      </section>

      <BuySection
        state={state}
        data={data}
        openItem={openKey?.startsWith('buy:') ? openKey.slice(4) : null}
        onToggle={(itemId) => {
          setNotice(null);
          setOpenKey(openKey === `buy:${itemId}` ? null : `buy:${itemId}`);
        }}
        onBought={(message) => {
          setNotice(message);
          setOpenKey(null);
        }}
      />

      <TradeLink state={state} data={data} />

      <PriceBoard state={state} data={data} />
    </ScreenFrame>
  );
}

function itemLabel(data: GameData, itemId: string) {
  const item = data.itemById[itemId];
  return `${item?.emoji ?? ''} ${item?.name ?? itemId}`.trim();
}

function LotCard(props: {
  lot: Lot;
  state: GameState;
  data: GameData;
  open: boolean;
  onToggle(): void;
  onSold(message: string): void;
}) {
  const { lot, state, data } = props;
  const item = data.itemById[lot.itemId];
  const spoiled = isSpoiled(data, lot.itemId, lot.age);
  const first = quoteSale(state, data, lot.itemId, lot.age, 1, undefined, lot.quality);
  return (
    <article
      class="card stack"
      data-testid={`lot-${lot.itemId}-${lot.age}${lot.quality > 0 ? `-q${lot.quality}` : ''}`}
    >
      <div class="row row--wrap">
        <strong>
          {itemLabel(data, lot.itemId)}
          {lot.quality > 0 && (
            <span class="badge badge--accent" data-testid="lot-quality">
              {data.market.quality[lot.quality]?.name}
            </span>
          )}
        </strong>
        <span class="muted">{t.owned(lot.qty)}</span>
      </div>
      <div class="row row--wrap">
        <span class="muted">
          {item?.perish
            ? `${t.age(lot.age)} · ${t.freshness(percent(freshnessMultiplier(data, lot.itemId, lot.age)))}`
            : ''}
        </span>
        <span>{t.unitNow(formatMoney(Math.round(first.firstUnit)))}</span>
      </div>
      {!props.open ? (
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            disabled={spoiled}
            onClick={props.onToggle}
            data-testid="sell-open"
          >
            {t.sell}
          </button>
        </div>
      ) : (
        <SellPanel {...props} />
      )}
    </article>
  );
}

function SellPanel({
  lot,
  state,
  data,
  onToggle,
  onSold,
}: {
  lot: Lot;
  state: GameState;
  data: GameData;
  onToggle(): void;
  onSold(message: string): void;
}) {
  const { game } = useGameContext();
  const [qty, setQty] = useState(lot.qty);
  const n = Math.min(lot.qty, Math.max(1, Math.floor(qty) || 1));
  const quote = quoteSale(state, data, lot.itemId, lot.age, n, undefined, lot.quality);
  const inputId = `qty-${lotKey(lot)}`;

  const sell = () => {
    const events = game.dispatch({
      type: 'market/sell',
      itemId: lot.itemId,
      age: lot.age,
      quality: lot.quality,
      qty: n,
    });
    const rejected = events.find((e) => e.type === 'action/rejected');
    if (rejected) {
      onSold(text.reject[rejected.reason]);
      return;
    }
    const sold = events.find((e) => e.type === 'market/sold');
    if (sold?.type === 'market/sold') {
      onSold(t.sold(itemLabel(data, lot.itemId), sold.qty, formatMoney(sold.revenue)));
    }
  };

  return (
    <div class="stack sell" data-testid="sell-panel">
      <label class="field" for={inputId}>
        <span class="field__label">{t.qtyLabel}</span>
      </label>
      <div class="stepper">
        <button
          type="button"
          class="button"
          aria-label={t.less}
          disabled={n <= 1}
          onClick={() => setQty(n - 1)}
        >
          −
        </button>
        <input
          id={inputId}
          class="stepper__input"
          type="number"
          inputMode="numeric"
          min={1}
          max={lot.qty}
          value={n}
          data-testid="sell-qty"
          onInput={(e) => setQty(Number(e.currentTarget.value))}
        />
        <button
          type="button"
          class="button"
          aria-label={t.more}
          disabled={n >= lot.qty}
          onClick={() => setQty(n + 1)}
        >
          +
        </button>
        <button type="button" class="button" onClick={() => setQty(lot.qty)}>
          {t.all}
        </button>
      </div>
      <div class="sell__preview" aria-live="polite">
        <div class="row">
          <span>{t.preview}</span>
          <strong data-testid="sell-preview">{formatMoney(quote.net)}</strong>
        </div>
        <p class="muted">
          {t.previewDetail(
            formatMoney(Math.round(quote.averageUnit)),
            formatMoney(Math.round(quote.lastUnit)),
            formatMoney(quote.fee),
          )}
        </p>
        {quote.saturation < 0.9 && (
          <p class="notice notice--warn" data-testid="sell-saturation">
            {t.saturation(percent(quote.saturation))}
          </p>
        )}
      </div>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          onClick={sell}
          data-testid="sell-confirm"
        >
          {t.confirm(n, formatMoney(quote.net))}
        </button>
        <button type="button" class="button" onClick={onToggle}>
          {t.close}
        </button>
      </div>
    </div>
  );
}

function BuySection(props: {
  state: GameState;
  data: GameData;
  openItem: string | null;
  onToggle(itemId: string): void;
  onBought(message: string): void;
}) {
  const { state, data } = props;
  const { buy } = data.market;
  if (!isUnlocked(state, data, buy.unlock)) {
    const grade = 'grade' in buy.unlock ? data.gradeById[buy.unlock.grade]?.name : undefined;
    return grade ? (
      <p class="card muted" data-testid="buy-locked">
        {t.buyLocked(grade)}
      </p>
    ) : null;
  }
  const specialties = data.regionById[state.player.regionId]?.specialties ?? [];
  const isLocal = (category: string) => specialties.includes(category);
  // 이 지역 특산물을 맨 위에
  const items = data.items
    .filter((item) => isBuyable(state, data, item.id))
    .sort((a, b) => Number(isLocal(b.category)) - Number(isLocal(a.category)));
  return (
    <section class="card stack" data-testid="buy-section">
      <h2 class="card__title">{t.buyTitle}</h2>
      <p class="muted">{t.buyHelp(percent(buy.spread))}</p>
      <ul class="buy-list">
        {items.map((item) => {
          const first = quoteBuy(state, data, item.id, 1);
          const open = props.openItem === item.id;
          return (
            <li key={item.id} class="buy-list__item stack" data-testid={`buy-${item.id}`}>
              <div class="row">
                <strong>
                  {itemLabel(data, item.id)}
                  {isLocal(item.category) && <span class="badge badge--accent">{t.specialty}</span>}
                </strong>
                <span class="buy-list__end">
                  <span class="muted">{t.buyUnit(formatMoney(Math.round(first.firstUnit)))}</span>
                  {!open && (
                    <button
                      type="button"
                      class="button"
                      onClick={() => props.onToggle(item.id)}
                      data-testid="buy-open"
                    >
                      {t.buyOpen}
                    </button>
                  )}
                </span>
              </div>
              {open && (
                <BuyPanel
                  itemId={item.id}
                  state={state}
                  data={data}
                  onToggle={() => props.onToggle(item.id)}
                  onBought={props.onBought}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function BuyPanel({
  itemId,
  state,
  data,
  onToggle,
  onBought,
}: {
  itemId: string;
  state: GameState;
  data: GameData;
  onToggle(): void;
  onBought(message: string): void;
}) {
  const { game } = useGameContext();
  const volume = data.itemById[itemId]?.volume ?? 1;
  const room = Math.max(0, Math.floor(storageFree(state, data) / volume));
  // 돈으로 살 수 있는 최대 수량(창고 칸 안에서)
  let affordable = 0;
  while (
    affordable < room &&
    quoteBuy(state, data, itemId, affordable + 1).cost <= state.player.money
  ) {
    affordable++;
  }
  const max = Math.max(1, affordable);
  const [qty, setQty] = useState(1);
  const n = Math.min(max, Math.max(1, Math.floor(qty) || 1));
  const quote = quoteBuy(state, data, itemId, n);
  const inputId = `buy-qty-${itemId}`;

  const confirm = () => {
    const events = game.dispatch({ type: 'market/buy', itemId, qty: n });
    const rejected = events.find((e) => e.type === 'action/rejected');
    if (rejected) {
      onBought(text.reject[rejected.reason]);
      return;
    }
    const bought = events.find((e) => e.type === 'market/bought');
    if (bought?.type === 'market/bought') {
      onBought(t.bought(itemLabel(data, itemId), bought.qty, formatMoney(bought.cost)));
    }
  };

  return (
    <div class="stack sell" data-testid="buy-panel">
      <label class="field" for={inputId}>
        <span class="field__label">{t.buyQtyLabel}</span>
      </label>
      <div class="stepper">
        <button
          type="button"
          class="button"
          aria-label={t.less}
          disabled={n <= 1}
          onClick={() => setQty(n - 1)}
        >
          −
        </button>
        <input
          id={inputId}
          class="stepper__input"
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          value={n}
          data-testid="buy-qty"
          onInput={(e) => setQty(Number(e.currentTarget.value))}
        />
        <button
          type="button"
          class="button"
          aria-label={t.more}
          disabled={n >= max}
          onClick={() => setQty(n + 1)}
        >
          +
        </button>
      </div>
      <div class="sell__preview" aria-live="polite">
        <div class="row">
          <span>{t.buyPreview}</span>
          <strong data-testid="buy-preview">{formatMoney(quote.cost)}</strong>
        </div>
        <p class="muted">
          {t.buyPreviewDetail(
            formatMoney(Math.round(quote.averageUnit)),
            formatMoney(Math.round(quote.lastUnit)),
          )}
        </p>
        {room <= 0 && <p class="notice notice--warn">{t.storageFull}</p>}
      </div>
      <div class="button-row">
        <button
          type="button"
          class="button button--primary"
          onClick={confirm}
          disabled={affordable < 1}
          data-testid="buy-confirm"
        >
          {t.buyConfirm(n, formatMoney(quote.cost))}
        </button>
        <button type="button" class="button" onClick={onToggle}>
          {t.close}
        </button>
      </div>
    </div>
  );
}

function PriceBoard({ state, data }: { state: GameState; data: GameData }) {
  const regionId = state.player.regionId;
  const day = state.clock.day;
  const rows = data.items
    .filter(
      (item) =>
        !item.deprecated &&
        isItemKnown(state, data, item.id) &&
        marketCell(state, regionId, item.id),
    )
    .map((item) => {
      const cell = marketCell(state, regionId, item.id)!;
      const history = cell.history;
      const today = history[history.length - 1] ?? 0;
      const yesterday = history.length > 1 ? history[history.length - 2]! : null;
      const flooded = 1 - Math.exp(-cell.pressure / marketDepth(data, item.id, day));
      const seasonal = Math.round((seasonPriceMultiplier(data, day, item.id) - 1) * 100);
      return { item, history, today, yesterday, flooded, seasonal };
    });
  return (
    <section class="card stack" data-testid="price-board">
      <h2 class="card__title">{t.pricesTitle}</h2>
      <p class="muted">{t.pricesHelp}</p>
      <table class="prices">
        <thead>
          <tr>
            <th scope="col">{t.colItem}</th>
            <th scope="col">{t.colPrice}</th>
            <th scope="col">{t.colChange}</th>
            <th scope="col">{t.colTrend}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ item, history, today, yesterday, flooded, seasonal }) => {
            const change = yesterday ? (today - yesterday) / yesterday : null;
            return (
              <tr key={item.id} data-testid={`price-${item.id}`}>
                <th scope="row">
                  {item.emoji} {item.name}
                  {flooded >= 0.05 && (
                    <span class="prices__flooded">{t.flooded(percent(flooded))}</span>
                  )}
                  {seasonal !== 0 && (
                    <span class="prices__flooded" data-testid="price-seasonal">
                      {t.seasonal(seasonal)}
                    </span>
                  )}
                  {flooded <= -0.05 && (
                    <span class="prices__flooded">{t.boughtUp(percent(-flooded))}</span>
                  )}
                </th>
                <td>{formatMoney(today)}</td>
                <td class={change === null || change === 0 ? 'muted' : change > 0 ? 'up' : 'down'}>
                  {change === null || change === 0
                    ? t.noChange
                    : `${change > 0 ? '▲' : '▼'} ${Math.abs(percent(change))}%`}
                </td>
                <td>
                  <Sparkline values={history} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** 작은 추이 선(마우스 올리기 없이 읽히도록 값은 화면 낭독용 문구로도 준다) */
function Sparkline({ values }: { values: readonly number[] }) {
  const w = 72;
  const h = 24;
  const label = t.trendLabel(values.join(', '));
  if (values.length < 2) {
    return <span class="visually-hidden">{label}</span>;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (w - 4) + 2;
    const y = h - 2 - ((v - min) / span) * (h - 4);
    return [x, y] as const;
  });
  const last = points[points.length - 1]!;
  return (
    <>
      <svg class="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <polyline points={points.map(([x, y]) => `${x},${y}`).join(' ')} />
        <circle cx={last[0]} cy={last[1]} r="2.5" />
      </svg>
      <span class="visually-hidden">{label}</span>
    </>
  );
}
