/** 흰 담비(M9-62e). 뱃속·마을·싸움이 함께 쓴다. 그림 문자에는 흰 담비가 없어 늘 이 그림으로 그린다 */
import type { Ctx } from './figure';

export const KIT = '🐿️';
const INK = '#22304f';
const TAU = Math.PI * 2;
const blob = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
};
const disc = (g: Ctx, x: number, y: number, r: number, color: string) => blob(g, x, y, r, r, color);

/** 흰 담비. 원점은 발밑, 오른쪽을 본다 */
export function drawKit(g: Ctx, now: number, o: { moving: boolean; face: number; k?: number }) {
  g.save();
  g.scale(o.face * (o.k ?? 1), o.k ?? 1);
  const hop = o.moving ? Math.abs(Math.sin(now / 75)) * 6 : 0;
  const bend = o.moving ? Math.sin(now / 75) * 5 : 0;
  g.translate(0, -hop);
  // 꼬리 끝만 까맣다
  for (const [wide, color] of [
    [9, INK],
    [5.5, '#ffffff'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-14, -8);
    g.quadraticCurveTo(-25, -10, -29, -20 + Math.sin(now / 200) * 3);
    g.stroke();
  }
  disc(g, -29, -20 + Math.sin(now / 200) * 3, 4.6, INK);
  g.strokeStyle = INK;
  g.lineWidth = 4;
  for (const x of [-12, -7, 8, 12]) {
    g.beginPath();
    g.moveTo(x, -6);
    g.lineTo(x + bend * (x < 0 ? -0.5 : 0.5), 0);
    g.stroke();
  }
  blob(g, -1, -9 - Math.abs(bend) * 0.6, 18, 8.5, INK);
  blob(g, -1, -9 - Math.abs(bend) * 0.6, 15.8, 6.3, '#ffffff');
  for (const x of [9, 17]) disc(g, x, -26, 4.4, INK);
  for (const x of [9, 17]) disc(g, x, -26, 2.4, '#ffc9d6');
  blob(g, 14, -19, 10.5, 9, INK);
  blob(g, 14, -19, 8.4, 7, '#ffffff');
  const shut = now % 2600 < 110;
  if (shut) blob(g, 16, -20, 2.4, 0.8, INK);
  else disc(g, 16, -20, 2.3, INK);
  if (!shut) disc(g, 16.8, -20.8, 0.8, '#ffffff');
  disc(g, 22.5, -18, 1.9, '#ff8787');
  g.restore();
}

/** 땅속을 달리는 흙더미. 원점은 땅바닥, wide 안팎으로 솟는다 */
export function drawMound(g: Ctx, x: number, y: number, now: number, wide = 20): void {
  g.save();
  g.translate(x, y);
  blob(g, 0, 3, wide + 3, wide * 0.42, 'rgba(40,28,20,0.35)');
  blob(g, 0, -1, wide, wide * 0.46, '#5b4030');
  blob(g, -wide * 0.1, -4, wide * 0.72, wide * 0.36, '#8a6448');
  for (let i = 0; i < 5; i++) {
    const t = (now / 260 + i / 5) % 1;
    const a = i * 2.4;
    disc(g, Math.cos(a) * wide * (0.4 + t * 0.6), -6 - Math.sin(t * Math.PI) * 13, 2.6, '#a47b58');
  }
  g.restore();
}
/** 드나든 구멍. k: 1이면 다 열림 */
export function drawHole(g: Ctx, x: number, y: number, k: number, wide = 20): void {
  if (k <= 0) return;
  blob(g, x, y, (wide + 5) * k, (wide * 0.46 + 4) * k, '#8a6448');
  blob(g, x, y, wide * k, wide * 0.42 * k, '#2a1c16');
}
