import { describe, expect, it } from 'vitest';
import { PadTracker } from '../engine/pad';
import type { InputFrame } from '../engine/types';
import { Controls } from './controls';

describe('걸어 다니는 판의 Shift', () => {
  const setup = () => {
    const pad = new PadTracker();
    const c = new Controls();
    c.strides = true;
    const step = (now: number) => {
      c.read({ pad: pad.read() } as InputFrame, { bomb: false, pet: false }, now);
      return c.take().dash;
    };
    return { pad, step };
  };
  it('화면이 한 장 그려지는 사이에 눌렀다 떼도 구른다', () => {
    const { pad, step } = setup();
    pad.keyDown('ShiftLeft');
    pad.keyUp('ShiftLeft');
    expect(step(16)).toBe(true);
    expect(step(32)).toBe(false);
  });
  it('톡 누르면 떼는 순간 한 번 구르고, 꾹 누르면 구르지 않는다', () => {
    const { pad, step } = setup();
    pad.keyDown('ShiftLeft');
    expect(step(16)).toBe(false);
    pad.keyUp('ShiftLeft');
    expect(step(100)).toBe(true);
    expect(step(116)).toBe(false);
    pad.keyDown('ShiftLeft');
    expect(step(200)).toBe(false);
    pad.keyUp('ShiftLeft');
    expect(step(900)).toBe(false);
  });
});
