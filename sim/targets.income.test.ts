import { describe, expect, it } from 'vitest';
import { failedIds, SIM_TIMEOUT, tweak } from './testkit';

describe('목표치 판정', () => {
  it(
    '물건 값을 4배로 부풀리면 G2 도달일·첫날 수입 목표에서 걸린다',
    () => {
      const inflated = tweak((raw) => {
        // 가게에서 파는 물건은 되파는 값보다 싸질 수 없다(검증)
        const sold = new Set(raw.tools.supplies.map((s) => s.item));
        for (const item of raw.items) if (!sold.has(item.id)) item.basePrice *= 4;
      });
      const failed = failedIds(inflated);
      expect(failed).toContain('g2.balanced.normal');
      expect(failed).toContain('day1.labor.normal');
    },
    SIM_TIMEOUT,
  );
});
