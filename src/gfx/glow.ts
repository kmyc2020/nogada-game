/** 귀한 것의 빛무리(M8-07a). 등급 빛깔로 숨 쉬듯 번지고 둘레에 반짝임이 돈다 */
export function drawGlow(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  now: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(now / 320);
  const R = r * (1.25 + pulse * 0.25);
  const halo = g.createRadialGradient(x, y, r * 0.2, x, y, R);
  halo.addColorStop(0, `${color}cc`);
  halo.addColorStop(0.6, `${color}66`);
  halo.addColorStop(1, `${color}00`);
  g.fillStyle = halo;
  g.beginPath();
  g.arc(x, y, R, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 3; i++) {
    const a = now / 900 + (i * Math.PI * 2) / 3;
    const k = 0.5 + 0.5 * Math.sin(now / 180 + i * 2);
    spark(g, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, 3 + k * 3.5, color);
  }
}

/** 네 갈래 별 하나 */
export function spark(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 === 0 ? r : r * 0.35;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
  g.fillStyle = '#fffbe8';
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.stroke();
}
