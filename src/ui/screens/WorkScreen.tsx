import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { fishingPlanFor, type FishingPlan, type FishingResult } from '../../core/jobs/fishing';
import {
  miningPlanFor,
  replayMining,
  type MiningPlan,
  type MiningResult,
} from '../../core/jobs/mining';
import { isSpoiled } from '../../core/market';
import { isUnlocked, promotionBlock } from '../../core/progression';
import { hoursLeft } from '../../core/selectors';
import type { GameState } from '../../core/state';
import type { Condition, GameData } from '../../data';
import { fishingMinigame } from '../../minigames/fishing';
import { miningMinigame } from '../../minigames/mining';
import {
  appendPlayRecord,
  fishingPerf,
  makePlayRecord,
  miningPerf,
  type FishingPerf,
  type MiningPerf,
} from '../../store/playLog';
import { jsonEqual, useGame, useGameContext } from '../../store/useGame';
import { buildInfo } from '../buildInfo';
import { spoilingTomorrow } from '../components/DayReportDialog';
import { MinigamePlayer } from '../components/MinigamePlayer';
import { formatMoney } from '../format';
import { hrefOf } from '../router';
import { useOverlays } from '../uiContext';
import { text } from '../text.ko';
import { ScreenFrame } from './Screens';

const t = text.work;
const tt = text.today;
const tf = text.fishing;
const tm = text.mining;

/** 지금 하고 있는 판(노가다마다 계획·성과 모양이 다르다) */
type Playing = { kind: 'fishing'; plan: FishingPlan } | { kind: 'mining'; plan: MiningPlan };

interface RoundSummary {
  items: { label: string; qty: number }[];
  /** 노가다별 판 요약(던진 횟수·곡괭이질 등) */
  details: { label: string; value: string | number; testid?: string }[];
  nothing: string;
  sell: string;
  /** 물건 수 단위: 고기는 마리, 광석은 개 */
  itemText: (label: string, qty: number) => string;
}

interface SiteView {
  id: string;
  name: string;
  unlocked: boolean;
  lockLabel: string;
}

const coarsePointer = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

function lockLabel(d: GameData, unlock: Condition): string {
  const grade = 'grade' in unlock ? d.gradeById[unlock.grade as string] : undefined;
  return grade ? t.zoneLocked(grade.name) : t.locked;
}

function sitesFor(
  s: GameState,
  d: GameData,
  sites: readonly { id: string; name: string; region: string; unlock: Condition }[],
): SiteView[] {
  return sites
    .filter((z) => z.region === s.player.regionId)
    .map((z) => ({
      id: z.id,
      name: z.name,
      unlocked: isUnlocked(s, d, z.unlock),
      lockLabel: lockLabel(d, z.unlock),
    }));
}

/** 오늘 남은 시간으로 아무 노가다도 한 판 할 수 없는지 */
export function noRoundLeft(s: GameState, d: GameData): boolean {
  const shortest = Math.min(...d.jobList.map((j) => j.hours));
  return hoursLeft(s, d) < shortest;
}

/** 일터(첫 화면): 오늘 요약·잠자기, 노가다 고르기(낚시·광맥) → 한 판 → 결과 */
export function WorkScreen() {
  const { game, data, store } = useGameContext();
  const v = useGame((s, d) => {
    const rodId = s.tools.equipped[d.jobs.fishing.toolSlot];
    return {
      hoursLeft: hoursLeft(s, d),
      active: s.jobs.active,
      rod: rodId ? (d.toolById[rodId]?.name ?? rodId) : null,
      fishingOpen: isUnlocked(s, d, d.jobs.fishing.unlock),
      miningOpen: isUnlocked(s, d, d.jobs.mining.unlock),
      zones: sitesFor(s, d, d.jobs.fishing.zones),
      layers: sitesFor(s, d, d.jobs.mining.layers),
    };
  }, jsonEqual);
  const fishing = data.jobs.fishing;
  const mining = data.jobs.mining;
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [layerId, setLayerId] = useState<string | null>(null);
  const zone = pickSite(v.zones, zoneId);
  const layer = pickSite(v.layers, layerId);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const showRejection = (events: GameEvent[]) => {
    const rejected = events.find((e) => e.type === 'action/rejected');
    if (rejected) setNotice(text.reject[rejected.reason]);
    return !!rejected;
  };

  /** 진행 중인 판(state.jobs.active)을 띄운다 */
  const play = () => {
    const state = game.getState();
    const jobId = state.jobs.active?.jobId;
    let next: Playing | null = null;
    if (jobId === fishing.id) {
      const plan = fishingPlanFor(state, data);
      if (plan) next = { kind: 'fishing', plan };
    } else if (jobId === mining.id) {
      const plan = miningPlanFor(state, data);
      if (plan) next = { kind: 'mining', plan };
    }
    if (next) {
      setSummary(null);
      setNotice(null);
      setPlaying(next);
    }
  };

  const start = (jobId: string, siteId: string | null) => {
    if (!siteId) return;
    if (showRejection(game.dispatch({ type: 'job/start', jobId, zoneId: siteId }))) return;
    play();
  };

  const complete = (
    result: FishingResult | MiningResult,
    base: Omit<RoundSummary, 'items'>,
    record: { elapsedMs: number; perf: FishingPerf | MiningPerf },
  ) => {
    setPlaying(null);
    const before = game.getState();
    const events = game.dispatch({ type: 'job/complete', result });
    if (showRejection(events)) return;
    const done = events.find((e) => e.type === 'job/completed');
    if (done?.type !== 'job/completed') return;
    appendPlayRecord(
      store,
      makePlayRecord({
        before,
        toolSlot: data.jobById[done.jobId]?.toolSlot,
        jobId: done.jobId,
        siteId: done.zoneId,
        elapsedMs: record.elapsedMs,
        perf: record.perf,
        items: done.items,
        at: Date.now(),
        appVersion: buildInfo.version,
      }),
    );
    setSummary({
      ...base,
      items: done.items.map(({ itemId, qty }) => {
        const item = data.itemById[itemId];
        return { label: `${item?.emoji ?? ''} ${item?.name ?? itemId}`.trim(), qty };
      }),
    });
  };

  const finishFishing = (r: FishingResult, { elapsedMs }: { elapsedMs: number }) =>
    complete(
      r,
      {
        nothing: t.resultNothing,
        sell: t.resultSell,
        itemText: t.resultItem,
        details: [
          { label: t.resultCasts, value: r.casts, testid: 'round-casts' },
          {
            label: t.resultFails,
            value:
              r.missed + r.broke + r.escaped === 0
                ? 0
                : t.resultFailDetail(r.missed, r.broke, r.escaped),
          },
        ],
      },
      { elapsedMs, perf: fishingPerf(r) },
    );

  const finishMining =
    (plan: MiningPlan) =>
    (r: MiningResult, { elapsedMs }: { elapsedMs: number }) => {
      const replay = replayMining(plan, r.hits);
      const lost = replay.ok ? replay.replay.collected.length - replay.replay.kept.length : 0;
      const used = replay.ok ? replay.replay.strokesUsed : r.hits.length;
      complete(
        r,
        {
          nothing: t.miningNothing,
          sell: t.miningSell,
          itemText: t.resultItemCount,
          details: [
            {
              label: t.resultStrokes,
              value: t.strokesValue(used, plan.strokes),
              testid: 'round-strokes',
            },
            ...(replay.ok && replay.replay.rockfallAt !== null
              ? [{ label: t.resultRockfall, value: t.rockfallLost(lost), testid: 'round-rockfall' }]
              : []),
          ],
        },
        { elapsedMs, perf: miningPerf(plan, r) },
      );
    };

  const free = !v.active && !playing;

  return (
    <ScreenFrame route="work">
      {notice && (
        <p class="notice" role="status" data-testid="work-notice">
          {notice}
        </p>
      )}

      {v.active && !playing && (
        <section class="card stack notice--warn" data-testid="job-pending">
          <p>{t.pending}</p>
          <div class="button-row">
            <button type="button" class="button button--primary" onClick={play}>
              {t.resume}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => showRejection(game.dispatch({ type: 'job/cancel' }))}
            >
              {t.cancel}
            </button>
          </div>
        </section>
      )}

      <TodayCard
        onSlept={() => {
          setSummary(null);
          setNotice(null);
        }}
      />

      {summary && <RoundSummaryCard summary={summary} />}

      {v.fishingOpen && (
        <section class="card stack" data-testid="job-fishing">
          <h2 class="card__title">
            {fishing.emoji} {tf.title}
          </h2>
          <p class="muted">{t.roundInfo(fishing.round.casts, fishing.round.hours)}</p>
          <dl class="kv">
            <dt>{t.tool}</dt>
            <dd data-testid="equipped-rod">{v.rod ?? t.noTool}</dd>
          </dl>
          <SitePicker
            legend={t.zone}
            name="fishing-zone"
            sites={v.zones}
            value={zone}
            onChange={setZoneId}
          />
          {v.hoursLeft < fishing.round.hours && <p class="muted">{t.noTime}</p>}
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              disabled={!free || zone === null || v.hoursLeft < fishing.round.hours || !v.rod}
              onClick={() => start(fishing.id, zone)}
              data-testid="fishing-start"
            >
              {t.start(fishing.round.hours)}
            </button>
          </div>
          <HowTo steps={tf.steps} />
        </section>
      )}

      {v.miningOpen && (
        <section class="card stack" data-testid="job-mining">
          <h2 class="card__title">
            {mining.emoji} {tm.title}
          </h2>
          <p class="muted">{t.miningRoundInfo(mining.params.strokes, mining.round.hours)}</p>
          <SitePicker
            legend={t.layer}
            name="mining-layer"
            sites={v.layers}
            value={layer}
            onChange={setLayerId}
          />
          {v.hoursLeft < mining.round.hours && <p class="muted">{t.noTime}</p>}
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              disabled={!free || layer === null || v.hoursLeft < mining.round.hours}
              onClick={() => start(mining.id, layer)}
              data-testid="mining-start"
            >
              {t.start(mining.round.hours)}
            </button>
          </div>
          <HowTo steps={tm.steps} />
        </section>
      )}

      {playing?.kind === 'fishing' && (
        <MinigamePlayer
          module={fishingMinigame}
          plan={playing.plan}
          title={tf.title}
          help={coarsePointer() ? tf.helpTouch : tf.helpPointer}
          labels={tf.labels}
          onFinish={finishFishing}
        />
      )}
      {playing?.kind === 'mining' && (
        <MinigamePlayer
          module={miningMinigame}
          plan={playing.plan}
          title={tm.title}
          help={coarsePointer() ? tm.helpTouch : tm.helpPointer}
          labels={tm.labels}
          onFinish={finishMining(playing.plan)}
        />
      )}
    </ScreenFrame>
  );
}

/** 고른 자리가 열려 있으면 그것, 아니면 처음 열린 자리 */
function pickSite(sites: SiteView[], chosen: string | null): string | null {
  if (chosen && sites.some((z) => z.id === chosen && z.unlocked)) return chosen;
  return sites.find((z) => z.unlocked)?.id ?? null;
}

function SitePicker(props: {
  legend: string;
  name: string;
  sites: SiteView[];
  value: string | null;
  onChange(id: string): void;
}) {
  return (
    <fieldset class="choice">
      <legend class="field__label">{props.legend}</legend>
      {props.sites.map((z) => (
        <label key={z.id} class={`choice__item${z.unlocked ? '' : ' is-locked'}`}>
          <input
            type="radio"
            name={props.name}
            value={z.id}
            checked={props.value === z.id}
            disabled={!z.unlocked}
            onChange={() => props.onChange(z.id)}
          />
          <span>{z.name}</span>
          {!z.unlocked && <span class="muted">{z.lockLabel}</span>}
        </label>
      ))}
    </fieldset>
  );
}

function HowTo({ steps }: { steps: readonly string[] }) {
  return (
    <details class="howto">
      <summary>{t.howTo}</summary>
      <ol>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </details>
  );
}

function RoundSummaryCard({ summary }: { summary: RoundSummary }) {
  const ref = useRef<HTMLElement>(null);
  // 판을 시작한 카드는 아래쪽에 있을 수 있다: 결과가 보이도록 끌어올린다
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'start' });
  }, [summary]);
  return (
    <section ref={ref} class="card stack round-summary" data-testid="round-summary" role="status">
      <h2 class="card__title">{t.resultTitle}</h2>
      {summary.items.length === 0 ? (
        <p>{summary.nothing}</p>
      ) : (
        <ul class="plain-list" data-testid="round-items">
          {summary.items.map((item) => (
            <li key={item.label}>{summary.itemText(item.label, item.qty)}</li>
          ))}
        </ul>
      )}
      <dl class="kv">
        {summary.details.map((d) => [
          <dt key={`${d.label}-t`}>{d.label}</dt>,
          <dd key={`${d.label}-d`} data-testid={d.testid}>
            {d.value}
          </dd>,
        ])}
      </dl>
      {summary.items.length > 0 && <p class="muted">{summary.sell}</p>}
    </section>
  );
}

/** 오늘 카드: 남은 시간·오늘 수입과 지출·할 일 힌트·잠자기(남은 시간이 있으면 한 번 더 묻는다) */
function TodayCard({ onSlept }: { onSlept(): void }) {
  const { game, data } = useGameContext();
  const overlays = useOverlays();
  const [confirming, setConfirming] = useState(false);
  const v = useGame((s, d) => {
    const sellable = s.inventory
      .filter((lot) => !isSpoiled(d, lot.itemId, lot.age))
      .reduce((n, lot) => n + lot.qty, 0);
    return {
      day: s.clock.day,
      hoursLeft: hoursLeft(s, d),
      earned: s.today.earned,
      spent: s.today.spent,
      busy: !!s.jobs.active,
      hasReport: !!s.lastReport,
      sellable,
      spoilSoon: spoilingTomorrow(s, d),
      promotable: promotionBlock(s, d) === null,
      noRound: noRoundLeft(s, d),
    };
  }, jsonEqual);
  const { dayStartHour, dayEndHour } = data.game.calendar;
  const total = dayEndHour - dayStartHour;
  const dayOver = v.noRound;

  const sleep = () => {
    setConfirming(false);
    const events = game.dispatch({ type: 'day/sleep' });
    const settled = events.find((e) => e.type === 'day/settled');
    if (settled?.type !== 'day/settled') return;
    onSlept();
    overlays.openReport(settled.report);
  };

  return (
    <section class={`card stack${dayOver ? ' notice--warn' : ''}`} data-testid="today">
      <h2 class="card__title">{tt.title(v.day)}</h2>
      <div class="progress-line">
        <div class="row">
          <span>{tt.hours}</span>
          <span data-testid="today-hours">{tt.hoursValue(v.hoursLeft, total)}</span>
        </div>
        <progress class="progress" max={total} value={v.hoursLeft} aria-label={tt.hours} />
      </div>
      <dl class="kv">
        <dt>{tt.earned}</dt>
        <dd data-testid="today-earned">{formatMoney(v.earned)}</dd>
        <dt>{tt.spent}</dt>
        <dd>{formatMoney(v.spent)}</dd>
      </dl>
      {(v.spoilSoon > 0 || v.sellable > 0 || v.promotable) && (
        <ul class="today__hints" data-testid="today-hints">
          {v.spoilSoon > 0 && (
            <li>
              <a href={hrefOf('market')}>{tt.hintSpoil(v.spoilSoon)}</a>
            </li>
          )}
          {v.spoilSoon === 0 && v.sellable > 0 && (
            <li>
              <a href={hrefOf('market')}>{tt.hintSell(v.sellable)}</a>
            </li>
          )}
          {v.promotable && (
            <li>
              <a href={hrefOf('town')}>{tt.hintPromote}</a>
            </li>
          )}
        </ul>
      )}
      {dayOver ? <p>{tt.dayOver}</p> : <p class="muted">{tt.sleepHelp(dayStartHour)}</p>}
      {confirming ? (
        <div class="stack confirm-box" data-testid="sleep-confirm">
          <p>
            <strong>{tt.sleepConfirm(v.hoursLeft)}</strong>
          </p>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={sleep}
              data-testid="sleep-yes"
            >
              {tt.sleepYes}
            </button>
            <button type="button" class="button" onClick={() => setConfirming(false)}>
              {tt.sleepNo}
            </button>
          </div>
        </div>
      ) : (
        <div class="button-row">
          <button
            type="button"
            class={`button${dayOver ? ' button--primary' : ''}`}
            disabled={v.busy}
            onClick={() => (dayOver ? sleep() : setConfirming(true))}
            data-testid="sleep"
          >
            {tt.sleep}
          </button>
          {v.hasReport && (
            <button
              type="button"
              class="button"
              onClick={() => {
                const report = game.getState().lastReport;
                if (report) overlays.openReport(report);
              }}
              data-testid="last-report"
            >
              {tt.lastReport}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
