/** 대숲 빈터와 물길, 비질하는 사람(jobs/rod.md §6) */
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc } from '../duel/draw';
import { leafyAt } from '../wild/art';
import { box } from './art';
import { FIELD, POLES } from './boar';
import { BANK, type Dodge } from './broom';

const TAU = Math.PI * 2;
function tufts(g: Ctx, w: number, h: number) {
  g.strokeStyle = 'rgba(60,95,40,0.45)';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 46; i++) {
    const [x, y] = [30 + ((i * 97) % (w - 60)), 40 + ((i * 151) % (h - 70))];
    g.moveTo(x - 4, y - 5);
    g.lineTo(x, y);
    g.lineTo(x + 4, y - 6);
  }
  g.stroke();
}
export function drawClearing(g: Ctx) {
  box(g, -600, -400, FIELD.w + 1200, FIELD.h + 900, 0, '#4d7a3a');
  box(g, 14, 26, FIELD.w - 28, FIELD.h - 34, 60, '#a3b866');
  box(g, 60, 90, FIELD.w - 120, FIELD.h - 170, 90, '#b8b574');
  tufts(g, FIELD.w, FIELD.h);
}
/** 둘레의 대숲. 앞쪽 것은 낮게 깔아 가리지 않는다 */
export function fence(g: Ctx, add: (y: number, draw: () => void) => void, now: number) {
  const put = (x: number, y: number) => add(y, () => leafyAt(g, 2, x, y, now, 0));
  for (let x = -120; x <= FIELD.w + 120; x += 26) {
    put(x, 34 + ((x * 7) % 12));
    put(x + 12, 14);
  }
  for (let y = 60; y < FIELD.h; y += 34)
    for (const [x, d] of [
      [2, -1],
      [FIELD.w - 2, 1],
    ] as const) {
      put(x + d * ((y * 3) % 9), y);
      put(x + d * 28, y + 14);
      put(x + d * 58, y + 4);
      put(x + d * 90, y + 20);
    }
}
export function drawThick(g: Ctx, i: number, now: number) {
  const p = POLES[i]!;
  shadow(g, p.x, p.y + 1, 14);
  const sway = Math.sin(now / 900 + i) * 3;
  for (const [wide, color] of [
    [17, '#355c22'],
    [13, '#6fa63e'],
    [4, '#a9d574'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(p.x - (wide === 4 ? 3 : 0), p.y);
    g.quadraticCurveTo(p.x - (wide === 4 ? 3 : 0), p.y - 50, p.x + sway, p.y - 104);
    g.stroke();
  }
  for (const dy of [22, 48, 76]) box(g, p.x - 9, p.y - dy, 18, 3.4, 1.5, '#355c22');
  g.fillStyle = '#5d9a3a';
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI + (k / 6) * Math.PI;
    g.beginPath();
    g.ellipse(p.x + sway + Math.cos(a) * 18, p.y - 104 + Math.sin(a) * 12, 15, 5, a, 0, TAU);
    g.fill();
  }
}
/** 돌진할 길 */
export function drawCharge(g: Ctx, b: Point & { dir: number }, q: number) {
  g.save();
  g.translate(b.x, b.y);
  g.rotate(b.dir);
  g.globalAlpha = 0.25 + q * 0.3;
  g.fillStyle = '#ff6b4a';
  g.beginPath();
  g.moveTo(26, -20);
  g.lineTo(60 + q * 130, -20);
  g.lineTo(84 + q * 130, 0);
  g.lineTo(60 + q * 130, 20);
  g.lineTo(26, 20);
  g.fill();
  g.restore();
}

// ── 물길과 비질 ───────────────────────────────────────

export function drawBank(g: Ctx, now: number) {
  box(g, -600, -400, BANK.w + 1200, BANK.h + 900, 0, '#4d7a3a');
  box(g, -600, 30, BANK.river + 600, BANK.h + 500, 0, '#a3b866');
  // 다져진 길
  box(g, -600, BANK.path - 26, BANK.river + 600, 76, 20, '#cdb884');
  tufts(g, BANK.river, BANK.h);
  box(g, BANK.river - 6, -400, 140, BANK.h + 900, 0, '#d9c48f');
  box(g, BANK.river, -400, 74, BANK.h + 900, 0, '#4f94b8');
  g.fillStyle = 'rgba(255,255,255,0.38)';
  for (let i = 0; i < 26; i++) {
    const y = ((i * 47 + now * 0.034) % 900) - 160;
    box(g, BANK.river + 8 + ((i * 23) % 44), y, 3, 18, 1.5, 'rgba(255,255,255,0.38)');
  }
  box(g, BANK.river + 74, -400, 500, BANK.h + 900, 0, '#8fae5a');
}
export function drawBridge(g: Ctx) {
  const y = BANK.path;
  box(g, BANK.river - 10, y - 13, 94, 28, 3, '#6d4f31');
  for (let i = 0; i < 9; i++) box(g, BANK.river - 8 + i * 10, y - 12, 8.4, 24, 2, '#a97c4d');
}
/** 한 번 쓴 먼지. q 0 → 1 */
export function drawPuff(g: Ctx, x: number, y: number, r: number, q: number) {
  g.save();
  g.translate(x, y);
  g.globalAlpha = 0.34 * (1 - q);
  g.fillStyle = '#efe2bf';
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, r * (0.35 + q * 0.65), -Math.PI * 0.42, Math.PI * 0.42);
  g.fill();
  g.restore();
}
/** 비질하는 사람. 얼굴은 챙에 가린다. stroke: 쓰는 때(0~1) */
export function drawSweeper(
  g: Ctx,
  at: Point,
  now: number,
  o: { walk: boolean; stroke: number | null; dodge: { how: Dodge; q: number } | null },
) {
  const { x, y } = at;
  shadow(g, x, y, 12);
  const up = o.dodge ? Math.sin(o.dodge.q * Math.PI) : 0;
  const how = o.dodge?.how;
  g.save();
  g.translate(x, y - 14);
  g.save();
  if (how === 'bend') {
    g.translate(0, 8);
    g.rotate(1.15 * up);
    g.translate(0, -8);
  }
  if (how === 'tilt') g.rotate(-0.42 * up);
  drawFigure(
    g,
    { shirt: '#8a8468', hat: 'none' },
    { look: 0.6, step: o.walk ? Math.sin(now / 130) : 0, blink: true },
  );
  // 숙인 고개: 밀짚모자의 챙이 얼굴을 덮는다
  g.fillStyle = '#c99a3c';
  g.beginPath();
  g.ellipse(2, -12.5, 15, 6.4, 0.08, 0, TAU);
  g.fill();
  g.fillStyle = '#e0b04b';
  g.beginPath();
  g.ellipse(2, -14, 14.4, 5.4, 0.08, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(1.5, -15.5, 7.6, Math.PI, 0);
  g.fill();
  g.restore();
  // 빗자루
  const swing =
    how === 'brush' ? -1.7 * up : o.stroke === null ? 0 : Math.sin(o.stroke * Math.PI) * 0.75;
  g.translate(7, 2);
  g.rotate(0.55 - swing);
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-4, -16);
  g.lineTo(6, 18);
  g.stroke();
  g.strokeStyle = '#c2a05a';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = -3; i <= 3; i++) {
    g.moveTo(5.5, 15);
    g.lineTo(9 + i * 3, 29);
  }
  g.stroke();
  box(g, 2, 15, 7.5, 3, 1, '#7a4f3a');
  disc(g, 0, -2, 3, '#f7d9b9');
  g.restore();
}
export function drawCandy(g: Ctx, x: number, y: number) {
  box(g, x - 4, y + 2, 8, 20, 3, '#5c3d12');
  box(g, x - 3, y + 3, 6, 18, 2.4, '#fff1c9');
  g.fillStyle = 'rgba(200,150,70,0.6)';
  for (let i = 0; i < 4; i++) g.fillRect(x - 3, y + 5 + i * 4, 6, 1.4);
}
