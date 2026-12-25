/** 장터 조합: 등급 사다리와 심사. 평판은 옆 탭 */
import { useState } from 'preact/hooks';
import {
  conditionProgress,
  currentGrade,
  nextGrade,
  promotionBlock,
  unlocksBetween,
  type ConditionProgress,
  type Unlocks,
} from '../../core/progression';
import { nextReputationTier, reputationTier } from '../../core/reputation';
import type { GameState } from '../../core/state';
import { RECORD } from '../../core/statIds';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { formatKoreanNumber, formatMoney } from '../format';
import { text } from '../text.ko';
import { bossName, Chip, Help, Meter, Tabs, useSay, type WindowProps } from '../village/kit';
import { courtCalls } from '../../core/court';
import { courtText } from '../courtText';
import { CourtPanel } from './court';
import { townText } from '../townText';

const t = townText.town;
const th = text.village.hall;

export function HallWindow({ state, data }: WindowProps) {
  const [tab, setTab] = useState<'grade' | 'reputation' | 'court'>(() =>
    courtCalls(state, data) && promotionBlock(state, data) !== null ? 'court' : 'grade',
  );
  return (
    <>
      <Tabs
        tabs={[
          { id: 'grade', emoji: '🎖️', label: th.tabs.grade },
          { id: 'reputation', emoji: '💬', label: th.tabs.reputation },
          { id: 'court', emoji: '⚖️', label: courtText.tab },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'court' ? (
        <CourtPanel state={state} data={data} />
      ) : tab === 'grade' ? (
        <Grade state={state} data={data} />
      ) : (
        <Reputation state={state} data={data} />
      )}
    </>
  );
}

function Grade({ state, data }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const grade = currentGrade(state, data);
  const next = nextGrade(state, data);
  const block = promotionBlock(state, data);
  const promote = () => {
    const events = game.dispatch({ type: 'grade/promote' });
    if (rejected(events)) return;
    const done = events.find((e) => e.type === 'grade/promoted');
    if (done?.type !== 'grade/promoted') return;
    say({
      message: t.promoted(data.gradeById[done.gradeId]?.name ?? done.gradeId),
      lines: describeUnlocks(done.unlocks, data),
      celebrate: true,
    });
  };
  const opens = next
    ? describeUnlocks(
        unlocksBetween(state, { ...state, player: { ...state.player, gradeId: next.id } }, data),
        data,
      )
    : [];
  return (
    <section class="stack" data-testid="grade-card">
      <ol class="ladder">
        {data.grades.map((g) => (
          <li
            key={g.id}
            class={`ladder__step${g.order < grade.order ? ' is-past' : ''}${g.id === grade.id ? ' is-now' : ''}`}
          >
            <span aria-hidden="true">
              {g.id === grade.id ? '🧑‍🌾' : g.order < grade.order ? '✅' : '🔒'}
            </span>
            <span
              {...(g.id === grade.id
                ? { 'data-testid': 'grade-now' }
                : g.id === next?.id && { 'data-testid': 'grade-next' })}
            >
              {g.name}
            </span>
          </li>
        ))}
      </ol>
      {!next ? (
        <p class="center">{t.gradeTop}</p>
      ) : (
        <>
          <ul class="goals" data-testid="requirements">
            {conditionProgress(state, data, next.requires).map((line, i) => (
              <li key={i} class="goals__line">
                <span>
                  {line.met ? '✅' : '⬜'} {conditionLabel(line, data)}
                </span>
                <span class={line.met ? 'accent' : 'muted'}>
                  {'current' in line
                    ? t.progress(formatAmount(line), formatTarget(line))
                    : line.met
                      ? t.met
                      : ''}
                </span>
                {'current' in line && (
                  <Meter
                    value={line.current}
                    max={line.target}
                    label={conditionLabel(line, data)}
                    tone={line.met ? 'good' : 'warn'}
                  />
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            class="button button--primary button--go"
            disabled={block !== null}
            onClick={promote}
            data-testid="promote"
          >
            ⭐ {t.promote(formatMoney(next.fee))}
          </button>
          {block && block !== 'max-grade' && (
            <p class="muted small center" data-testid="promote-blocked">
              {t.blocked[block]}
            </p>
          )}
          {opens.length > 0 && (
            <div class="stack stack--tight">
              <h3 class="section-title">{t.opens}</h3>
              <div class="chips" data-testid="next-unlocks">
                {opens.map((line) => (
                  <Chip key={line}>🎁 {line}</Chip>
                ))}
              </div>
            </div>
          )}
          <Help>
            <p>{t.feeHelp}</p>
          </Help>
        </>
      )}
    </section>
  );
}

function conditionLabel(line: ConditionProgress, data: GameData): string {
  switch (line.kind) {
    case 'netWorth':
      return t.netWorth;
    case 'money':
      return t.money;
    case 'reputation':
      return t.reputationAtLeast;
    case 'stat':
      return data.statById[line.statId]?.name ?? line.statId;
    case 'record':
      return text.town.records[line.recordId] ?? line.recordId;
    case 'grade':
      return t.gradeAtLeast(data.gradeById[line.gradeId]?.name ?? line.gradeId);
    case 'boss':
      return text.town.boss(bossName(data, line.siteId));
    case 'project':
      return text.town.project(data.projectById[line.projectId]?.name ?? '');
    case 'flag':
      return t.flag;
    default:
      return t.other;
  }
}

const isMoneyLine = (line: ConditionProgress) =>
  line.kind === 'netWorth' ||
  line.kind === 'money' ||
  (line.kind === 'record' && line.recordId === RECORD.earned);
const formatAmount = (line: ConditionProgress) =>
  'current' in line
    ? isMoneyLine(line)
      ? formatKoreanNumber(Math.floor(line.current))
      : formatStat(line.current)
    : '';
const formatTarget = (line: ConditionProgress) =>
  'target' in line ? (isMoneyLine(line) ? formatMoney(line.target) : formatStat(line.target)) : '';

/** 새로 열린 것 → 알림 문구 줄 */
export function describeUnlocks(u: Unlocks, data: GameData): string[] {
  return [
    ...u.regions.map((id) => t.unlockRegion(data.regionById[id]?.name ?? id)),
    ...u.jobs.map((id) => t.unlockJob(data.jobById[id]?.name ?? id)),
    ...u.zones.map((id) => {
      if (data.layerById[id]) return t.unlockLayer(data.layerById[id].name);
      if (data.errandById[id]) return t.unlockErrand(data.errandById[id].name);
      if (data.trailById[id]) return t.unlockTrail(data.trailById[id].name);
      if (data.stallById[id]) return t.unlockStall(data.stallById[id].name);
      return t.unlockZone(data.zoneById[id]?.name ?? id);
    }),
    ...u.tools.map((id) => t.unlockTool(data.toolById[id]?.name ?? id)),
    ...u.features.map((id) => t.unlockNewFeature(t.unlockFeature[id])),
    ...u.stats.map(({ statId, from, to }) => {
      const stat = data.statById[statId];
      const fmt = stat?.unit === '냥' ? formatMoney : formatStat;
      return t.unlockStat(stat?.name ?? statId, fmt(from), fmt(to));
    }),
  ];
}

/** 능력치 값: 정수는 그대로, 아니면 소수 둘째 자리까지 */
function formatStat(value: number): string {
  return Number.isInteger(value)
    ? formatKoreanNumber(value)
    : String(Math.round(value * 100) / 100);
}

/** 평판 단계와 그 효과, 다음 단계까지 남은 평판(M2-09) */
function Reputation({ state, data }: { state: GameState; data: GameData }) {
  const tier = reputationTier(state, data);
  const next = nextReputationTier(state, data);
  const gouge = Math.round((data.jobs.haggle.params.gouge.ratio - 1) * 100);
  const rep = state.player.reputation;
  return (
    <section class="stack" data-testid="reputation-tier">
      <p class="center">
        <strong class="big">{t.reputationTier(tier.name)}</strong>
        <br />
        <span data-testid="reputation">{t.reputation(rep)}</span>
      </p>
      {next && (
        <Meter
          value={rep - tier.min}
          max={next.min - tier.min}
          label={t.reputationNext(next.name, next.min - rep)}
          tone="good"
        />
      )}
      <p class="muted center" data-testid="reputation-next">
        {next ? t.reputationNext(next.name, next.min - rep) : t.reputationTop}
      </p>
      <p>{tier.note ?? t.reputationPlain}</p>
      <Help>
        <p>{t.reputationHow(gouge)}</p>
      </Help>
    </section>
  );
}
