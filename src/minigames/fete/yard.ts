/** 내가 여는 잔치의 마당(M9-40g): 뒤에 선 우리 집과, 고른 꾸밈 */
import type { FeastDecor } from '../../data/feast';
import { shadow } from '../../gfx/figure';
import type { Ctx } from '../fair/frame';

const COLORS = ['#e8574a', '#ffd45e', '#5fb98a', '#5a9fd8', '#f79bb9'];

function rect(g: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function roof(g: Ctx, x: number, y: number, w: number): void {
  g.fillStyle = '#b5523f';
  g.beginPath();
  g.moveTo(x - 12, y + 32);
  g.quadraticCurveTo(x + 6, y + 22, x + 18, y);
  g.lineTo(x + w - 18, y);
  g.quadraticCurveTo(x + w - 6, y + 22, x + w + 12, y + 32);
  g.fill();
  g.fillStyle = '#8f3d2f';
  for (let i = 1; i < 8; i++) g.fillRect(x + (i * w) / 8, y + 4, 2, 26);
  rect(g, x + 14, y - 4, w - 28, 6, '#8f3d2f');
}

/** 뒤쪽: 집과 하늘에 거는 것 */
export function drawHome(g: Ctx, decor: FeastDecor, night: boolean, now: number): void {
  const [x, y, w] = [222, 132, 116];
  rect(g, x, y + 30, w, 62, night ? '#c9a67c' : '#f3dfb8');
  rect(g, x, y + 30, 5, 62, '#8a5a34');
  rect(g, x + w - 5, y + 30, 5, 62, '#8a5a34');
  rect(g, x + 44, y + 44, 28, 48, '#8a5a34');
  rect(g, x + 47, y + 47, 22, 45, '#a9713f');
  for (const dx of [14, 82]) {
    rect(g, x + dx, y + 46, 20, 20, '#8a5a34');
    rect(g, x + dx + 2, y + 48, 16, 16, night ? '#ffd97a' : '#cfe8f0');
    rect(g, x + dx + 9, y + 48, 2, 16, '#8a5a34');
  }
  roof(g, x, y, w);
  if (decor === 'flag')
    for (const [row, sag] of [
      [62, 22],
      [96, 16],
    ] as const)
      for (let i = 0; i < 15; i++) {
        const fx = i * 25 - 2;
        const fy = row + Math.sin((i / 14) * Math.PI) * sag;
        g.fillStyle = COLORS[(i + row) % COLORS.length]!;
        g.beginPath();
        g.moveTo(fx, fy);
        g.lineTo(fx + 21, fy);
        g.lineTo(fx + 10.5, fy + 19 + Math.sin(now / 380 + i) * 2);
        g.fill();
      }
}

function lantern(g: Ctx, x: number, y: number, night: boolean, now: number): void {
  shadow(g, x, y + 4, 9);
  rect(g, x - 2, y - 62, 4, 66, '#6d4a2c');
  rect(g, x - 2, y - 62, 17, 3, '#6d4a2c');
  const lx = x + 14 + Math.sin(now / 600 + x) * 1.5;
  if (night) {
    g.fillStyle = 'rgba(255,190,90,0.25)';
    g.beginPath();
    g.arc(lx, y - 44, 30, 0, 7);
    g.fill();
  }
  g.fillStyle = '#e8574a';
  g.beginPath();
  g.ellipse(lx, y - 44, 10, 13, 0, 0, 7);
  g.fill();
  rect(g, lx - 6, y - 58, 12, 3, '#ffd45e');
  rect(g, lx - 6, y - 33, 12, 3, '#ffd45e');
}

function pot(g: Ctx, x: number, y: number, n: number): void {
  shadow(g, x, y + 4, 13);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.08 + (i % 5) * 0.21);
    const r = 14 + (i > 4 ? 10 : 0);
    const [fx, fy] = [x + Math.cos(a) * r, y - 20 + Math.sin(a) * r];
    g.fillStyle = COLORS[(i + n) % COLORS.length]!;
    g.beginPath();
    g.arc(fx, fy, 6, 0, 7);
    g.fill();
    rect(g, fx - 1.5, fy - 1.5, 3, 3, '#fff6cf');
  }
  g.fillStyle = '#7a4b33';
  g.beginPath();
  g.moveTo(x - 12, y - 20);
  g.lineTo(x + 12, y - 20);
  g.quadraticCurveTo(x + 17, y - 6, x + 8, y + 4);
  g.lineTo(x - 8, y + 4);
  g.quadraticCurveTo(x - 17, y - 6, x - 12, y - 20);
  g.fill();
}

/** 여섯 폭 병풍. 폭마다 산과 해, 매화가 번갈아 있다 */
function screen(g: Ctx, x: number, y: number): void {
  shadow(g, x + 60, y + 3, 62);
  for (let i = 0; i < 6; i++) {
    const px = x + i * 20;
    const lift = i % 2 ? 4 : 0;
    rect(g, px, y - 62 + lift, 20, 64, '#7a3b2e');
    rect(g, px + 2, y - 59 + lift, 16, 56, '#fbf1d8');
    if (i % 2 === 0) {
      g.fillStyle = '#6fa58c';
      g.beginPath();
      g.moveTo(px + 2, y - 14 + lift);
      g.lineTo(px + 10, y - 34 + lift);
      g.lineTo(px + 18, y - 14 + lift);
      g.fill();
      g.fillStyle = '#e8574a';
      g.beginPath();
      g.arc(px + 13, y - 48 + lift, 3.5, 0, 7);
      g.fill();
    } else {
      rect(g, px + 9, y - 50 + lift, 2, 42, '#6d4a2c');
      g.fillStyle = '#f08fb0';
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.arc(px + 6 + (k % 2) * 8, y - 48 + k * 8 + lift, 2.6, 0, 7);
        g.fill();
      }
    }
  }
}

/** 마당에 놓는 것. 사람과 앞뒤가 맞게 아래 끝을 함께 준다 */
export function yardItems(
  g: Ctx,
  decor: FeastDecor,
  night: boolean,
  now: number,
): { y: number; draw(): void }[] {
  if (decor === 'screen') return [{ y: 250, draw: () => screen(g, 108, 250) }];
  if (decor === 'flag') return [];
  const at = [
    [18, 336],
    [332, 262],
    [128, 246],
    [16, 562],
    [334, 566],
  ] as const;
  return at.map(([x, y], i) => ({
    y,
    draw: () => (decor === 'lantern' ? lantern(g, x, y, night, now) : pot(g, x, y, i)),
  }));
}
