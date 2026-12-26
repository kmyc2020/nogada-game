import { describe, expect, it } from 'vitest';
import { doingNow, filePaths, npmScripts, sectionNumbers, sectionRefs } from './check-docs';

describe('문서 검사', () => {
  it('제목에서 절 번호를 읽는다', () => {
    const found = sectionNumbers(
      '## 4. 게임\n### 4.3 노가다\n#### 공통\n### M8 — 마을\n글 5.1 아님',
    );
    expect([...found]).toEqual(['4', '4.3']);
  });

  it('가리킨 절을 여러 꼴에서 찾는다', () => {
    expect(sectionRefs('PLAN §4.3, `docs/LOOP.md` §6.1 그리고 BALANCE §4-2, §9')).toEqual([
      { doc: 'PLAN', section: '4.3' },
      { doc: 'LOOP', section: '6.1' },
      { doc: 'BALANCE', section: '4' },
    ]);
  });

  it('지침이 적은 명령과 파일을 찾고, 별표나 빈칸이 든 것은 뺀다', () => {
    expect(npmScripts('`npm run check:docs` 그리고 npm run -s sim')).toEqual(['check:docs', 'sim']);
    expect(
      filePaths('`docs/PLAN.md` `src/data/*.json` `tests/fixtures/v<n>.json` `src/a.ts`'),
    ).toEqual(['docs/PLAN.md', 'src/a.ts']);
  });

  it('지금 하는 일은 차례 목록에서 하나만 센다', () => {
    const page = '## 지금 여기\n1. 🔨 가\n2. ⬜ 나\n  1부 🔨 여기\n\n## 1부\n1. 🔨 다\n';
    expect(doingNow(page)).toBe(1);
    expect(doingNow(page.replace('⬜', '🔨'))).toBe(2);
  });
});
