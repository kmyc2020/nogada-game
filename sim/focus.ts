/**
 * 맞춤 시뮬(MT-02): 고른 목표에 필요한 봇·숙련·날수만 돌려, 값과 함께 얼마나 흔들리는 값인지 보인다.
 * 전체 시뮬(630회)이 끝나고서야 틀린 것을 알던 일을 막는다. 새 목표를 정하거나 수치를 고칠 때 먼저 쓴다.
 */
import type { GameData } from '../src/data';
import { createRng } from '../src/core/rng';
import { evaluate, metricValue, type SimOptions, type SimResult } from './evaluate';
import type { RunRecord } from './run';
import { BOT_IDS, profiles, type Metric, type Target } from './schema';

/** 엔딩까지 돌린 실행으로 재는 목표 */
const ENDING_METRICS: readonly Metric[] = [
  'endingDay.median',
  'lateGradeDay.median',
  'endingHours.median',
  'endingVsBalanced.min',
  'endingLevel.median',
  'gradedShare.median',
  'capitalShare.median',
];
/** 봇을 돌리지 않고 표로 재는 목표 */
const STATIC_METRICS: readonly Metric[] = [
  'jobHourlyRatio',
  'rodPayback.min',
  'rodPayback.max',
  'hirePayback.min',
  'hirePayback.max',
  'shopOptimumInterior',
];
const RESAMPLES = 200;
/** 이보다 적은 판으로는 중앙값을 믿지 않는다 */
export const FOCUS_SEEDS = 12;

const isRecovery = (t: Target) => t.metric.startsWith('recovery');
const isStatic = (t: Target) => STATIC_METRICS.includes(t.metric);
const isEnding = (t: Target) => ENDING_METRICS.includes(t.metric);

/** 전체 시뮬이 도는 날 수(엔딩까지 보는 것은 따로) */
export const FULL_DAYS = 80;

/** 고른 목표를 재는 데 필요한 만큼만 돌리는 설정 */
export function focusOptions(focused: readonly Target[], args: readonly string[]): SimOptions {
  const number = (name: string) => {
    const v = Number(args[args.indexOf(name) + 1]);
    return args.includes(name) && Number.isInteger(v) && v > 0 ? v : undefined;
  };
  const seeds = number('--seeds') ?? FOCUS_SEEDS;
  const daily = focused.filter((t) => !isStatic(t) && !isEnding(t) && !isRecovery(t));
  const late = focused.filter(isEnding);
  // minDays는 '그만큼은 돌아야 잰다'일 뿐이라, 전체 시뮬과 같은 날까지 돌려야 같은 값이 나온다
  const days =
    number('--days') ??
    Math.max(16, ...focused.map((t) => (t.minDays ? FULL_DAYS : (t.atDay ?? 0))));
  const used = new Set(focused.flatMap((t) => (t.profile ? [t.profile] : [])));
  const all = focused.some((t) => !t.profile && !isStatic(t));
  const compares = (t: Target) => t.metric.includes('VsBalanced');
  const bots = BOT_IDS.filter((b) =>
    daily.some((t) => (!t.bot && !compares(t)) || t.bot === b || compares(t)),
  );
  // 견주는 목표에서 봇을 정했으면 그 봇과 균형형만
  const needed = daily.every((t) => t.bot)
    ? bots.filter((b) => daily.some((t) => t.bot === b || (compares(t) && b === 'balanced')))
    : bots;
  const endings = new Map<string, { bot: (typeof BOT_IDS)[number]; profile: string }>();
  for (const t of late) {
    const profile = t.profile ?? 'normal';
    const list = compares(t)
      ? (['balanced', 'explorer', 'leverage', 'trader'] as const)
      : ([t.bot ?? 'balanced'] as const);
    for (const bot of list) endings.set(`${bot}|${profile}`, { bot, profile });
  }
  return {
    seeds,
    days,
    profiles: all ? profiles : profiles.filter((p) => used.has(p.id)),
    bots: needed,
    hourlyRounds: focused.some(isStatic) ? 300 : 0,
    recoverySeeds: focused.some(isRecovery) ? seeds : 0,
    endings: [...endings.values()].map((e) => ({
      ...e,
      seeds,
      days: e.profile === 'novice' ? 170 : 130,
    })),
  };
}

/** 같은 봇·숙련 안에서 다시 뽑아(부트스트랩) 이 값이 흔들리는 범위(10~90%)를 잰다 */
export function spread(data: GameData, result: SimResult, t: Target): [number, number] | null {
  if (isStatic(t)) return null;
  const rng = createRng('spread', t.id);
  const groups = (runs: readonly RunRecord[]) => {
    const by = new Map<string, RunRecord[]>();
    for (const r of runs) {
      const key = `${r.bot}|${r.profile}`;
      by.set(key, [...(by.get(key) ?? []), r]);
    }
    return [...by.values()];
  };
  const pools = {
    runs: groups(result.runs),
    recovery: groups(result.recovery),
    endings: groups(result.endings),
  };
  const draw = (list: RunRecord[][]) =>
    list.flatMap((g) => g.map(() => g[Math.floor(rng.next() * g.length)]!));
  const values = Array.from({ length: RESAMPLES }, () =>
    metricValue(
      data,
      {
        ...result,
        runs: draw(pools.runs),
        recovery: draw(pools.recovery),
        endings: draw(pools.endings),
      },
      t,
    ),
  )
    .filter((v) => !Number.isNaN(v))
    .sort((a, b) => a - b);
  if (values.length === 0) return null;
  return [values[Math.floor(values.length * 0.1)]!, values[Math.floor(values.length * 0.9)]!];
}

/** 판마다의 값(그 판 하나만으로 잰 것). 한 판으로 잴 수 없는 목표면 빈 줄 */
export function perRun(data: GameData, result: SimResult, t: Target): number[] {
  const pool = isRecovery(t) ? 'recovery' : isEnding(t) ? 'endings' : 'runs';
  if (isStatic(t) || t.metric.includes('VsBalanced')) return [];
  return result[pool]
    .filter((r) => (!t.bot || r.bot === t.bot) && (!t.profile || r.profile === t.profile))
    .map((r) =>
      metricValue(data, { ...result, runs: [], recovery: [], endings: [], [pool]: [r] }, t),
    )
    .sort((a, b) => a - b);
}

const show = (v: number) => (Number.isFinite(v) ? String(Number(v.toFixed(3))) : '못 함');

export function focusRows(
  data: GameData,
  result: SimResult,
  focused: readonly Target[],
): { rows: string[]; ok: boolean } {
  let ok = true;
  const rows = evaluate(data, result, focused).flatMap(({ target: t, value, pass }) => {
    ok &&= pass;
    const range = spread(data, result, t);
    const edge =
      range !== null &&
      ((t.min !== undefined && range[0] < t.min) || (t.max !== undefined && range[1] > t.max));
    const goal = [
      t.min === undefined ? '' : `${t.min} 이상`,
      t.max === undefined ? '' : `${t.max} 이하`,
    ];
    const verdict = pass ? (edge ? '통과(아슬아슬)' : '통과') : edge ? '실패(아슬아슬)' : '실패';
    const each = perRun(data, result, t);
    return [
      `${verdict}  ${t.label}`,
      `      값 ${show(value)}  목표 ${goal.filter(Boolean).join(' ')}${range ? `  흔들림 ${show(range[0])}~${show(range[1])}` : ''}`,
      ...(each.length > 1 ? [`      판마다 ${each.map(show).join(' ')}`] : []),
    ];
  });
  if (result.options.seeds < FOCUS_SEEDS)
    rows.push(`※ 시드 ${result.options.seeds}개로는 결정하지 않습니다(${FOCUS_SEEDS}개부터).`);
  return { rows, ok };
}
