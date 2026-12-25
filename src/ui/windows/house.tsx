/** 내 상단(M9-30f, IDEAS 15나): 이 마을 지점을 열어 맡기고, 옆 마을 지점으로 짐을 보낸다 */
import { useState } from 'preact/hooks';
import { heartsOf } from '../../core/neighbors';
import { cargoVolume, estimateSale, type CargoLot } from '../../core/region';
import type { GameState, Lot } from '../../core/state';
import { headNeighbors, headPower, isHouseOpen, sendBlock, type Head } from '../../core/trade';
import { personOf, workerLevel } from '../../core/workers';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { houseText as t } from '../tradeText';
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
  Tile,
  Tiles,
  useSay,
} from '../village/kit';

type P = { state: GameState; data: GameData };

const headName = (data: GameData, head: Head): string =>
  'neighbor' in head
    ? data.neighborById[head.neighbor]!.name
    : (personOf(data, head.worker.who)?.name ?? '');
const pct = (n: number) => Math.round(n * 100);

export function HouseView({ state, data, only }: P & { only: string | undefined }) {
  if (!isHouseOpen(state, data))
    return (
      <p class="empty" data-testid="house-locked">
        🔒 {t.locked}
      </p>
    );
  const routes = (data.regionById[state.player.regionId]?.travel ?? [])
    .map((r) => r.to)
    .filter((to) => !only || to === only);
  return (
    <div class="stack" data-testid="house">
      <Branch state={state} data={data} />
      {routes.map((to) => (
        <Send key={to} state={state} data={data} to={to} />
      ))}
      <Help>{t.help}</Help>
    </div>
  );
}

function Branch({ state, data }: P) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [picking, setPicking] = useState(false);
  const { regionId } = state.player;
  const region = data.regionById[regionId]!;
  const branch = state.trade.branches[regionId];
  const def = data.trade.house.branches.find((b) => b.region === regionId);
  if (!def) return null;
  if (!branch)
    return (
      <section class="paper stack stack--tight">
        <strong>🏮 {t.here(region.name)}</strong>
        <button
          type="button"
          class="button button--primary"
          disabled={state.player.money < def.money}
          onClick={() => {
            if (!rejected(game.dispatch({ type: 'house/open' })))
              say({ message: t.opened(region.name), celebrate: true });
          }}
          data-testid="house-open"
        >
          {t.open(region.name, formatMoney(def.money))}
        </button>
      </section>
    );
  const { head } = branch;
  const choose = (pick: { worker: number } | { neighbor: string } | null, name: string) => {
    if (rejected(game.dispatch({ type: 'house/head', pick }))) return;
    say(pick ? t.headed(name) : t.left);
    setPicking(false);
  };
  const neighbors = headNeighbors(state, data);
  const { crew } = state.workers;
  return (
    <section class="paper stack stack--tight" data-testid="house-branch">
      <strong>🏮 {t.here(region.name)}</strong>
      {head ? (
        <span data-testid="house-head">
          🧑‍💼 <strong>{headName(data, head)}</strong>{' '}
          <span class="muted small">{t.power(pct(headPower(state, data, head)))}</span>
        </span>
      ) : (
        <span class="muted">{t.noHead}</span>
      )}
      {branch.sold > 0 && <span class="muted small">{t.sold(formatMoney(branch.sold))}</span>}
      {head && !picking && (
        <button
          type="button"
          class="button"
          onClick={() => setPicking(true)}
          data-testid="house-change"
        >
          {t.change}
        </button>
      )}
      {(!head || picking) && (
        <>
          <span class="small">{t.headPick}</span>
          {neighbors.length + crew.length === 0 && <p class="muted small">{t.noOne}</p>}
          <Tiles label={t.headPick}>
            {neighbors.map((n) => (
              <Tile
                key={n.id}
                emoji={n.emoji}
                name={n.name}
                sub={`${pct(headPower(state, data, { neighbor: n.id }))}% ${'❤️'.repeat(Math.min(1, heartsOf(state, data, n.id)))}`}
                onPick={() => choose({ neighbor: n.id }, n.name)}
                testId={`head-${n.id}`}
              />
            ))}
            {crew.map((w) => {
              const name = personOf(data, w.who)?.name ?? '';
              return (
                <Tile
                  key={w.id}
                  emoji={data.workSiteById[w.siteId]!.emoji}
                  name={name}
                  sub={`${pct(headPower(state, data, { worker: w }))}% ${workerLevel(data, w).name}`}
                  onPick={() => choose({ worker: w.id }, name)}
                  testId={`head-worker-${w.id}`}
                />
              );
            })}
          </Tiles>
          {crew.length > 0 && <p class="muted small">{t.crewNote}</p>}
          {head && (
            <button
              type="button"
              class="button"
              onClick={() => choose(null, '')}
              data-testid="house-leave"
            >
              {t.leave}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function Send({ state, data, to }: P & { to: string }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [load, setLoad] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const { name } = data.regionById[to]!;
  const branch = state.trade.branches[to];
  const run = state.trade.runs[to];
  const { volume } = data.trade.house;
  const title = (
    <strong>
      🐂 {data.regionById[state.player.regionId]!.name} → {name}
    </strong>
  );
  const note = !branch
    ? `🔒 ${t.noBranch(name)}`
    : !branch.head
      ? `🧑‍💼 ${t.emptyHead(name)}`
      : run?.held
        ? `🏴 ${t.held(name, data.fieldById[run.held]!.name)}`
        : run
          ? run.saved
            ? `💗 ${t.saved(name)}`
            : `🌙 ${t.way(name)}`
          : null;
  if (note || !branch?.head)
    return (
      <section class="paper stack stack--tight" data-testid={`send-${to}`}>
        {title}
        <span class={run?.held ? '' : 'muted small'}>{note}</span>
      </section>
    );
  const lots = sortLots(data, state.inventory).filter(
    (l) => data.itemById[l.itemId] && !data.itemById[l.itemId]!.keep,
  );
  const qtyOf = (l: Lot) => Math.min(l.qty, load[lotKeyOf(l)] ?? 0);
  const cargo: CargoLot[] = lots.flatMap((l) => {
    const qty = qtyOf(l);
    return qty > 0 ? [{ itemId: l.itemId, age: l.age, quality: l.quality, qty }] : [];
  });
  const used = cargoVolume(data, cargo);
  const most = (l: Lot) =>
    Math.min(
      l.qty,
      qtyOf(l) + Math.floor(Math.max(0, volume - used) / (data.itemById[l.itemId]!.volume ?? 1)),
    );
  const setQty = (l: Lot, qty: number) =>
    setLoad({ ...load, [lotKeyOf(l)]: Math.max(0, Math.min(l.qty, Math.floor(qty) || 0)) });
  const lot = lots.find((l) => lotKeyOf(l) === picked);
  const sale = estimateSale(state, data, to, cargo);
  const go = () => {
    if (rejected(game.dispatch({ type: 'house/send', to, cargo }))) return;
    say({ message: t.sent(name), celebrate: true });
    setLoad({});
    setPicked(null);
  };
  return (
    <section class="paper stack stack--tight" data-testid={`send-${to}`}>
      {title}
      <span class="muted small">
        🧑‍💼 {headName(data, branch.head)} · {t.power(pct(headPower(state, data, branch.head)))}
      </span>
      {lots.length === 0 ? (
        <p class="empty">{t.empty}</p>
      ) : (
        <Tiles label={t.send}>
          {lots.map((l) => (
            <Tile
              key={lotKeyOf(l)}
              emoji={itemEmoji(data, l.itemId)}
              grade={lotGrade(data, l)}
              name={lotName(data, l)}
              count={l.qty}
              badge={qtyOf(l) > 0 ? `🐂${qtyOf(l)}` : undefined}
              selected={picked === lotKeyOf(l)}
              onPick={() => {
                setPicked(lotKeyOf(l));
                if (qtyOf(l) === 0) setQty(l, most(l));
              }}
              testId={`house-cargo-${l.itemId}`}
            />
          ))}
        </Tiles>
      )}
      {lot && (
        <Detail
          emoji={itemEmoji(data, lot.itemId)}
          grade={lotGrade(data, lot)}
          title={lotName(data, lot)}
        >
          <Amount
            value={qtyOf(lot)}
            min={0}
            max={most(lot)}
            onChange={(n) => setQty(lot, Math.min(n, most(lot)))}
            label={t.qty(lotName(data, lot))}
            testId="house-qty"
          />
        </Detail>
      )}
      <Meter value={used} max={volume} label={t.volume(used, volume)} />
      {cargo.length > 0 && (
        <Chip tone="good">
          {sale.unknown > 0
            ? t.unknown
            : `💰 ${t.guess(formatMoney(Math.floor(sale.revenue * headPower(state, data, branch.head))))}`}
        </Chip>
      )}
      <button
        type="button"
        class="button button--primary"
        disabled={sendBlock(state, data, to, cargo) !== null}
        onClick={go}
        data-testid={`house-send-${to}`}
      >
        🐂 {t.send}
      </button>
    </section>
  );
}
