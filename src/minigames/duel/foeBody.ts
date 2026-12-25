/** 어느 쪽을 보는지가 보이는 적(M9-70): 발밑의 고리, 네 발 달린 몸, 등 쪽에서 보이는 꼬리 */
import type { Ctx } from '../../gfx/figure';
import { emojiAt } from './draw';

type Tail = 'ring' | 'stub' | 'bushy';
/** 몸빛, 어두운 빛, 꼬리 */
const FUR: Record<string, readonly [string, string, Tail]> = {
  '🦝': ['#8b8f96', '#4a4e55', 'ring'],
  '🐗': ['#8a5f45', '#57392a', 'stub'],
  '🦊': ['#ff6a1f', '#b8430d', 'bushy'],
};
const DEG = Math.PI / 180;

export const hasBody = (emoji: string): boolean => emoji in FUR;

/** 발밑의 고리 둘: 보는 쪽은 붉고 등 쪽은 노랗다. 내가 등 쪽이면(lit) 등이 환해진다 */
export function drawFacing(g: Ctx, x: number, y: number, r: number, a: number, lit: boolean): void {
  const arc = (mid: number, half: number, color: string, width: number, alpha: number) => {
    g.globalAlpha = alpha;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.beginPath();
    // 기울어진 땅 위의 원이라 각도도 원에서 재고 세로만 눕힌다
    for (let i = 0; i <= 24; i++) {
      const t = mid + ((i / 24) * 2 - 1) * half;
      g.lineTo(x + Math.cos(t) * r * 1.55, y + r * 0.6 + Math.sin(t) * r * 1.55 * 0.62);
    }
    g.stroke();
  };
  g.save();
  if (lit) arc(a + Math.PI, 72 * DEG, '#ffc400', 8, 1);
  else arc(a + Math.PI, 72 * DEG, '#ffe08a', 5, 0.75);
  arc(a, 26 * DEG, '#d43d3d', 5, 1);
  g.restore();
}

function drawTail(g: Ctx, kind: Tail, r: number, a: number, body: string, dark: string): void {
  const x = -r * Math.cos(a);
  const y = -0.55 * r * Math.sin(a);
  g.save();
  const angle = Math.atan2(y - 0.25 * r, x);
  if (kind === 'ring') {
    g.translate(x * 0.75, y * 0.75);
    g.rotate(angle);
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(0, -0.24 * r, 1.15 * r, 0.48 * r, 0.24 * r);
    g.fill();
    g.fillStyle = dark;
    for (const at of [0.3, 0.62, 0.94]) g.fillRect(at * r, -0.24 * r, 0.16 * r, 0.48 * r);
  } else if (kind === 'stub') {
    g.translate(x * 0.9, y * 0.9);
    g.rotate(angle);
    g.strokeStyle = dark;
    g.lineWidth = Math.max(2, 0.1 * r);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(0.3 * r, 0.22 * r, 0.5 * r, -0.05 * r);
    g.stroke();
    g.fillStyle = dark;
    g.beginPath();
    g.arc(0.5 * r, -0.05 * r, 0.12 * r, 0, Math.PI * 2);
    g.fill();
  } else {
    g.translate(x * 0.75, y * 0.75);
    g.rotate(angle);
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(0.6 * r, 0, 0.72 * r, 0.32 * r, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(1.14 * r, 0, 0.2 * r, 0.2 * r, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** 가운데가 (0, 0). kick: 다리를 버둥거리는 정도(넘어졌을 때) */
export function drawFoeBody(g: Ctx, emoji: string, r: number, a: number, kick = 0): void {
  const [fur, dark, tail] = FUR[emoji]!;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const body = () => {
    g.fillStyle = dark;
    for (const [i, x] of [-0.62, -0.22, 0.22, 0.62].entries()) {
      const long = 0.42 + kick * 0.2 * (i % 2 ? 1 : -1);
      g.beginPath();
      g.roundRect((x - 0.14) * r, 0.42 * r, 0.28 * r, long * r, 0.12 * r);
      g.fill();
    }
    g.fillStyle = fur;
    g.beginPath();
    g.ellipse(0, 0, r * (1 - 0.12 * Math.abs(sin)), 0.72 * r, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha *= 0.28;
    g.fillStyle = dark;
    g.beginPath();
    g.ellipse(-0.2 * r * cos, -0.22 * r - 0.12 * r * sin, 0.62 * r, 0.34 * r, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha /= 0.28;
  };
  const face = () => {
    g.save();
    g.translate(0.62 * r * cos, 0.4 * r * sin - 0.12 * r);
    if (emoji === '🐗' && cos > 0.1) g.scale(-1, 1);
    emojiAt(g, emoji, 0, 0, 1.75 * r);
    g.restore();
  };
  // 저쪽을 보면 얼굴이 몸에 가리고 꼬리가 앞에 온다
  if (sin < -0.35) {
    face();
    body();
    drawTail(g, tail, r, a, fur, dark);
  } else {
    drawTail(g, tail, r, a, fur, dark);
    body();
    face();
  }
}
