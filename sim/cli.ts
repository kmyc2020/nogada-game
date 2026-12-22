/**
 * 경제 시뮬레이션 실행: `npm run sim`(전체) / `npm run sim:quick`(빠른 모드, npm run check에 포함)
 *   --seeds N  --days N  로 덮어쓸 수 있다. --jobs N 으로 나란히 돌릴 프로세스 수를 정한다(기본: 코어 수 − 1).
 *   실행끼리 독립이라 나눠 돌려도 결과가 같다.
 * 결과: sim/out/summary.md, sim/out/networth.csv. 목표치를 하나라도 어기면 종료 코드 1.
 */
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getGameData } from '../src/data';
import { evaluate, isJudged, runShard, runSim, type SimOptions } from './evaluate';
import type { RunRecord } from './run';
import { netWorthCsv, summaryMarkdown } from './report';
import { profiles, targets } from './schema';

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const numberArg = (name: string, fallback: number) => {
  const i = args.indexOf(name);
  const v = i >= 0 ? Number(args[i + 1]) : NaN;
  return Number.isInteger(v) && v > 0 ? v : fallback;
};
// 빠른 모드: G2 판정에 필요한 만큼. 전체 모드: G4(약 50일) 뒤 교역·일꾼까지 80일(G5가 생기면 더 길게)
const seeds = numberArg('--seeds', quick ? 20 : 30);
const days = numberArg('--days', quick ? 16 : 80);

const data = getGameData();
const started = performance.now();
// 빠른 모드는 check마다 돌므로, 판정 핵심(노동형·균형형) 밖의 봇은 시드를 절반만 쓴다
const half = Math.max(1, Math.round(seeds / 2));
const options: SimOptions = {
  seeds,
  days,
  profiles,
  hourlyRounds: quick ? 60 : 300,
  recoverySeeds: quick ? half : 50,
  // 엔딩까지(M6-07): 균형형은 100~120일, 초보는 160일 안, 다른 전략은 균형형의 0.7배보다 빠르지 않게
  ...(quick || args.includes('--no-ending')
    ? {}
    : {
        endings: [
          { bot: 'balanced', profile: 'normal', seeds: 20, days: 130 },
          { bot: 'balanced', profile: 'novice', seeds: 11, days: 170 },
          { bot: 'explorer', profile: 'normal', seeds: 7, days: 130 },
          { bot: 'leverage', profile: 'normal', seeds: 7, days: 130 },
          { bot: 'trader', profile: 'normal', seeds: 7, days: 130 },
        ],
      }),
  ...(quick
    ? { seedsByBot: { saver: half, trader: half, random: half, leverage: 0, explorer: 6 } }
    : {}),
};

// 나눠 돌리는 자식 프로세스: 제 몫만 돌려 부모에게 보내고 끝낸다
const shard = numberArg('--shard', 0);
const jobs = numberArg('--jobs', Math.max(1, availableParallelism() - 1));
if (shard > 0) {
  process.send!(runShard(data, options, shard, jobs), () => process.exit(0));
  await new Promise(() => {});
}
const children = Array.from(
  { length: jobs - 1 },
  (_, i) =>
    new Promise<[number, RunRecord][]>((resolve, reject) => {
      const child = fork(
        fileURLToPath(import.meta.url),
        [...args, '--jobs', String(jobs), '--shard', String(i + 1)],
        // 도달 못 함(Infinity)이 JSON에서 사라지지 않게
        { serialization: 'advanced' },
      );
      child.once('message', (m) => resolve(m as [number, RunRecord][]));
      child.once('error', reject);
      child.once('exit', (code) => reject(new Error(`시뮬 자식 프로세스 종료 ${code}`)));
    }),
);
const own = runShard(data, options, 0, jobs);
const result = runSim(data, options, [...own, ...(await Promise.all(children)).flat()]);
// 시뮬이 짧으면(빠른 모드) 긴 기간이 필요한 목표는 건너뛴다
const skipped = targets.filter((t) => !isJudged(t, days));
const checks = evaluate(data, result, targets);
const elapsed = ((performance.now() - started) / 1000).toFixed(1);

const outDir = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'summary.md'), summaryMarkdown(data, result, checks, profiles));
writeFileSync(join(outDir, 'networth.csv'), netWorthCsv(result));

const failed = checks.filter((c) => !c.pass);
for (const c of checks) {
  const value = Number.isFinite(c.value) ? Number(c.value.toFixed(3)) : c.value;
  console.log(`${c.pass ? '통과' : '실패'}  ${c.target.label}: ${value}`);
}
for (const t of skipped) console.log(`건너뜀  ${t.label}: ${t.minDays}일 이상 시뮬에서 판정`);
console.log(
  `시뮬 ${quick ? '빠른 모드' : '전체'}: 시드 ${seeds} × ${days}일, ${result.runs.length}회, ${elapsed}초 → sim/out/summary.md`,
);
if (failed.length > 0) {
  console.error(
    `목표치 ${failed.length}개 실패. 근거 없이 목표를 바꾸지 말고 docs/BALANCE.md를 보세요.`,
  );
  process.exit(1);
}
