/** 판 결과 창. 판 묶음과 함께 받는다(M9-20) */
import type { FoundItem } from '../../core/events';
import { itemUses } from '../../core/links';
import { mendTool } from '../../core/repair';
import { crossMinOf } from '../../core/road';
import { hoursLeft } from '../../core/selectors';
import { minutesLeftOf } from '../../core/time';
import { useGame, useGameContext } from '../../store/useGame';
import { text } from '../text.ko';
import { GradeDots, gradeLook, lotName, Meter, type GradeLook } from '../village/kit';
import { Dialog } from './Dialog';

const t = text.work;
const tv = text.village;

export interface RoundSummary {
  jobId: string;
  siteId: string;
  quick?: boolean;
  items: { emoji: string; label: string; qty: number; grade: GradeLook | null }[];
  /** 노가다별 판 요약(던진 횟수·곡괭이질 등) */
  details: { label: string; value: string | number; testid?: string }[];
  nothing: string;
  /** 크게 알릴 기쁜 소식(희귀 재료·우두머리) */
  cheers?: string[];
  /** 손에 넣은 귀한 것(M8-07a) */
  finds?: FoundItem[];
  /** 전설의 징조와 새로 적은 실마리(M8-07f) */
  legend?: string[];
  /** 도움말 한 줄 */
  tip?: string;
  /** 이번 판으로 얻은 경험치와 그 뒤의 레벨(M8-07b) */
  growth?: { xp: number; level: number; got: number; need: number; up: boolean } | undefined;
  /** 이번 판으로 오른 숙련 단계 */
  leveled?: string;
}

/** 귀한 것을 얻었을 때: 빛나는 카드와 쓰임새 */
function FindCard({ find }: { find: FoundItem }) {
  const { data } = useGameContext();
  const tr = text.village.rarity;
  const look = gradeLook(data, find.grade);
  const lot = { itemId: find.itemId, quality: find.quality ?? 0 };
  const uses = itemUses(data, find.itemId);
  return (
    <div class="find-card" style={{ '--grade': look.color }} data-testid="round-find">
      <span class="find-card__emoji" aria-hidden="true">
        {data.itemById[find.itemId]!.emoji}
      </span>
      <strong>{tr.got(look.name, lotName(data, lot))}</strong>
      <GradeDots grade={look} />
      {uses.length > 0 && (
        <span class="find-card__uses">
          {uses.map((u) => tr.use[u.kind](u.names.join('·'))).join(' · ')}
        </span>
      )}
    </div>
  );
}

/** 판 결과: 얻은 것을 그림으로 늘어놓는다 */
export function SummaryDialog(props: { summary: RoundSummary; onAgain(): void; onClose(): void }) {
  const { summary } = props;
  const { data, game } = useGameContext();
  const enough = useGame((s, d) =>
    s.fields.out
      ? // 숲에서는 한 판 하고도 건너갈 만큼 남아야 한다
        minutesLeftOf(s, d) >= d.jobById[summary.jobId]!.hours * 60 + crossMinOf(s, d, null)
      : hoursLeft(s, d) >= (d.jobById[summary.jobId]?.hours ?? Infinity),
  );
  const pay = summary.details.find(
    (d) => d.testid === 'round-pay' || d.testid === 'round-haggle-money',
  );
  return (
    <Dialog label={t.resultTitle} testId="round-summary" onClose={props.onClose}>
      <h2 class="dialog__title">
        {data.jobById[summary.jobId]?.emoji} {t.resultTitle}
      </h2>
      {pay && (
        <p class="loot__pay" data-testid={pay.testid}>
          💰 {pay.value}
        </p>
      )}
      {summary.finds?.map((f, i) => (
        <FindCard key={i} find={f} />
      ))}
      {summary.items.length > 0 ? (
        <ul class="loot" data-testid="round-items">
          {summary.items.map((item, i) => (
            <li
              key={item.label}
              class={`loot__item${item.grade ? ' has-grade' : ''}`}
              style={{
                animationDelay: `${i * 90}ms`,
                ...(item.grade && { '--grade': item.grade.color }),
              }}
            >
              {item.grade && <GradeDots grade={item.grade} />}
              <span class="loot__emoji" aria-hidden="true">
                {item.emoji}
              </span>
              <span>{item.label}</span>
              <strong>×{item.qty}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p class="loot__none">{summary.nothing}</p>
      )}
      {summary.cheers?.map((line) => (
        <p key={line} class="notice notice--celebrate" data-testid="round-cheer">
          {line}
        </p>
      ))}
      {summary.legend?.map((line) => (
        <p key={line} class="notice notice--legend" data-testid="round-legend">
          {line}
        </p>
      ))}
      {summary.tip && <p class="notice">💡 {summary.tip}</p>}
      {summary.leveled && (
        <p class="notice notice--celebrate" data-testid="round-leveled">
          🌟 {summary.leveled}
        </p>
      )}
      {summary.growth && (
        <div class={`growth${summary.growth.up ? ' is-up' : ''}`} data-testid="round-growth">
          <strong>{text.village.mirror.chip(summary.growth.level)}</strong>
          <Meter
            value={summary.growth.got}
            max={summary.growth.need}
            label={text.village.mirror.xp}
            tone="good"
          />
          <span>{text.village.mirror.gained(summary.growth.xp)}</span>
          {summary.growth.up && (
            <p data-testid="round-level-up">
              ⭐ {text.village.mirror.up(summary.growth.level, game.getState().self.auto)}
            </p>
          )}
        </div>
      )}
      <ul class="chips">
        {summary.details
          .filter((d) => d !== pay)
          .map((d) => (
            <li key={d.label} class="chip">
              {d.label} <strong data-testid={d.testid}>{d.value}</strong>
            </li>
          ))}
      </ul>
      <div class="button-row button-row--big">
        <button
          type="button"
          class="button button--primary"
          onClick={props.onClose}
          data-testid="round-close"
          data-autofocus
        >
          {tv.done}
        </button>
        <button
          type="button"
          class="button"
          disabled={!enough || !!mendTool(data, summary.siteId)}
          onClick={props.onAgain}
          data-testid="round-again"
        >
          {summary.jobId === data.jobs.explore.id ? tv.trail.again : tv.again}
        </button>
      </div>
    </Dialog>
  );
}
