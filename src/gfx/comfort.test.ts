import { describe, expect, it } from 'vitest';
import { FixedStepper } from '../minigames/engine/stepper';
import { DEFAULT_COMFORT, readComfort } from './comfort';

describe('보기·조작 편의(M7-04)', () => {
  it('모르는 값은 보통으로 읽는다', () => {
    expect(readComfort(null)).toEqual(DEFAULT_COMFORT);
    expect(readComfort({ text: 'toString', speed: 3, calm: 'yes' })).toEqual(DEFAULT_COMFORT);
    expect(readComfort({ text: 'huge', speed: 'slow', calm: true, contrast: true })).toEqual({
      text: 'huge',
      speed: 'slow',
      calm: true,
      contrast: true,
      sound: 'normal',
      nature: true,
    });
  });
  it('느긋하게 하면 같은 판이 천천히 흐르고, 입력 시각도 판 시간으로 바뀐다', () => {
    const s = new FixedStepper(10, 1000, 0.5);
    s.syncTo(0);
    const seen: number[] = [];
    s.advance(1000, (i) => void seen.push(i.toSim(505)));
    expect(s.simTime).toBeCloseTo(500);
    // 505ms에 누른 것은 판 시간 252.5ms
    expect(seen[25]).toBeCloseTo(252.5);
  });
});
