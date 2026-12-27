import { describe, expect, it } from 'vitest';
import { createRng, type Rng } from '../../core/rng';
import {
  bluffs,
  holder,
  hooked,
  MOVES,
  neoksal,
  play,
  LESSON,
  PULL,
  settle,
  sold,
  startLesson,
  startPrice,
  winner,
  type Deal,
  type Move,
  type Round,
} from './price';

const deal = (over: Partial<Deal> = {}): Deal => ({
  x: 0,
  mine: 45,
  his: 45,
  left: 9,
  turn: 'me',
  last: null,
  log: [],
  stopped: false,
  baited: false,
  ...over,
});
/** 손님을 내 쪽에 붙드는 가장 싼 당기기 */
const hold = (d: Deal): { move: Move; cost: number } | null => {
  if (d.x + PULL.cut.step >= 0) return { move: 'cut', cost: PULL.cut.cost };
  return d.x + PULL.gift.step >= 0 ? { move: 'gift', cost: PULL.gift.cost } : null;
};
/** 부채는 안 보고 내 돈만 챙긴다 */
const careful = (d: Deal): Move => {
  if (d.last && holder(d) === 'me') return 'stop';
  const h = hold(d);
  return h && d.mine >= h.cost ? h.move : 'stop';
};
/** 부채를 읽는다: 넉살이 밑지면 떠넘기고, 아직이면 조금 밑지더라도 한 번 더 부추긴다 */
const reader = (d: Deal, fast: boolean): Move => {
  if (d.last && holder(d) === 'me') return 'stop';
  const h = hold(d);
  if (!h) return 'stop';
  return d.mine - h.cost >= (fast ? 10 : -20) ? h.move : 'stop';
};
type Mine = (d: Deal, rng: Rng, fast: boolean) => Move;
function rate(round: Round, mine: Mine, n = 1000) {
  let won = 0;
  let dumped = 0;
  for (let i = 0; i < n; i++) {
    const rng = createRng('price', String(round), i);
    const g = startPrice(round, rng);
    while (g.at < 3) {
      const d = g.deals[g.at]!;
      while (!sold(d)) {
        let m =
          d.turn === 'me'
            ? mine(d, rng, d.his < 0 || bluffs(d, round, rng))
            : neoksal(d, round, rng);
        if (m === 'stop' && !d.last) m = 'cut';
        play(d, m);
      }
      if (sold(d) === 'him' && d.his < 0) dumped++;
      settle(g);
    }
    if (winner(g) === 'me') won++;
  }
  return { won: won / n, dumped: dumped / n };
}

describe('값 싸움', () => {
  it('깎기는 늘 10냥에 한 칸, 덤은 늘 20냥에 두 칸. 몇째 손님이든, 밑지고 있든 똑같다', () => {
    for (const round of [1, 2] as const)
      for (const from of startPrice(round, createRng('same')).deals)
        for (const mine of [45, 5, -30])
          for (const [move, cost, step] of [
            ['cut', 10, 1],
            ['gift', 20, 2],
          ] as const) {
            const d = { ...from, turn: 'me' as const, mine };
            play(d, move);
            expect([d.x, d.mine]).toEqual([step, mine - cost]);
          }
  });
  it('배우는 손님: 시키는 대로 하면 넉살이 밑지고 판다', () => {
    const g = startLesson();
    const d = g.deals[0]!;
    for (const m of LESSON) {
      play(d, m);
      if (!sold(d)) play(d, 'gift');
    }
    expect(sold(d)).toBe('him');
    expect(settle(g)).toBe(-15);
    expect(winner(g)).toBe('me');
  });
  it('당기면 차례가 넘어가고 참을성이 준다', () => {
    const d = deal();
    play(d, 'gift');
    expect([d.x, d.mine, d.left, d.turn]).toEqual([2, 25, 8, 'him']);
    play(d, 'cut');
    expect([d.x, d.his]).toEqual([1, 35]);
  });
  it('놓으면 가까운 쪽이 판다. 한가운데면 마지막에 당긴 쪽이다', () => {
    const d = deal();
    play(d, 'gift');
    play(d, 'gift');
    expect([d.x, holder(d), sold(d)]).toEqual([0, 'him', null]);
    play(d, 'stop');
    expect(sold(d)).toBe('him');
    expect(sold(deal({ x: 1, left: 0 }))).toBe('me');
    expect(sold(deal({ x: -3 }))).toBe('him');
  });
  it('두 번 이어 깎으면 넉살은 덤을 얹는다. 같은 손님에게 두 번은 아니다', () => {
    const d = deal();
    for (let i = 0; i < 3; i++) play(d, 'cut');
    expect(hooked(d)).toBe(true);
    expect(neoksal(d, 1, createRng('a'))).toBe('gift');
    expect(hooked(d)).toBe(false);
  });
  it('밑지고 팔면 돈통에서 빠진다', () => {
    const g = startPrice(1, createRng('b'));
    Object.assign(g.deals[0]!, { x: -3, his: -15 });
    expect(settle(g)).toBe(-15);
    expect(g.purse).toEqual({ me: 0, him: -15 });
  });
  it('제 손님이면 놓고 팔고, 뺏기면 되찾아 온다', () => {
    expect(neoksal(deal({ turn: 'him', last: 'me', x: -1 }), 1, createRng('a'))).toBe('stop');
    expect(neoksal(deal({ turn: 'him', last: 'me', x: 2 }), 1, createRng('a'))).toBe('gift');
  });
  it('마구 당기면 지고, 내 돈만 챙기면 반반, 부채를 읽으면 넉넉히 이긴다', () => {
    expect(rate(1, (_, rng) => rng.pick(MOVES)!).won).toBeLessThan(0.25);
    expect(rate(1, () => 'gift').won).toBeLessThan(0.15);
    const plain = rate(1, careful).won;
    expect(plain).toBeGreaterThan(0.45);
    expect(plain).toBeLessThan(0.7);
    const read = rate(1, (d, _, fast) => reader(d, fast));
    expect(read.won).toBeGreaterThan(plain + 0.12);
    // 넉살이 밑지고 파는 것이 이 놀이의 재미다. 한 판에 한 번은 나와야 한다
    expect(read.dumped).toBeGreaterThan(1.2);
  });
  it('둘째 판은 거짓 부채질이 섞이고, 눈썹까지 읽으면 더 이긴다', () => {
    const fooled = rate(2, (d, _, fast) => reader(d, fast)).won;
    const sharp = rate(2, (d) => reader(d, d.his < 0)).won;
    expect(sharp).toBeGreaterThan(0.65);
    expect(sharp).toBeGreaterThan(fooled + 0.1);
  });
});
