/** M9-91: 돌쇠가 누구인지 화면이 먼저 말해 버리지 않는다. 귀띔은 포졸의 말 한 번뿐이다 */
import { expect, test } from 'vitest';
import { wallText } from './folkText';

test('돌쇠가 누구인지는 포졸의 말실수 한 번에만 비친다', () => {
  const { labels, ...rest } = wallText;
  const shown = [
    ...Object.entries(labels),
    ...Object.entries(rest).map(([k, v]) => [k, typeof v === 'function' ? v(3) : v] as const),
  ];
  const slips = shown.filter(([, v]) => /하늬|아씨|원님의? 딸/.test(v)).map(([k]) => k);
  expect(slips).toEqual(['seen.1']);
});
