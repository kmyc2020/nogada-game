/**
 * core 순수성 검사 (CLAUDE.md 작업 규칙 7):
 * src/core는 DOM·window·localStorage·Date.now()·Math.random()을 쓰지 않는다.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const FORBIDDEN: [RegExp, string][] = [
  [/\bDate\.now\s*\(/, 'Date.now()'],
  [/\bnew Date\s*\(/, 'new Date()'],
  [/\bMath\.random\s*\(/, 'Math.random()'],
  [/\bperformance\.now\s*\(/, 'performance.now()'],
  [/\bwindow\./, 'window'],
  [/\bdocument\./, 'document'],
  [/\blocalStorage\b/, 'localStorage'],
  [/\bsessionStorage\b/, 'sessionStorage'],
  [/\bnavigator\./, 'navigator'],
  [
    /from ['"](preact|\.\.\/ui|\.\.\/store|\.\.\/minigames|(\.\.\/)+(world|gfx)\/)/,
    'UI·store·minigames·world·gfx import',
  ],
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry): string[] => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe('core 순수성', () => {
  const files = sourceFiles(join(import.meta.dirname, '../src/core'));
  it('검사할 파일이 있다', () => expect(files.length).toBeGreaterThan(0));
  it.each(files.map((f) => [f.replace(/^.*src\//, 'src/'), f]))('%s', (_, file) => {
    const code = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    for (const [pattern, label] of FORBIDDEN) {
      expect(pattern.test(code), `${label} 사용 금지`).toBe(false);
    }
  });
});
