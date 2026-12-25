/** 이어지는 사건의 장면 그림(M9-30h): 뒤 풍경, 그 앞의 사람들, 가운데 놓인 것 */
import type { Look } from '../../data';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import type { AffairScene } from '../affairText';

export const W = 360;
export const H = 176;
const GROUND = 112;

/** 창에 나오는 사람들의 차림. kid 크기는 작게 그린다 */
const PEOPLE: Readonly<Record<string, Look & { small?: true }>> = {
  ferryman: { shirt: '#4f6f8a', hat: 'straw', beard: true },
  stranger: { shirt: '#7d6a55', hat: 'none' },
  wife: { shirt: '#b5647a', hat: 'scarf' },
  kid: { shirt: '#d08a3a', hat: 'none', small: true },
  kid2: { shirt: '#7aa06a', hat: 'none', small: true },
  smith: { shirt: '#6a5a52', hat: 'scarf' },
  charcoal: { shirt: '#4a4640', hat: 'straw', beard: true },
  aunt: { shirt: '#7a8f5a', hat: 'scarf' },
  granny: { shirt: '#a3567a', hat: 'none' },
  manA: { shirt: '#8a5a3a', hat: 'gat' },
  manB: { shirt: '#4f7a78', hat: 'gat' },
  elder: { shirt: '#d9d2c0', hat: 'gat', beard: true },
  son: { shirt: '#5a6fa0', hat: 'none' },
  guard: { shirt: '#5f6f4a', hat: 'helmet' },
};
export const isPerson = (id: string): boolean => id in PEOPLE;

const SKY: Record<AffairScene['bg'], readonly [string, string, string]> = {
  shore: ['#bfe0ea', '#e9f3ec', '#dcc894'],
  night: ['#1d2748', '#3c4a74', '#4a5a4c'],
  village: ['#c9e4ee', '#f3efd9', '#cfd79a'],
  hill: ['#bcd9e2', '#e6eed4', '#8fb06a'],
  yard: ['#cfe3e6', '#f4ecd4', '#d9c08c'],
  house: ['#e8d3a6', '#dcc08a', '#a87c4c'],
  market: ['#cde2ea', '#f5ead0', '#dbbf86'],
};

const pic = (g: Ctx, emoji: string, x: number, y: number, size: number) => {
  g.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(emoji, x, y);
};
const box = (g: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};

/** 초가집 한 채 */
function hut(g: Ctx, x: number, y: number, s: number, dark: boolean): void {
  box(g, dark ? '#4a4038' : '#e6d3a8', x - 30 * s, y - 30 * s, 60 * s, 30 * s);
  box(g, dark ? '#f2c65a' : '#8a6238', x - 7 * s, y - 20 * s, 14 * s, 20 * s);
  g.fillStyle = dark ? '#5a5040' : '#c79a4c';
  g.beginPath();
  g.moveTo(x - 42 * s, y - 26 * s);
  g.quadraticCurveTo(x, y - 74 * s, x + 42 * s, y - 26 * s);
  g.closePath();
  g.fill();
}

function backdrop(g: Ctx, bg: AffairScene['bg'], now: number): void {
  const [top, low, ground] = SKY[bg];
  const sky = g.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, top);
  sky.addColorStop(1, low);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, GROUND);
  if (bg === 'shore' || bg === 'hill') {
    for (const [x, h, c] of [
      [60, 66, '#9dbfae'],
      [210, 82, '#8fb3a2'],
      [330, 58, '#a6c6b4'],
    ] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - 110, GROUND);
      g.quadraticCurveTo(x, GROUND - h * 1.7, x + 110, GROUND);
      g.fill();
    }
  }
  if (bg === 'shore') {
    box(g, '#79b4c9', 0, 84, W, 34);
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const x = ((i * 47 + now / 90) % (W + 30)) - 15;
      g.beginPath();
      g.moveTo(x, 92 + (i % 3) * 8);
      g.lineTo(x + 16, 92 + (i % 3) * 8);
      g.stroke();
    }
  }
  if (bg === 'night') {
    for (let i = 0; i < 22; i++) {
      g.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(now / 900 + i));
      box(g, '#fff6d0', (i * 83) % W, (i * 37) % 70, 2, 2);
    }
    g.globalAlpha = 1;
    g.fillStyle = '#fdf0b8';
    g.beginPath();
    g.arc(306, 30, 14, 0, 7);
    g.fill();
    hut(g, 66, GROUND, 0.8, true);
  }
  if (bg === 'village') {
    hut(g, 62, GROUND, 1, false);
    hut(g, 304, GROUND, 0.85, false);
  }
  if (bg === 'yard') {
    hut(g, 50, GROUND - 6, 0.9, false);
    hut(g, 312, GROUND - 6, 0.9, false);
  }
  if (bg === 'house') {
    box(g, '#8a6238', 0, 0, W, 9);
    box(g, '#8a6238', 40, 0, 9, GROUND);
    box(g, '#8a6238', 311, 0, 9, GROUND);
    box(g, '#fff8e4', 142, 24, 76, 60);
    g.strokeStyle = '#8a6238';
    g.lineWidth = 3;
    g.strokeRect(142, 24, 76, 60);
    for (const x of [161, 180, 199]) box(g, '#8a6238', x - 1, 24, 2, 60);
    for (const y of [44, 64]) box(g, '#8a6238', 142, y, 76, 2);
  }
  if (bg === 'market')
    [44, 316].forEach((x, i) => {
      box(g, '#7a5a36', x - 38, 48, 4, 64);
      box(g, '#7a5a36', x + 34, 48, 4, 64);
      for (let k = 0; k < 6; k++)
        box(g, k % 2 ? '#fff4dc' : i ? '#5f8f7a' : '#c9574a', x - 42 + k * 14, 40, 14, 16);
      box(g, '#a87c4c', x - 38, 88, 76, 24);
    });
  box(g, ground, 0, GROUND, W, H - GROUND);
  if (bg === 'yard') {
    // 다툼거리가 된 돌담
    box(g, '#a59a86', 168, 64, 24, 92);
    for (let i = 0; i < 9; i++)
      box(g, i % 2 ? '#8d826f' : '#bdb19b', 169 + (i % 2) * 10, 66 + i * 10, 12, 8);
  }
  if (bg === 'shore' || bg === 'night') {
    g.strokeStyle = bg === 'night' ? '#64785a' : '#a59a52';
    g.lineWidth = 2.5;
    for (let i = 0; i < 9; i++) {
      const x = i < 5 ? 4 + i * 7 : W - 4 - (i - 5) * 8;
      const sway = Math.sin(now / 700 + i) * 3;
      g.beginPath();
      g.moveTo(x, H);
      g.quadraticCurveTo(x, 140, x + sway + 3, 112 - (i % 3) * 8);
      g.stroke();
    }
  }
}

/** now가 0이면 움직이지 않는다(움직임 줄이기) */
export function drawAffair(g: Ctx, scene: AffairScene, emoji: string, now: number): void {
  backdrop(g, scene.bg, now);
  const who = scene.who;
  const spots = who.length === 1 ? [112] : [92, 268];
  who.forEach((id, i) => {
    const p = PEOPLE[id];
    if (!p) return;
    const k = p.small ? 1.7 : 2.3;
    const x = spots[i % spots.length]!;
    const y = 158 - 14 * k + (now ? Math.sin(now / 420 + i * 2) * 1.2 : 0);
    shadow(g, x, 158, 11 * k);
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    drawFigure(g, p, { look: i === 0 ? 1 : -1 });
    g.restore();
  });
  // 담장은 뒤 풍경에 이미 서 있다
  if (emoji === '🧱') return;
  const x = who.length === 1 ? 236 : 180;
  shadow(g, x, 160, 24);
  pic(g, emoji, x, 134 + (now ? Math.sin(now / 520) * 2 : 0), 46);
}
