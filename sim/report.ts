/** 시뮬레이션 리포트: sim/out/summary.md 와 순자산 곡선 CSV */
import type { GameData } from '../src/data';
import {
  capitalShare,
  gradeDay,
  group,
  incomeGrowth,
  interestShare,
  quantile,
  secondGradeId,
  tradeShare,
  type SimResult,
  type TargetCheck,
} from './evaluate';
import { RECOVERY_BANKRUPT_DAY, RECOVERY_INCOME } from './run';
import { BOT_IDS, type Profile } from './schema';

const BOT_NAMES: Record<string, string> = {
  labor: '노동형',
  balanced: '균형형',
  saver: '저축형',
  trader: '매매형',
  leverage: '차입형',
  explorer: '탐험형',
  random: '무작위형',
};

const fmt = (v: number, digits = 0) =>
  Number.isFinite(v) ? v.toLocaleString('ko-KR', { maximumFractionDigits: digits }) : '—';
const pct = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : '—');

export function summaryMarkdown(
  data: GameData,
  result: SimResult,
  checks: readonly TargetCheck[],
  profiles: readonly Profile[],
): string {
  const g2 = secondGradeId(data);
  const g2Name = data.gradeById[g2]?.name ?? g2;
  const { seeds, days } = result.options;
  const lines: string[] = [];
  const failed = checks.filter((c) => !c.pass).length;
  lines.push('# 경제 시뮬레이션 요약', '');
  lines.push(
    `시드 ${seeds}개(보조 봇은 더 적을 수 있음) × ${days}일 × 봇 ${BOT_IDS.length}종 × 숙련 ${profiles.length}종 = ${result.runs.length}회 실행. ` +
      `목표 ${checks.length}개 중 ${checks.length - failed}개 통과${failed ? ` · **${failed}개 실패**` : ''}.`,
    '',
  );

  lines.push('## 목표치 판정', '', '| 결과 | 목표 | 기준 | 값 |', '|---|---|---|---|');
  for (const c of checks) {
    const range = [
      c.target.min !== undefined ? `≥ ${c.target.min}` : '',
      c.target.max !== undefined ? `≤ ${c.target.max}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const value = c.target.metric.includes('Share') ? pct(c.value) : fmt(c.value, 2);
    lines.push(`| ${c.pass ? '통과' : '**실패**'} | ${c.target.label} | ${range} | ${value} |`);
  }

  lines.push(
    '',
    `## 봇 × 숙련`,
    '',
    `${g2Name} 도달일은 중앙값(10%~90%), 못 오른 실행은 '—'. 하루 수입은 2일차부터 마지막 날까지 평균. 실제 시간은 ${g2Name}까지 걸린 플레이 시간 추정(중앙값).`,
    '',
    `| 봇 | 숙련 | ${g2Name} 도달일 | 도달률 | 첫날 수입 | 하루 수입 | 5일차 순자산 | 마지막 날 순자산 | 이자 비중 | 의뢰 완료·실패(중앙) | 낚시:광맥 판 | 도구 구매 | ${g2Name}까지 실제 시간 | 거부 |`,
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const profile of profiles) {
    for (const bot of BOT_IDS) {
      const runs = group(result, bot, profile.id);
      if (runs.length === 0) continue;
      const g2Days = runs.map((r) => gradeDay(r, g2));
      const reached = g2Days.filter(Number.isFinite).length;
      const daily = runs.map((r) => {
        const rest = r.earnedByDay.slice(1);
        return rest.length ? rest.reduce((a, b) => a + b, 0) / rest.length : 0;
      });
      const fish = runs.reduce((n, r) => n + (r.rounds[data.jobs.fishing.id] ?? 0), 0);
      const mine = runs.reduce((n, r) => n + (r.rounds[data.jobs.mining.id] ?? 0), 0);
      const buys = new Map<string, number[]>();
      for (const r of runs)
        for (const b of r.toolBuys) buys.set(b.toolId, [...(buys.get(b.toolId) ?? []), b.day]);
      const buyText =
        [...buys]
          .map(
            ([id, ds]) =>
              `${data.toolById[id]?.name ?? id} ${Math.round((ds.length / runs.length) * 100)}%(중앙 ${fmt(quantile(ds, 0.5))}일)`,
          )
          .join(', ') || '없음';
      const minutes = runs
        .map((r) => r.realSecondsToGrade[g2])
        .filter((v): v is number => v !== undefined)
        .map((s) => s / 60);
      const rejects = runs.reduce(
        (n, r) => n + Object.values(r.rejections).reduce((a, b) => a + b, 0),
        0,
      );
      const total = fish + mine;
      lines.push(
        `| ${BOT_NAMES[bot] ?? bot} | ${profile.name} | ${fmt(quantile(g2Days, 0.5), 1)} (${fmt(quantile(g2Days, 0.1))}~${fmt(quantile(g2Days, 0.9))}) | ${pct(reached / runs.length)} | ` +
          `${fmt(
            quantile(
              runs.map((r) => r.earnedByDay[0] ?? 0),
              0.5,
            ),
          )} | ${fmt(quantile(daily, 0.5))} | ` +
          `${fmt(
            quantile(
              runs.map((r) => r.netWorthByDay[4] ?? NaN),
              0.5,
            ),
          )} | ${fmt(
            quantile(
              runs.map((r) => r.netWorthByDay[r.netWorthByDay.length - 1] ?? 0),
              0.5,
            ),
          )} | ` +
          `${pct(quantile(runs.map(interestShare), 0.5))} | ${fmt(
            quantile(
              runs.map((r) => r.questsDone),
              0.5,
            ),
          )}·${fmt(
            quantile(
              runs.map((r) => r.questsFailed),
              0.5,
            ),
          )} | ${total ? `${Math.round((fish / total) * 100)}:${Math.round((mine / total) * 100)}` : '—'} | ${buyText} | ` +
          `${minutes.length ? `${fmt(quantile(minutes, 0.5))}분` : '—'} | ${rejects} |`,
      );
    }
  }

  lines.push(
    '',
    '## 수입원(실행마다 마지막 날까지 합한 값의 중앙값, 냥)',
    '',
    '흥정 웃돈 = 흥정으로 받은 돈 − 같은 물건을 그때 장터에 팔았다면 받았을 돈. 소문 매매 = 사들인 데 쓴 돈 → 그 물건을 판 돈.',
    '',
    '| 봇 | 숙련 | 장터 판매 | 품삯 | 의뢰 | 이자 | 흥정 수입 | 흥정 웃돈 | 흥정 판 | 소문 매매 | 소모품 | 빠른 작업 판 |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const profile of profiles) {
    for (const bot of BOT_IDS) {
      const runs = group(result, bot, profile.id);
      if (runs.length === 0) continue;
      const med = (f: (r: (typeof runs)[number]) => number) => fmt(quantile(runs.map(f), 0.5));
      lines.push(
        `| ${BOT_NAMES[bot] ?? bot} | ${profile.name} | ${med((r) => r.incomeMarket)} | ${med((r) => r.incomeWage)} | ` +
          `${med((r) => r.incomeQuests)} | ${med((r) => r.incomeInterest)} | ${med((r) => r.incomeHaggle)} | ` +
          `${med((r) => r.hagglePremium)} | ${med((r) => r.rounds[data.jobs.haggle.id] ?? 0)} | ` +
          `${med((r) => r.tradeBought)} → ${med((r) => r.tradeSold)} | ${med((r) => r.spentSupplies)} | ${med((r) => r.quickRounds)} |`,
      );
    }
  }

  const sortedGrades = [...data.grades].sort((x, y) => x.order - y.order);
  const g3 = sortedGrades[2];
  if (g3) {
    lines.push(
      '',
      `## ${g3.name} 콘텐츠(밭·공방·가게, 실행마다 합한 값의 중앙값)`,
      '',
      '가공품 가치 = 만든 가공품의 기준가 × 품질 배율. 가게 판매 = 점원이 판 돈(임대료·일당은 따로).',
      '',
      `| 봇 | 숙련 | ${g3.name} 도달일 | 도달률 | 밭 거둔 칸 | 공방 판 | 가공품 가치 | 가게 연 날 | 가게 판매 | 가게 비용 | 빌린 돈 | 대출 이자 |`,
      '|---|---|---|---|---|---|---|---|---|---|---|---|',
    );
    for (const profile of profiles) {
      for (const bot of BOT_IDS) {
        const runs = group(result, bot, profile.id);
        if (runs.length === 0) continue;
        const med = (f: (r: (typeof runs)[number]) => number) => fmt(quantile(runs.map(f), 0.5));
        const days = runs.map((r) => gradeDay(r, g3.id));
        const reached = days.filter(Number.isFinite).length;
        lines.push(
          `| ${BOT_NAMES[bot] ?? bot} | ${profile.name} | ${fmt(quantile(days, 0.5), 1)} (${fmt(quantile(days, 0.1))}~${fmt(quantile(days, 0.9))}) | ${pct(reached / runs.length)} | ` +
            `${med((r) => r.farmHarvests)} | ${med((r) => r.craftRounds)} | ${med((r) => r.craftValue)} | ` +
            `${med((r) => r.shopDays)} | ${med((r) => r.incomeShop)} | ${med((r) => r.shopUpkeep)} | ` +
            `${med((r) => r.borrowed)} | ${med((r) => r.loanInterest)} |`,
        );
      }
    }
  }

  const g4 = sortedGrades[3];
  if (g4) {
    lines.push(
      '',
      `## ${g4.name} 콘텐츠(보따리 장사·일꾼, 그 등급에 오른 실행만, 합한 값의 중앙값)`,
      '',
      '교역 차익 = 다른 지역에서 판 돈 − 산 값 − 운임 − 실은 물건을 여기서 팔았다면 받았을 돈. 일꾼 생산 = 만든 물건의 기준가 합.',
      '',
      `| 봇 | 숙련 | ${g4.name} 도달일 | 도달률 | 왕복 | 교역 차익 | 교역 비중 | 순자산 증가 배율 | 고용 | 고용비·일당 | 일꾼 생산 |`,
      '|---|---|---|---|---|---|---|---|---|---|---|',
    );
    for (const profile of profiles) {
      for (const bot of BOT_IDS) {
        const runs = group(result, bot, profile.id);
        if (runs.length === 0) continue;
        const days = runs.map((r) => gradeDay(r, g4.id));
        const reached = runs.filter((r) => Number.isFinite(gradeDay(r, g4.id)));
        if (reached.length === 0) continue;
        const med = (f: (r: (typeof runs)[number]) => number) =>
          quantile(reached.map(f).filter(Number.isFinite), 0.5);
        lines.push(
          `| ${BOT_NAMES[bot] ?? bot} | ${profile.name} | ${fmt(quantile(days, 0.5), 1)} (${fmt(quantile(days, 0.1))}~${fmt(quantile(days, 0.9))}) | ${pct(reached.length / runs.length)} | ` +
            `${fmt(med((r) => r.trips))} | ${fmt(med((r) => r.tradeProfit))} | ${pct(med((r) => tradeShare(r, g4.id)))} | ` +
            `${fmt(
              med((r) => incomeGrowth(r, g4.id)),
              2,
            )} | ${fmt(med((r) => r.hired))} | ${fmt(med((r) => r.workerCost))} | ${fmt(med((r) => r.workerValue))} |`,
        );
      }
    }
  }

  lines.push(
    '',
    `## 파산 복구(균형형, ${RECOVERY_BANKRUPT_DAY}일째 아침에 현금·예금·정기예금·재고·맡은 의뢰를 잃음)`,
    '',
    `도구·등급은 남는다. 하루 수입이 ${fmt(RECOVERY_INCOME)}냥을 처음 넘은 날까지 일수(파산한 날 = 1일째).`,
    '',
    '| 숙련 | 실행 | 중앙값 | 상위 10% | 지켜본 날 안에 회복 |',
    '|---|---|---|---|---|',
  );
  for (const profile of profiles) {
    const days = result.recovery
      .filter((r) => r.profile === profile.id)
      .map((r) => r.recoveryDays ?? Infinity);
    if (days.length === 0) continue;
    lines.push(
      `| ${profile.name} | ${days.length} | ${fmt(quantile(days, 0.5))}일 | ${fmt(quantile(days, 0.9))}일 | ${pct(days.filter(Number.isFinite).length / days.length)} |`,
    );
  }

  if (result.endings.length > 0) {
    const [g5, g6] = [data.grades[4], data.grades[5]];
    lines.push(
      '',
      '## 엔딩까지(큰장 완공, 길게 돌린 실행의 중앙값)',
      '',
      `| 봇 | 숙련 | 실행 | 완공한 실행 | ${g5?.name} | ${g6?.name} | 완공일(10%·90%) | 예상 시간(시간) | ${g5?.name} 뒤 노가다가 아닌 소득 몫 |`,
      '|---|---|---|---|---|---|---|---|---|',
    );
    for (const p of profiles)
      for (const bot of BOT_IDS) {
        const runs = result.endings.filter((r) => r.bot === bot && r.profile === p.id);
        if (runs.length === 0) continue;
        const day = (q: number) =>
          fmt(
            quantile(
              runs.map((r) => r.endingDay ?? Infinity),
              q,
            ),
          );
        const mid = (values: number[]) => quantile(values.filter(Number.isFinite), 0.5);
        const at = (id = '') =>
          fmt(
            quantile(
              runs.map((r) => gradeDay(r, id)),
              0.5,
            ),
          );
        lines.push(
          `| ${BOT_NAMES[bot]} | ${p.name} | ${runs.length} | ${runs.filter((r) => r.endingDay !== undefined).length} | ${at(g5?.id)} | ${at(g6?.id)} | ${day(0.5)} (${day(0.1)}·${day(0.9)}) | ${fmt(mid(runs.map((r) => (r.endingSeconds ?? Infinity) / 3600)), 1)} | ${pct(mid(runs.map((r) => capitalShare(r, g5?.id ?? ''))))} |`,
        );
      }
  }

  lines.push(
    '',
    '## 노가다별 시간당 산출(기준가 합 ÷ 게임 시간, 시작 도구)',
    '',
    '시세·판매 포화와 무관한 순수 비교. 같은 등급에서 노가다마다 가장 좋은 자리끼리 견준다.',
    '',
    '| 등급 | 자리 | ' + profiles.map((p) => p.name).join(' | ') + ' |',
    '|---|---|' + profiles.map(() => '---').join('|') + '|',
  );
  const siteName = (id: string) =>
    data.zoneById[id]?.name ??
    data.layerById[id]?.name ??
    (data.errandById[id] ? `짐 나르기 · ${data.errandById[id].name}` : id);
  const keys = [...new Set(result.hourly.map((h) => `${h.gradeId}|${h.siteId}`))];
  for (const key of keys) {
    const [gradeId, siteId] = key.split('|') as [string, string];
    const cells = profiles.map((p) => {
      const row = result.hourly.find(
        (h) => h.profile === p.id && h.gradeId === gradeId && h.siteId === siteId,
      );
      return row ? fmt(row.valuePerHour) : '—';
    });
    lines.push(
      `| ${data.gradeById[gradeId]?.name ?? gradeId} | ${siteName(siteId)} | ${cells.join(' | ')} |`,
    );
  }

  const normal = profiles.find((p) => p.id === 'normal') ?? profiles[0]!;
  lines.push(
    '',
    `## 낚싯대 회수 기간(${normal.name}, 하루 내내 낚시한다고 볼 때)`,
    '',
    '| 낚싯대 | 값 | 가장 득 보는 자리 | 판당 기대 산출 증가 | 회수 기간 |',
    '|---|---|---|---|---|',
  );
  for (const r of result.rodPaybacks.filter((x) => x.profile === normal.id)) {
    lines.push(
      `| ${r.name} | ${fmt(r.price)}냥 | ${r.zone} | ${fmt(r.gain, 1)}냥 | ${fmt(r.payback, 1)}일 |`,
    );
  }

  const violations = result.runs.flatMap((r) =>
    r.invariantViolations.map((v) => `${r.bot}/${r.profile}/${r.seed}: ${v}`),
  );
  lines.push(
    '',
    '## 불변식 위반',
    '',
    violations.length
      ? violations
          .slice(0, 20)
          .map((v) => `- ${v}`)
          .join('\n')
      : '없음',
    '',
  );
  return lines.join('\n');
}

/** 날마다 순자산 분위수(봇·숙련별) */
export function netWorthCsv(result: SimResult): string {
  const rows = ['day,bot,profile,p10,p50,p90'];
  const combos = [...new Set(result.runs.map((r) => `${r.bot}|${r.profile}`))];
  for (const combo of combos) {
    const [bot, profile] = combo.split('|') as [string, string];
    const runs = result.runs.filter((r) => r.bot === bot && r.profile === profile);
    for (let d = 0; d < result.options.days; d++) {
      const v = runs.map((r) => r.netWorthByDay[d] ?? 0);
      rows.push(
        `${d + 1},${bot},${profile},${Math.round(quantile(v, 0.1))},${Math.round(quantile(v, 0.5))},${Math.round(quantile(v, 0.9))}`,
      );
    }
  }
  return rows.join('\n') + '\n';
}
