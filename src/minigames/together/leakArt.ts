/** 비 새는 밤의 그림 부품(M9-76h). 선반의 보자기는 주막 창도 그린다 */
import type { Ctx } from '../../gfx/figure';

const INK = '#3a2718';

export const box = (g: Ctx, c: string, x: number, y: number, w: number, h: number, r = 2) => {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
export const oval = (g: Ctx, c: string, x: number, y: number, rx: number, ry: number) => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, 7);
  g.fill();
};

/** 선반의 보자기. 원점은 밑 가운데 */
export function drawBundle(g: Ctx, x: number, y: number, k = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  oval(g, INK, 0, -11, 19, 13);
  oval(g, '#c2435d', 0, -11, 16.5, 10.5);
  for (const s of [-1, 1]) {
    g.save();
    g.translate(0, -23);
    g.rotate(s * 0.7);
    oval(g, INK, s * 7, 0, 9, 5);
    oval(g, '#e06a80', s * 7, 0, 7, 3.2);
    g.restore();
  }
  oval(g, '#f2b8c2', 0, -22, 3.5, 3.5);
  // 내 이름이 적힌 쪽지
  box(g, INK, 8, -14, 14, 11, 1);
  box(g, '#fff6e0', 9, -13, 12, 9, 1);
  box(g, '#8d7a62', 11, -10.5, 8, 1.4, 0);
  box(g, '#8d7a62', 11, -7.5, 6, 1.4, 0);
  g.restore();
}
