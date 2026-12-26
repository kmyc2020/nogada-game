/**
 * 먹고 바뀐 몸의 그림(M9-107, docs/design/jobs/eat.md §6). 사람도 펫도 이 하나로 입힌다.
 * 원점은 발밑의 땅. `draw()`가 제 몸을 그리고, 여기서는 그 앞뒤로 늘이고 덧그린다.
 */
import type { BodyId } from '../core/body';
import type { Ctx } from './figure';

const TAU = Math.PI * 2;
export interface Dress {
  /** 발에서 머리끝까지, 몸의 너비 */
  tall: number;
  wide: number;
  moving: boolean;
  /** 보는 쪽 -1·1 */
  face: number;
  /** 네발짐승: 머리가 앞에 있어 배만 덮는다 */
  pet?: boolean;
}
function dot(g: Ctx, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TAU);
  g.fill();
}
function oval(g: Ctx, x: number, y: number, rx: number, ry: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
}
/** 볼 둘 */
function cheeks(g: Ctx, d: Dress, color: string): void {
  const y = -d.tall * 0.58;
  oval(g, -d.wide * 0.22, y, d.wide * 0.11, d.wide * 0.08, color);
  oval(g, d.wide * 0.22, y, d.wide * 0.11, d.wide * 0.08, color);
}

export function dress(g: Ctx, body: BodyId | null, d: Dress, now: number, draw: () => void): void {
  if (!body) return draw();
  const { tall, wide } = d;
  /** 몸통을 앞에서 덮는 것. 얼굴은 남긴다 */
  const belly = (rx: number, ry: number, color: string, alpha: number) => {
    g.globalAlpha = alpha;
    if (d.pet) oval(g, -d.face * wide * 0.16, -tall * 0.34, wide * rx * 0.62, tall * ry, color);
    else oval(g, 0, -tall * 0.24, wide * rx, tall * ry, color);
    g.globalAlpha = 1;
  };
  const beat = Math.sin(now / (d.moving ? 75 : 260));
  g.save();
  switch (body) {
    case 'fire': {
      draw();
      cheeks(g, d, 'rgba(232,62,40,0.75)');
      // 머리 위 아지랑이와 입가의 불씨
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      for (const s of [-1, 0, 1]) {
        const up = (now / 900 + s * 0.31 + 1) % 1;
        g.strokeStyle = `rgba(255,140,60,${(1 - up) * 0.75})`;
        g.beginPath();
        g.moveTo(s * wide * 0.24, -tall * 0.98 - up * 13);
        g.quadraticCurveTo(
          s * wide * 0.24 + Math.sin(now / 160 + s) * 6,
          -tall * 1.05 - up * 13,
          s * wide * 0.24,
          -tall * 1.16 - up * 13,
        );
        g.stroke();
      }
      for (const s of [-1, 1]) {
        const r = 2.4 + Math.sin(now / 70 + s * 2) * 1.1;
        dot(g, d.face * wide * 0.3 + s * 2.6, -tall * 0.47 - r, r + 1.4, '#ff922b');
        dot(g, d.face * wide * 0.3 + s * 2.6, -tall * 0.47 - r, r, '#ffe066');
      }
      break;
    }
    case 'dough': {
      const k = d.moving ? beat : beat * 0.35;
      g.scale(1.03 + k * 0.13, 1 - k * 0.12);
      // 볼록한 떡살이 몸을 싼다
      oval(g, 0, -tall * 0.33, wide * 0.74, tall * 0.36, '#fffaf0');
      draw();
      belly(0.6, 0.25, '#fffaf0', 0.86);
      g.strokeStyle = '#e4d6bd';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(0, -tall * 0.3, wide * 0.72, tall * 0.34, 0, 0.25, Math.PI - 0.25);
      g.stroke();
      for (let i = 0; i < 6; i++)
        dot(
          g,
          Math.cos(i * 1.9) * wide * 0.46,
          -tall * 0.3 + Math.sin(i * 2.3) * tall * 0.22,
          1.7,
          '#e9dcc3',
        );
      cheeks(g, d, 'rgba(255,150,160,0.65)');
      break;
    }
    case 'puff': {
      // 통통 떠서 걷고, 머리는 그대로 작다
      g.translate(0, -4 - Math.abs(beat) * (d.moving ? 6 : 2));
      const [my, rx, ry] = d.pet ? [-0.52, 0.74, 0.66] : [-0.3, 0.96, 0.4];
      oval(g, 0, tall * my, wide * rx, tall * ry, '#f6dfa4');
      g.strokeStyle = '#d3a95a';
      g.lineWidth = 1.8;
      g.beginPath();
      g.ellipse(0, tall * my, wide * rx, tall * ry, 0, 0, TAU);
      g.stroke();
      draw();
      belly(0.86, 0.27, '#f6dfa4', 0.96);
      g.strokeStyle = '#d3a95a';
      g.lineWidth = 1.8;
      g.beginPath();
      for (const s of [-1, 0, 1]) {
        g.moveTo(s * wide * 0.42 - 3, -tall * 0.38);
        g.quadraticCurveTo(s * wide * 0.46 + 4, -tall * 0.24, s * wide * 0.38 - 2, -tall * 0.1);
      }
      g.stroke();
      break;
    }
    case 'ice': {
      draw();
      oval(g, 0, -tall * 0.44, wide * 0.38, tall * 0.42, 'rgba(140,210,255,0.42)');
      // 코끝의 고드름과 턱수염
      g.fillStyle = '#e7f7ff';
      g.strokeStyle = '#7cc0e8';
      g.lineWidth = 1;
      for (const [x, y, h] of [
        [d.face * wide * 0.16, -tall * 0.55, 10],
        [-wide * 0.2, -tall * 0.42, 7],
        [wide * 0.22, -tall * 0.42, 8],
      ] as const) {
        g.beginPath();
        g.moveTo(x - 2.6, y);
        g.lineTo(x + 2.6, y);
        g.lineTo(x, y + h);
        g.closePath();
        g.fill();
        g.stroke();
      }
      const glint = (now / 500) % 3;
      if (glint < 1) dot(g, wide * (glint - 0.5) * 0.7, -tall * 0.75, 2.2 * (1 - glint), '#fff');
      break;
    }
    case 'honey': {
      g.scale(1.03, 0.94);
      draw();
      g.fillStyle = 'rgba(245,166,20,0.62)';
      g.beginPath();
      g.moveTo(-wide * 0.46, -tall * 0.62);
      g.quadraticCurveTo(0, -tall * 1.16, wide * 0.46, -tall * 0.62);
      for (let i = 0; i <= 4; i++) {
        const x = wide * (0.46 - i * 0.23);
        const long = tall * (0.26 + 0.1 * Math.sin(now / 520 + i * 1.7) + (i % 2) * 0.12);
        g.quadraticCurveTo(x + 2, -tall * 0.62 + long, x - wide * 0.06, -tall * 0.62 + long);
        g.quadraticCurveTo(x - wide * 0.12, -tall * 0.62 + long, x - wide * 0.13, -tall * 0.6);
      }
      g.fill();
      for (let i = 0; i < 3; i++) {
        const q = (now / 1100 + i * 0.37) % 1;
        dot(g, (i - 1) * wide * 0.33, -tall * 0.3 + q * tall * 0.3, 2.8 * (1 - q * 0.5), '#f5a614');
      }
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 2.2;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(0, -tall * 0.7, wide * 0.34, Math.PI * 1.12, Math.PI * 1.42);
      g.stroke();
      break;
    }
    case 'toot': {
      const pop = Math.max(0, Math.sin(now / 430)) * 0.1;
      // 엉덩이 쪽이 불룩하고, 뒤로 작은 구름이 샌다
      const q = (now / 1300) % 1;
      g.globalAlpha = 0.65 * (1 - q);
      dot(g, -d.face * (wide * 0.5 + q * 17), -tall * 0.2 - q * 5, 4 + q * 7, '#d9cf63');
      g.globalAlpha = 1;
      oval(
        g,
        -d.face * wide * 0.24,
        -tall * 0.22,
        wide * (0.4 + pop),
        tall * (0.21 + pop),
        '#e6cf95',
      );
      g.scale(1.04 + pop * 0.5, 1);
      draw();
      cheeks(g, d, 'rgba(240,110,120,0.75)');
      break;
    }
  }
  g.restore();
}

/** 찰떡 공. 원점은 공의 한가운데 */
export function drawBall(
  g: Ctx,
  r: number,
  spin: number,
  squash: { dir: number; k: number },
): void {
  g.save();
  g.rotate(squash.dir);
  g.scale(1 - squash.k * 0.42, 1 + squash.k * 0.34);
  g.rotate(-squash.dir + spin);
  dot(g, 0, 0, r + 1.6, '#d9c9ab');
  dot(g, 0, 0, r, '#fffaf0');
  // 돌돌 말린 얼굴
  g.strokeStyle = '#4a3b2a';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * r * 0.5, -r * 0.24);
    g.lineTo(s * r * 0.22, -r * 0.1);
    g.lineTo(s * r * 0.5, r * 0.04);
    g.stroke();
    oval(g, s * r * 0.55, r * 0.24, r * 0.16, r * 0.11, '#ffb3ba');
  }
  oval(g, 0, r * 0.32, r * 0.15, r * 0.2, '#b5493f');
  g.strokeStyle = '#2f6f8f';
  g.lineWidth = 3.4;
  g.beginPath();
  g.arc(0, 0, r * 0.84, Math.PI * 1.14, Math.PI * 1.86);
  g.stroke();
  g.restore();
}
