/** 고갯길: 짐을 골라 싣고 다른 마을로 떠난다(M4-01) */
import { useState } from 'preact/hooks';
import { displayPrice } from '../../core/market';
import { isUnlocked } from '../../core/progression';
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
import { crossMinOf, loadBlock, roadTo } from '../../core/road';
import type { GameState, Lot } from '../../core/state';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { close } from '../router';
import { takePrefill } from '../village/prefill';
import { HouseView } from './house';
import { SailOpen } from './sail';
import { FrostCard } from './frost';
import { SandCard } from './sand';
import { useJobs } from '../village/jobs';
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
  Meter,
  sortLots,
  Tabs,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';
import { townText } from '../townText';

const t = townText.trade;
const tt = windowText.travel;

type P = { state: GameState; data: GameData };
/** only: 이 길목에서 가는 지역(없으면 모든 길) */
type Way = P & { only: string | undefined };

export function TravelWindow({ state, data, place }: WindowProps) {
  const only = place.window.site;
  const [tab, setTab] = useState<'trip' | 'prices' | 'depots' | 'house'>(() =>
    takePrefill('travel') === 'house' ? 'house' : 'trip',
  );
  return (
    <>
      <Tabs
        tabs={[
          { id: 'trip', emoji: '🐂', label: tt.tabs.trip },
          { id: 'prices', emoji: '⚖️', label: tt.tabs.prices },
          { id: 'depots', emoji: '🏚️', label: tt.tabs.depots },
          { id: 'house', emoji: '🏮', label: '상단' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'trip' && <Trip key={state.player.regionId} state={state} data={data} only={only} />}
      {tab === 'trip' && place.id === 'place.ferry' && <SailOpen state={state} data={data} />}
      {tab === 'trip' && place.id === 'place.sol_road' && (
        <>
          <SandCard state={state} data={data} />
          <FrostCard state={state} data={data} />
        </>
      )}
      {tab === 'prices' && <PriceCompare state={state} data={data} only={only} />}
      {tab === 'depots' && <Depots state={state} data={data} />}
      {tab === 'house' && (
        <HouseView key={state.player.regionId} state={state} data={data} only={only} />
      )}
    </>
  );
}

/** 이 길목에서 갈 수 있는(열린) 지역 */
const openRoutes = (state: GameState, data: GameData, only: string | undefined) =>
  (data.regionById[state.player.regionId]?.travel ?? []).filter((r) => {
    const region = data.regionById[r.to];
    return (
      (!only || r.to === only) &&
      region &&
      !region.deprecated &&
      isUnlocked(state, data, region.unlock)
    );
  });

function Trip({ state, data, only }: Way) {
  const { game } = useGameContext();
  const jobs = useJobs();
  const { rejected } = useSay();
  const routes = openRoutes(state, data, only);
  const [chosen, setChosen] = useState<string | null>(null);
  const [load, setLoad] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const to = routes.find((r) => r.to === chosen)?.to ?? routes[0]?.to;
  if (!to) return <p class="empty">{t.noRoute}</p>;
  const lots = sortLots(data, state.inventory).filter((l) => data.itemById[l.itemId]);
  const qtyOf = (l: Lot) => Math.min(l.qty, load[lotKeyOf(l)] ?? 0);
  const cargo: CargoLot[] = lots.flatMap((l) => {
    const qty = qtyOf(l);
    return qty > 0 ? [{ itemId: l.itemId, age: l.age, quality: l.quality, qty }] : [];
  });
  const plan = planTrip(state, data, to, cargo)!;
  const block = tripBlock(state, data, to, cargo);
  const there = data.regionById[to]!;
  const sale = estimateSale(state, data, to, cargo);
  const lot = lots.find((l) => lotKeyOf(l) === picked);
  const setQty = (l: Lot, qty: number) =>
    setLoad({ ...load, [lotKeyOf(l)]: Math.max(0, Math.min(l.qty, Math.floor(qty) || 0)) });
  /** 남은 자리에 실을 수 있는 가장 많은 수 */
  const most = (l: Lot) =>
    Math.min(
      l.qty,
      qtyOf(l) +
        Math.floor(
          Math.max(0, plan.capacity - plan.volume) / (data.itemById[l.itemId]?.volume ?? 1),
        ),
    );
  const go = () => {
    // 떠나면 새 마을에 서 있게 창을 닫는다. 도착 알림은 마을 화면이 띄운다
    if (!rejected(game.dispatch({ type: 'travel/go', to, cargo }))) close();
  };
  // 숲길이 이어져 있으면 짐을 지고 걸어갈 수도 있다(M8-08b ②)
  const road = roadTo(state, data, to);
  const walkOnly = road ? (road.fields.length + 1) * crossMinOf(state, data, null, false) : 0;
  const canWalk = !!state.tools.equipped[data.jobs.explore.toolSlot];
  return (
    <section class="stack" data-testid="trip">
      <Tiles label={t.where}>
        {routes.map((r) => {
          const region = data.regionById[r.to]!;
          return (
            <Tile
              key={r.to}
              emoji={region.emoji}
              name={region.name}
              sub={t.hours(planTrip(state, data, r.to)!.hours)}
              tone="muted"
              selected={r.to === to}
              onPick={() => setChosen(r.to)}
              testId={`trip-to-${r.to}`}
            />
          );
        })}
      </Tiles>
      <h3 class="section-title">
        🎒 {t.cargoTitle}{' '}
        <span class={plan.volume > plan.capacity ? 'down' : 'muted'} data-testid="trip-load">
          {t.loadValue(plan.volume, plan.capacity)}
        </span>
      </h3>
      <Meter
        value={plan.volume}
        max={plan.capacity}
        label={t.load}
        tone={plan.volume > plan.capacity ? 'warn' : 'good'}
      />
      {lots.length === 0 ? (
        <p class="empty">{t.noGoods}</p>
      ) : (
        <Tiles testId="cargo-list" label={t.cargoTitle}>
          {lots.map((l) => {
            const known = knownPrice(state, data, to, l.itemId);
            const qty = qtyOf(l);
            return (
              <Tile
                key={lotKeyOf(l)}
                emoji={itemEmoji(data, l.itemId)}
                grade={lotGrade(data, l)}
                name={lotName(data, l)}
                count={l.qty}
                sub={known ? `${there.emoji} ${formatKoreanNumber(known.price)}` : '?'}
                tone="muted"
                badge={qty > 0 ? `🎒${qty}` : undefined}
                selected={picked === lotKeyOf(l)}
                onPick={() => {
                  setPicked(lotKeyOf(l));
                  if (qty === 0) setQty(l, most(l));
                }}
                testId={`cargo-${l.itemId}`}
              />
            );
          })}
        </Tiles>
      )}
      {lot && (
        <Detail
          emoji={itemEmoji(data, lot.itemId)}
          grade={lotGrade(data, lot)}
          title={lotName(data, lot)}
        >
          <p class="muted small" data-testid="cargo-known">
            {knownLabel(state, data, to, lot.itemId)}
          </p>
          <Amount
            value={qtyOf(lot)}
            min={0}
            max={lot.qty}
            onChange={(n) => setQty(lot, n)}
            label={t.qtyOf(lotName(data, lot))}
            testId="cargo-qty"
          />
          <button
            type="button"
            class="button"
            onClick={() => setQty(lot, most(lot))}
            data-testid="cargo-fill"
          >
            {t.fill}
          </button>
        </Detail>
      )}
      <div class="chips">
        <Chip>
          ⏳ <span data-testid="trip-hours">{t.hours(plan.hours)}</span>
        </Chip>
        <Chip>
          {t.fare} <span data-testid="trip-fare">{formatMoney(plan.fare)}</span>
        </Chip>
        {cargo.length > 0 && (
          <Chip tone="good">
            {t.estimate}{' '}
            <span data-testid="trip-estimate">
              {t.estimateValue(formatMoney(sale.revenue), sale.unknown)}
            </span>
          </Chip>
        )}
      </div>
      {block && (
        <p class="notice notice--warn" data-testid="trip-block">
          {text.reject[block]}
        </p>
      )}
      <button
        type="button"
        class="button button--primary button--go"
        disabled={block !== null}
        onClick={go}
        data-testid="trip-go"
      >
        {there.emoji} {t.go(there.name, plan.hours)}
      </button>
      {road && (
        <button
          type="button"
          class="button"
          disabled={
            !canWalk ||
            jobs.busy ||
            loadBlock(state, data, cargo) !== null ||
            block === 'depot-full'
          }
          onClick={() => rejected(jobs.walkOut(road.fields[0]!, undefined, cargo))}
          data-testid="trip-walk"
        >
          🥾{' '}
          {canWalk
            ? t.walk((cargo.length > 0 ? road.minutes : walkOnly) / 60, cargo.length > 0)
            : t.walkNoWeapon}
        </button>
      )}
      <Help>
        <p>{there.description}</p>
        <p>{t.cargoHelp}</p>
        <p>{t.note}</p>
        {road && <p>{t.walkHelp}</p>}
      </Help>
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
function PriceCompare({ state, data, only }: Way) {
  const hereId = state.player.regionId;
  const day = state.clock.day;
  const issued = newsletterDay(data, day);
  const next = data.market.newsletter.interval - (day % data.market.newsletter.interval);
  return (
    <>
      {openRoutes(state, data, only).map((r) => {
        const there = data.regionById[r.to]!;
        const news = new Set(newsletterItems(state, data, there.id));
        const rows = data.items
          .filter((i) => !i.deprecated && isItemKnown(state, data, i.id))
          .flatMap((item) => {
            const known = knownPrice(state, data, there.id, item.id);
            if (!known) return [];
            const now = displayPrice(state, data, hereId, item.id);
            return [{ item, now, known, diff: now > 0 ? known.price / now - 1 : 0 }];
          })
          .sort((a, b) => b.diff - a.diff);
        return (
          <section key={there.id} class="stack" data-testid={`compare-${there.id}`}>
            <p class="muted small center" data-testid="newsletter">
              📰 {issued === null ? t.newsNone(next) : t.news(issued, news.size, next)}
            </p>
            {rows.length === 0 ? (
              <p class="empty">{t.compareNone(there.name)}</p>
            ) : (
              <ul class="board">
                {rows.map(({ item, now, known, diff }) => (
                  <li key={item.id} class="board__row" data-testid={`compare-row-${item.id}`}>
                    <span class="board__emoji" aria-hidden="true">
                      {item.emoji}
                    </span>
                    <span class="board__name">
                      {item.name}
                      <span class="board__notes">
                        {t.seen(day - known.day)}
                        {known.source === 'news' ? ' 📰' : known.source === 'bird' ? ' 🐦' : ''}
                      </span>
                    </span>
                    <span class="board__pair">
                      <span>
                        <small>{t.colHere}</small> {formatKoreanNumber(now)}
                      </span>
                      <span>
                        <small>{there.emoji}</small> {formatKoreanNumber(known.price)}
                      </span>
                    </span>
                    <strong class={diff > 0 ? 'up' : diff < 0 ? 'down' : ''}>
                      {diff > 0 ? '+' : diff < 0 ? '−' : ''}
                      {Math.abs(Math.round(diff * 100))}%
                    </strong>
                  </li>
                ))}
              </ul>
            )}
            <Help>
              <p>{t.compareHelp(there.name)}</p>
            </Help>
          </section>
        );
      })}
    </>
  );
}

/** 다른 지역 창고에 둔 물건 */
function Depots({ state, data }: P) {
  const others = data.regions.filter(
    (r) => r.id !== state.player.regionId && stockAt(state, r.id).length > 0,
  );
  if (others.length === 0) return <p class="empty">{tt.noDepots}</p>;
  return (
    <section class="stack" data-testid="depots">
      {others.map((r) => (
        <div key={r.id} class="stack stack--tight" data-testid={`depot-${r.id}`}>
          <h3 class="section-title">
            {r.emoji} {r.name}
          </h3>
          <ul class="chips">
            {stockAt(state, r.id).map((l) => (
              <li key={lotKeyOf(l)} class="chip">
                {itemEmoji(data, l.itemId)} {lotName(data, l)} ×{l.qty}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <Help>
        <p>{t.depotsHelp}</p>
      </Help>
    </section>
  );
}
