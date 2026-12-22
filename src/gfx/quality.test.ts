import { describe, expect, it } from 'vitest';
import { createQuality } from './quality';

const run = (q: ReturnType<typeof createQuality>, ms: () => number, frames = 400) => {
  for (let i = 0; i < frames; i++) q.frame(ms());
};

describe('버벅이면 가볍게 그리기(M7-06)', () => {
  it('부드러우면 그대로 둔다', () => {
    const q = createQuality();
    run(q, () => 16.7);
    expect(q.scale).toBe(1);
  });
  it('그림이 무거워 느리면 부드러워질 때까지 낮춘다', () => {
    const q = createQuality();
    run(q, () => 34 * q.scale ** 2);
    expect(q.scale).toBeCloseTo(0.75);
  });
  it('낮춰도 빨라지지 않으면 되돌리고 멈춘다(절전 모드 30프레임)', () => {
    const q = createQuality();
    run(q, () => 33.4, 2000);
    expect(q.scale).toBe(1);
  });
  it('잠깐 멈춘 시간은 세지 않는다', () => {
    const q = createQuality();
    run(q, () => 1000);
    expect(q.scale).toBe(1);
  });
});
