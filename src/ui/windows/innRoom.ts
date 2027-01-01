/** 주막 안의 그림(M9-76): 저녁의 일을 마칠 때마다 불·앞치마·의자와 손님·문의 구멍이 하나씩 생긴다 */
import type { Look } from '../../data/schema';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import { drawDallae } from '../../minigames/together/art';
import { drawChair } from '../../minigames/together/chairArt';
import { drawApron } from '../../minigames/together/saltArt';
import { drawBundle } from '../../minigames/together/leakArt';
import { drawHung } from '../../minigames/together/tuskArt';

export const W = 360;
export const H = 150;
const INK = '#2b1d14';
const LOOKS: readonly Look[] = [
  { shirt: '#6f8f5a', hat: 'straw' },
  { shirt: '#8a6fb0', hat: 'gat' },
  { shirt: '#b0653f', hat: 'none' },
  { shirt: '#4f7f95', hat: 'scarf' },
  { shirt: '#c05a48', hat: 'scarf' },
  { shirt: '#7d7a70', hat: 'straw' },
];
export interface Room {
  fire: boolean;
  apron: boolean;
  chairs: boolean;
  hole: boolean;
  tusk: boolean;
  bowl: boolean;
  shelf: boolean;
  /** 벽에 걸린 숯 지도: 아직 없음 / 걸려 있음 / 보따리 표시 */
  map: 'none' | 'plain' | 'marked';
  night: boolean;
  guests: number;
}
const box = (g: Ctx, c: string, x: number, y: number, w: number, h: number, r = 2) => {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const oval = (g: Ctx, c: string, x: number, y: number, rx: number, ry: number, turn = 0) => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, 7);
  g.fill();
};

function stove(g: Ctx, lit: boolean, now: number) {
  box(g, INK, 12, 84, 84, 44, 6);
  box(g, '#a08468', 15, 87, 78, 38, 4);
  oval(g, INK, 54, 126, 19, 20);
  box(g, '#a08468', 15, 125, 78, 2);
  if (lit)
    for (let i = 0; i < 3; i++) {
      const up = 14 + Math.sin(now / 130 + i * 2) * 4;
      oval(g, i === 1 ? '#ffd43b' : '#f76707', 44 + i * 10, 125 - up / 2, 5, up / 2);
    }
  oval(g, INK, 54, 80, 35, 17);
  oval(g, '#4b4640', 54, 79, 32, 14);
  oval(g, INK, 54, 69, 35, 8);
  oval(g, lit ? '#d8a860' : '#332c28', 54, 69, 30, 5.5);
  if (!lit) return;
  for (let i = 0; i < 4; i++) {
    const k = (now / 2600 + i / 4) % 1;
    oval(
      g,
      `rgba(255,250,240,${(0.5 * (1 - k)).toFixed(3)})`,
      40 + i * 9 + Math.sin(k * 6 + i) * 4,
      62 - k * 46,
      5 + k * 8,
      5 + k * 8,
    );
  }
}

function door(g: Ctx, hole: boolean, night: boolean) {
  box(g, INK, 196, 20, 58, 84, 3);
  box(g, '#8d6b45', 200, 24, 50, 80, 2);
  for (const x of [216, 233]) box(g, '#6f5233', x, 24, 2, 80);
  if (!hole) return;
  const out = night ? '#26325c' : '#a9d3ea';
  for (const [c, k] of [
    ['#c49a68', 2],
    [out, 0],
  ] as const) {
    oval(g, c, 225, 42, 8 + k, 8 + k);
    oval(g, c, 225, 66, 16 + k, 17 + k);
    for (const s of [-1, 1]) {
      oval(g, c, 225 + s * 17, 56, 9 + k, 4.5 + k, -s * 0.7);
      oval(g, c, 225 + s * 8, 85, 5 + k, 9 + k);
    }
  }
  if (night) oval(g, '#fff3bf', 230, 58, 4, 4);
}

export function drawInnRoom(g: Ctx, r: Room, now: number): void {
  box(g, '#e6cfa4', 0, 0, W, 104, 0);
  box(g, '#c9a878', 0, 98, W, 6, 0);
  box(g, '#b98a57', 0, 104, W, H - 104, 0);
  for (const y of [118, 134]) box(g, 'rgba(90,58,28,0.28)', 0, y, W, 2, 0);
  door(g, r.hole, r.night);
  if (r.tusk) drawHung(g, 225, 24, 0.8, 0.06);
  stove(g, r.fire, now);
  if (r.bowl) {
    shadow(g, 112, 138, 10);
    oval(g, INK, 112, 134, 12, 6);
    oval(g, '#c0582b', 112, 133, 10, 4.5);
    oval(g, '#f3dcae', 112, 131.5, 7.5, 2.8);
  }
  if (r.shelf) {
    box(g, INK, 146, 42, 46, 6, 2);
    box(g, '#a06a3c', 148, 43, 42, 3, 1);
    drawBundle(g, 169, 43, 0.66);
  }
  if (r.map !== 'none') {
    box(g, INK, 272, 18, 66, 50, 3);
    box(g, '#eadcb8', 274, 20, 62, 46, 2);
    g.strokeStyle = '#3b3330';
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(280, 60);
    g.lineTo(296, 52);
    g.lineTo(300, 40);
    g.lineTo(316, 36);
    g.moveTo(278, 38);
    g.lineTo(286, 27);
    g.lineTo(294, 38);
    g.moveTo(316, 60);
    g.lineTo(323, 50);
    g.lineTo(330, 60);
    g.stroke();
    if (r.map === 'marked') {
      g.strokeStyle = '#c92a2a';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(320, 33, 7, 0, 7);
      g.stroke();
    }
  }
  if (r.apron) {
    oval(g, INK, 122, 22, 3, 3);
    g.save();
    g.translate(122, 20);
    g.scale(0.72, 0.72);
    drawApron(g, 0, 2, r.night ? Math.sin(now / 1400) * 0.03 : 0);
    g.restore();
  }
  g.save();
  g.translate(160, 130);
  g.scale(1.25, 1.25);
  drawDallae(g, now, { face: 1, moving: false, ready: false, hit: 1 });
  g.restore();
  const seats: readonly (readonly [number, number])[] = [
    [282, 110],
    [330, 110],
    [258, 142],
    [306, 142],
    [210, 142],
    [340, 145],
  ];
  seats.forEach(([x, y], i) => {
    const sit = i < r.guests;
    if (!sit && (!r.chairs || i > 3)) return;
    shadow(g, x, y, 14);
    g.save();
    g.translate(x, y);
    if (r.chairs) {
      g.scale(0.27, 0.27);
      drawChair(g, 1, 0, false);
    } else {
      // 고치기 전에는 엎어 놓은 독에 앉는다
      box(g, INK, -13, -19, 26, 20, 5);
      box(g, '#7a5a43', -11, -17, 22, 16, 4);
    }
    g.restore();
    if (!sit) return;
    const sip = (now / 1000 + i * 1.3) % 5;
    const up = sip > 3.6 ? Math.sin(((sip - 3.6) / 1.4) * Math.PI) * 9 : 0;
    g.save();
    g.translate(x, y - 31);
    g.scale(1.1, 1.1);
    drawFigure(g, LOOKS[i]!, { look: i % 2 ? -1 : 1, blink: sip < 0.12 });
    box(g, '#f3ead8', -6, 2 - up, 12, 5, 3);
    g.restore();
  });
  if (!r.night) return;
  const glow = g.createRadialGradient(54, 100, 10, 54, 100, 260);
  glow.addColorStop(0, 'rgba(255,170,70,0.20)');
  glow.addColorStop(1, 'rgba(30,20,60,0.28)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
}
