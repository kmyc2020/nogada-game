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

  it('바탕을 누르면 중심이 제자리에 고정되어, 멀리 끌어도 끌려오지 않는다', () => {
    const s = new Stick();
    s.press(108, 500, { x: 78, y: 500 });
    expect(s.vector().x).toBeCloseTo(1);
    s.move(400, 500);
    s.move(78, 460);
    // 손가락이 바탕의 위쪽이면 어디를 거쳐 왔든 위로 간다
    expect(s.vector().x).toBeCloseTo(0);
    expect(s.vector().y).toBeCloseTo(-1);
  });

  it('바탕 밖을 끌어도 그림은 바탕 자리에서만 그린다', () => {
    const at: number[][] = [];
    const g = new Proxy(
      {},
      {
        get:
          (_, k) =>
          (...a: number[]) =>
            k === 'arc' && at.push(a),
        set: () => true,
      },
    );
    const s = new Stick();
    s.press(300, 200);
    s.move(400, 200);
    s.draw(g as never, { x: 78, y: 500 });
    for (const [x, y] of at) expect(Math.hypot(x! - 78, y! - 500)).toBeLessThan(STICK_R);
    // 되돌리면 금방 반대로 꺾인다
    s.move(400 - STICK_R - 30, 200);
    expect(s.vector().x).toBeCloseTo(-1);
  });
});
