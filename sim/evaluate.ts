/**
 * 몬테카를로 집계와 목표치 판정.
 * runSim → 봇 × 숙련 × 시드 실행 결과, evaluate → targets.json 판정(하나라도 어기면 실패).
 */
import type { GameData } from '../src/data';
import { referencePrice } from '../src/core/market';
import { expectedSlotSales } from '../src/core/shop';
import { createInitialState } from '../src/core/state';
import {
  jobHourly,
  RECOVERY_BANKRUPT_DAY,
  RECOVERY_WATCH_DAYS,
  rodPaybacks,
  totalIncome,
  runOne,
  type RunRecord,
} from './run';
import { hireGain } from './tradeBot';
import { BOT_IDS, type BotId, type Profile, type Target } from './schema';

export interface SimOptions {
  seeds: number;
  days: number;
  profiles: Profile[];
  bots?: readonly BotId[];
  /** 봇별 시드 수(없으면 seeds). 빠른 모드에서 보조 봇을 줄일 때 */
  seedsByBot?: Partial<Record<BotId, number>>;
  /** 파산 복구 측정 시드 수(없으면 seeds) */
  recoverySeeds?: number;
  /** 엔딩까지 길게 돌릴 실행(M6-07). 없으면 엔딩 목표는 재지 않는다 */
  endings?: readonly { bot: BotId; profile: string; seeds: number; days: number }[];
  /** 노가다별 시간당 수입을 잴 판 수 */
  hourlyRounds?: number;
}

export interface HourlyRow {
  profile: string;
  gradeId: string;
  jobId: string;
  siteId: string;
  valuePerHour: number;
}

export interface SimResult {
  options: { seeds: number; days: number };
  runs: RunRecord[];
  hourly: HourlyRow[];
  rodPaybacks: ReturnType<typeof rodPaybacks>;
  /** 파산 복구 측정(균형형, RECOVERY_BANKRUPT_DAY일 아침에 파산) */
  recovery: RunRecord[];
  /** 엔딩까지 길게 돌린 실행 */
  endings: RunRecord[];
}

type RunTask = Parameters<typeof runOne>[1];

/** 돌릴 실행 목록: 봇 × 숙련 × 시드, 그 뒤에 파산 복구 */
export function simTasks(opts: SimOptions): {
  runs: RunTask[];
  recovery: RunTask[];
  endings: RunTask[];
} {
  const runs: RunTask[] = [];
  const recovery: RunTask[] = [];
  for (const profile of opts.profiles) {
    for (const bot of opts.bots ?? BOT_IDS) {
      for (let k = 0; k < (opts.seedsByBot?.[bot] ?? opts.seeds); k++) {
        runs.push({ bot, profile, seed: `sim-${k}`, days: opts.days });
      }
    }
  }
  for (const profile of opts.profiles) {
    for (let k = 0; k < (opts.recoverySeeds ?? opts.seeds); k++) {
      recovery.push({
        bot: 'balanced',
        profile,
        seed: `sim-${k}`,
        days: RECOVERY_BANKRUPT_DAY + RECOVERY_WATCH_DAYS - 1,
        bankruptOnDay: RECOVERY_BANKRUPT_DAY,
      });
    }
  }
  const endings = (opts.endings ?? []).flatMap((e) => {
    const profile = opts.profiles.find((p) => p.id === e.profile);
    if (!profile) return [];
    return Array.from({ length: e.seeds }, (_, k) => ({
      bot: e.bot,
      profile,
      seed: `sim-${k}`,
      days: e.days,
    }));
  });
  return { runs, recovery, endings };
}

/** 투자를 따지지 않아 금방 도는 봇(하루 셈이 다른 봇의 1/3쯤) */
const LIGHT_BOTS: readonly BotId[] = ['labor', 'saver', 'random'];
const taskCost = (t: RunTask) => t.days * (LIGHT_BOTS.includes(t.bot) ? 1 : 3);

/** 일감을 count개 몫으로 고르게 나눈다: 오래 걸리는 것부터 가장 한가한 몫에. [몫] → 실행 번호들 */
export function dealTasks(tasks: readonly RunTask[], count: number): number[][] {
  const shares = Array.from({ length: count }, () => ({ load: 0, ids: [] as number[] }));
  const costs = tasks.map(taskCost);
  const order = tasks.map((_, i) => i).sort((a, b) => costs[b]! - costs[a]! || a - b);
  for (const i of order) {
    const least = shares.reduce((a, b) => (b.load < a.load ? b : a));
    least.load += costs[i]!;
    least.ids.push(i);
  }
  return shares.map((s) => s.ids);
}

/** 전체 실행을 count개로 나눈 index번째 몫(실행 번호 → 기록). 실행끼리 독립이라 나눠 돌려도 결과가 같다 */
export function runShard(
  data: GameData,
  opts: SimOptions,
  index: number,
  count: number,
): [number, RunRecord][] {
  const { runs, recovery, endings } = simTasks(opts);
  const all = [...runs, ...recovery, ...endings];
  return dealTasks(all, count)[index]!.map((i) => [i, runOne(data, all[i]!)]);
}

/** 봇 실행과 상관없이 데이터만으로 재는 표 */
export function measureStatic(
  data: GameData,
  opts: SimOptions,
): Pick<SimResult, 'hourly' | 'rodPaybacks'> {
  const hourly: HourlyRow[] = [];
  const rounds = opts.hourlyRounds ?? 60;
  if (rounds === 0) return { hourly, rodPaybacks: [] };
  for (const profile of opts.profiles) {
    for (const grade of data.grades) {
      for (const row of jobHourly(data, profile, grade.id, rounds)) {
        hourly.push({ profile: profile.id, gradeId: grade.id, ...row });
      }
    }
  }
  return { hourly, rodPaybacks: opts.profiles.flatMap((p) => rodPaybacks(data, p)) };
}

/** records를 주면(나눠 돌린 결과) 그것으로 집계하고, 없으면 여기서 다 돌린다 */
export function runSim(
  data: GameData,
  opts: SimOptions,
  records: [number, RunRecord][] = runShard(data, opts, 0, 1),
  table = measureStatic(data, opts),
): SimResult {
  const all = [...records].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
  const tasks = simTasks(opts);
  const n = tasks.runs.length;
  const m = n + tasks.recovery.length;
  return {
    options: { seeds: opts.seeds, days: opts.days },
    runs: all.slice(0, n),
    recovery: all.slice(n, m),
    endings: all.slice(m),
    ...table,
  };
}

// ── 통계 ────────────────────────────────────────────────

/** 분위수(선형 보간). 무한대(도달 못 함)는 그대로 크게 취급한다 */
export function quantile(values: readonly number[], q: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo]!;
  const b = sorted[hi]!;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return lo === hi ? a : b;
  return a + (b - a) * (pos - lo);
}

export function group(result: SimResult, bot: BotId, profile: string): RunRecord[] {
  return result.runs.filter((r) => r.bot === bot && r.profile === profile);
}

/** 등급에 처음 오른 날(못 오르면 Infinity) */
export const gradeDay = (r: RunRecord, gradeId: string) => r.gradeDays[gradeId] ?? Infinity;

export const finalNetWorth = (r: RunRecord) => r.netWorthByDay[r.netWorthByDay.length - 1] ?? 0;

export const interestShare = (r: RunRecord) => {
  const total =
    r.incomeMarket +
    r.incomeWage +
    r.incomeInterest +
    r.incomeQuests +
    r.incomeHaggle +
    r.incomeShop;
  return total > 0 ? r.incomeInterest / total : 0;
};

/** 교역 차익(산 값·운임·여기서 팔았을 때의 값을 뺀 몫) ÷ 그 등급에 오른 뒤 번 돈. 못 오르면 NaN */
export const tradeShare = (r: RunRecord, gradeId: string): number => {
  const before = r.incomeAtGrade[gradeId];
  if (before === undefined) return NaN;
  const income = totalIncome(r) - before;
  return income > 0 ? r.tradeProfit / income : NaN;
};

/** 그 등급에 오른 뒤 하루 순자산 증가 ÷ 오르기 전 열흘의 하루 증가. 앞뒤로 열흘이 안 되면 NaN */
export const incomeGrowth = (r: RunRecord, gradeId: string): number => {
  const day = gradeDay(r, gradeId);
  if (!Number.isFinite(day) || day < 12 || r.netWorthByDay.length < day + 10) return NaN;
  const n = r.netWorthByDay;
  const before = (n[day - 2]! - n[day - 12]!) / 10;
  const after = (n[n.length - 1]! - n[day - 1]!) / (n.length - day);
  return before > 0 ? after / before : NaN;
};

/** 엔딩 실행의 완공일(못 가면 Infinity) */
export const endingDays = (result: SimResult, bot: BotId, profile: string): number[] =>
  result.endings
    .filter((r) => r.bot === bot && r.profile === profile)
    .map((r) => r.endingDay ?? Infinity);

/** 그 등급에 오른 뒤 번 돈(교역에 쓴 돈을 뺌) 가운데 노가다로 거둔 것이 아닌 몫 */
export const capitalShare = (r: RunRecord, gradeId: string): number => {
  const before = r.incomeAtGrade[gradeId];
  const day = gradeDay(r, gradeId);
  if (before === undefined || r.laborByDay.length < day + 10) return NaN;
  const income = totalIncome(r) + r.works.dividend - before;
  const labor = r.laborByDay.slice(day - 1).reduce((n, v) => n + v, 0);
  return income > 0 ? Math.max(0, 1 - labor / income) : NaN;
};

/** 채취 일터마다 첫 일꾼의 회수 기간(일). 철마다 따로 잰다 */
export function hirePaybacks(data: GameData): { siteId: string; day: number; payback: number }[] {
  const { seasonLength, seasons } = data.game.calendar;
  const home = data.regions[0]!.id;
  return data.workers.sites
    .filter((s) => !s.deprecated && s.kind === 'gather')
    .flatMap((site) =>
      seasons.map((_, i) => {
        const day = i * seasonLength + 1;
        const gain = hireGain(data, site, 0, day, home);
        return { siteId: site.id, day, payback: gain > 0 ? site.hireFee / gain : Infinity };
      }),
    );
}

/** 판정에 쓰는 두 번째 등급(M1: G2) */
export function secondGradeId(data: GameData): string {
  const sorted = [...data.grades].sort((a, b) => a.order - b.order);
  return (sorted[1] ?? sorted[0]!).id;
}

/** 가격-이익 곡선을 볼 배율(시세 대비 0.5~3배) */
const SHOP_RATIOS = Array.from({ length: 51 }, (_, i) => 0.5 + i * 0.05);

/**
 * 가게 가격-이익 곡선(M3-06): 물건·자리마다 기대 이익 = (값 − 장터에 팔 때 받을 값) × 기대 판매량.
 * 최적 배율이 양 끝이 아닌(내부 최적점) 비율과, 물건별 최적 배율.
 */
export function shopCurves(data: GameData): { itemId: string; spotId: string; best: number }[] {
  const s = createInitialState(data, { seed: 'shop-curve', now: 0 });
  const rows: { itemId: string; spotId: string; best: number }[] = [];
  for (const spot of data.shop.spots) {
    for (const item of data.items) {
      if (item.deprecated || item.keep) continue;
      const unit = referencePrice(s, data, spot.region, item.id);
      const cost = unit * (1 - data.market.fee);
      const profits = SHOP_RATIOS.map(
        (k) => (unit * k - cost) * expectedSlotSales(s, data, spot, unit, unit * k),
      );
      const best = profits.indexOf(Math.max(...profits));
      rows.push({ itemId: item.id, spotId: spot.id, best: SHOP_RATIOS[best]! });
    }
  }
  return rows;
}

export function metricValue(data: GameData, result: SimResult, t: Target): number {
  const runs =
    t.bot && t.profile
      ? group(result, t.bot, t.profile)
      : result.runs.filter(
          (r) => (!t.bot || r.bot === t.bot) && (!t.profile || r.profile === t.profile),
        );
  const g2 = secondGradeId(data);
  switch (t.metric) {
    case 'g2Day.median':
      return quantile(
        runs.map((r) => gradeDay(r, g2)),
        0.5,
      );
    case 'g2Day.p90':
      return quantile(
        runs.map((r) => gradeDay(r, g2)),
        0.9,
      );
    case 'gradeDay.median':
      return quantile(
        runs.map((r) => gradeDay(r, t.grade ?? g2)),
        0.5,
      );
    case 'gradeDay.reachRate':
      return runs.length
        ? runs.filter((r) => Number.isFinite(gradeDay(r, t.grade ?? g2))).length / runs.length
        : 0;
    case 'g2Day.reachRate':
      return runs.length
        ? runs.filter((r) => Number.isFinite(gradeDay(r, g2))).length / runs.length
        : 0;
    case 'firstFind.median':
      return quantile(
        runs.map((r) => r.firstFinds[t.rarity ?? 'rare'] ?? Infinity),
        0.5,
      );
    case 'day1Earned.median':
      return quantile(
        runs.map((r) => r.earnedByDay[0] ?? 0),
        0.5,
      );
    case 'interestShare.max':
      return Math.max(0, ...runs.map(interestShare));
    case 'recoveryDays.median':
    case 'recoveryDays.p90': {
      const days = result.recovery
        .filter((r) => !t.profile || r.profile === t.profile)
        .map((r) => r.recoveryDays ?? Infinity);
      return quantile(days, t.metric === 'recoveryDays.median' ? 0.5 : 0.9);
    }
    case 'interestShare.p90max': {
      // 봇·숙련 묶음마다 상위 10%(p90)를 보고 그중 최대 — 실행 수가 늘수록 커지는 단일 최댓값 대신
      const groups = new Map<string, number[]>();
      for (const r of runs) {
        const key = `${r.bot}|${r.profile}`;
        groups.set(key, [...(groups.get(key) ?? []), interestShare(r)]);
      }
      return Math.max(0, ...[...groups.values()].map((v) => quantile(v, 0.9)));
    }
    case 'jobHourlyRatio': {
      const rows = result.hourly.filter(
        (h) => (!t.profile || h.profile === t.profile) && (!t.grade || h.gradeId === t.grade),
      );
      // 노가다마다 가장 좋은 자리로 비교한다
      const best = new Map<string, number>();
      for (const h of rows) best.set(h.jobId, Math.max(best.get(h.jobId) ?? 0, h.valuePerHour));
      const values = [...best.values()];
      if (values.length < 2) return 1;
      const min = Math.min(...values);
      return min > 0 ? Math.max(...values) / min : Infinity;
    }
    case 'rodPayback.max':
    case 'rodPayback.min': {
      const values = result.rodPaybacks
        .filter((r) => !t.profile || r.profile === t.profile)
        .map((r) => r.payback);
      if (values.length === 0) return NaN;
      return t.metric === 'rodPayback.max' ? Math.max(...values) : Math.min(...values);
    }
    case 'invariantViolations':
      return runs.reduce((n, r) => n + r.invariantViolations.length, 0);
    case 'netWorthVsBalanced.median': {
      // 이 봇의 마지막 날(또는 atDay) 순자산 중앙값 ÷ 같은 숙련 균형형의 중앙값(전략 우위 감지)
      const worth = (r: RunRecord) =>
        t.atDay ? (r.netWorthByDay[t.atDay - 1] ?? finalNetWorth(r)) : finalNetWorth(r);
      const base = quantile(group(result, 'balanced', t.profile ?? 'normal').map(worth), 0.5);
      return base > 0 ? quantile(runs.map(worth), 0.5) / base : NaN;
    }
    case 'tradeShare.median':
      return quantile(runs.map((r) => tradeShare(r, t.grade ?? g2)).filter(Number.isFinite), 0.5);
    case 'incomeGrowth.median':
      return quantile(runs.map((r) => incomeGrowth(r, t.grade ?? g2)).filter(Number.isFinite), 0.5);
    case 'adventureShare.median':
      // 번 돈 가운데 장비·강화·준비물·동료에 쓴 몫
      return quantile(
        runs.map((r) => r.adventure.spent / Math.max(1, totalIncome(r))),
        0.5,
      );
    case 'lootVsJob.median': {
      // 탐험 한 시간의 전리품 값 ÷ 같은 실행에서 (그때 가진 도구로) 가장 잘 번 노가다 한 시간
      const jobs = [data.jobs.fishing, data.jobs.mining];
      const ratios = runs
        .filter((r) => r.adventure.hours > 0)
        .map((r) => {
          const best = Math.max(
            ...jobs.map(
              (j) => (r.roundValue[j.id] ?? 0) / Math.max(1, (r.rounds[j.id] ?? 0) * j.round.hours),
            ),
          );
          return r.adventure.lootValue / r.adventure.hours / Math.max(1, best);
        });
      return quantile(ratios, 0.5);
    }
    case 'bossTries.median':
      // 우두머리를 처음 이기기까지 도전한 횟수(탐험지를 섞어서)
      return quantile(
        runs.flatMap((r) =>
          Object.keys(r.adventure.wonDay).map((id) => r.adventure.tries[id] ?? 1),
        ),
        0.5,
      );
    case 'endingDay.median':
      return quantile(endingDays(result, t.bot ?? 'balanced', t.profile ?? 'normal'), 0.5);
    case 'lateGradeDay.median':
      // 80일 안에 다 오르지 못하는 등급은 엔딩까지 돌린 실행에서 잰다
      return quantile(
        result.endings
          .filter((r) => r.bot === t.bot && r.profile === t.profile)
          .map((r) => gradeDay(r, t.grade ?? g2)),
        0.5,
      );
    case 'endingHours.median':
      return quantile(
        result.endings
          .filter((r) => r.bot === t.bot && r.profile === t.profile)
          .map((r) => (r.endingSeconds ?? Infinity) / 3600),
        0.5,
      );
    case 'endingVsBalanced.min': {
      const profile = t.profile ?? 'normal';
      const base = quantile(endingDays(result, 'balanced', profile), 0.5);
      const others = [...new Set(result.endings.map((r) => r.bot))].filter((b) => b !== 'balanced');
      return Math.min(...others.map((b) => quantile(endingDays(result, b, profile), 0.5) / base));
    }
    case 'level.median':
      return quantile(
        runs.map((r) => r.levelByDay[Math.min(t.atDay ?? Infinity, r.levelByDay.length) - 1] ?? 0),
        0.5,
      );
    case 'endingLevel.median':
      return quantile(
        result.endings
          .filter((r) => r.bot === t.bot && r.profile === t.profile)
          .map((r) => (r.endingDay === undefined ? Infinity : r.levelByDay[r.endingDay - 1]!)),
        0.5,
      );
    case 'gradedShare.median':
      return quantile(
        result.endings
          .filter((r) => r.bot === t.bot && r.profile === t.profile)
          .map((r) => r.incomeGraded / Math.max(1, totalIncome(r))),
        0.5,
      );
    case 'capitalShare.median':
      return quantile(
        result.endings
          .filter((r) => r.bot === t.bot && r.profile === t.profile)
          .map((r) => capitalShare(r, t.grade ?? g2))
          .filter(Number.isFinite),
        0.5,
      );
    case 'hirePayback.min':
      return Math.min(...hirePaybacks(data).map((h) => h.payback));
    case 'hirePayback.max':
      return Math.max(...hirePaybacks(data).map((h) => h.payback));
    case 'shopOptimumInterior': {
      const rows = shopCurves(data);
      const lo = SHOP_RATIOS[0]!;
      const hi = SHOP_RATIOS[SHOP_RATIOS.length - 1]!;
      return rows.filter((r) => r.best > lo && r.best < hi).length / rows.length;
    }
    case 'g2DayVsBalanced.min': {
      // 무작위형을 뺀 봇마다 G2 도달일 중앙값 ÷ 균형형 중앙값의 최소(너무 빨리 오르는 전략 감지)
      const profile = t.profile ?? 'normal';
      const median = (bot: BotId) =>
        quantile(
          group(result, bot, profile).map((r) => gradeDay(r, g2)),
          0.5,
        );
      const base = median('balanced');
      // 이번 시뮬에서 돌리지 않은 봇(빠른 모드의 차입형 등)은 뺀다
      const others = BOT_IDS.filter(
        (b) => b !== 'balanced' && b !== 'random' && group(result, b, profile).length > 0,
      );
      return Math.min(...others.map((b) => median(b) / base));
    }
  }
}

export interface TargetCheck {
  target: Target;
  value: number;
  pass: boolean;
}

export const judgedFrom = (t: Target) => Math.max(t.minDays ?? 0, t.atDay ?? 0);
export const isJudged = (t: Target, days: number) => days >= judgedFrom(t);

export function evaluate(
  data: GameData,
  result: SimResult,
  targets: readonly Target[],
): TargetCheck[] {
  // 시뮬이 목표가 요구하는 기간보다 짧으면 판정하지 않는다(빠른 모드·단위 테스트)
  return targets
    .filter((t) => isJudged(t, result.options.days))
    .map((target) => {
      const value = metricValue(data, result, target);
      const pass =
        !Number.isNaN(value) &&
        (target.min === undefined || value >= target.min) &&
        (target.max === undefined || value <= target.max);
      return { target, value, pass };
    });
}
