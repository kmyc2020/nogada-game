/**
 * 플레이 기록 요약(M1-17): 내보낸 기록 파일을 노가다별로 묶어 sim/profiles.json의 추정값과 견준다.
 * 사용: npm run playlog -- <nogada-playlog-*.json>
 */
import type { PlayRecord } from '../src/store/playLog';

export interface JobSummary {
  jobId: string;
  rounds: number;
  /** 디버그를 쓴 저장에서 한 판 수(요약에는 포함) */
  debugRounds: number;
  /** 판당 실제 시간(초): 중앙값·평균 */
  secondsMedian: number;
  secondsMean: number;
  fishing?: {
    /** 걸린 고기 중 끌어올린 비율 = 잡음 / (잡음 + 끊김 + 놓침) */
    landRate: number;
    /** 입질 놓침 / 던짐 */
    missRate: number;
    meanDistance: number;
    caughtPerRound: number;
  };
  carry?: {
    /** 배달한 상자 / 진 상자 */
    deliverRate: number;
    /** 하나도 안 떨어뜨린 판 비율 */
    perfectRate: number;
    payPerRound: number;
  };
  haggle?: {
    /** 판 손님 / 온 손님 */
    dealRate: number;
    walkoutRate: number;
    /** 판 값 ÷ 장터 값 */
    premium: number;
    /** 판 값 ÷ 숨은 지불 의사 */
    wtpShare: number;
    moneyPerRound: number;
  };
  mining?: {
    /** 캔 광석 / 묻힌 광석 칸 */
    collectRate: number;
    rockfallRate: number;
    strokesUsedRate: number;
    keptPerRound: number;
  };
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: readonly number[]) => (xs.length === 0 ? 0 : sum(xs) / xs.length);
const ratio = (a: number, b: number) => (b === 0 ? 0 : a / b);

function median(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function summarizePlayLog(records: readonly PlayRecord[]): JobSummary[] {
  const byJob = new Map<string, PlayRecord[]>();
  for (const r of records) byJob.set(r.jobId, [...(byJob.get(r.jobId) ?? []), r]);
  return [...byJob.entries()].map(([jobId, rs]) => {
    const seconds = rs.map((r) => r.elapsedMs / 1000);
    const summary: JobSummary = {
      jobId,
      rounds: rs.length,
      debugRounds: rs.filter((r) => r.debug).length,
      secondsMedian: median(seconds),
      secondsMean: mean(seconds),
    };
    const fishing = rs.flatMap((r) => (r.perf.kind === 'fishing' ? [r.perf] : []));
    if (fishing.length > 0) {
      const caught = sum(fishing.map((p) => p.caught));
      const lost = sum(fishing.map((p) => p.broke + p.escaped));
      summary.fishing = {
        landRate: ratio(caught, caught + lost),
        missRate: ratio(sum(fishing.map((p) => p.missed)), sum(fishing.map((p) => p.casts))),
        meanDistance: mean(fishing.flatMap((p) => p.distances)),
        caughtPerRound: caught / fishing.length,
      };
    }
    const mining = rs.flatMap((r) => (r.perf.kind === 'mining' ? [r.perf] : []));
    if (mining.length > 0) {
      summary.mining = {
        collectRate: ratio(sum(mining.map((p) => p.collected)), sum(mining.map((p) => p.oreCells))),
        rockfallRate: mining.filter((p) => p.rockfall).length / mining.length,
        strokesUsedRate: ratio(
          sum(mining.map((p) => p.strokesUsed)),
          sum(mining.map((p) => p.strokes)),
        ),
        keptPerRound: sum(mining.map((p) => p.kept)) / mining.length,
      };
    }
    const carry = rs.flatMap((r) => (r.perf.kind === 'carry' ? [r.perf] : []));
    if (carry.length > 0) {
      summary.carry = {
        deliverRate: ratio(sum(carry.map((p) => p.delivered)), sum(carry.map((p) => p.boxes))),
        perfectRate: carry.filter((p) => p.delivered === p.boxes).length / carry.length,
        payPerRound: sum(carry.map((p) => p.pay)) / carry.length,
      };
    }
    const haggle = rs.flatMap((r) => (r.perf.kind === 'haggle' ? [r.perf] : []));
    if (haggle.length > 0) {
      const customers = sum(haggle.map((p) => p.customers));
      summary.haggle = {
        dealRate: ratio(sum(haggle.map((p) => p.deals)), customers),
        walkoutRate: ratio(sum(haggle.map((p) => p.walkouts)), customers),
        premium: ratio(sum(haggle.map((p) => p.money)), sum(haggle.map((p) => p.marketValue))),
        wtpShare: mean(haggle.map((p) => p.wtpShare)),
        moneyPerRound: sum(haggle.map((p) => p.money)) / haggle.length,
      };
    }
    return summary;
  });
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const num = (x: number, digits = 1) => x.toFixed(digits);

export function playLogMarkdown(
  summaries: readonly JobSummary[],
  profiles: readonly {
    id: string;
    secondsPerRound: Record<string, number>;
    fishing: { distance: number; landRate: number };
  }[],
): string {
  const lines = ['# 플레이 기록 요약', ''];
  for (const s of summaries) {
    lines.push(
      `## ${s.jobId} — ${s.rounds}판${s.debugRounds ? ` (디버그 ${s.debugRounds}판 포함)` : ''}`,
    );
    lines.push('');
    const est = profiles.map((p) => `${p.id} ${p.secondsPerRound[s.jobId] ?? '-'}초`).join(', ');
    lines.push(
      `- 판당 시간: 중앙값 ${num(s.secondsMedian)}초, 평균 ${num(s.secondsMean)}초 (추정: ${est})`,
    );
    if (s.fishing) {
      const f = s.fishing;
      const land = profiles.map((p) => `${p.id} ${pct(p.fishing.landRate)}`).join(', ');
      const dist = profiles.map((p) => `${p.id} ${num(p.fishing.distance, 2)}`).join(', ');
      lines.push(`- 끌어올린 비율: ${pct(f.landRate)} (추정: ${land})`);
      lines.push(`- 던진 거리 평균: ${num(f.meanDistance, 2)} (추정: ${dist})`);
      lines.push(`- 입질 놓침/던짐: ${pct(f.missRate)}, 판당 ${num(f.caughtPerRound)}마리`);
    }
    if (s.mining) {
      const m = s.mining;
      lines.push(`- 캔 광석/묻힌 광석: ${pct(m.collectRate)}, 낙석 ${pct(m.rockfallRate)}`);
      lines.push(
        `- 곡괭이 힘 사용: ${pct(m.strokesUsedRate)}, 판당 남은 광석 ${num(m.keptPerRound)}개`,
      );
    }
    if (s.carry) {
      const c = s.carry;
      lines.push(
        `- 배달한 상자/진 상자: ${pct(c.deliverRate)}, 다 나른 판 ${pct(c.perfectRate)}, 판당 품삯 ${num(c.payPerRound)}냥`,
      );
    }
    if (s.haggle) {
      const h = s.haggle;
      lines.push(
        `- 판 손님 ${pct(h.dealRate)}, 떠난 손님 ${pct(h.walkoutRate)}, 장터 값 대비 ${pct(h.premium)}, 지불 의사 대비 ${pct(h.wtpShare)}, 판당 ${num(h.moneyPerRound)}냥`,
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}
