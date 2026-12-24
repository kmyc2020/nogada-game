/** 큰 장날 겨루기의 어려움(M8-04): 이웃은 가볍게, 명인은 버릇과 앞날을 봐야 이긴다 */
import { describe, expect, it } from 'vitest';
import { offer, startTrade, tradeWon, type FairKind } from '../src/core/fairPlay';
import { playFair, type Skill } from './fairBot';

const N = 150;
const rate = (kind: FairKind, level: number, edge: number, skill: Skill) => {
  let won = 0;
  for (let i = 0; i < N; i++) won += +playFair(kind, { seed: `s${i}`, level, edge }, skill);
  return won / N;
};

describe.each(['cook', 'race', 'wrestle', 'trade'] as const)('%s', (kind) => {
  it('보이는 대로만 둬도 이웃은 거의 이기고, 명인에게는 자주 진다', () => {
    expect(rate(kind, 0, 1, 'casual')).toBeGreaterThan(0.7);
    expect(rate(kind, 3, 1, 'casual')).toBeLessThan(0.85);
  });
  it('버릇과 앞날까지 보면 명인도 이긴다', () => {
    expect(rate(kind, 3, 1, 'careful')).toBeGreaterThan(0.75);
  });
  it('아무거나 눌러서는 맞수를 못 이긴다', () => {
    expect(rate(kind, 2, 1, 'random')).toBeLessThan(0.45);
  });
});

it('장사: 한 가지 값만 부르거나 외친 값을 다 믿어서는 넉살을 쉽게 못 이긴다', () => {
  for (const price of [0, 1, 2]) {
    let won = 0;
    for (let i = 0; i < N; i++) {
      let g = startTrade({ seed: `s${i}`, level: 1, edge: 0 });
      while (tradeWon(g) === null) {
        const next = offer(g, { price, extra: false });
        g = next === g ? offer(g, 'pass') : next;
      }
      won += +tradeWon(g)!;
    }
    expect(won / N, `값 ${price}`).toBeLessThan(0.5);
  }
  expect(rate('trade', 1, 0, 'casual')).toBeLessThan(0.75);
  expect(rate('trade', 1, 0, 'careful')).toBeGreaterThan(0.85);
});
