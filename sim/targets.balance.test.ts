import { describe, expect, it } from 'vitest';
import { failedIds, SIM_TIMEOUT, tweak } from './testkit';

describe('목표치 판정', () => {
  it(
    '물건 값을 1/6로 깎으면 파산 복구 목표에서 걸린다',
    () => {
      const cheap = tweak((raw) => {
        for (const item of raw.items)
          if (!item.id.startsWith('supply.'))
            item.basePrice = Math.max(1, Math.round(item.basePrice / 6));
      });
      expect(failedIds(cheap)).toContain('recovery.normal');
    },
    SIM_TIMEOUT,
  );

  it(
    '광석 값만 3배로 올리면 노가다별 시간당 수입 균형 목표에서 걸린다',
    () => {
      const ore = tweak((raw) => {
        for (const item of raw.items)
          if (item.id.startsWith('ore.') || item.id.startsWith('gem.')) item.basePrice *= 3;
      });
      expect(failedIds(ore)).toContain('jobs.hourly.g1');
    },
    SIM_TIMEOUT,
  );
});
