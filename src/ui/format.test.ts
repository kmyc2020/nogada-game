import { describe, expect, it } from 'vitest';
import { formatKoreanNumber } from './format';

describe('formatKoreanNumber', () => {
  it.each([
    [0, '0'],
    [7, '7'],
    [1234, '1,234'],
    [10000, '1만'],
    [12345, '1만 2,345'],
    [324_500_000, '3억 2,450만'],
    [100_000_005, '1억'],
    [1_2345_6789_0000, '1조 2,345억'],
    [-12345, '-1만 2,345'],
    [1234.9, '1,234'],
  ])('%d → %s', (value, expected) => {
    expect(formatKoreanNumber(value)).toBe(expected);
  });

  it('유한하지 않은 값은 ?로 표시한다', () => {
    expect(formatKoreanNumber(Number.NaN)).toBe('?');
    expect(formatKoreanNumber(Number.POSITIVE_INFINITY)).toBe('?');
  });
});
