/** 집·객줏집: 잠자고, 창고를 들여다보고, 어제 정산을 다시 본다 */
import { useState } from 'preact/hooks';
import { ledgerOpen } from '../../core/ledger';
import { pointsLeft } from '../../core/growth';
import { freshnessMultiplier, isSpoiled } from '../../core/market';
import { hoursLeft } from '../../core/selectors';
import { dayEndOf } from '../../core/time';
import { storageCapacity, storageUsed } from '../../core/storage';
import type { GameState } from '../../core/state';
import { ageTomorrow, noRoundLeft } from '../../core/todo';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { groupOf } from '../../core/cooking';
import { close, open } from '../router';
import { putPrefill } from '../village/prefill';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import { useOverlays } from '../uiContext';
import {
  Chip,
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
import { LedgerView } from './ledger';
import { MirrorView } from './mirror';
import { PlatesView } from './plates';
import { NightNotice } from './night';
import { CallNotice } from './folk';
import { FeastView } from './feast';
import { RoomView, WidenView } from './room';
import { ShelfView, Trophies } from './shelf';
import { townText } from '../townText';

const t = townText.today;
const th = windowText.home;

export function HomeWindow(p: WindowProps) {
  const [tab, setTab] = useState<'room' | 'mirror' | 'plates' | 'ledger'>('room');
  const tabs = text.village.mirror.tabs;
  return (
    <div class="stack">
      <Tabs
        tabs={[
          { id: 'room', emoji: '🛏️', label: tabs.room },
          { id: 'mirror', emoji: '🪞', label: tabs.mirror, badge: pointsLeft(p.state, p.data) },
          { id: 'plates', emoji: '🪧', label: tabs.plates },
          ...(ledgerOpen(p.state, p.data)
            ? [{ id: 'ledger' as const, emoji: '📒', label: tabs.ledger }]
            : []),
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'room' && <Room {...p} onMirror={() => setTab('mirror')} />}
      {tab === 'mirror' && <MirrorView state={p.state} data={p.data} />}
      {tab === 'ledger' && <LedgerView state={p.state} data={p.data} />}
      {tab === 'plates' && <PlatesView state={p.state} data={p.data} />}
    </div>
  );
}

function Room(props: WindowProps & { onMirror(): void }) {
  const { state, data } = props;
  const { game } = useGameContext();
  const { rejected } = useSay();
  const overlays = useOverlays();
  const [confirming, setConfirming] = useState(false);
  const left = hoursLeft(state, data);
  const dayOver = noRoundLeft(state, data);
  const sleep = () => {
    setConfirming(false);
    const events = game.dispatch({ type: 'day/sleep' });
    if (rejected(events)) return;
    const settled = events.find((e) => e.type === 'day/settled');
    if (settled?.type !== 'day/settled') return;
    // 아침이면 집 앞에 서 있게 창을 닫고 정산을 보여 준다
    close();
    overlays.openReport(settled.report);
  };
  /** 아직 할 일을 더 할 수 있는 시간이면 한 번 묻는다 */
  const askSleep = () => (dayOver ? sleep() : setConfirming(true));
  return (
    <div class="stack" data-testid="today">
      <CallNotice />
      <NightNotice {...props} onSleep={askSleep} />
      {confirming ? (
        <div class="notice stack" data-testid="sleep-confirm">
          <p>
            <strong>{t.sleepConfirm(left)}</strong>
          </p>
          <div class="button-row button-row--big">
            <button
              type="button"
              class="button button--primary"
              onClick={sleep}
              data-testid="sleep-yes"
            >
              {t.sleepYes}
            </button>
            <button type="button" class="button" onClick={() => setConfirming(false)}>
              {t.sleepNo}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          class="button button--primary button--go"
          disabled={!!state.jobs.active}
          onClick={askSleep}
          data-testid="sleep"
        >
          🌙 {t.sleep}
        </button>
      )}
      <RoomView state={state} data={data} onSleep={askSleep} onMirror={props.onMirror} />
      <FeastView state={state} data={data} />
      <div class="chips">
        <Chip>
          ⏳{' '}
          <span data-testid="today-hours">
            {t.hoursValue(left, dayEndOf(state, data) - data.game.calendar.dayStartHour)}
          </span>
        </Chip>
        <Chip tone="good">
          {t.earned} <span data-testid="today-earned">{formatMoney(state.today.earned)}</span>
        </Chip>
        <Chip>
          {t.spent} {formatMoney(state.today.spent)}
        </Chip>
      </div>
      <WidenView state={state} data={data} />
      <Trophies state={state} data={data} />
      <ShelfView state={state} data={data} />
      <Storage state={state} data={data} />
      {state.lastReport && (
        <button
          type="button"
          class="button"
          onClick={() => overlays.openReport(state.lastReport!)}
          data-testid="last-report"
        >
          📒 {t.lastReport}
        </button>
      )}
      <Help>
        <p>{t.sleepHelp(data.game.calendar.dayStartHour)}</p>
      </Help>
    </div>
  );
}

/** 창고 칸(가방 창과 함께 쓴다). 누르면 신선도 등을 보여 준다 */
export function Storage({ state, data }: { state: GameState; data: GameData }) {
  const [picked, setPicked] = useState<string | null>(null);
  const used = storageUsed(state, data);
  const cap = storageCapacity(state, data);
  const lot = state.inventory.find((l) => lotKeyOf(l) === picked);
  return (
    <section class="stack stack--tight" data-testid="storage">
      <h3 class="section-title">
        🏚️ {th.storage}{' '}
        <span class={used >= cap ? 'down' : 'muted'} data-testid="panel-storage">
          {used} / {cap}
        </span>
      </h3>
      <Meter value={used} max={cap} label={th.storage} tone={used >= cap ? 'warn' : 'good'} />
      {state.inventory.length === 0 ? (
        <p class="empty">{th.empty}</p>
      ) : (
        <Tiles label={th.storage}>
          {sortLots(data, state.inventory).map((l) => (
            <Tile
              key={lotKeyOf(l)}
              emoji={itemEmoji(data, l.itemId)}
              grade={lotGrade(data, l)}
              name={lotName(data, l)}
              count={l.qty}
              badge={
                !isSpoiled(data, l.itemId, l.age) &&
                isSpoiled(data, l.itemId, ageTomorrow(state, data, l.age))
                  ? '⏰'
                  : undefined
              }
              selected={picked === lotKeyOf(l)}
              onPick={() => setPicked(lotKeyOf(l))}
            />
          ))}
        </Tiles>
      )}
      {lot && (
        <p class="muted center">
          {itemEmoji(data, lot.itemId)} {lotName(data, lot)} · {text.panel.age(lot.age)}
          {data.itemById[lot.itemId]?.perish &&
            ` · ${th.fresh(Math.round(freshnessMultiplier(data, lot.itemId, lot.age) * 100))}`}
        </p>
      )}
      {lot && groupOf(data, lot.itemId) && (
        <button
          type="button"
          class="button"
          onClick={() => {
            putPrefill('book', { tab: 'combos', query: data.itemById[lot.itemId]!.name });
            open({ kind: 'panel', panel: 'book' });
          }}
          data-testid="storage-combos"
        >
          🧩 {th.whereUsed}
        </button>
      )}
    </section>
  );
}
