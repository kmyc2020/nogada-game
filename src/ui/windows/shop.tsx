/** 내 가게(M3-06): 자리 빌리기, 진열대에 물건 놓기, 점원, 어젯밤 판매, 직접 팔기 */
import { useState } from 'preact/hooks';
import { isSpoiled, qualityMultiplier, referencePrice } from '../../core/market';
import { priced } from '../../core/progression';
import { stockAt } from '../../core/region';
import { STAT } from '../../core/statIds';
import {
  currentSpot,
  maxShopPrice,
  shopCustomerRate,
  shopStock,
  shopUpkeep,
} from '../../core/shop';
import { useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { windowText } from '../windowText';
import {
  Amount,
  Chip,
  Detail,
  Help,
  itemEmoji,
  lotGrade,
  lotName,
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';
import { HagglePanel } from './jobs';
import { guestLines, guestText as tg } from '../guestText';
import { townText } from '../townText';
import { isRegular, knowsHabit, regulars, todaysGuests } from '../../core/guests';

const t = townText.shop;
const ts = windowText.shop;

const keyOf = (itemId: string, quality: number) => `${itemId}|${quality}`;
const parseKey = (key: string) => {
  const [itemId = '', q = '0'] = key.split('|');
  return { itemId, quality: Number(q) };
};

export function ShopWindow({ state, data, place }: WindowProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [tab, setTab] = useState<'slots' | 'tend' | 'report'>('slots');
  const [editing, setEditing] = useState<number | null>(null);
  const [itemKey, setItemKey] = useState('');
  const [price, setPrice] = useState(0);
  const [closing, setClosing] = useState(false);
  const here = data.spotById[place.window.site!]!;
  const spot = currentSpot(state, data);

  const act = (action: Parameters<typeof game.dispatch>[0], message?: string) => {
    if (rejected(game.dispatch(action))) return false;
    if (message) say(message);
    return true;
  };

  if (!spot || spot.id !== here.id)
    return (
      <div class="stack" data-testid={`shop-spot-${here.id}`}>
        <p class="center">{here.desc}</p>
        <div class="chips">
          <Chip>💰 {ts.perNight(formatMoney(priced(state, data, STAT.priceRent, here.rent)))}</Chip>
          <Chip>🧺 {windowText.job.slots(here.slots)}</Chip>
          <Chip>🧑‍🤝‍🧑 {ts.customers(Math.round(shopCustomerRate(state, data, here)))}</Chip>
        </div>
        {spot ? (
          <p class="notice" data-testid="shop-other">
            {ts.otherSpot(spot.name)}
          </p>
        ) : (
          <button
            type="button"
            class="button button--primary button--go"
            onClick={() => act({ type: 'shop/rent', spotId: here.id }, t.rented(here.name))}
            data-testid={`shop-rent-${here.id}`}
          >
            🏪 {t.rent}
          </button>
        )}
        <Help>
          <p>{t.help}</p>
        </Help>
      </div>
    );

  const upkeep = shopUpkeep(state, data);
  const tendStall = data.jobs.haggle.stalls.find((s) => s.shop === spot.id);
  const marketOf = (itemId: string, quality: number) =>
    Math.max(
      1,
      Math.round(
        referencePrice(state, data, spot.region, itemId) * qualityMultiplier(data, quality),
      ),
    );
  // 진열할 수 있는 물건: 창고에 있는 상하지 않은 물건·품질
  const options = new Map<string, number>();
  for (const lot of stockAt(state, spot.region)) {
    if (isSpoiled(data, lot.itemId, lot.age)) continue;
    const key = keyOf(lot.itemId, lot.quality);
    options.set(key, (options.get(key) ?? 0) + lot.qty);
  }
  const slot = editing === null ? null : (state.shop.slots[editing] ?? null);
  if (slot && !options.has(keyOf(slot.itemId, slot.quality)))
    options.set(keyOf(slot.itemId, slot.quality), 0);
  const choose = (key: string) => {
    const { itemId, quality } = parseKey(key);
    setItemKey(key);
    setPrice(marketOf(itemId, quality));
  };
  const startEdit = (index: number) => {
    const current = state.shop.slots[index];
    setEditing(index);
    if (current) {
      setItemKey(keyOf(current.itemId, current.quality));
      setPrice(current.price);
    } else setItemKey('');
  };
  const picked = parseKey(itemKey);
  const top = itemKey ? maxShopPrice(data, picked.itemId, picked.quality) : 1;
  const put = () => {
    if (editing === null) return;
    const ok = act(
      { type: 'shop/set-slot', slot: editing, ...picked, price: Math.floor(price) },
      t.slotSet(editing + 1),
    );
    if (ok) setEditing(null);
  };
  const report = state.lastReport?.shop?.spotId === spot.id ? state.lastReport.shop : null;

  return (
    <div class="stack" data-testid="shop-card">
      <Tabs
        tabs={[
          { id: 'slots', emoji: '🧺', label: ts.tabs.slots },
          { id: 'tend', emoji: '🪧', label: ts.tabs.tend },
          { id: 'report', emoji: '📒', label: ts.tabs.report },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'slots' && (
        <>
          <Tiles label={t.slotsTitle}>
            {state.shop.slots.map((s, i) => (
              <Tile
                key={i}
                emoji={s ? itemEmoji(data, s.itemId) : '➕'}
                name={s ? lotName(data, s) : ts.empty}
                {...(s && { count: shopStock(state, data, s.itemId, s.quality) })}
                {...(s && { sub: formatKoreanNumber(s.price) })}
                tone="muted"
                selected={editing === i}
                onPick={() => startEdit(i)}
                testId={`shop-slot-${i}`}
              />
            ))}
          </Tiles>
          {editing !== null && (
            <Detail
              emoji={itemKey ? itemEmoji(data, picked.itemId) : '🧺'}
              title={itemKey ? lotName(data, picked) : t.slot(editing + 1)}
              testId="shop-edit"
            >
              {options.size === 0 ? (
                <p class="empty">{t.noStock}</p>
              ) : (
                <Tiles label={t.item} testId="shop-item">
                  {[...options].map(([key, qty]) => {
                    const o = parseKey(key);
                    return (
                      <Tile
                        key={key}
                        emoji={itemEmoji(data, o.itemId)}
                        grade={lotGrade(data, { itemId: o.itemId })}
                        name={lotName(data, o)}
                        count={qty}
                        selected={itemKey === key}
                        onPick={() => choose(key)}
                        testId={`shop-pick-${key}`}
                      />
                    );
                  })}
                </Tiles>
              )}
              {itemKey && (
                <>
                  <Amount
                    value={price}
                    max={top}
                    onChange={setPrice}
                    label={t.price}
                    testId="shop-price"
                  />
                  <p class="muted small center">
                    {t.marketPrice} {formatMoney(marketOf(picked.itemId, picked.quality))} ·{' '}
                    {t.priceMax(formatMoney(top))}
                  </p>
                  <div class="button-row button-row--big">
                    <button
                      type="button"
                      class="button button--primary"
                      disabled={price < 1 || price > top}
                      onClick={put}
                      data-testid="shop-put"
                    >
                      {t.put}
                    </button>
                    {slot && (
                      <button
                        type="button"
                        class="button"
                        onClick={() => {
                          if (act({ type: 'shop/clear-slot', slot: editing })) setEditing(null);
                        }}
                        data-testid="shop-clear"
                      >
                        {t.clear}
                      </button>
                    )}
                  </div>
                </>
              )}
            </Detail>
          )}
          <div class="note note--row">
            <span class="note__emoji" aria-hidden="true">
              {state.shop.clerk ? '🧑‍💼' : '🪑'}
            </span>
            <span data-testid="shop-clerk">
              <strong>{state.shop.clerk ? ts.clerk : ts.noClerk}</strong>
              <br />
              <span class="muted small">
                {ts.customers(Math.round(shopCustomerRate(state, data, spot)))} ·{' '}
                <span data-testid="shop-upkeep">
                  {ts.perNight(formatMoney(upkeep.rent + upkeep.wage))}
                </span>
              </span>
            </span>
            {state.shop.clerk ? (
              <button
                type="button"
                class="button"
                onClick={() => act({ type: 'shop/fire' }, t.fired)}
                data-testid="shop-fire"
              >
                {t.fire}
              </button>
            ) : (
              <button
                type="button"
                class="button button--primary"
                onClick={() => act({ type: 'shop/hire' }, t.hired)}
                data-testid="shop-hire"
              >
                {t.hire(formatMoney(data.shop.clerk.wage))}
              </button>
            )}
          </div>
          {closing ? (
            <div class="notice notice--warn stack">
              <p>{t.closeConfirm}</p>
              <div class="button-row">
                <button
                  type="button"
                  class="button button--danger"
                  onClick={() => {
                    setClosing(false);
                    act({ type: 'shop/close' }, t.closed);
                  }}
                  data-testid="shop-close-confirm"
                >
                  {t.close}
                </button>
                <button type="button" class="button" onClick={() => setClosing(false)}>
                  {t.cancel}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              class="button button--quiet"
              onClick={() => setClosing(true)}
              data-testid="shop-close"
            >
              {t.close}
            </button>
          )}
          <Help>
            <p>{t.help}</p>
            <p>{t.upkeepNote}</p>
            {tendStall && <p>{t.tendNote(tendStall.name)}</p>}
          </Help>
        </>
      )}
      {tab === 'tend' && tendStall && (
        <>
          <TodayGuests state={state} data={data} />
          <HagglePanel state={state} data={data} stallId={tendStall.id} />
          <GuestBook state={state} data={data} />
        </>
      )}
      {tab === 'report' && (
        <div class="stack" data-testid="shop-report">
          {!report ? (
            <p class="empty">{t.reportNone}</p>
          ) : !report.open ? (
            <p class="empty">{t.reportClosed}</p>
          ) : (
            <>
              <p class="center" data-testid="shop-report-customers">
                🧑‍🤝‍🧑 {t.reportCustomers(report.customers, report.browsed)}
              </p>
              <ul class="board">
                {report.slots.map((r, i) => (
                  <li key={i} class="board__row" data-testid="shop-report-row">
                    <span class="board__emoji" aria-hidden="true">
                      {itemEmoji(data, r.itemId)}
                    </span>
                    <span class="board__name">
                      {lotName(data, r)} · {formatMoney(r.price)}
                      <span class="board__notes">
                        {t.reportRow(r.visitors, r.sold, formatMoney(r.revenue))}
                        <br />
                        {t.reportMissed(r.missedPrice, r.missedStock)}
                      </span>
                    </span>
                    <span class="board__price">+{formatMoney(r.revenue)}</span>
                  </li>
                ))}
              </ul>
              <p class="center" data-testid="shop-report-total">
                <strong>
                  {t.reportTotal(
                    formatMoney(report.revenue),
                    formatMoney(report.rent + report.wage),
                  )}
                </strong>
              </p>
              {report.reputation !== 0 && (
                <p class="muted center">{t.reportRep(report.reputation)}</p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function TodayGuests({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const n = todaysGuests(state, data, state.clock.day).length;
  return (
    <p class={n > 0 ? 'notice notice--celebrate' : 'notice'} data-testid="shop-guests-today">
      🎯 {n > 0 ? tg.today(n) : tg.done}
    </p>
  );
}

/** 단골 수첩: 만난 까다로운 손님과 본 적 있는 몸짓 */
function GuestBook({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { fussy } = data.jobs.haggle.params;
  const met = fussy.guests.filter((g) => state.guests.notes[g.id]);
  const steady = regulars(state, data).length;
  return (
    <section class="stack stack--tight" data-testid="shop-guests">
      <h3 class="section-title">
        📖 {tg.title} {met.length}/{fussy.guests.length}
      </h3>
      <small class="muted">{met.length > 0 ? tg.note : tg.none}</small>
      {steady > 0 && <Chip tone="good">🧑‍🤝‍🧑 {tg.crowd(Math.round(steady * fussy.crowd * 100))}</Chip>}
      {met.map((g) => {
        const note = state.guests.notes[g.id]!;
        const lines = guestLines[g.id]!;
        return (
          <div key={g.id} class="trait" data-testid={`shop-${g.id}`}>
            <span class="trait__emoji" aria-hidden="true">
              {g.emoji}
            </span>
            <span class="stack stack--tight">
              <strong>
                {g.name}{' '}
                <small class="muted">
                  {isRegular(state, data, g.id)
                    ? `💛 ${tg.regular}`
                    : tg.hits(note.hits, fussy.regularAt)}
                </small>
              </strong>
              <small>{knowsHabit(state, data, g.id) ? tg.habit(lines.habit) : tg.unknown}</small>
              {note.seen.map((m) => (
                <small key={m} class="muted">
                  {lines.moods[m]!.icon} {lines.moods[m]!.act} → {tg.moods[m]}
                </small>
              ))}
            </span>
          </div>
        );
      })}
    </section>
  );
}
