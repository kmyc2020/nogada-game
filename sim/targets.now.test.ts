import { describe, expect, it } from 'vitest';
import { getGameData } from '../src/data';
import { failedIds, SIM_TIMEOUT, tweak } from './testkit';

describe('목표치 판정', () => {
  it(
    '지금 데이터는 판정에 쓰는 주요 목표를 통과한다',
    () => {
      expect(failedIds(getGameData())).toEqual([]);
    },
    SIM_TIMEOUT,
  );

  it(
    '유리섬유 낚싯대가 터무니없이 비싸면 회수 기간 목표에서 걸린다',
    () => {
      const pricey = tweak((raw) => {
        const rod = raw.tools.tools.find((t) => t.id === 'tool.rod.fiberglass')!;
        rod.price *= 5;
      });
      expect(failedIds(pricey)).toContain('rod.payback.max');
    },
    SIM_TIMEOUT,
  );
});
