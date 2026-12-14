import { useState } from 'preact/hooks';
import type { GameEvent } from '../../core/events';
import { fishingPlanFor, type FishingPlan, type FishingResult } from '../../core/jobs/fishing';
import { isSpoiled } from '../../core/market';
import { isUnlocked, promotionBlock } from '../../core/progression';
import { hoursLeft } from '../../core/selectors';
import { fishingMinigame } from '../../minigames/fishing';
import { jsonEqual, useGame, useGameContext } from '../../store/useGame';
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

interface RoundSummary {
  items: { label: string; qty: number }[];
  result: FishingResult;
}

const coarsePointer = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** 일터(첫 화면): 오늘 요약·잠자기, 노가다 고르기 → 한 판 → 결과 */
export function WorkScreen() {
  const { game, data } = useGameContext();
  const v = useGame((s, d) => {
    const job = d.jobs.fishing;
    const rodId = s.tools.equipped[job.toolSlot];
    return {
      hoursLeft: hoursLeft(s, d),
      active: s.jobs.active,
      rod: rodId ? (d.toolById[rodId]?.name ?? rodId) : null,
      zones: job.zones
        .filter((z) => z.region === s.player.regionId)
        .map((z) => {
          const grade = 'grade' in z.unlock ? d.gradeById[z.unlock.grade as string] : undefined;
          return {
            id: z.id,
            name: z.name,
            unlocked: isUnlocked(s, d, z.unlock),
            lockLabel: grade ? t.zoneLocked(grade.name) : t.locked,
          };
        }),
    };
  }, jsonEqual);
  const job = data.jobs.fishing;
  const firstOpen = v.zones.find((z) => z.unlocked)?.id ?? null;
  const [zoneId, setZoneId] = useState<string | null>(firstOpen);
  const zone = v.zones.find((z) => z.id === zoneId && z.unlocked) ? zoneId : firstOpen;
  const [plan, setPlan] = useState<FishingPlan | null>(null);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const showRejection = (events: GameEvent[]) => {
    const rejected = events.find((e) => e.type === 'action/rejected');
    if (rejected) setNotice(text.reject[rejected.reason]);
    return !!rejected;
  };

  const play = () => {
    const next = fishingPlanFor(game.getState(), data);
    if (next) {
      setSummary(null);
      setNotice(null);
      setPlan(next);
    }
  };

  const start = () => {
    if (!zone) return;
    if (showRejection(game.dispatch({ type: 'job/start', jobId: job.id, zoneId: zone }))) return;
    play();
  };

  const finish = (result: FishingResult) => {
    setPlan(null);
    const events = game.dispatch({ type: 'job/complete', result });
    if (showRejection(events)) return;
    const done = events.find((e) => e.type === 'job/completed');
    if (done?.type !== 'job/completed') return;
    setSummary({
      result,
      items: done.items.map(({ itemId, qty }) => {
        const item = data.itemById[itemId];
        return { label: `${item?.emoji ?? ''} ${item?.name ?? itemId}`.trim(), qty };
      }),
    });
  };

  const canStart = !v.active && zone !== null && v.hoursLeft >= job.round.hours && !!v.rod;

  return (
    <ScreenFrame route="work">
      {notice && (
        <p class="notice" role="status" data-testid="work-notice">
          {notice}
        </p>
      )}

      {v.active && !plan && (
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

      <section class="card stack" data-testid="job-fishing">
        <h2 class="card__title">
          {job.emoji} {tf.title}
        </h2>
        <p class="muted">{t.roundInfo(job.round.seconds, job.round.hours)}</p>
        <dl class="kv">
          <dt>{t.tool}</dt>
          <dd data-testid="equipped-rod">{v.rod ?? t.noTool}</dd>
        </dl>
        <fieldset class="choice">
          <legend class="field__label">{t.zone}</legend>
          {v.zones.map((z) => (
            <label key={z.id} class={`choice__item${z.unlocked ? '' : ' is-locked'}`}>
              <input
                type="radio"
                name="fishing-zone"
                value={z.id}
                checked={zone === z.id}
                disabled={!z.unlocked}
                onChange={() => setZoneId(z.id)}
              />
              <span>{z.name}</span>
              {!z.unlocked && <span class="muted">{z.lockLabel}</span>}
            </label>
          ))}
        </fieldset>
        {v.hoursLeft < job.round.hours && <p class="muted">{t.noTime}</p>}
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            disabled={!canStart}
            onClick={start}
            data-testid="fishing-start"
          >
            {t.start(job.round.hours)}
          </button>
        </div>
        <details class="howto">
          <summary>{t.howTo}</summary>
          <ol>
            {tf.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
      </section>

      {plan && (
        <MinigamePlayer
          module={fishingMinigame}
          plan={plan}
          title={tf.title}
          help={coarsePointer() ? tf.helpTouch : tf.helpPointer}
          labels={tf.labels}
          onFinish={finish}
        />
      )}
    </ScreenFrame>
  );
}

function RoundSummaryCard({ summary }: { summary: RoundSummary }) {
  const r = summary.result;
  const fails = r.spooked + r.missed + r.broke + r.escaped;
  return (
    <section class="card stack" data-testid="round-summary" role="status">
      <h2 class="card__title">{t.resultTitle}</h2>
      {summary.items.length === 0 ? (
        <p>{t.resultNothing}</p>
      ) : (
        <ul class="plain-list" data-testid="round-items">
          {summary.items.map((item) => (
            <li key={item.label}>{t.resultItem(item.label, item.qty)}</li>
          ))}
        </ul>
      )}
      <dl class="kv">
        <dt>{t.resultCasts}</dt>
        <dd data-testid="round-casts">{r.casts}</dd>
        <dt>{t.resultFails}</dt>
        <dd>{fails === 0 ? 0 : t.resultFailDetail(r.spooked, r.missed, r.broke, r.escaped)}</dd>
      </dl>
      {summary.items.length > 0 && <p class="muted">{t.resultSell}</p>}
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
    };
  }, jsonEqual);
  const { dayStartHour, dayEndHour } = data.game.calendar;
  const total = dayEndHour - dayStartHour;
  const dayOver = v.hoursLeft < data.jobs.fishing.round.hours;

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
