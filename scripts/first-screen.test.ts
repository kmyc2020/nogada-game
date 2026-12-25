/** 첫 화면 코드는 뒤에 받는 일(reducerLate)을 부르지 않는다. 부르면 묶음을 다 받기 전에 게임이 멈춘다 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { early } from '../src/core/reducerBase';
import { late } from '../src/core/reducerLate';

/** main.tsx에서 곧바로 이어지는 파일(나누어 받는 import()와 타입만 가져오는 것은 뺀다) */
function firstFiles(): string[] {
  const seen = new Set<string>();
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const code = readFileSync(file, 'utf8');
    for (const [, kind, path] of code.matchAll(
      /^(?:import|export) (type )?(?:[^;]*? from )?'(\.[^']+)';/gm,
    )) {
      if (kind) continue;
      const base = resolve(dirname(file), path!);
      const found = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find(
        (f) => /\.tsx?$/.test(f) && existsSync(f),
      );
      if (found) walk(found);
    }
  };
  walk(resolve(import.meta.dirname, '../src/main.tsx'));
  return [...seen];
}

it('첫 화면에서 부르는 일은 모두 처음부터 할 수 있다', () => {
  const files = firstFiles();
  expect(files.some((f) => f.endsWith('ui/village/jobs.tsx'))).toBe(true);
  expect(files.some((f) => f.endsWith('core/reducerLate.ts'))).toBe(false);
  const asked = files
    .filter((f) => f.includes('/ui/') || f.includes('/store/') || f.endsWith('main.tsx'))
    .flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/type: '([a-z]+\/[a-z-]+)'/g)].map((m) => m[1]!),
    );
  expect(asked).toContain('job/start');
  expect(Object.keys(early).filter((type) => type in late)).toEqual([]);
  expect(asked.filter((type) => type in late)).toEqual([]);
});
