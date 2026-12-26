/** 맞서는 멧돼지가 화면 밖에 있지 않은지(사용자: "돼지가 여전히 모니터 보이는곳 위에 있는데?") */
import { describe, expect, it } from 'vitest';
import { edgeOf, frameAll } from './frame';

const me = { x: 480, y: 900 };
const views = [
  [360, 640],
  [360, 780],
  [700, 480],
  [926, 480],
  [1144, 480],
] as const;

describe('나와 멧돼지를 한 화면에', () => {
  it.each(views)('%i×%i: 어느 쪽에서 와도 둘 다 보인다', (width, height) => {
    for (let a = 0; a < 16; a++)
      for (const far of [60, 200, 330, 430]) {
        const t = (a / 16) * Math.PI * 2;
        const lord = { x: me.x + Math.cos(t) * far, y: me.y + Math.sin(t) * far };
        const cam = frameAll(me, [lord], { width, height });
        for (const p of [me, lord]) {
          const x = (p.x - cam.x) * cam.z + width / 2;
          const y = (p.y - cam.y) * cam.z + height / 2;
          expect(x).toBeGreaterThan(20);
          expect(x).toBeLessThan(width - 20);
          // 발밑이 이만큼 내려와야 몸이 안내 글 아래로 보인다
          expect(y).toBeGreaterThan(80);
          expect(y).toBeLessThan(height - 20);
        }
      }
  });

  it('너무 멀어도 나는 늘 보이고, 가장자리 표시가 그쪽을 가리킨다', () => {
    const view = { width: 926, height: 480 };
    const lord = { x: 480, y: 0 };
    const cam = frameAll(me, [lord], view);
    const mine = (me.y - cam.y) * cam.z + 240;
    expect(mine).toBeGreaterThan(300);
    expect(mine).toBeLessThan(470);
    const edge = edgeOf({ x: 463, y: (lord.y - cam.y) * cam.z + 240 }, view)!;
    expect(edge.y).toBeGreaterThan(40);
    expect(edge.y).toBeLessThan(120);
    expect(edge.dir).toBeCloseTo(-Math.PI / 2);
    expect(edgeOf({ x: 400, y: 200 }, view)).toBeNull();
  });
});
