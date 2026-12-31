/** 밤의 대숲과 거울 앞마당(M9-87)의 그림 */
import type { Ctx } from '../../gfx/figure';
import { shadow } from '../../gfx/figure';
import { drawFigure, HERO } from '../../gfx/figure';
import { disc } from '../duel/draw';
import { drawFoeBody } from '../duel/foeBody';
import { GROVE, type Bamboo, type Mob } from './grove';

const TAU = Math.PI * 2;
const TALL = 120;
const FALL_MS = 500;

/** 숲 바닥. moon 0~1: 달이 드러난 정도 */
export function drawGroveFloor(
  g: Ctx,
  box: { x: number; y: number; w: number; h: number },
  moon: number,
): void {
  g.fillStyle = '#0d1720';
  g.fillRect(box.x, box.y, box.w, box.h);
  // 숲 바깥의 어둠에도 대나무가 빽빽하다
  g.lineWidth = 9;
  g.strokeStyle = '#15242b';
  g.beginPath();
  for (let i = -12; i < 40; i++) {
    const x = i * 26 + ((i * i * 7) % 11);
    if (x > 10 && x < GROVE.w - 10) continue;
    g.moveTo(x, box.y);
    g.lineTo(x + ((i * 5) % 7) - 3, box.y + box.h);
  }
  g.stroke();
  const lit = g.createRadialGradient(340, 300, 40, 340, 300, 440);
  lit.addColorStop(0, '#35503f');
  lit.addColorStop(1, '#1d3230');
  g.fillStyle = lit;
  g.beginPath();
  g.roundRect(0, 14, GROVE.w, GROVE.h - 14, 60);
  g.fill();
  for (let i = 0; i < 150; i++) {
    const x = (i * 137.5) % GROVE.w;
    const y = 30 + ((i * 71.3) % (GROVE.h - 50));
    g.strokeStyle = i % 3 ? 'rgba(130,170,130,0.22)' : 'rgba(210,225,190,0.2)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 7, y - 2 - (i % 4));
    g.stroke();
  }
  if (moon <= 0) return;
  g.fillStyle = `rgba(196,222,255,${0.26 * moon})`;
  g.beginPath();
  g.roundRect(0, 14, GROVE.w, GROVE.h - 14, 60);
  g.fill();
}
/** 마지막에 드러나는 달과 그 빛 */
export function drawBigMoon(g: Ctx, w: number, k: number): void {
  if (k <= 0) return;
  g.save();
  g.globalAlpha = k;
  const x = w / 2;
  const y = 96 - (1 - k) * 30;
  const glow = g.createRadialGradient(x, y, 20, x, y, 210);
  glow.addColorStop(0, 'rgba(230,242,255,0.75)');
  glow.addColorStop(1, 'rgba(230,242,255,0)');
  g.fillStyle = glow;
  g.fillRect(x - 210, y - 210, 420, 420);
  disc(g, x, y, 46, '#fdfdf2');
  disc(g, x - 14, y - 10, 8, '#e9ebdd');
  disc(g, x + 12, y + 13, 11, '#eceedf');
  g.restore();
}

/** 땅에 붙는 것: 밑동과 누운 줄기 */
export function drawLying(g: Ctx, b: Bamboo, t: number): void {
  if (b.cut === null || t - b.cut < FALL_MS) return;
  const a = b.dir;
  g.save();
  g.globalAlpha = 0.85;
  g.lineCap = 'round';
  g.translate(b.x + Math.cos(a) * 14, b.y + Math.sin(a) * 10);
  for (const [w, c] of [
    [9, '#1f3a26'],
    [6, '#6f9a58'],
    [2, '#a8c98a'],
  ] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * TALL * 0.85, Math.sin(a) * TALL * 0.66);
    g.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const k = 0.5 + i * 0.13;
    g.fillStyle = i % 2 ? '#3f6b3c' : '#4d7d47';
    g.beginPath();
    g.ellipse(
      Math.cos(a) * TALL * k,
      Math.sin(a) * TALL * k * 0.78,
      14,
      4,
      a + (i % 2 ? 0.7 : -0.7),
      0,
      TAU,
    );
    g.fill();
  }
  g.restore();
}
/** 서 있거나 넘어가는 대나무. thin: 사람을 가려 비친다 */
export function drawStalk(
  g: Ctx,
  b: Bamboo,
  t: number,
  now: number,
  thin: boolean,
  calm: boolean,
): void {
  const gone = b.cut === null ? 0 : (t - b.cut) / FALL_MS;
  shadow(g, b.x, b.y, 10);
  // 밑동: 비스듬히 잘린 자리가 하얗다
  g.fillStyle = '#2f5133';
  g.fillRect(b.x - 5, b.y - 13, 10, 13);
  if (b.cut !== null) {
    g.fillStyle = '#e3efc4';
    g.beginPath();
    g.ellipse(b.x, b.y - 13, 5, 2.4, -0.4, 0, TAU);
    g.fill();
  }
  if (gone >= 1) return;
  const fall = gone * gone;
  const sway = calm ? 0 : Math.sin(now / 1100 + b.x) * 2;
  // 눕는 쪽으로 넘어간다: 끝이 위에서 그쪽 땅으로
  const top = {
    x: Math.cos(b.dir) * TALL * 0.95 * fall + sway * (1 - fall),
    y: -TALL * Math.cos((fall * Math.PI) / 2) + Math.sin(b.dir) * TALL * 0.75 * fall,
  };
  const slip = Math.sin(Math.min(1, gone * 3) * (Math.PI / 2)) * (b.cut === null ? 0 : 6);
  g.save();
  if (thin) g.globalAlpha *= 0.4;
  g.translate(b.x + Math.cos(b.dir) * slip, b.y - 12);
  g.lineCap = 'round';
  for (const [w, c, dx] of [
    [11, '#1d3a26', 0],
    [8, '#5c8a4c', 0],
    [2.4, '#c4dfb0', -2],
  ] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(dx, 0);
    g.lineTo(top.x + dx, top.y);
    g.stroke();
  }
  g.strokeStyle = '#1d3a26';
  g.lineWidth = 2;
  const nx = -top.y / TALL;
  const ny = top.x / TALL;
  for (const k of [0.2, 0.42, 0.64, 0.84]) {
    g.beginPath();
    g.moveTo(top.x * k - nx * 4.5, top.y * k - ny * 4.5);
    g.lineTo(top.x * k + nx * 4.5, top.y * k + ny * 4.5);
    g.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const k = 0.62 + (i % 5) * 0.095;
    const a = i * 0.83 + b.id + (calm ? 0 : Math.sin(now / 420 + i + b.x) * 0.1);
    g.fillStyle = ['#2f5b38', '#4c7f4a', '#77a566'][i % 3]!;
    g.beginPath();
    g.ellipse(top.x * k + Math.cos(a) * 14, top.y * k + Math.sin(a) * 8, 13, 3.6, a, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** 덥석 무는 너구리. 맞으면 핑그르르 날아간다 */
export function drawCoon(g: Ctx, m: Mob, t: number, now: number): void {
  if (t < m.born) return;
  const r = GROVE.foe.r;
  g.save();
  if (m.deadAt !== null) {
    const k = (t - m.deadAt) / 700;
    g.globalAlpha *= Math.max(0, 1 - k * k);
    const far = 120 * (1 - (1 - k) ** 2);
    shadow(g, m.x + Math.cos(m.fly) * far, m.y + Math.sin(m.fly) * far + 10, r * 0.7);
    g.translate(
      m.x + Math.cos(m.fly) * far,
      m.y + Math.sin(m.fly) * far - Math.sin(k * Math.PI) * 40,
    );
    g.rotate(k * 10 * (Math.cos(m.fly) > 0 ? 1 : -1));
    drawFoeBody(g, '🦝', r, m.dir);
    g.restore();
    return;
  }
  const inK = Math.min(1, (t - m.born) / 260);
  g.globalAlpha *= inK;
  shadow(g, m.x, m.y + 10, r);
  const wind = m.windAt === null ? 0 : Math.min(1, (t - m.windAt) / GROVE.foe.windup);
  if (wind > 0) {
    // 덥석 물 자리
    g.fillStyle = `rgba(255,70,50,${0.2 + wind * 0.3})`;
    disc(g, m.x + Math.cos(m.dir) * 18, m.y + Math.sin(m.dir) * 18, 20, g.fillStyle);
  }
  const back = wind > 0.85 ? -9 : wind * 7;
  g.translate(
    m.x - Math.cos(m.dir) * back,
    m.y - Math.sin(m.dir) * back - Math.abs(Math.sin(now / 95 + m.id)) * 3,
  );
  if (m.windAt !== null) g.scale(1 + wind * 0.08, 1 - wind * 0.12);
  drawFoeBody(g, '🦝', r, m.dir);
  g.restore();
}

// ── 거울 앞마당 ───────────────────────────────────────

export const YARD = { mirror: { x: 180, y: 250 }, start: { x: 180, y: 500 } } as const;
export function drawYard(g: Ctx, box: { x: number; y: number; w: number; h: number }): void {
  g.fillStyle = '#1b2233';
  g.fillRect(box.x, box.y, box.w, box.h);
  g.fillStyle = '#4b4a52';
  g.fillRect(box.x, 236, box.w, box.y + box.h - 236);
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 40; i++) {
    const x = box.x + ((i * 167.3) % box.w);
    const y = 262 + ((i * 53.9) % Math.max(60, box.y + box.h - 270));
    g.beginPath();
    g.ellipse(x, y, 22, 8, 0, 0, TAU);
    g.fill();
  }
  // 집의 벽과 창호
  g.fillStyle = '#5b4636';
  g.fillRect(box.x, 96, box.w, 142);
  g.fillStyle = '#3a2c22';
  g.fillRect(box.x, 90, box.w, 12);
  g.fillRect(box.x, 230, box.w, 8);
  for (let x = 180 - 460; x < 700; x += 230) {
    if (Math.abs(x + 50 - 180) < 90) continue;
    g.fillStyle = '#f3d9a0';
    g.fillRect(x, 124, 100, 84);
    g.strokeStyle = '#3a2c22';
    g.lineWidth = 4;
    g.strokeRect(x, 124, 100, 84);
    g.lineWidth = 2;
    g.beginPath();
    for (const k of [25, 50, 75]) {
      g.moveTo(x + k, 124);
      g.lineTo(x + k, 208);
    }
    for (const k of [28, 56]) {
      g.moveTo(x, 124 + k);
      g.lineTo(x + 100, 124 + k);
    }
    g.stroke();
  }
}
/** 놋 테의 거울. you: 거울 속 나의 자리와 든 손(0~1), glow: 은빛이 넘치는 정도 */
export function drawMirror(
  g: Ctx,
  now: number,
  you: { x: number; far: number; step: number; look: number; hand: number },
  glow: number,
): void {
  const { x, y } = YARD.mirror;
  g.save();
  g.translate(x, y);
  shadow(g, 0, 4, 52);
  g.fillStyle = '#7a5a24';
  g.fillRect(-46, -8, 14, 14);
  g.fillRect(32, -8, 14, 14);
  g.fillStyle = '#c59a3f';
  g.beginPath();
  g.roundRect(-52, -156, 104, 150, 46);
  g.fill();
  g.fillStyle = '#f0d58a';
  g.beginPath();
  g.roundRect(-47, -151, 94, 140, 42);
  g.fill();
  g.beginPath();
  g.roundRect(-42, -146, 84, 130, 38);
  const sky = g.createLinearGradient(0, -146, 0, -16);
  sky.addColorStop(0, '#8fa6bb');
  sky.addColorStop(1, '#e2ebf3');
  g.fillStyle = sky;
  g.fill();
  g.save();
  g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.ellipse(0, -30, 14 + i * 13 + ((now / 60) % 13), 4 + i * 3, 0, 0, TAU);
    g.stroke();
  }
  const k = 1.75 - you.far * 0.95;
  g.translate(you.x * 0.5, -40 - you.far * 22);
  g.scale(k, k);
  drawFigure(g, HERO, { step: you.step, look: you.look });
  if (you.hand > 0) drawHand(g, 1, you.hand);
  g.restore();
  if (glow > 0) {
    g.shadowColor = '#e7f2ff';
    g.shadowBlur = 40 * glow;
    g.fillStyle = `rgba(240,248,255,${0.9 * glow})`;
    g.beginPath();
    g.roundRect(-42, -146, 84, 130, 38);
    g.fill();
  }
  g.restore();
}
/** 든 손. side: 1이면 오른쪽 */
export function drawHand(g: Ctx, side: 1 | -1, k: number): void {
  g.strokeStyle = '#2f6f8f';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(side * 7, -3);
  g.lineTo(side * (10 + 3 * k), 2 - 20 * k);
  g.stroke();
  disc(g, side * (10 + 3 * k), 1 - 22 * k, 3.2, '#f7d9b9');
}
