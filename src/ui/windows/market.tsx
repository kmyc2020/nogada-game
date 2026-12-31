/** 장터: 물건을 집어 팔고 산다. 시세판·소식은 옆 탭에 있다 */
import { useState } from 'preact/hooks';
import { daysUntilMarketDay, isMarketDay, seasonPriceMultiplier } from '../../core/calendar';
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
import { isItemKnown } from '../../core/region';
import { storageCapacity, storageFree, storageUsed } from '../../core/storage';
import type { GameState, Lot } from '../../core/state';
import { ageTomorrow } from '../../core/todo';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { ForecastLine, NewsList, SeasonLine, WeatherLine } from '../components/WorldNews';
import { formatKoreanNumber, formatMoney } from '../format';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import {
  Amount,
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
import { townText } from '../townText';
import { BragWall } from './brag';

const t = townText.market;
const tm = windowText.market;
const percent = (x: number) => Math.round(x * 100);

/** 하루 사이 값이 오르내린 비율(어제 값이 없으면 null) */
function changeOf(history: readonly number[]): number | null {
  const today = history.at(-1);
  const yesterday = history.at(-2);
  return today !== undefined && yesterday ? (today - yesterday) / yesterday : null;
}
const toneOf = (c: number | null) =>
  c === null || percent(c) === 0 ? undefined : c > 0 ? ('up' as const) : ('down' as const);
const arrow = (c: number | null) => {
  const tone = toneOf(c);
  return tone === 'up' ? ' ▲' : tone === 'down' ? ' ▼' : '';
};

export function MarketWindow({ state, data }: WindowProps) {
  const [tab, setTab] = useState<'sell' | 'buy' | 'price' | 'news'>('sell');
  const day = state.clock.day;
  const used = storageUsed(state, data);
  const cap = storageCapacity(state, data);
  return (
    <>
      <Tabs
        tabs={[
          { id: 'sell', emoji: '🪙', label: tm.tabs.sell },
          { id: 'buy', emoji: '🧺', label: tm.tabs.buy },
          { id: 'price', emoji: '📈', label: tm.tabs.price },
          { id: 'news', emoji: '📰', label: tm.tabs.news },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div class="chips">
        <Chip testId="market-day" {...(isMarketDay(data, day) && { tone: 'good' as const })}>
          {isMarketDay(data, day) ? tm.marketDay : tm.marketIn(daysUntilMarketDay(data, day))}
        </Chip>
        <Chip testId="market-storage" {...(used >= cap && { tone: 'warn' as const })}>
          {tm.room(used, cap)}
        </Chip>
      </div>
      {tab === 'news' && <BragWall />}
      {tab === 'sell' && <Sell state={state} data={data} />}
      {tab === 'buy' && <Buy state={state} data={data} />}
      {tab === 'price' && <PriceBoard state={state} data={data} />}
      {tab === 'news' && (
        <section class="stack" data-testid="market-news">
          <SeasonLine data={data} day={day} />
          <WeatherLine data={data} fate={state.meta} day={day} />
          <ForecastLine data={data} fate={state.meta} day={day} />
          <NewsList data={data} seed={state.meta.seed} day={day} />
        </section>
      )}
    </>
  );
}

interface TabProps {
  state: GameState;
  data: GameData;
}

function Sell({ state, data }: TabProps) {
  const lots = sortLots(data, state.inventory).filter(
    (l) => data.itemById[l.itemId] && !data.itemById[l.itemId]!.keep,
  );
  const [key, setKey] = useState<string | null>(null);
  if (lots.length === 0)
    return (
      <p class="empty" data-testid="sell-empty">
        {t.nothingToSell}
      </p>
    );
  const lot = lots.find((l) => lotKeyOf(l) === key) ?? null;
  const cell = (l: Lot) => marketCell(state, state.player.regionId, l.itemId);
  return (
    <section class="stack" data-testid="sell-list">
      <Tiles label={t.sellTitle}>
        {lots.map((l) => {
          const spoiled = isSpoiled(data, l.itemId, l.age);
          const change = changeOf(cell(l)?.history ?? []);
          const unit = quoteSale(state, data, l.itemId, l.age, 1, undefined, l.quality).firstUnit;
          const rots = !spoiled && isSpoiled(data, l.itemId, ageTomorrow(state, data, l.age));
          return (
            <Tile
              key={lotKeyOf(l)}
              emoji={itemEmoji(data, l.itemId)}
              grade={lotGrade(data, l)}
              name={lotName(data, l)}
              count={l.qty}
              sub={
                spoiled
                  ? text.panel.age(l.age)
                  : `${formatKoreanNumber(Math.round(unit))}${arrow(change)}`
              }
              tone={toneOf(change)}
              badge={rots ? '⏰' : undefined}
              selected={lot !== null && lotKeyOf(l) === lotKeyOf(lot)}
              disabled={spoiled}
              onPick={() => setKey(lotKeyOf(l))}
              testId={`lot-${l.itemId}-${l.age}${l.quality > 0 ? `-q${l.quality}` : ''}`}
            />
          );
        })}
      </Tiles>
      {lot ? (
        <SellPanel key={lotKeyOf(lot)} lot={lot} state={state} data={data} />
      ) : (
        <p class="muted center">{tm.pick}</p>
      )}
    </section>
  );
}

function SellPanel({ lot, state, data }: TabProps & { lot: Lot }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [qty, setQty] = useState(lot.qty);
  const n = Math.min(lot.qty, Math.max(1, Math.floor(qty) || 1));
  const quote = quoteSale(state, data, lot.itemId, lot.age, n, undefined, lot.quality);
  const item = data.itemById[lot.itemId];
  const sell = () => {
    const events = game.dispatch({
      type: 'market/sell',
      itemId: lot.itemId,
      age: lot.age,
      quality: lot.quality,
      qty: n,
    });
    if (rejected(events)) return;
    const sold = events.find((e) => e.type === 'market/sold');
    if (sold?.type === 'market/sold')
      say(
        t.sold(
          `${itemEmoji(data, lot.itemId)} ${lotName(data, lot)}`,
          sold.qty,
          formatMoney(sold.revenue),
        ),
      );
  };
  return (
    <Detail
      emoji={itemEmoji(data, lot.itemId)}
      grade={lotGrade(data, lot)}
      title={lotName(data, lot)}
      testId="sell-panel"
    >
      {item?.perish && (
        <p class="muted">
          {t.age(lot.age)} · {t.freshness(percent(freshnessMultiplier(data, lot.itemId, lot.age)))}
        </p>
      )}
      <Amount
        value={n}
        max={lot.qty}
        onChange={setQty}
        label={t.qtyLabel}
        testId="sell-qty"
        allLabel={t.all}
        allTestId="sell-all"
      />
      <button
        type="button"
        class="button button--primary button--go"
        onClick={sell}
        data-testid="sell-confirm"
      >
        {t.sell} <strong data-testid="sell-preview">+{formatMoney(quote.net)}</strong>
      </button>
      <p class="muted small center">
        {tm.average(formatMoney(Math.round(quote.averageUnit)))}
        {quote.saturation < 0.9 && (
          <span class="down" data-testid="sell-saturation">
            {' · '}
            {tm.lower(100 - percent(quote.saturation))}
          </span>
        )}
      </p>
      <Help>
        <p>
          {t.previewDetail(
            formatMoney(Math.round(quote.averageUnit)),
            formatMoney(Math.round(quote.lastUnit)),
            formatMoney(quote.fee),
          )}
        </p>
        <p>{t.fee(percent(data.market.fee))}</p>
        {quote.saturation < 0.9 && <p>{t.saturation(percent(quote.saturation))}</p>}
      </Help>
    </Detail>
  );
}

function Buy({ state, data }: TabProps) {
  const { buy } = data.market;
  const [picked, setPicked] = useState<string | null>(null);
  if (!isUnlocked(state, data, buy.unlock)) {
    const grade = 'grade' in buy.unlock ? data.gradeById[buy.unlock.grade]?.name : undefined;
    return (
      <p class="empty" data-testid="buy-locked">
        🔒 {grade ? t.buyLocked(grade) : text.village.locked}
      </p>
    );
  }
  const specialties = data.regionById[state.player.regionId]?.specialties ?? [];
  const isLocal = (category: string) => specialties.includes(category);
  // 이 지역 특산물을 맨 위에
  const items = data.items
    .filter((item) => isBuyable(state, data, item.id))
    .sort((a, b) => Number(isLocal(b.category)) - Number(isLocal(a.category)));
  return (
    <section class="stack" data-testid="buy-section">
      <Tiles label={t.buyTitle}>
        {items.map((item) => {
          const change = changeOf(marketCell(state, state.player.regionId, item.id)?.history ?? []);
          return (
            <Tile
              key={item.id}
              emoji={item.emoji}
              name={item.name}
              sub={`${formatKoreanNumber(Math.round(quoteBuy(state, data, item.id, 1).firstUnit))}${arrow(change)}`}
              tone={toneOf(change)}
              badge={isLocal(item.category) ? t.specialty : undefined}
              selected={picked === item.id}
              onPick={() => setPicked(item.id)}
              testId={`buy-${item.id}`}
            />
          );
        })}
      </Tiles>
      {picked ? (
        <BuyPanel key={picked} itemId={picked} state={state} data={data} />
      ) : (
        <p class="muted center">{tm.pickBuy}</p>
      )}
      <Help>
        <p>{t.buyHelp(percent(buy.spread))}</p>
      </Help>
    </section>
  );
}

function BuyPanel({ itemId, state, data }: TabProps & { itemId: string }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const item = data.itemById[itemId]!;
  const room = Math.max(0, Math.floor(storageFree(state, data) / item.volume));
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
  const confirm = () => {
    const events = game.dispatch({ type: 'market/buy', itemId, qty: n });
    if (rejected(events)) return;
    const bought = events.find((e) => e.type === 'market/bought');
    if (bought?.type === 'market/bought')
      say(t.bought(`${item.emoji} ${item.name}`, bought.qty, formatMoney(bought.cost)));
  };
  return (
    <Detail emoji={item.emoji} title={item.name} testId="buy-panel">
      <Amount
        value={n}
        max={max}
        onChange={setQty}
        label={t.buyQtyLabel}
        testId="buy-qty"
        allLabel={t.all}
      />
      {room <= 0 && <p class="notice notice--warn">{t.storageFull}</p>}
      <button
        type="button"
        class="button button--primary button--go"
        onClick={confirm}
        disabled={affordable < 1}
        data-testid="buy-confirm"
      >
        {t.buyOpen} <strong data-testid="buy-preview">−{formatMoney(quote.cost)}</strong>
      </button>
      <p class="muted small center">{tm.average(formatMoney(Math.round(quote.averageUnit)))}</p>
    </Detail>
  );
}

function PriceBoard({ state, data }: TabProps) {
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
      const flooded = 1 - Math.exp(-cell.pressure / marketDepth(state, data, item.id));
      const seasonal = Math.round((seasonPriceMultiplier(data, day, item.id) - 1) * 100);
      return { item, history: cell.history, today: cell.history.at(-1) ?? 0, flooded, seasonal };
    });
  return (
    <section class="stack" data-testid="price-board">
      <ul class="board">
        {rows.map(({ item, history, today, flooded, seasonal }) => {
          const change = changeOf(history);
          const tone = toneOf(change);
          return (
            <li key={item.id} class="board__row" data-testid={`price-${item.id}`}>
              <span class="board__emoji" aria-hidden="true">
                {item.emoji}
              </span>
              <span class="board__name">
                {item.name}
                <span class="board__notes">
                  {flooded >= 0.05 && t.flooded(percent(flooded))}
                  {flooded <= -0.05 && t.boughtUp(percent(-flooded))}
                  {seasonal !== 0 && (
                    <span data-testid="price-seasonal"> {t.seasonal(seasonal)}</span>
                  )}
                </span>
              </span>
              <Sparkline values={history} />
              <span class="board__price">
                {formatKoreanNumber(today)}
                <small class={tone ?? 'muted'}>
                  {tone
                    ? `${tone === 'up' ? '▲' : '▼'} ${Math.abs(percent(change!))}%`
                    : t.noChange}
                </small>
              </span>
            </li>
          );
        })}
      </ul>
      <Help>
        <p>{t.pricesHelp}</p>
      </Help>
    </section>
  );
}

/** 작은 추이 선(값은 화면 낭독용 문구로도 준다) */
export function Sparkline({ values }: { values: readonly number[] }) {
  const w = 72;
  const h = 26;
  const label = townText.market.trendLabel(values.join(', '));
  if (values.length < 2) return <span class="visually-hidden">{label}</span>;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const points = values.map(
    (v, i) =>
      [(i / (values.length - 1)) * (w - 6) + 3, h - 3 - ((v - min) / span) * (h - 6)] as const,
  );
  const last = points.at(-1)!;
  return (
    <span>
      <svg class="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <polyline points={points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />
        <circle cx={last[0]} cy={last[1]} r={3} />
      </svg>
      <span class="visually-hidden">{label}</span>
    </span>
  );
}
