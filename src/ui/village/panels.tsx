/** 장소가 아닌 창: 지도·가방·장부·설정 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { mapNow } from '../../core/calendar';
import { termTotal } from '../../core/bank';
import {
  currentFavor,
  isFavorHeard,
  isNeighborDone,
  neighborRecord,
  talkedTo,
} from '../../core/neighbors';
import { whereabouts } from '../../core/whereabouts';
import { reputationTier } from '../../core/reputation';
import { inventoryValue, netWorth, toolBookValue } from '../../core/selectors';
import type { GameState } from '../../core/state';
import { assetBookValue } from '../../core/works';
import type { GameData } from '../../data';
import { refreshSound } from '../../audio/cue';
import { applyComfort, comfort, type Comfort } from '../../gfx/comfort';
import { askInstall } from '../../pwa/register';
import { isShell, RELEASES } from '../../pwa/shell';
import { writeSettings } from '../../store/settings';
import { useGame, useGameContext } from '../../store/useGame';
import { drawGround, drawPlace, drawProp, drawWaves } from '../../world/art';
import { neighborGoal } from '../../world/scene';
import { worldView } from '../../world/view';
import { drawWork } from '../../world/works';
import { buildInfo, formatBuildInfo } from '../buildInfo';
import {
  BigLine,
  WayLine,
  CourtLine,
  FeteLine,
  ForecastLine,
  HappeningLine,
  NightLine,
  SeasonLine,
  SkyLine,
  WeatherLine,
} from '../components/WorldNews';
import { formatMoney } from '../format';
import { close, open, type Panel } from '../router';
import { PlayLogSection } from '../screens/PlayLogSection';
import { SaveMenu } from '../screens/SaveMenu';
import { walkWorldTo } from '../testHooks';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import { useOverlays } from '../uiContext';
import { usePwa } from '../usePwa';
import { Storage } from '../windows/home';
import { FavorNeeds, Hearts } from '../windows/neighbor';
import { Calendar } from './Calendar';
import { CluesView } from './Clues';
import { CollectionBook } from './Collection';
import { CombosView } from './Combos';
import { NamesView } from './Names';
import { nameText } from '../nameText';
import { diaryText } from '../diaryText';
import { chunk, ChunkWait } from '../chunks';
import { takePrefill, type BookTab } from './prefill';
import { Chip, conditionText, Help, Tabs, Tile, Tiles } from './kit';
import { CheatPanel } from './CheatPanel';
import { LabPanel } from './LabPanel';
import { useEscape } from './escape';
import { placeUnlock } from '../../world/view';
import { townText } from '../townText';

const tv = text.village;

function Frame(p: { emoji: string; title: string; testId: string; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEscape(close);
  useLayoutEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div
      class="window"
      role="dialog"
      aria-label={p.title}
      tabIndex={-1}
      ref={ref}
      data-testid={p.testId}
    >
      <header class="window__head">
        <h2>
          <span aria-hidden="true">{p.emoji}</span> {p.title}
        </h2>
        <button type="button" class="banner__close" onClick={close} data-testid="panel-close">
          ✕ <span class="visually-hidden">{tv.close}</span>
        </button>
      </header>
      <div class="window__body stack">{p.children}</div>
    </div>
  );
}

export function PanelWindow({
  panel,
  position,
}: {
  panel: Panel;
  position(): { x: number; y: number } | null;
}) {
  const { data } = useGameContext();
  const state = useGame((s) => s);
  switch (panel) {
    case 'map':
      return <MapPanel state={state} data={data} position={position} />;
    case 'bag':
      return (
        <Frame emoji="🎒" title={tv.bag.title} testId="panel-bag">
          <Storage state={state} data={data} />
          <OwnedTools state={state} data={data} />
        </Frame>
      );
    case 'book':
      return <Book state={state} data={data} />;
    case 'menu':
      return <Menu />;
    case 'lab':
      return (
        <Frame emoji="🕹️" title={townText.lab.linkTitle} testId="panel-lab">
          <LabPanel />
        </Frame>
      );
    case 'cheat':
      return (
        <Frame emoji="🪄" title={windowText.cheat.title} testId="panel-cheat">
          <CheatPanel />
        </Frame>
      );
  }
}

// ── 지도 ───────────────────────────────────────────────────

function MapPanel(p: {
  state: GameState;
  data: GameData;
  position(): { x: number; y: number } | null;
}) {
  const { state, data } = p;
  const map = mapNow(state, data);
  const view = worldView(state, data);
  const go = (placeId: string) => open({ kind: 'at', placeId });
  return (
    <Frame
      emoji="🗺️"
      title={tv.map.title(data.regionById[state.player.regionId]?.name ?? '')}
      testId="panel-map"
    >
      <MiniMap state={state} data={data} position={p.position} />
      <WhereList state={state} data={data} />
      <p class="muted small center">{tv.map.help}</p>
      <Tiles label={tv.map.help} testId="map-places">
        {map.places.map((place) => {
          const st = view.places[place.id];
          const unlock = placeUnlock(data, place);
          return (
            <Tile
              key={place.id}
              emoji={place.emoji}
              name={place.name}
              badge={st?.mark ?? undefined}
              locked={st?.locked && unlock ? conditionText(data, unlock) : null}
              onPick={() => go(place.id)}
              testId={`go-${place.id}`}
            />
          );
        })}
      </Tiles>
    </Frame>
  );
}

/** 창을 닫고 그 이웃에게 걸어간다(지금 있는 자리로) */
function walkToNeighbor(id: string): void {
  close();
  // 창이 닫혀 마을이 다시 움직이기 시작한 뒤에 걷는다
  setTimeout(() => walkWorldTo(neighborGoal(id)), 60);
}

/** 이웃마다 지금 있는 자리. 누르면 걸어간다(M9-40g) */
function WhereList({ state, data }: { state: GameState; data: GameData }) {
  const list = whereabouts(state, data);
  if (list.length === 0) return null;
  const { neighbors } = worldView(state, data);
  return (
    <section class="stack stack--tight" data-testid="map-neighbors">
      <h3 class="section-title">🤝 {windowText.where.title}</h3>
      <Tiles label={windowText.where.title}>
        {list.map((w) => {
          const def = data.neighborById[w.id]!;
          return (
            <Tile
              key={w.id}
              emoji={def.emoji}
              name={def.name}
              sub={w.name}
              badge={neighbors.find((n) => n.id === w.id)?.mark ?? undefined}
              onPick={() => walkToNeighbor(w.id)}
              testId={`find-${w.id}`}
            />
          );
        })}
      </Tiles>
      <p class="muted small center">{windowText.where.help}</p>
    </section>
  );
}

/** 마을을 그대로 줄여 그린 그림과 내가 서 있는 자리 */
function MiniMap(p: {
  state: GameState;
  data: GameData;
  position(): { x: number; y: number } | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const map = mapNow(p.state, p.data);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const view = worldView(p.state, p.data);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = (canvas.clientWidth * dpr) / map.width;
    canvas.width = Math.round(map.width * s);
    canvas.height = Math.round(map.height * s);
    g.setTransform(s, 0, 0, s, 0, 0);
    drawGround(g, map, view.seasonId, { x: 0, y: 0, w: map.width, h: map.height });
    drawWaves(g, map, { x: 0, y: 0, w: map.width, h: map.height }, 0);
    for (const prop of map.props) drawProp(g, prop, view.seasonId, 0, 0);
    for (const w of map.works) drawWork(g, w, view.works[w.id] ?? 'none', 0);
    for (const place of map.places)
      drawPlace(
        g,
        place,
        {
          locked: view.places[place.id]?.locked ?? false,
          lit: false,
          ...(place.art.kind === 'farm' && { plots: view.plots }),
          ...(place.art.kind === 'lot' && {
            work: view.works[place.window.site ?? ''] ?? 'none',
          }),
        },
        view.seasonId,
        0,
      );
    g.textAlign = 'center';
    g.lineWidth = 9;
    for (const { id, at } of view.neighbors) {
      const { emoji, name } = p.data.neighborById[id]!;
      g.font = '40px sans-serif';
      g.fillText(emoji, at[0], at[1] + 8);
      g.font = 'bold 27px sans-serif';
      g.strokeStyle = '#fffdf6';
      g.strokeText(name, at[0], at[1] + 36);
      g.fillStyle = '#4a3527';
      g.fillText(name, at[0], at[1] + 36);
    }
    const me = p.position();
    if (me) {
      g.font = '64px sans-serif';
      g.textAlign = 'center';
      g.fillText('📍', me.x, me.y);
    }
  }, []);
  return (
    <canvas
      ref={ref}
      class="minimap"
      style={{ aspectRatio: `${map.width} / ${map.height}` }}
      aria-hidden="true"
    />
  );
}

// ── 가방·장부 ──────────────────────────────────────────────

function OwnedTools({ state, data }: { state: GameState; data: GameData }) {
  const equipped = Object.values(state.tools.equipped);
  return (
    <section class="stack stack--tight">
      <h3 class="section-title">🔨 {tv.bag.tools}</h3>
      <ul class="board">
        {state.tools.owned.map((id) => {
          const tool = data.toolById[id];
          return (
            <li key={id} class="board__row" data-testid={`owned-${id}`}>
              <span class="board__emoji" aria-hidden="true">
                {tool?.emoji ?? '🔨'}
              </span>
              <span class="board__name">
                {tool?.name ?? id}
                <span class="board__notes">{tool?.desc}</span>
              </span>
              {equipped.includes(id) && (
                <span class="badge badge--accent">{townText.assets.equipped}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const sumStats = (stats: Record<string, number>, prefix: string) =>
  Object.entries(stats)
    .filter(([k]) => k.startsWith(prefix))
    .reduce((n, [, v]) => n + v, 0);

function Book({ state, data }: { state: GameState; data: GameData }) {
  const [asked] = useState(() => takePrefill('book'));
  const [tab, setTab] = useState<BookTab>(asked?.tab ?? 'money');
  return (
    <Frame emoji="📒" title={windowText.book.title} testId="panel-book">
      <Tabs
        tabs={[
          { id: 'money', emoji: '💰', label: windowText.book.tabs.money },
          { id: 'clues', emoji: '📜', label: windowText.book.tabs.clues },
          { id: 'combos', emoji: '🧩', label: windowText.book.tabs.combos },
          { id: 'items', emoji: '📖', label: windowText.book.tabs.items },
          { id: 'calendar', emoji: '📅', label: windowText.book.tabs.calendar },
          { id: 'names', emoji: '🏷️', label: nameText.tab },
          { id: 'diary', emoji: '📔', label: diaryText.tab },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'clues' ? (
        <CluesView state={state} data={data} />
      ) : tab === 'combos' ? (
        <CombosView state={state} data={data} query={asked?.query} />
      ) : tab === 'items' ? (
        <CollectionBook state={state} data={data} />
      ) : tab === 'names' ? (
        <NamesView state={state} data={data} />
      ) : tab === 'diary' ? (
        <Diary state={state} data={data} />
      ) : tab === 'calendar' ? (
        <Calendar state={state} data={data} />
      ) : (
        <Ledger state={state} data={data} />
      )}
    </Frame>
  );
}

const diaryChunk = chunk(() => import('../windows/diary'));
/** 그림과 글이 커서 열 때 받는다(M9-50a) */
function Diary(p: { state: GameState; data: GameData }) {
  const diary = diaryChunk.use();
  if (diary === null || diary === 'failed') return <ChunkWait failed={diary === 'failed'} />;
  return <diary.DiaryView {...p} />;
}

function Ledger({ state, data }: { state: GameState; data: GameData }) {
  const t = townText.assets;
  const s = state.stats;
  const { day } = state.clock;
  const loan = state.bank.loan ? state.bank.loan.principal + state.bank.loan.interest : 0;
  const parts = [
    { emoji: '👛', name: t.cash, value: state.player.money },
    { emoji: '🏦', name: t.deposit, value: state.bank.deposit },
    { emoji: '📜', name: t.terms, value: termTotal(state), testId: 'assets-terms' },
    { emoji: '📦', name: t.inventory, value: inventoryValue(state, data) },
    { emoji: '🔨', name: t.tools, value: toolBookValue(state, data) },
    { emoji: '🚢', name: t.works, value: assetBookValue(state, data) },
    { emoji: '📝', name: t.loan, value: -loan, testId: 'assets-loan' },
  ].filter((x, i) => i < 2 || x.value !== 0);
  const biggest = Math.max(1, ...parts.map((x) => Math.abs(x.value)));
  return (
    <>
      <section class="stack stack--tight" data-testid="net-worth">
        <p class="center">
          {t.total}
          <br />
          <strong class="big" data-testid="net-worth-total">
            {formatMoney(netWorth(state, data))}
          </strong>
        </p>
        <ul class="bars">
          {parts.map((x) => (
            <li key={x.name}>
              <span>
                {x.emoji} {x.name}
              </span>
              <span class="bars__track" aria-hidden="true">
                <span
                  class={x.value < 0 ? 'is-debt' : ''}
                  style={{ width: `${(Math.abs(x.value) / biggest) * 100}%` }}
                />
              </span>
              <span class={x.value < 0 ? 'down' : ''} data-testid={x.testId}>
                {x.value < 0 ? '−' : ''}
                {formatMoney(Math.abs(x.value))}
              </span>
            </li>
          ))}
        </ul>
        <Help>
          <p>{t.netWorthHelp}</p>
        </Help>
      </section>
      <section class="stack stack--tight">
        <h3 class="section-title">☀️ {windowText.book.day}</h3>
        <div class="chips">
          <Chip tone="good">
            {townText.today.earned} {formatMoney(state.today.earned)}
          </Chip>
          <Chip>
            {townText.today.spent} {formatMoney(state.today.spent)}
          </Chip>
        </div>
        <SeasonLine data={data} day={day} />
        <WeatherLine data={data} fate={state.meta} day={day} />
        <SkyLine data={data} fate={state.meta} day={day} />
        <FeteLine data={data} state={state} />
        <BigLine data={data} state={state} />
        <WayLine data={data} state={state} />
        <CourtLine data={data} state={state} />
        <NightLine data={data} state={state} />
        <HappeningLine data={data} state={state} />
        <ForecastLine data={data} fate={state.meta} day={day} />
      </section>
      <section class="stack stack--tight" data-testid="book-neighbors">
        <h3 class="section-title">🤝 {tv.neighbor.title}</h3>
        <NeighborList state={state} data={data} />
      </section>
      <section class="stack stack--tight">
        <h3 class="section-title">🏅 {t.recordsTitle}</h3>
        <dl class="kv">
          <dt>{t.rounds}</dt>
          <dd>{sumStats(s, 'rounds.')}</dd>
          <dt>{t.caught}</dt>
          <dd>{sumStats(s, 'caught.')}</dd>
          <dt>{t.mined}</dt>
          <dd data-testid="stat-mined">{sumStats(s, 'mined.')}</dd>
          <dt>{t.marketIncome}</dt>
          <dd>{formatMoney(s['income.market'] ?? 0)}</dd>
          <dt>{t.interest}</dt>
          <dd>{formatMoney(s['income.interest'] ?? 0)}</dd>
          <dt>{t.quests}</dt>
          <dd data-testid="stat-quests">
            {t.questsValue(s['quests.completed'] ?? 0, s['quests.failed'] ?? 0)}
          </dd>
          <dt>{t.questIncome}</dt>
          <dd>{formatMoney(s['income.quests'] ?? 0)}</dd>
          <dt>{t.reputation}</dt>
          <dd data-testid="stat-reputation">
            {t.reputationValue(state.player.reputation, reputationTier(state, data).name)}
          </dd>
        </dl>
      </section>
    </>
  );
}

/** 말을 나눈 이웃과 지금 들은 부탁 */
function NeighborList({ state, data }: { state: GameState; data: GameData }) {
  const known = data.neighbors.people.filter((n) => talkedTo(state, n.id));
  if (known.length === 0) return <p class="muted">{tv.neighbor.met}</p>;
  const now = whereabouts(state, data);
  return (
    <ul class="plain-list stack stack--tight">
      {known.map((n) => {
        const favor = isFavorHeard(state, n) ? currentFavor(state, n) : null;
        const done = isNeighborDone(state, n);
        const here = now.find((w) => w.id === n.id);
        return (
          <li key={n.id} data-testid={`book-${n.id}`}>
            <strong>
              {n.emoji} {n.name}
            </strong>{' '}
            <Hearts state={state} data={data} id={n.id} />{' '}
            <span class="badge">
              {done
                ? `${n.reward.emoji} ${n.reward.name}`
                : tv.neighbor.step(neighborRecord(state, n.id).step, n.favors.length)}
            </span>
            {done && (
              <>
                <br />
                <span class="muted">{n.reward.text}</span>
              </>
            )}
            {favor && <FavorNeeds state={state} data={data} favor={favor} />}
            <span class="button-row">
              <span class="muted" data-testid={`where-${n.id}`}>
                📍{' '}
                {here
                  ? windowText.where.at(here.name)
                  : windowText.where.away(data.regionById[n.region]!.name)}
              </span>
              {here && (
                <button
                  type="button"
                  class="button"
                  onClick={() => walkToNeighbor(n.id)}
                  data-testid={`walk-${n.id}`}
                >
                  🚶 {windowText.where.go}
                </button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// ── 설정 ───────────────────────────────────────────────────

function ComfortSection() {
  const { store } = useGameContext();
  const [now, setNow] = useState(comfort);
  const tc = windowText.comfort;
  const change = (patch: Partial<Comfort>) => {
    const next = { ...now, ...patch };
    writeSettings(store, { comfort: next });
    applyComfort(next);
    refreshSound();
    setNow(next);
  };
  const choice = (id: string, label: string, on: boolean, patch: Partial<Comfort>) => (
    <button
      key={id}
      type="button"
      class="button"
      aria-pressed={on}
      onClick={() => change(patch)}
      data-testid={`comfort-${id}`}
    >
      {on ? '✓ ' : ''}
      {label}
    </button>
  );
  return (
    <section class="card stack" data-testid="comfort-section">
      <h2 class="card__title">👓 {tc.title}</h2>
      <p class="muted">{tc.help}</p>
      <fieldset class="choice">
        <legend>{tc.text.title}</legend>
        <div class="choice__row">
          {(['normal', 'big', 'huge'] as const).map((k) =>
            choice(`text-${k}`, tc.text[k], now.text === k, { text: k }),
          )}
        </div>
      </fieldset>
      <fieldset class="choice">
        <legend>{tc.speed.title}</legend>
        <div class="choice__row">
          {(['normal', 'slow', 'slower'] as const).map((k) =>
            choice(`speed-${k}`, tc.speed[k], now.speed === k, { speed: k }),
          )}
        </div>
      </fieldset>
      <fieldset class="choice">
        <legend>{tc.look.title}</legend>
        <div class="choice__row">
          {choice('calm', tc.look.calm, now.calm, { calm: !now.calm })}
          {choice('contrast', tc.look.contrast, now.contrast, { contrast: !now.contrast })}
        </div>
      </fieldset>
      <fieldset class="choice">
        <legend>{tc.sound.title}</legend>
        <div class="choice__row">
          {(['normal', 'soft', 'off'] as const).map((k) =>
            choice(`sound-${k}`, tc.sound[k], now.sound === k, { sound: k }),
          )}
          {now.sound !== 'off' &&
            choice('nature', tc.sound.nature, now.nature, { nature: !now.nature })}
        </div>
      </fieldset>
    </section>
  );
}

function AppSection() {
  const { installed, canInstall } = usePwa();
  const ta = tv.app;
  return (
    <section class="card stack" data-testid="app-section">
      <h2 class="card__title">📱 {ta.title}</h2>
      {installed ? (
        <p>{ta.installed}</p>
      ) : (
        <>
          <p class="muted">{ta.help}</p>
          {canInstall ? (
            <button
              type="button"
              class="button button--primary"
              onClick={() => void askInstall()}
              data-testid="app-install"
            >
              {ta.install}
            </button>
          ) : (
            <ul class="plain-list">
              <li>{ta.android}</li>
              <li>{ta.iphone}</li>
            </ul>
          )}
        </>
      )}
      <p class="muted">{isShell() ? ta.newer : ta.download}</p>
      <a
        class="button"
        href={RELEASES}
        {...(!isShell() && { target: '_blank', rel: 'noreferrer' })}
        data-testid="app-download"
      >
        ⬇️ {isShell() ? ta.newerLink : ta.downloadLink}
      </a>
    </section>
  );
}

function Menu() {
  const { openIntro } = useOverlays();
  return (
    <Frame emoji="⚙️" title={tv.menu.title} testId="panel-menu">
      <SaveMenu now={() => Date.now()} />
      <ComfortSection />
      <AppSection />
      <section class="card stack">
        <h2 class="card__title">{text.intro.againTitle}</h2>
        <p class="muted">{text.intro.againHelp}</p>
        <button type="button" class="button" onClick={openIntro} data-testid="intro-again">
          {text.intro.again}
        </button>
      </section>
      <section class="card stack">
        <h2 class="card__title">🪄 {windowText.cheat.title}</h2>
        <p class="muted">{windowText.cheat.link}</p>
        <button
          type="button"
          class="button"
          onClick={() => open({ kind: 'panel', panel: 'cheat' })}
          data-testid="cheat-link"
        >
          {windowText.cheat.open}
        </button>
      </section>
      <PlayLogSection />
      <section class="card stack">
        <h2 class="card__title">{townText.lab.linkTitle}</h2>
        <p class="muted">{townText.lab.linkHelp}</p>
        <button
          type="button"
          class="button"
          onClick={() => open({ kind: 'panel', panel: 'lab' })}
          data-testid="lab-link"
        >
          {townText.lab.linkButton}
        </button>
      </section>
      <p class="build-info" data-testid="build-info" aria-label={text.buildInfoLabel}>
        {formatBuildInfo(buildInfo)}
      </p>
    </Frame>
  );
}
