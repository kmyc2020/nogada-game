/**
 * `npm run check:docs` — 문서가 다시 길어지거나 낡지 않게 막는다(MT-07).
 *   1. 길이: 문서마다 한도. 넘으면 끝난 일·낡은 것부터 지우고, 꼭 필요한 글이면 한도를 올린다
 *   2. 가리키는 절: 코드와 문서가 적은 `PLAN §4.3` 같은 절이 정말 있는지
 *   3. 지침이 적은 명령과 파일: CLAUDE.md와 `.claude/rules`의 `npm run …`과 파일 경로가 정말 있는지
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

/** 줄 수로 재는 것(시작할 때 늘 읽는 것) */
export const LINE_LIMITS: Record<string, number> = { 'CLAUDE.md': 100, 'PROGRESS.md': 100 };
/** 규칙 파일 하나의 줄 한도 */
export const RULE_LINES = 40;
/** KB로 재는 것(찾아 읽는 것) */
export const KB_LIMITS: Record<string, number> = {
  'docs/PLAN.md': 110,
  'docs/LOOP.md': 75,
  'docs/HISTORY.md': 56,
  'docs/BALANCE.md': 30,
  'docs/PROCESS.md': 16,
  'docs/DATA.md': 10,
  'docs/FUN.md': 10,
  'docs/MILESTONES.md': 12,
  'docs/HANDOFF.md': 14,
};
/** 절 번호로 가리키는 문서 */
const NUMBERED = ['PLAN', 'LOOP', 'FUN', 'BALANCE', 'PROCESS'] as const;

/** 제목의 절 번호: `## 4. 게임`, `### 4.3 노가다` → 4, 4.3 */
export function sectionNumbers(markdown: string): Set<string> {
  return new Set(
    [...markdown.matchAll(/^#{2,4} (\d+(?:\.\d+)*)[. ]/gm)].map((m) => m[1]!.replace(/\.$/, '')),
  );
}

/** 글에서 `PLAN §4.3`, `docs/LOOP.md §6` 꼴로 가리킨 절 */
export function sectionRefs(source: string): { doc: string; section: string }[] {
  const pattern = new RegExp(`\\b(${NUMBERED.join('|')})(?:\\.md)?\`? §(\\d+(?:\\.\\d+)*)`, 'g');
  return [...source.matchAll(pattern)].map((m) => ({ doc: m[1]!, section: m[2]! }));
}

/** 지침이 적은 `npm run 이름` */
export function npmScripts(source: string): string[] {
  return [...source.matchAll(/npm run (?:-s )?([\w:-]+)/g)].map((m) => m[1]!);
}

/** 지침이 적은 파일 경로(별표나 <…>가 든 것은 뺀다) */
export function filePaths(source: string): string[] {
  return [...source.matchAll(/`((?:docs|src|sim|scripts|tests|\.claude|\.github)\/[^`\s]+)`/g)]
    .map((m) => m[1]!)
    .filter((p) => !/[*<>{}…]/.test(p));
}

/** 마일스톤의 '지금 하는 일' 차례에서 하는 중(🔨)인 것의 수. 하나여야 어디인지 보인다 */
export function doingNow(markdown: string): number {
  const now = markdown.split(/^## /m).find((part) => part.startsWith('지금 여기')) ?? '';
  return [...now.matchAll(/^\d+\. 🔨/gm)].length;
}

function main(): void {
  const problems: string[] = [];
  const read = (file: string) => readFileSync(join(root, file), 'utf8');
  const tracked = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
    .split('\0')
    .filter((f) => f && existsSync(join(root, f)));
  const rules = tracked.filter((f) => f.startsWith('.claude/rules/'));

  const lineLimits = { ...LINE_LIMITS, ...Object.fromEntries(rules.map((f) => [f, RULE_LINES])) };
  for (const [file, limit] of Object.entries(lineLimits)) {
    const lines = read(file).trimEnd().split('\n').length;
    if (lines > limit)
      problems.push(`${file}: ${lines}줄(한도 ${limit}). 끝난 일과 낡은 것을 지우세요`);
  }
  for (const [file, limit] of Object.entries(KB_LIMITS)) {
    const kb = Buffer.byteLength(read(file)) / 1024;
    if (kb > limit)
      problems.push(`${file}: ${kb.toFixed(0)}KB(한도 ${limit}). 끝난 일과 낡은 것을 지우세요`);
  }

  const doing = doingNow(read('docs/MILESTONES.md'));
  if (doing !== 1)
    problems.push(`docs/MILESTONES.md: '지금 여기'에 하는 중(🔨)이 ${doing}개. 하나만 두세요`);

  const sections = Object.fromEntries(
    NUMBERED.map((doc) => [doc, sectionNumbers(read(`docs/${doc}.md`))]),
  );
  const readable = tracked.filter(
    (f) => /\.(ts|tsx|mjs|css|json|yml|md)$/.test(f) && !/(package-lock|fixtures)/.test(f),
  );
  for (const file of readable) {
    // 지난 기록은 그때의 절을 가리키므로 보지 않는다. 이 검사의 시험은 일부러 틀린 것을 담는다
    if (file === 'docs/HISTORY.md' || file.startsWith('scripts/check-docs')) continue;
    for (const { doc, section } of sectionRefs(read(file)))
      if (!sections[doc]!.has(section))
        problems.push(`${file}: docs/${doc}.md에 §${section}이 없습니다`);
  }

  const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
  for (const file of ['CLAUDE.md', ...rules]) {
    for (const name of npmScripts(read(file)))
      if (!scripts[name]) problems.push(`${file}: 'npm run ${name}'은 없는 명령입니다`);
    for (const path of filePaths(read(file)))
      if (!existsSync(join(root, path))) problems.push(`${file}: ${path} 파일이 없습니다`);
  }

  if (problems.length > 0) {
    console.error(`문서 문제 ${problems.length}개\n${problems.map((p) => `- ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log('문서 검사 통과: 길이·가리키는 절·명령과 파일');
}

if (process.argv[1] === import.meta.filename) main();
