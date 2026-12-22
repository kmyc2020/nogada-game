import { describe, expect, it } from 'vitest';
import { parseHash } from './router';

describe('해시 라우팅', () => {
  it.each([
    ['', 'work'],
    ['#', 'work'],
    ['#/', 'work'],
    ['#/market', 'market'],
    ['#market', 'market'],
    ['#/more/save', 'more'],
    ['#/town?x=1', 'town'],
    ['#/trade', 'trade'],
    ['#/lab', 'lab'],
    ['#/arena', 'arena'],
    ['#/nowhere', 'work'],
  ])('%s → %s', (hash, route) => expect(parseHash(hash)).toBe(route));
});
