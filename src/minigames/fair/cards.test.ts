import { expect, it } from 'vitest';
import { getGameData } from '../../data';
import { TIP_WIDTH, wrap } from './cards';

it('버릇 귀띔은 판의 두 줄 안에 다 들어간다', () => {
  for (const r of getGameData().cards.rivals)
    for (const tip of r.tips) {
      const lines = wrap(tip, TIP_WIDTH);
      expect(lines.length, tip).toBeLessThanOrEqual(2);
      expect(lines.join(' ')).toBe(tip);
    }
});
