/**
 * `npm run check` — main에 올리기 전에 꼭 통과해야 하는 검사(MT-01).
 *   빠른 것(타입·포맷·데이터·문서·빌드)을 한꺼번에 돌려 틀리면 바로 멈추고, 이어서 단위 테스트와 빠른 시뮬을 차례로 돌린다
 *   (둘 다 코어를 다 쓰므로 겹치면 오히려 늦고 시간 제한에 걸린다).
 *   단위 테스트와 시뮬은 입력(코드·데이터)이 같으면 결과도 늘 같다. 똑같은 입력으로 이미 통과했으면 다시 돌리지 않는다.
 *   `--fast`  고치는 동안: 빠른 것 + main과 달라진 코드에 걸린 단위 테스트만(시뮬을 돌려 보는 느린 테스트는 빼고)
 *   `--force` 이미 통과한 것도 다시 돌린다
 * 실패한 검사만 출력을 모두 보인다.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

interface Step {
  name: string;
  run: string;
  /** 이 폴더·파일이 그대로면 결과도 그대로인 검사 */
  inputs?: string[];
  /** 테스트 파일은 결과에 닿지 않는 검사 */
  skipTests?: boolean;
}

const root = join(import.meta.dirname, '..');
const cache = join(root, 'node_modules', '.cache', 'check');
const args = process.argv.slice(2);
const fast = args.includes('--fast');
const force = args.includes('--force');

/** 규칙·데이터·시뮬 코드 */
const SIM_INPUTS = ['src/core', 'src/data', 'sim', 'package-lock.json'];
const UNIT_INPUTS = [
  'src',
  'sim',
  'scripts',
  'tests/fixtures',
  'package.json',
  'package-lock.json',
  'vite.config.ts',
  'vitest.config.ts',
  'tsconfig.json',
];

const quickSteps: Step[] = [
  { name: '타입', run: 'npm run -s typecheck' },
  {
    name: '포맷',
    run: 'prettier --check . --log-level warn --cache --cache-location node_modules/.cache/check/prettier.json',
  },
  { name: '데이터', run: 'npm run -s validate:data' },
  { name: '문서', run: 'npm run -s check:docs' },
  ...(fast ? [] : [{ name: '빌드', run: 'npm run -s build && npm run -s check:bundle' }]),
];
const slowSteps: Step[] = fast
  ? [
      {
        name: '달라진 단위 테스트',
        run: "vitest run --changed origin/main --passWithNoTests --exclude 'sim/{targets,sim}*.test.ts'",
      },
    ]
  : [
      { name: '단위 테스트', run: 'vitest run', inputs: UNIT_INPUTS },
      { name: '빠른 시뮬', run: 'npm run -s sim:quick', inputs: SIM_INPUTS, skipTests: true },
    ];

/** 입력 파일들의 이름과 내용, Node 버전으로 만든 지문 */
export function hashInputs(paths: readonly string[], skipTests = false, base = root): string {
  const hash = createHash('sha256').update(process.version);
  const files = paths
    .filter((p) => existsSync(join(base, p)))
    .flatMap((p) =>
      statSync(join(base, p)).isFile()
        ? [p]
        : readdirSync(join(base, p), { recursive: true, withFileTypes: true })
            .filter((f) => f.isFile() && !(skipTests && f.name.includes('.test.')))
            .map((f) => relative(base, join(f.parentPath, f.name))),
    )
    .filter((f) => !f.startsWith(join('sim', 'out')))
    .sort();
  for (const f of files)
    hash
      .update(`${f}\0`)
      .update(readFileSync(join(base, f)))
      .update('\0');
  return hash.digest('hex').slice(0, 16);
}

function runStep(step: Step): Promise<boolean> {
  const stamp =
    step.inputs && join(cache, `${step.name}-${hashInputs(step.inputs, step.skipTests)}`);
  if (stamp && !force && existsSync(stamp)) {
    console.log(`= ${step.name}: 같은 코드·데이터로 이미 통과(${readFileSync(stamp, 'utf8')})`);
    return Promise.resolve(true);
  }
  const started = performance.now();
  return new Promise((resolve) => {
    const child = spawn(step.run, {
      cwd: root,
      shell: true,
      env: {
        ...process.env,
        PATH: `${join(root, 'node_modules', '.bin')}:${process.env.PATH}`,
        VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true',
      },
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => {
      const sec = ((performance.now() - started) / 1000).toFixed(1);
      const last = out.trim().split('\n').at(-1) ?? '';
      if (code === 0) {
        console.log(`✓ ${step.name} ${sec}초`);
        if (stamp) {
          mkdirSync(cache, { recursive: true });
          writeFileSync(stamp, new Date().toISOString());
        }
      } else {
        console.log(`✗ ${step.name} ${sec}초 (종료 ${code}) ${last.slice(0, 80)}\n${out}`);
      }
      resolve(code === 0);
    });
  });
}

if (import.meta.main) {
  const started = performance.now();
  for (const steps of [quickSteps, ...slowSteps.map((s) => [s])]) {
    const ok = await Promise.all(steps.map(runStep));
    if (ok.includes(false)) process.exit(1);
  }
  console.log(`검사 통과: ${((performance.now() - started) / 1000).toFixed(1)}초`);
}
