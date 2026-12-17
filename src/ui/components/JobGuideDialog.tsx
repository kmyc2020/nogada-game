import { jobTexts, text } from '../text.ko';
import { isTestMode } from '../testHooks';
import { Dialog } from './Dialog';

const t = text.work.guide;

/**
 * 노가다를 처음 시작할 때 안내를 띄울지. E2E(`?test=1`)에서는 주소에 `guide`가 있을 때만
 * (다른 E2E가 안내 창에 막히지 않게 — 처음 안내 `intro`와 같은 방식)
 */
export function guidesOnStart(): boolean {
  return !isTestMode() || new URLSearchParams(location.search).has('guide');
}

/**
 * 노가다 시작 전 안내(M2-15): 목표·핵심 몇 줄·조작(PC·폰)·팁, 접힌 자세한 설명.
 * `onStart`가 있으면 처음 시작할 때의 창(시작 버튼), 없으면 '하는 법'으로 다시 보는 창.
 */
export function JobGuideDialog(props: {
  jobId: string;
  emoji: string;
  onClose(): void;
  onStart?: () => void;
}) {
  const job = jobTexts[props.jobId];
  if (!job) return null;
  const g = job.guide;
  return (
    <Dialog label={t.label} testId="job-guide" onClose={props.onClose}>
      <h2 class="dialog__title">
        {props.emoji} {t.title(job.title)}
      </h2>
      <section class="guide__part">
        <h3 class="guide__head">{t.goal}</h3>
        <p data-testid="guide-goal">{g.goal}</p>
      </section>
      <section class="guide__part">
        <h3 class="guide__head">{t.points}</h3>
        <ol class="guide__list">
          {g.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      </section>
      <section class="guide__part">
        <h3 class="guide__head">{t.controls}</h3>
        <dl class="guide__controls">
          <dt>{t.pc}</dt>
          <dd>{job.helpPointer}</dd>
          <dt>{t.touch}</dt>
          <dd>{job.helpTouch}</dd>
        </dl>
      </section>
      <p class="notice guide__tip">
        <strong>{t.tip}</strong> {g.tip}
      </p>
      <details class="howto">
        <summary>{t.more}</summary>
        <ol>
          {job.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>
      {props.onStart && <p class="muted">{t.again}</p>}
      <div class="button-row">
        {props.onStart && (
          <button
            type="button"
            class="button button--primary"
            onClick={props.onStart}
            data-testid="guide-start"
            data-autofocus
          >
            {t.start}
          </button>
        )}
        <button type="button" class="button" onClick={props.onClose} data-testid="guide-close">
          {t.close}
        </button>
      </div>
    </Dialog>
  );
}
