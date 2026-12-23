import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashInputs } from './check';

describe('검사 되풀이 막기', () => {
  it('내용·이름이 달라지면 지문이 달라지고, 시뮬 출력과 (고르면) 테스트 파일은 보지 않는다', () => {
    const base = mkdtempSync(join(tmpdir(), 'check-'));
    const write = (path: string, text: string) => {
      mkdirSync(join(base, path, '..'), { recursive: true });
      writeFileSync(join(base, path), text);
    };
    const hash = (skipTests = false) =>
      hashInputs(['src', 'sim', 'a.json', 'none'], skipTests, base);
    write('src/core/x.ts', '1');
    write('a.json', '{}');
    const first = hash();
    expect(hash()).toBe(first);
    write('sim/out/summary.md', '결과');
    expect(hash()).toBe(first);
    const skipping = hash(true);
    write('src/core/x.test.ts', 't');
    expect(hash(true)).toBe(skipping);
    const tested = hash();
    expect(tested).not.toBe(first);
    write('src/core/x.ts', '2');
    expect(hash()).not.toBe(tested);
    expect(hash(true)).not.toBe(skipping);
    const changed = hash();
    write('src/core/y.ts', '');
    expect(hash()).not.toBe(changed);
  });
});
