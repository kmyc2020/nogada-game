import { describe, expect, it } from 'vitest';
import { Stick, STICK_R } from './stick';

describe('화면 스틱', () => {
  it('조금 민 것은 무시하고, 많이 밀수록 세지며 1을 넘지 않는다', () => {
    const s = new Stick();
    expect(s.vector()).toEqual({ x: 0, y: 0 });
    s.press(100, 500);
    s.move(104, 500);
    expect(s.vector()).toEqual({ x: 0, y: 0 });
    s.move(113, 500);
    expect(s.vector().x).toBeCloseTo(0.5);
    s.move(100, 400);
    expect(s.vector().y).toBeCloseTo(-1);
    s.release();
    expect(s.active).toBe(false);
    expect(s.vector()).toEqual({ x: 0, y: 0 });
  });

  it('바탕 위를 누르면 그쪽으로 바로 밀리고, 멀리 끌면 중심이 따라와 금방 꺾인다', () => {
    const s = new Stick();
    s.press(108, 500, { x: 78, y: 500 });
    expect(s.vector().x).toBeCloseTo(1);
    s.move(400, 500);
    // 중심이 손가락 STICK_R 뒤까지 따라왔으므로 그보다 조금 더 되돌리면 반대쪽이다
    s.move(400 - STICK_R - 30, 500);
    expect(s.vector().x).toBeCloseTo(-1);
  });
});
