/** 큰 장날 겨루기의 어려움(M8-04): 이웃은 가볍게, 명인은 버릇과 앞날을 봐야 이긴다 */
import { describe, expect, it } from 'vitest';
import type { FairKind } from '../src/core/fairPlay';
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
