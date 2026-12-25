/**
 * 경제 시뮬레이션 실행.
 *   npm run sim:quick                        빠른 모드(16일). npm run check에 포함
 *   npm run sim:focus -- <목표 ID …>          그 목표에 필요한 봇만 돌려 값·흔들림·판마다 값을 본다. 고치는 동안 쓰는 것
 *   npm run sim                              전체(630회 + 엔딩). 이 컴퓨터에서 20분쯤이라 보통은 GitHub Actions가 나눠 돌린다
 *   --seeds N  --days N  로 덮어쓸 수 있다. --jobs N 은 나란히 돌릴 프로세스 수(기본: 코어 수).
 *   --part i/n --save 파일   n등분한 i번째(0부터)만 돌려 저장한다 / --merge 폴더   저장한 몫을 모아 판정한다
 *   실행끼리 독립이라 어떻게 나눠 돌려도 결과가 같다.
 * 결과: sim/out/summary.md, sim/out/networth.csv. 목표치를 하나라도 어기면 종료 코드 1.
 */
import { fork } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deserialize, serialize } from 'node:v8';
import { getGameData } from '../src/data';
import {
  evaluate,
  isJudged,
  judgedFrom,
  measureStatic,
  runShard,
  runSim,
  simTasks,
  type SimOptions,
} from './evaluate';
import { focusOptions, focusRows, FULL_DAYS } from './focus';
import type { RunRecord } from './run';
import { netWorthCsv, summaryMarkdown } from './report';
import { profiles, targets } from './schema';

type Records = [number, RunRecord][];

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const textArg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const numberArg = (name: string, fallback: number) => {
  const v = Number(textArg(name));
  return Number.isInteger(v) && v > 0 ? v : fallback;
};
const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const data = getGameData();
const started = performance.now();
const seconds = () => ((performance.now() - started) / 1000).toFixed(1);

/** 맞춤 모드: --focus 뒤에 적은 목표 ID들 */
const focusAt = args.indexOf('--focus');
const focusIds =
  focusAt < 0 ? [] : args.slice(focusAt + 1).filter((a, i, all) => !isFlagPart(a, all[i - 1]));
function isFlagPart(a: string, before: string | undefined): boolean {
  return a.startsWith('--') || !!before?.startsWith('--');
}
const focused = targets.filter((t) => focusIds.some((id) => t.id === id || t.id.startsWith(id)));
if (focusAt >= 0 && focused.length === 0)
  fail(
    `목표 ID를 적어 주세요. 있는 것:\n${targets.map((t) => `  ${t.id}  ${t.label}`).join('\n')}`,
  );

const options: SimOptions = focusAt >= 0 ? focusOptions(focused, args) : standardOptions();

function standardOptions(): SimOptions {
  // 빠른 모드: G2 판정에 필요한 만큼. 전체 모드: G4(약 50일) 뒤 교역·일꾼까지 80일
  const seeds = numberArg('--seeds', quick ? 20 : 30);
  const days = numberArg('--days', quick ? 16 : FULL_DAYS);
  // 빠른 모드는 check마다 돌므로, 판정 핵심(노동형·균형형) 밖의 봇은 시드를 절반만 쓴다
  const half = Math.max(1, Math.round(seeds / 2));
  return {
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
}

// ── 나눠 돌리기 ─────────────────────────────────────────
// 자식 프로세스: 제 몫만 돌려 부모에게 보내고 끝낸다
const shard = textArg('--shard')?.split('/').map(Number);
if (shard) {
  process.send!(runShard(data, options, shard[0]!, shard[1]!), () => process.exit(0));
  await new Promise(() => {});
}

/** 전체를 parts등분한 part번째 몫을 이 컴퓨터의 코어 수만큼 나눠 돌린다 */
function runHere(part: number, parts: number): Promise<Records> {
  const jobs = numberArg('--jobs', availableParallelism());
  const children = Array.from(
    { length: jobs },
    (_, j) =>
      new Promise<Records>((resolve, reject) => {
        const child = fork(
          fileURLToPath(import.meta.url),
          [...args, '--shard', `${part + parts * j}/${parts * jobs}`],
          {
            // 도달 못 함(Infinity)이 JSON에서 사라지지 않게
            serialization: 'advanced',
            // immer의 배포용 묶음이 15%쯤 빠르다(결과는 같음)
            env: { ...process.env, NODE_ENV: 'production' },
          },
        );
        child.once('message', (m) => resolve(m as Records));
        child.once('error', reject);
        child.once('exit', (code) => reject(new Error(`시뮬 자식 프로세스 종료 ${code}`)));
      }),
  );
  return Promise.all(children).then((r) => r.flat());
}

const part = textArg('--part')?.split('/').map(Number);
if (part) {
  const [i, n] = part as [number, number];
  if (!(i >= 0 && i < n)) fail(`--part는 0/8처럼 적습니다: ${textArg('--part')}`);
  const file = textArg('--save') ?? `sim-part-${i}.bin`;
  const records = await runHere(i, n);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, serialize(records));
  console.log(`시뮬 ${i + 1}/${n}째 몫: ${records.length}회, ${seconds()}초 → ${file}`);
  process.exit(0);
}

function readParts(dir: string): Records {
  const records = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.bin'))
    .flatMap((f) => deserialize(readFileSync(join(dir, f))) as Records);
  const { runs, recovery, endings } = simTasks(options);
  const total = runs.length + recovery.length + endings.length;
  const got = new Set(records.map(([i]) => i)).size;
  if (got !== total || records.length !== total)
    fail(`모은 실행이 ${got}회입니다(${total}회여야 함). 빠진 몫이 있습니다.`);
  return records;
}

const merge = textArg('--merge');
const running = merge ? Promise.resolve(readParts(merge)) : runHere(0, 1);
// 자식들이 도는 동안 부모는 실행과 상관없는 표(시간당 수입·회수 기간)를 잰다
const table = measureStatic(data, options);
const result = runSim(data, options, await running, table);

if (focusAt >= 0) {
  const { rows, ok } = focusRows(data, result, focused);
  console.log(rows.join('\n'));
  console.log(`맞춤 시뮬: ${(await running).length}회, ${seconds()}초`);
  process.exit(ok ? 0 : 1);
}

// 시뮬이 짧으면(빠른 모드) 긴 기간이 필요한 목표는 건너뛴다
const skipped = targets.filter((t) => !isJudged(t, options.days));
const checks = evaluate(data, result, targets);

const outDir = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'summary.md'), summaryMarkdown(data, result, checks, profiles));
writeFileSync(join(outDir, 'networth.csv'), netWorthCsv(result));

const failed = checks.filter((c) => !c.pass);
for (const c of checks) {
  const value = Number.isFinite(c.value) ? Number(c.value.toFixed(3)) : c.value;
  console.log(`${c.pass ? '통과' : '실패'}  ${c.target.label}: ${value}`);
}
for (const t of skipped) console.log(`건너뜀  ${t.label}: ${judgedFrom(t)}일 이상 시뮬에서 판정`);
console.log(
  `시뮬 ${quick ? '빠른 모드' : '전체'}: 시드 ${options.seeds} × ${options.days}일, ${result.runs.length}회, ${seconds()}초 → sim/out/summary.md`,
);
if (failed.length > 0)
  fail(
    `목표치 ${failed.length}개 실패. 근거 없이 목표를 바꾸지 말고 docs/BALANCE.md를 보세요.\n` +
      `고치는 동안은: npm run sim:focus -- ${failed.map((c) => c.target.id).join(' ')}`,
  );
