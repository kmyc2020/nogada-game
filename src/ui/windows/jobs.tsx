/** 노가다 자리의 창: 낚시·광맥·짐·좌판·공방 */
import { useState } from 'preact/hooks';
import { seasonOf } from '../../core/calendar';
import { carryPayPerBox } from '../../core/jobs/carry';
import { hasTrick } from '../../core/fame';
import { canFishDark, nightBoatWaits } from '../../core/jobs/fishing';
import {
  haggleSlotsAt,
  makeHagglePlan,
  lotKey,
  shopExtraCustomers,
  type HaggleLotKey,
} from '../../core/jobs/haggle';
import { isSpoiled, quoteSale } from '../../core/market';
import {
  isQuickUnlocked,
  masteryLevel,
  masteryXp,
  nextMasteryLevel,
  quickExpectation,
  quickLevel,
  recentRounds,
} from '../../core/mastery';
import { firstRoundRate } from '../../core/variety';
import { happeningDef, isTwisted } from '../../core/happenings';
import { isUnlocked, statValue } from '../../core/progression';
import { hoursLeft, itemCount } from '../../core/selectors';
import type { GameState } from '../../core/state';
import { STAT } from '../../core/statIds';
import { storageCapacity, storageFree, storageUsed } from '../../core/storage';
import { craftBatches, craftBlock, usableQty } from '../../core/workshop';
import { isJobClosedByWeather, weatherOn } from '../../core/world';
import type { GameData } from '../../data';
import { PALACE } from '../../data/palace';
import { readSettings } from '../../store/settings';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { windowText } from '../windowText';
import { SailOpen } from './sail';
import { effectiveDisplay, useJobs, type RoundChoice } from '../village/jobs';
import {
  Chip,
  conditionText,
  Detail,
  FindOdds,
  itemEmoji,
  lotGrade,
  LegendOdds,
  lotName,
  Meter,
  Tile,
  Tiles,
  type WindowProps,
} from '../village/kit';
import { townText } from '../townText';
import { LordPanel } from './lord';
import { PalaceGate } from './palace';

const t = text.work;
const tj = windowText.job;

/** 노가다 자리 공통: 칩 줄 → (고를 것) → 큰 시작 단추 → 숙련·빠른 작업 */
function StartBar(p: {
  state: GameState;
  data: GameData;
  jobId: string;
  siteId: string | null;
  label: string;
  /** 시작할 수 없는 까닭(없으면 시작 가능) */
  block?: string | null;
  blockTestId?: string;
  choice?: RoundChoice;
  testId: string;
}) {
  const jobs = useJobs();
  const job = p.data.jobById[p.jobId]!;
  const night = nightBoatWaits(p.state, p.data, p.jobId);
  const noTime = !night && hoursLeft(p.state, p.data) < job.hours;
  const off = jobs.busy || !p.siteId || !!p.block || noTime;
  const fresh = firstRoundRate(p.state, p.data, p.jobId);
  return (
    <>
      <TodayTwist state={p.state} data={p.data} siteId={p.siteId} />
      {p.siteId && !p.block && (
        <LegendOdds
          state={p.state}
          data={p.data}
          jobId={p.jobId}
          siteId={p.siteId}
          bait={p.choice?.bait ?? null}
        />
      )}
      {fresh > 0 && !p.block && !noTime && (
        <p class="notice notice--good" data-testid="first-round">
          ☀️ {t.firstRound(Math.round(fresh * 100))}
        </p>
      )}
      {night && !p.block && (
        <p class="notice notice--good" data-testid="night-boat">
          🏮 {t.nightBoat}
        </p>
      )}
      {(p.block || noTime) && (
        <p class="notice notice--warn" data-testid={p.block ? p.blockTestId : 'no-time'}>
          {p.block ?? t.noTime}
        </p>
      )}
      <FindOdds
        state={p.state}
        data={p.data}
        jobId={p.jobId}
        extra={p.data.jobs.fishing.baits.find((b) => b.item === p.choice?.bait)?.luck ?? 0}
      />
      <div class="start-bar">
        <button
          type="button"
          class="button button--primary button--go"
          disabled={off}
          onClick={() => p.siteId && jobs.start(p.jobId, p.siteId, p.choice)}
          data-testid={p.testId}
        >
          {job.emoji} {p.label}
          <small>{night ? t.nightFree : tj.hours(job.hours)}</small>
        </button>
        <button
          type="button"
          class="button button--round"
          onClick={() => jobs.openGuide(p.jobId)}
          aria-label={t.howTo}
          data-testid={`guide-${p.jobId}`}
        >
          ?
        </button>
      </div>
      <Mastery
        state={p.state}
        data={p.data}
        jobId={p.jobId}
        siteId={p.siteId}
        hours={job.hours}
        disabled={off || night}
      />
    </>
  );
}

/** 오늘의 일로 판이 바뀌는 자리면 무엇이 다른지 알린다(M8-01) */
function TodayTwist(p: { state: GameState; data: GameData; siteId: string | null }) {
  const def = happeningDef(p.state, p.data);
  if (!def || !p.siteId || !isTwisted(p.state, p.data, p.siteId)) return null;
  const { twist } = text.village.happening;
  return (
    <p class="notice" data-testid="today-twist">
      <strong>
        {def.emoji} {def.name}
      </strong>{' '}
      {twist[def.play.kind as keyof typeof twist]}
    </p>
  );
}

const approx = (n: number) => Math.round(n * 10) / 10;

/** 숙련 별과 빠른 작업(M2-09) */
function Mastery(p: {
  state: GameState;
  data: GameData;
  jobId: string;
  siteId: string | null;
  hours: number;
  disabled: boolean;
}) {
  const { state, data, jobId, siteId } = p;
  const jobs = useJobs();
  const levels = data.masteryLevelsByJob[jobId] ?? [];
  if (levels.length === 0) return null;
  const level = masteryLevel(state, data, jobId);
  const next = nextMasteryLevel(state, data, jobId);
  const xp = masteryXp(state, jobId);
  const base = level > 0 ? levels[level - 1]!.xp : 0;
  const quickAt = quickLevel(data, jobId);
  const open = isQuickUnlocked(state, data, jobId);
  const expect = siteId && open ? quickExpectation(state, data, jobId, siteId) : null;
  return (
    <div class="mastery" data-testid={`mastery-${jobId}`}>
      <div class="mastery__row" data-testid="mastery-level">
        <span class="mastery__stars" aria-label={levels[level - 1]?.name ?? t.masteryNone}>
          {levels.map((l, i) => (
            <span key={l.name} class={i < level ? '' : 'is-off'}>
              ⭐
            </span>
          ))}
        </span>
        <strong>{levels[level - 1]?.name ?? t.mastery}</strong>
        <span class="muted">{next ? tj.left(next.xp - xp) : tj.master}</span>
      </div>
      <Meter
        value={next ? xp - base : 1}
        max={next ? next.xp - base : 1}
        label={t.mastery}
        tone="good"
      />
      {quickAt && !open && (
        <p class="muted small" data-testid="quick-locked">
          ⚡ {t.quickLocked(quickAt.name, quickAt.xp)}
        </p>
      )}
      {open && siteId && !expect && (
        <p class="muted small" data-testid="quick-need">
          ⚡{' '}
          {t.quickNeedRecent(
            recentRounds(state, jobId, siteId).length,
            data.mastery.quick.minRecent,
          )}
        </p>
      )}
      {expect && siteId && (
        <div class="quick">
          <button
            type="button"
            class="button"
            disabled={p.disabled}
            onClick={() => jobs.quick(jobId, siteId)}
            data-testid={`quick-${jobId}`}
          >
            ⚡ {t.quick(p.hours)}
          </button>
          <span class="quick__get" data-testid="quick-preview">
            {[...expect.items]
              .filter(([, qty]) => qty >= 0.05)
              .map(([itemId, qty]) => (
                <Chip key={itemId}>
                  {itemEmoji(data, itemId)} {approx(qty)}
                </Chip>
              ))}
            {expect.money >= 1 && <Chip>💰 {formatMoney(Math.floor(expect.money))}</Chip>}
          </span>
        </div>
      )}
    </div>
  );
}

const storageBlock = (s: GameState, d: GameData) =>
  storageFree(s, d) <= 0 ? t.storageFull(storageUsed(s, d), storageCapacity(s, d)) : null;

// ── 낚시 ───────────────────────────────────────────────────

export function FishingWindow({ state, data, place }: WindowProps) {
  const { store } = useGameContext();
  const job = data.jobs.fishing;
  const [choice, setChoice] = useState<string | null>(
    () => readSettings(store).fishingBait ?? null,
  );
  const canDark = canFishDark(state, data);
  const [dark, setDark] = useState(canDark);
  const rodId = state.tools.equipped[job.toolSlot];
  const rod = rodId ? data.toolById[rodId] : undefined;
  const baits = job.baits
    .map((b) => ({
      id: b.item,
      owned: itemCount(state, b.item),
      supply: data.supplyByItem[b.item],
    }))
    .filter((b) => b.owned > 0 || (b.supply && isUnlocked(state, data, b.supply.unlock)));
  const bait = baits.some((b) => b.id === choice && b.owned > 0) ? choice : null;
  const weather = weatherOn(data, state.meta, state.clock.day);
  const closed = isJobClosedByWeather(data, state.meta, state.clock.day, job.id)
    ? townText.world.closedNotice(`${weather.emoji} ${weather.name}`)
    : null;
  const season = seasonOf(data, state.clock.day).catches.filter((c) => c.mul > 1);
  const casts =
    job.round.casts + Math.max(0, Math.round(statValue(state, data, STAT.fishingExtraCasts)));
  const block = closed ?? storageBlock(state, data) ?? (rod ? null : text.reject['no-tool']);
  return (
    <div class="stack" data-testid="job-fishing">
      <div class="chips">
        <Chip testId="equipped-rod">
          {rod?.emoji ?? '🎣'} {rod?.name ?? t.noTool}
        </Chip>
        <Chip>🪝 {tj.casts(casts)}</Chip>
        {season.length > 0 && (
          <Chip tone="good" testId="fishing-season">
            {seasonOf(data, state.clock.day).emoji}{' '}
            {season.map((c) => data.itemById[c.item]?.name ?? c.item).join('·')}
          </Chip>
        )}
      </div>
      {baits.length > 0 && (
        <Tiles testId="fishing-bait" label={t.bait}>
          <Tile
            emoji="🪝"
            name={t.noBait}
            selected={bait === null}
            onPick={() => setChoice(null)}
            testId="bait-none"
          />
          {baits.map((b) => (
            <Tile
              key={b.id}
              emoji={itemEmoji(data, b.id)}
              grade={lotGrade(data, { itemId: b.id })}
              name={data.itemById[b.id]?.name ?? b.id}
              count={b.owned}
              selected={bait === b.id}
              disabled={b.owned <= 0}
              onPick={() => setChoice(b.id)}
              testId={`bait-${b.id}`}
            />
          ))}
        </Tiles>
      )}
      {bait && data.supplyByItem[bait] && (
        <p class="muted small center" data-testid="bait-desc">
          {data.supplyByItem[bait].desc}
        </p>
      )}
      {canDark && (
        <button
          type="button"
          class="button switch"
          aria-pressed={dark}
          onClick={() => setDark(!dark)}
          data-testid="fishing-dark"
        >
          🏮 {dark ? tj.darkOn : tj.darkOff}
        </button>
      )}
      <StartBar
        state={state}
        data={data}
        jobId={job.id}
        siteId={place.window.site!}
        label={tj.go.fishing}
        block={block}
        blockTestId={closed ? 'fishing-closed' : 'fishing-storage-full'}
        choice={{ bait, dark: canDark && dark }}
        testId="fishing-start"
      />
      <LordPanel state={state} data={data} zoneId={place.window.site!} bait={bait} />
      {place.id === 'place.dock' && <SailOpen state={state} data={data} />}
    </div>
  );
}

// ── 광맥 ───────────────────────────────────────────────────

export function MiningWindow({ state, data, place }: WindowProps) {
  const job = data.jobs.mining;
  const layer = data.layerById[place.window.site!]!;
  const strokes =
    (layer.strokes ?? job.params.strokes) +
    Math.round(statValue(state, data, STAT.miningExtraStrokes));
  const lantern = Math.round(statValue(state, data, STAT.miningLantern));
  const helmets = Math.round(statValue(state, data, STAT.miningHelmets));
  const dynamite = itemCount(state, job.params.blastItem);
  const props = itemCount(state, job.params.propItem);
  return (
    <div class="stack" data-testid="job-mining">
      <div class="chips" data-testid="mining-gear">
        <Chip>⛏️ {tj.strokes(strokes)}</Chip>
        {lantern > 0 && <Chip>🪔 {tj.lantern(lantern)}</Chip>}
        {helmets > 0 && <Chip>⛑️ {tj.helmet(helmets)}</Chip>}
        {props > 0 && <Chip>🪵 {tj.props(props)}</Chip>}
        {dynamite > 0 && <Chip>🧨 {tj.dynamite(dynamite)}</Chip>}
      </div>
      <StartBar
        state={state}
        data={data}
        jobId={job.id}
        siteId={layer.id}
        label={tj.go.mining}
        block={storageBlock(state, data)}
        blockTestId="mining-storage-full"
        testId="mining-start"
      />
    </div>
  );
}

// ── 물질 ───────────────────────────────────────────────────

export function DiveWindow({ state, data, place }: WindowProps) {
  const job = data.jobs.dive;
  const toolId = state.tools.equipped[job.toolSlot];
  const tool = toolId ? data.toolById[toolId] : undefined;
  return (
    <div class="stack" data-testid="job-dive">
      <div class="chips" data-testid="dive-gear">
        <Chip>
          {tool?.emoji ?? '🥽'} {tool?.name ?? t.noTool}
        </Chip>
        <Chip>💨 {tj.breath(Math.floor(statValue(state, data, STAT.diveBreath)))}</Chip>
        <Chip>
          🌊 {tj.dives(job.params.dives + Math.round(statValue(state, data, STAT.diveExtraDive)))}
        </Chip>
      </div>
      <StartBar
        state={state}
        data={data}
        jobId={job.id}
        siteId={place.window.site!}
        label={tj.go.dive}
        block={storageBlock(state, data)}
        blockTestId="dive-storage-full"
        testId="dive-start"
      />
      {place.id === PALACE.place && <PalaceGate state={state} data={data} />}
    </div>
  );
}

// ── 짐 나르기 ──────────────────────────────────────────────

export function CarryWindow({ state, data }: WindowProps) {
  const job = data.jobs.carry;
  const errands = job.errands.filter((e) => e.region === state.player.regionId);
  const [picked, setPicked] = useState<string | null>(null);
  const open = errands.filter((e) => isUnlocked(state, data, e.unlock));
  const chosen = errands.find((e) => e.id === picked) ?? open.at(-1) ?? errands[0]!;
  const ok = open.includes(chosen);
  const payOf = (e: (typeof errands)[number]) => carryPayPerBox(state, data, e.payPerBox);
  // 겹지게(명장 시험)
  const more = Math.round(statValue(state, data, STAT.carryExtraBox));
  return (
    <div class="stack" data-testid="job-carry">
      <div class="chips">
        <Chip testId="carry-capacity">
          {tj.capacity(statValue(state, data, STAT.carryCapacity))}
        </Chip>
      </div>
      <Tiles label={t.errand} testId="carry-errands">
        {errands.map((e) => (
          <Tile
            key={e.id}
            emoji={e.emoji}
            name={e.name.split(' (')[0]!}
            count={tj.boxes(e.boxes + more)}
            sub={tj.perBox(payOf(e))}
            locked={open.includes(e) ? null : conditionText(data, e.unlock)}
            selected={chosen.id === e.id}
            onPick={() => setPicked(e.id)}
            testId={`errand-${e.id}`}
          />
        ))}
      </Tiles>
      {ok && (
        <p class="muted center">
          {chosen.emoji} {chosen.name}
          <br />
          💰 {formatMoney((chosen.boxes + more) * payOf(chosen))}{' '}
          <strong class="up">
            {tj.bonus(
              Math.round((chosen.boxes + more) * payOf(chosen) * job.params.fullBonusRatio),
            )}
          </strong>
        </p>
      )}
      <StartBar
        state={state}
        data={data}
        jobId={job.id}
        siteId={ok ? chosen.id : null}
        label={tj.go.carry}
        block={ok ? null : conditionText(data, chosen.unlock)}
        testId="carry-start"
      />
    </div>
  );
}

// ── 좌판 흥정 ──────────────────────────────────────────────

/** 진열로 고를 수 있는 묶음(상하지 않은 것), 지금 장터 값이 비싼 것부터 */
function sellLots(s: GameState, d: GameData) {
  return s.inventory
    .filter((l) => l.qty > 0 && !isSpoiled(d, l.itemId, l.age))
    .map((l) => ({
      ...l,
      price: Math.round(quoteSale(s, d, l.itemId, l.age, 1, undefined, l.quality).firstUnit),
    }))
    .sort((a, b) => b.price - a.price || a.age - b.age);
}

/** 좌판과 가게에서 직접 팔기가 함께 쓴다 */
export function HagglePanel({
  state,
  data,
  stallId,
}: {
  state: GameState;
  data: GameData;
  stallId: string;
}) {
  const { store } = useGameContext();
  const job = data.jobs.haggle;
  const [choice, setChoice] = useState<HaggleLotKey[] | null>(
    () => readSettings(store).haggleDisplay ?? null,
  );
  const lots = sellLots(state, data);
  const slots = haggleSlotsAt(state, data, stallId);
  const keyOf = ({ itemId, age, quality }: HaggleLotKey) => ({ itemId, age, quality });
  const display = effectiveDisplay(choice, lots, slots, () => lots.slice(0, slots).map(keyOf));
  const on = new Set(display.map(lotKey));
  const toggle = (lot: HaggleLotKey) => {
    const k = lotKey(lot);
    if (on.has(k)) setChoice(display.filter((d) => lotKey(d) !== k));
    else if (display.length < slots) setChoice([...display, keyOf(lot)]);
  };
  // 귀한 것 모으는 이(M8-07d)가 온다는 소문은 진열을 고를 때 들린다
  const collector = makeHagglePlan(
    state,
    data,
    stallId,
    state.clock.day,
    state.clock.hour,
  ).customers.some((c) => c.rareOnly);
  const [lo, hi] = job.params.customers;
  const extra =
    Math.round(statValue(state, data, STAT.haggleCustomers)) + shopExtraCustomers(data, stallId);
  const a = Math.max(1, lo + extra);
  const b = Math.max(1, hi + extra);
  return (
    <div class="stack" data-testid="job-haggle">
      <div class="chips" data-testid="haggle-slots">
        <Chip>🧑‍🤝‍🧑 {tj.customers(a === b ? `${a}` : `${a}~${b}`)}</Chip>
        <Chip tone={display.length > 0 ? 'good' : 'warn'}>
          🧺 {tj.pickGoods(display.length, slots)}
        </Chip>
      </div>
      {collector && (
        <p class="notice notice--celebrate" data-testid="haggle-collector">
          💎 {text.village.plates.collector}
        </p>
      )}
      {lots.length === 0 ? (
        <p class="empty" data-testid="display-empty">
          {t.displayEmpty}
        </p>
      ) : (
        <Tiles testId="haggle-display" label={t.displayLegend(display.length, slots)}>
          {lots.map((lot) => (
            <Tile
              key={lotKey(lot)}
              emoji={itemEmoji(data, lot.itemId)}
              grade={lotGrade(data, lot)}
              name={lotName(data, lot)}
              count={lot.qty}
              sub={formatMoney(lot.price)}
              selected={on.has(lotKey(lot))}
              disabled={!on.has(lotKey(lot)) && display.length >= slots}
              onPick={() => toggle(lot)}
              testId={`display-${lot.itemId}-${lot.age}`}
            />
          ))}
        </Tiles>
      )}
      <StartBar
        state={state}
        data={data}
        jobId={job.id}
        siteId={stallId}
        label={data.stallById[stallId]?.shop ? tj.go.shop : tj.go.stall}
        block={display.length === 0 && lots.length > 0 ? t.displayNeed : null}
        choice={{ display }}
        testId="haggle-start"
      />
    </div>
  );
}

export function StallWindow({ state, data, place }: WindowProps) {
  return <HagglePanel state={state} data={data} stallId={place.window.site!} />;
}

// ── 공방 ───────────────────────────────────────────────────

export function WorkshopWindow({ state, data }: WindowProps) {
  const job = data.jobs.workshop;
  const recipes = job.recipes
    .filter(
      (r) =>
        !r.deprecated && r.region === state.player.regionId && isUnlocked(state, data, r.unlock),
    )
    .map((r) => ({ recipe: r, block: craftBlock(state, data, r.id) }));
  const [picked, setPicked] = useState<string | null>(null);
  const chosen =
    recipes.find((r) => r.recipe.id === picked) ?? recipes.find((r) => !r.block) ?? recipes[0];
  if (!chosen) return <p class="empty">{text.village.locked}</p>;
  const { recipe, block } = chosen;
  const slot = data.slotById[recipe.facility];
  const batches = craftBatches(state, data, recipe);
  const reason =
    block === 'no-facility'
      ? t.noFacility(slot?.name ?? '')
      : block === 'not-enough-items'
        ? t.noInputs
        : block
          ? text.reject[block]
          : null;
  return (
    <div class="stack" data-testid="job-workshop">
      <Tiles label={t.recipe} testId="recipes">
        {recipes.map(({ recipe: r, block: b }) => (
          <Tile
            key={r.id}
            emoji={itemEmoji(data, r.output.item)}
            grade={lotGrade(data, { itemId: r.output.item })}
            name={data.itemById[r.output.item]?.name ?? r.name}
            sub={
              b === 'no-facility' ? (
                <>🔒 {data.slotById[r.facility]?.name}</>
              ) : b ? (
                t.noInputs
              ) : (
                r.inputs.map((x) => `${itemEmoji(data, x.item)}${x.qty}`).join(' ')
              )
            }
            tone="muted"
            selected={recipe.id === r.id}
            onPick={() => setPicked(r.id)}
            testId={`recipe-${r.id}`}
          />
        ))}
      </Tiles>
      <Detail
        emoji={itemEmoji(data, recipe.output.item)}
        grade={lotGrade(data, { itemId: recipe.output.item })}
        title={recipe.name}
        testId="recipe-detail"
        still
      >
        <div class="craft">
          {recipe.inputs.map((i) => {
            const have = usableQty(state, data, i.item);
            return (
              <Chip key={i.item} tone={have >= i.qty ? 'good' : 'warn'}>
                {itemEmoji(data, i.item)} {data.itemById[i.item]?.name} {have}/{i.qty}
              </Chip>
            );
          })}
          <span aria-hidden="true">➜</span>
          <Chip>
            {itemEmoji(data, recipe.output.item)} ×{recipe.output.qty * Math.max(1, batches)}
          </Chip>
        </div>
      </Detail>
      {hasTrick(state, data, job.id, 3) && !state.today.named && (
        <p class="notice notice--good" data-testid="workshop-naming">
          ✒️ {townText.smith.naming}
        </p>
      )}
      <StartBar
        state={state}
        data={data}
        jobId={job.id}
        siteId={recipe.id}
        label={t.workshopTitle}
        block={reason}
        blockTestId="workshop-block"
        testId="workshop-start"
      />
    </div>
  );
}
