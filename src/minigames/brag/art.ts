/** 우기는 잔치(M9-110 §6)의 그림. 규칙은 모른다 */
import type { Look } from '../../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawBundle } from '../cart/art';
import { drawBoar } from '../wild/art';
import type { ItemKind } from './downhill';
import type { Tool } from './boast';

const TAU = Math.PI * 2;
const PAPER = '#fff6e0';
const INK = '#3b2a1e';
export const NEOKSAL: Look = { shirt: '#8a3f7a', hat: 'gat' };
export const SOLGIT: Look = { shirt: '#c9a24a', hat: 'scarf' };
export const DALLE: Look = { shirt: '#d9688a', hat: 'none' };
const FOLK: readonly Look[] = [
  { shirt: '#5f7f4f', hat: 'none' },
  { shirt: '#4b6a8a', hat: 'scarf' },
  { shirt: '#b0664a', hat: 'none' },
  { shirt: '#7a6a9a', hat: 'straw' },
  { shirt: '#c08a3a', hat: 'none' },
  { shirt: '#4a8a86', hat: 'scarf' },
];
export const folk = (i: number): Look => FOLK[Math.abs(i) % FOLK.length]!;

export interface BodyLook {
  face?: number;
  moving?: boolean;
  back?: boolean;
  size?: number;
  /** 납작해졌거나 뻗었다 */
  down?: 'flat' | 'lie';
  fly?: boolean;
  cloud?: boolean;
  red?: boolean;
  glow?: number;
  blink?: boolean;
}
/** 발이 (x, y)에 닿게 */
export function drawBody(g: Ctx, look: Look, x: number, y: number, t: number, o: BodyLook = {}) {
  const k = o.size ?? 1;
  const lift = o.fly ? 30 + Math.sin(t / 160) * 4 : 0;
  shadow(g, x, y, 13 * k * (o.fly ? 0.7 : 1));
  g.save();
  g.translate(x, y - lift);
  if (o.down === 'lie') {
    g.translate(0, -6);
    g.rotate(Math.PI / 2);
  } else g.translate(0, -14 * k * (o.down === 'flat' ? 0.25 : 1));
  g.scale(k * (o.down === 'flat' ? 1.5 : 1), k * (o.down === 'flat' ? 0.25 : 1));
  if (o.fly)
    for (const s of [-1, 1]) {
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#c9b7d6';
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(s * 15, -4, 13, 6, s * (-0.5 + Math.sin(t / 70) * 0.5), 0, TAU);
      g.fill();
      g.stroke();
    }
  drawFigure(g, look, {
    look: o.face ?? 0,
    step: o.moving ? Math.sin(t / 75) : 0,
    back: o.back ?? false,
    blink: o.blink || !!o.down,
  });
  if (o.red) {
    g.globalAlpha = 0.6;
    disc(g, (o.face ?? 0) * 2 - 5, -8, 4, '#f03e3e');
    disc(g, (o.face ?? 0) * 2 + 5, -8, 4, '#f03e3e');
    g.globalAlpha = 1;
  }
  g.restore();
  if (o.cloud) drawCloud(g, x, y - 58 * k - lift, t);
  if (o.glow) {
    g.globalAlpha = Math.min(1, o.glow);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(x, y - 14 * k - lift, 24 * k, 32 * k, 0, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }
}
function drawCloud(g: Ctx, x: number, y: number, t: number) {
  g.strokeStyle = '#4dabf7';
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const q = (t / 420 + i * 0.37) % 1;
    const dx = (i - 2.5) * 7;
    g.beginPath();
    g.moveTo(x + dx, y + 8 + q * 34);
    g.lineTo(x + dx - 2, y + 15 + q * 34);
    g.stroke();
  }
  for (const [dx, dy, r] of [
    [-14, 2, 10],
    [0, -4, 13],
    [14, 2, 10],
    [0, 5, 11],
  ] as const)
    disc(g, x + dx, y + dy, r, '#6c7a89');
}

/** 무 */
export function drawRadish(g: Ctx, x: number, y: number, k = 1, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(k, k);
  g.fillStyle = '#5a9e3d';
  for (const s of [-0.5, 0, 0.5]) {
    g.beginPath();
    g.ellipse(-12, s * 7, 7, 2.6, s, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#fffdf6';
  g.strokeStyle = '#b8c4a0';
  g.lineWidth = 1.5;
  g.beginPath();
  g.ellipse(2, 0, 10, 5.5, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.restore();
}
/** 다리가 난 고등어 */
export function drawWalker(g: Ctx, x: number, y: number, t: number, face: number) {
  const s = Math.sin(t / 60);
  shadow(g, x, y + 2, 9);
  g.strokeStyle = '#4a3b2a';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  for (const k of [-1, 1]) {
    g.moveTo(x + k * 4, y - 10);
    g.lineTo(x + k * 4 + k * s * 5, y + 1);
  }
  g.stroke();
  g.save();
  g.translate(x, y - 15 - Math.abs(s) * 3);
  if (face > 0) g.scale(-1, 1);
  emojiAt(g, '🐟', 0, 0, 22);
  g.restore();
}

export interface StallLook {
  mine: boolean;
  /** 머리에 이고 뛴다 */
  hold: boolean;
  sway: number;
  size: number;
  /** 비를 맞아 간판 글씨가 흘러내린다 */
  melt?: boolean;
  glow?: number;
  /** 간판 */
  sign: string;
}
/** 좌판. (x, y)는 가운데 */
export function drawStand(g: Ctx, x: number, y: number, o: StallLook) {
  if (!o.hold) shadow(g, x, y + 16 * o.size, 30 * o.size);
  g.save();
  g.translate(x, y);
  g.rotate(o.sway);
  g.scale(o.size, o.size);
  const cloth = o.mine ? '#3f7f9f' : '#8a3f7a';
  g.strokeStyle = '#6b4520';
  g.lineWidth = 4;
  if (!o.hold) {
    g.beginPath();
    for (const s of [-22, 22]) {
      g.moveTo(s, 4);
      g.lineTo(s, 15);
    }
    g.stroke();
  }
  g.fillStyle = '#a9743f';
  g.beginPath();
  g.roundRect(-28, -8, 56, 15, 4);
  g.fill();
  g.fillStyle = cloth;
  g.fillRect(-28, 1, 56, 7);
  for (let i = 0; i < 7; i++) {
    g.beginPath();
    g.arc(-24 + i * 8, 8, 4, 0, Math.PI);
    g.fill();
  }
  if (o.mine) {
    emojiAt(g, '🐟', -15, -9, 16);
    emojiAt(g, '🐟', 1, -11, 16);
    drawRadish(g, 17, -9, 0.8, -0.3);
  } else {
    drawRadish(g, -15, -9, 0.8, -0.3);
    emojiAt(g, '🐟', 2, -10, 16);
    disc(g, 16, -10, 6, '#f08c1a');
    disc(g, 21, -7, 6, '#e8741a');
  }
  // 간판
  g.fillStyle = PAPER;
  g.strokeStyle = '#6b4520';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(-17, -38, 34, 17, 3);
  g.fill();
  g.stroke();
  textAt(g, o.sign, 0, -29, 11, o.mine ? '#2f6f8f' : '#8a3f7a', false);
  if (o.melt) {
    g.fillStyle = '#8a3f7a';
    for (const [dx, h] of [
      [-9, 14],
      [-1, 20],
      [8, 11],
    ] as const)
      g.fillRect(dx, -25, 2.5, h);
  }
  g.restore();
  if (!o.glow) return;
  g.globalAlpha = Math.min(1, o.glow);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(x, y - 8, 42 * o.size, 34 * o.size, 0, 0, TAU);
  g.stroke();
  g.globalAlpha = 1;
}
/** 삿갓을 깊이 쓴 손님 */
export function drawHat(g: Ctx, x: number, y: number, t: number, moving: boolean, face: number) {
  drawBody(g, { shirt: '#5a5148', hat: 'none' }, x, y, t, { moving, face });
  const hop = moving ? Math.abs(Math.sin(t / 75)) : 0;
  g.fillStyle = '#c9a868';
  g.strokeStyle = '#8d6b3a';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - 23, y - 19 - hop);
  g.lineTo(x, y - 45 - hop);
  g.lineTo(x + 23, y - 19 - hop);
  g.quadraticCurveTo(x, y - 12 - hop, x - 23, y - 19 - hop);
  g.fill();
  g.stroke();
  g.fillStyle = '#d9688a';
  g.beginPath();
  g.moveTo(x + face * 11, y - 8);
  g.arc(x + face * 11, y - 8, 3.4, -2.2, -0.6);
  g.fill();
}
/** 줄에 널린 빨래 */
export function drawLine(g: Ctx, x: number, y: number, w: number, t: number) {
  g.strokeStyle = '#6b4520';
  g.lineWidth = 4;
  g.beginPath();
  for (const s of [0, w]) {
    g.moveTo(x + s, y + 6);
    g.lineTo(x + s, y - 40);
  }
  g.stroke();
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x, y - 37);
  g.quadraticCurveTo(x + w / 2, y - 30, x + w, y - 37);
  g.stroke();
  for (const [i, c] of ['#e9ecef', '#d9688a', '#e9ecef'].entries()) {
    g.fillStyle = c;
    const dx = Math.sin(t / 400 + i) * 2;
    g.beginPath();
    g.moveTo(x + 14 + i * 28, y - 34);
    g.lineTo(x + 32 + i * 28, y - 34);
    g.lineTo(x + 32 + i * 28 + dx, y - 14);
    g.lineTo(x + 14 + i * 28 + dx, y - 14);
    g.fill();
  }
}
export function drawWell(g: Ctx, x: number, y: number, r: number) {
  shadow(g, x, y + 10, r + 8);
  disc(g, x, y + 4, r, '#868e96');
  disc(g, x, y, r, '#adb5bd');
  disc(g, x, y, r - 7, '#2b4a5e');
  g.strokeStyle = '#6b4520';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x - r + 2, y);
  g.lineTo(x - r + 2, y - 36);
  g.lineTo(x + r - 2, y - 36);
  g.lineTo(x + r - 2, y);
  g.stroke();
}
export function drawBench(g: Ctx, x: number, y: number, w: number, h: number) {
  shadow(g, x + w / 2, y + h + 4, w * 0.6);
  g.fillStyle = '#7d5128';
  g.fillRect(x + 3, y + 8, w - 6, h - 2);
  g.fillStyle = '#c99a5b';
  g.strokeStyle = '#7d5128';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x, y - 4, w, h, 4);
  g.fill();
  g.stroke();
  g.beginPath();
  for (let i = 1; i < 4; i++) {
    g.moveTo(x + 2, y - 4 + (h * i) / 4);
    g.lineTo(x + w - 2, y - 4 + (h * i) / 4);
  }
  g.stroke();
}

/** 웃는 얼굴을 먹으로 그린 호박 */
export function drawPumpkin(g: Ctx, x: number, y: number, r: number, mood: 'smile' | 'cry', t = 0) {
  g.fillStyle = '#4a7a2c';
  g.fillRect(x - r * 0.1, y - r * 1.12, r * 0.2, r * 0.35);
  for (const [dx, w] of [
    [-0.45, 0.6],
    [0.45, 0.6],
    [0, 0.62],
  ] as const) {
    g.fillStyle = dx ? '#e8841a' : '#f59f2f';
    g.beginPath();
    g.ellipse(x + dx * r, y, w * r, r * 0.85, 0, 0, TAU);
    g.fill();
  }
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.5, r * 0.09);
  g.lineCap = 'round';
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(x + s * r * 0.42, y - r * 0.12);
    g.arc(
      x + s * r * 0.3,
      y - r * 0.12,
      r * 0.13,
      s > 0 ? 0 : Math.PI,
      s > 0 ? Math.PI : TAU,
      s > 0,
    );
  }
  g.stroke();
  g.beginPath();
  if (mood === 'smile') g.arc(x, y + r * 0.12, r * 0.34, 0.15, Math.PI - 0.15);
  else g.arc(x, y + r * 0.5, r * 0.28, Math.PI + 0.2, TAU - 0.2);
  g.stroke();
  if (mood === 'cry')
    for (const s of [-1, 1]) {
      const q = (t / 500 + (s > 0 ? 0.5 : 0)) % 1;
      disc(g, x + s * r * (0.35 + q * 0.5), y + r * q * 0.9, r * 0.14, '#74c0fc');
    }
}
/** 포대기에 싼 것 */
export function drawBaby(g: Ctx, x: number, y: number, turn: number, open: number, k = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(k, k);
  g.fillStyle = '#d9688a';
  g.beginPath();
  g.ellipse(0, 5, 13, 15, 0, 0, TAU);
  g.fill();
  if (open > 0) drawPumpkin(g, 0, -6, 9, 'smile');
  else {
    g.fillStyle = '#e892ab';
    g.beginPath();
    g.ellipse(0, -6, 9, 8, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#fff';
  for (const [dx, dy] of [
    [-5, 8],
    [5, 10],
    [0, 14],
  ] as const)
    disc(g, dx, dy, 1.8, '#fff');
  g.restore();
}
/** 붉은 신 한 짝 */
export function drawShoe(g: Ctx, x: number, y: number, k = 1) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#d43d3d';
  g.beginPath();
  g.moveTo(-10, -7);
  g.quadraticCurveTo(-12, 2, -7, 3);
  g.lineTo(9, 3);
  g.quadraticCurveTo(15, 0, 11, -4);
  g.quadraticCurveTo(3, -1, -1, -7);
  g.fill();
  g.fillStyle = '#7a1f1f';
  g.beginPath();
  g.ellipse(-5.5, -7, 4.6, 2, 0, 0, TAU);
  g.fill();
  g.restore();
}
export function drawItem(g: Ctx, kind: ItemKind, x: number, y: number, t: number, air: number) {
  if (air > 0) {
    g.globalAlpha = 0.4;
    disc(g, x, y, 12, '#5b3a1c');
    g.globalAlpha = 1;
  } else shadow(g, x, y + 5, 13);
  const h = Math.sin(air * Math.PI) * 60;
  if (kind === 'fish') {
    g.save();
    g.translate(x, y - h);
    g.rotate(air > 0 ? t / 90 : 0.2);
    emojiAt(g, '🐟', 0, 0, 25);
    g.restore();
  } else if (kind === 'radish') drawRadish(g, x, y - h, 1.35, t / 110);
  else if (air > 0) {
    g.save();
    g.translate(x, y - h);
    g.rotate(t / 100);
    drawJar(g, 0, 0, 1);
    g.restore();
  } else
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4;
      g.fillStyle = i % 2 ? '#8a4f2a' : '#a5673a';
      g.beginPath();
      const [px, py] = [x + Math.cos(a) * 15, y + Math.sin(a) * 9];
      g.moveTo(px - 7, py + 3);
      g.lineTo(px, py - 7);
      g.lineTo(px + 7, py + 3);
      g.fill();
    }
}
function drawJar(g: Ctx, x: number, y: number, k: number) {
  g.fillStyle = '#8a4f2a';
  g.beginPath();
  g.ellipse(x, y, 11 * k, 13 * k, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#5e3218';
  g.beginPath();
  g.ellipse(x, y - 11 * k, 8 * k, 3 * k, 0, 0, TAU);
  g.fill();
}
/** 뒤에서 본 수레와 솔깃: 위로 달아난다. (x, y)는 수레의 바퀴 밑 */
export function drawFlee(
  g: Ctx,
  x: number,
  y: number,
  t: number,
  o: { left: number; arm: boolean; still: boolean; tag: boolean; heavy: boolean; glow: number },
) {
  const hop = o.still ? 0 : Math.abs(Math.sin(t / (o.heavy ? 45 : 80))) * (o.heavy ? 6 : 3);
  drawBody(g, SOLGIT, x, y - 34, t, { moving: !o.still, back: !o.arm, face: o.arm ? 0.4 : 0 });
  if (o.arm) {
    g.strokeStyle = SOLGIT.shirt;
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + 8, y - 52);
    g.lineTo(x + 19, y - 74);
    g.stroke();
  }
  shadow(g, x, y + 2, 34);
  g.save();
  g.translate(x, y - hop);
  g.rotate(o.heavy ? Math.sin(t / 60) * 0.12 : 0);
  g.fillStyle = '#5b3a1c';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.roundRect(s * 30 - 5, -22, 10, 25, 4);
    g.fill();
  }
  g.fillStyle = '#a9743f';
  g.strokeStyle = '#6b4520';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(-25, -30, 50, 26, 4);
  g.fill();
  g.stroke();
  for (let i = 0; i < o.left; i++) {
    g.save();
    g.translate(i > 2 ? (i - 3.5) * 24 : (i - 1) * 19, i > 2 ? -54 : -37);
    drawBundle(g, i, 0.75);
    g.restore();
  }
  if (o.tag) {
    g.fillStyle = PAPER;
    g.strokeStyle = '#6b4520';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(-20, -22, 40, 16, 3);
    g.fill();
    g.stroke();
    textAt(g, '솔깃 것', 0, -13.5, 10, '#a5791a', false);
  }
  g.restore();
  if (!o.glow) return;
  g.globalAlpha = Math.min(1, o.glow);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(x, y - 30, 46, 50, 0, 0, TAU);
  g.stroke();
  g.globalAlpha = 1;
}

/** 잔치 상과 우기는 이의 윗몸. (x, y)는 상의 가운데 */
export function drawTeller(
  g: Ctx,
  look: Look,
  x: number,
  y: number,
  t: number,
  o: { talk: boolean; hurt: boolean; fan: boolean },
) {
  g.save();
  g.translate(x, y - 21 + (o.hurt ? 5 : 0));
  g.scale(1.75, o.hurt ? 1.5 : 1.75);
  drawFigure(g, look, { look: 0.7, blink: o.hurt });
  if (o.talk) {
    g.fillStyle = '#7a2f2f';
    g.beginPath();
    g.ellipse(2.5, -5, 2.6, 1 + Math.abs(Math.sin(t / 80)) * 2, 0, 0, TAU);
    g.fill();
  }
  g.restore();
  if (o.fan) {
    g.save();
    g.translate(x + 25, y - 16);
    g.rotate(Math.sin(t / 130) * 0.35 - 0.3);
    g.fillStyle = '#fff6e0';
    g.strokeStyle = '#8a3f7a';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, 6);
    g.arc(0, 6, 19, -2.4, -0.7);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
  g.fillStyle = '#8a5a2c';
  g.strokeStyle = '#5b3a1c';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(x - 40, y, 84, 13, 5);
  g.fill();
  g.stroke();
}

/** 먹물 번진 테 */
export function drawInk(g: Ctx, x: number, y: number, w: number, h: number) {
  g.fillStyle = 'rgba(90,60,30,0.14)';
  g.fillRect(x, y, w, h);
  // 붓으로 두른 듯 안쪽이 들쭉날쭉한 테
  g.fillStyle = '#2b2118';
  g.beginPath();
  g.rect(x - 2, y - 2, w + 4, h + 4);
  const deep = (p: number) => 6 + Math.sin(p / 31) * 3 + Math.sin(p / 12 + 1) * 1.8;
  const step = 7;
  g.moveTo(x + deep(0), y + deep(0));
  for (let q = step; q < h - 8; q += step) g.lineTo(x + deep(q), y + q);
  for (let q = 8; q < w - 8; q += step) g.lineTo(x + q, y + h - deep(q + 90));
  for (let q = h - 8; q > 8; q -= step) g.lineTo(x + w - deep(q + 40), y + q);
  for (let q = w - 8; q > 8; q -= step) g.lineTo(x + q, y + deep(q + 170) * 0.8);
  g.closePath();
  g.fill('evenodd');
}
/** 밤의 잔치 마당(판 바깥) */
export function drawNightFeast(g: Ctx, w: number, h: number, t: number) {
  g.fillStyle = '#3a2f45';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#6b4f3a';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-5, 8);
  g.quadraticCurveTo(w / 2, 26, w + 5, 8);
  g.stroke();
  for (let i = 0; i < 6; i++) {
    const x = ((i + 0.5) * w) / 6;
    const y = 12 + Math.sin(((i + 0.5) / 6) * Math.PI) * 9;
    g.globalAlpha = 0.22 + Math.sin(t / 300 + i) * 0.04;
    disc(g, x, y + 8, 22, '#ffd98a');
    g.globalAlpha = 1;
    disc(g, x, y + 7, 6.5, i % 2 ? '#e8593b' : '#f5b301');
  }
}
/** 어깨만 보이는 구경꾼들 */
export function drawCrowd(g: Ctx, w: number, y: number, t: number, n: number, up = 0) {
  for (let i = 0; i < n; i++) {
    const hop = up * Math.abs(Math.sin(t / 110 + i * 1.7)) * 12;
    g.save();
    g.translate(((i + 0.5) * w) / n, y - hop);
    g.scale(0.9, 0.9);
    drawFigure(g, folk(i), { look: Math.sin(i * 2.3) * 0.5 });
    g.restore();
  }
}
/** 종이 말풍선에 큰 글 */
export function drawSaying(g: Ctx, text: string, x0: number, x1: number, y: number, k: number) {
  let size = 21;
  g.font = `800 ${size}px system-ui, sans-serif`;
  const wide = g.measureText(text).width + 26;
  if (wide > x1 - x0) size *= (x1 - x0) / wide;
  const w = Math.min(x1 - x0, wide);
  g.save();
  g.translate(x0, y);
  g.scale(k, k);
  g.fillStyle = PAPER;
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(4, -4);
  g.lineTo(-13, 9);
  g.lineTo(4, 9);
  g.roundRect(0, -23, w, 46, 13);
  g.stroke();
  g.fill();
  textAt(g, text, w / 2, 1, size, INK, false);
  g.restore();
}

/** 휘두르는 것 */
export function drawTool(g: Ctx, tool: Tool, x: number, y: number, dir: number, swing: number) {
  g.save();
  g.translate(x, y - 12);
  g.rotate(dir + (swing >= 0 ? -1.25 + swing * 2.5 : 0.5));
  g.lineCap = 'round';
  g.strokeStyle = tool === 'ladle' ? '#868e96' : '#8a5a2c';
  g.lineWidth = tool === 'ladle' ? 4 : 6;
  g.beginPath();
  g.moveTo(8, 0);
  g.lineTo(tool === 'ladle' ? 30 : 42, 0);
  g.stroke();
  if (tool === 'ladle') {
    disc(g, 36, 0, 9, '#adb5bd');
    disc(g, 36, 0, 5.5, '#6c757d');
  }
  g.restore();
  if (swing < 0) return;
  g.globalAlpha = 0.6 * (1 - swing);
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(x, y - 12, 40, dir - 1.1, dir - 1.1 + 2.2 * Math.min(1, swing * 1.6));
  g.stroke();
  g.globalAlpha = 1;
}

// ── 벽의 그림 ─────────────────────────────────────────

export type Picture =
  | { kind: 'market'; won: boolean }
  | { kind: 'road'; won: boolean }
  | { kind: 'boast'; count: number; tool: Tool };
/** 100×130에 그린 잔치 장부 한 장 */
export function drawPicture(g: Ctx, p: Picture) {
  g.fillStyle = PAPER;
  g.fillRect(0, 0, 100, 130);
  g.strokeStyle = '#8a5a2c';
  g.lineWidth = 5;
  g.strokeRect(2.5, 2.5, 95, 125);
  g.save();
  g.beginPath();
  g.rect(5, 5, 90, 120);
  g.clip();
  g.fillStyle = '#e8dcb8';
  g.fillRect(5, 98, 90, 30);
  if (p.kind === 'market' && p.won) {
    drawBody(g, NEOKSAL, 72, 104, 0, { face: -1 });
    drawStand(g, 34, 58, { mine: true, hold: true, sway: -0.16, size: 0.95, sign: '생선' });
    drawBody(g, HERO, 34, 110, 40, { face: 1, moving: true, size: 1.2 });
  } else if (p.kind === 'market') {
    // 산만 한 넉살의 발치에 요만한 나
    drawBody(g, NEOKSAL, 58, 118, 0, { face: -0.5, size: 2.9 });
    drawBody(g, HERO, 18, 120, 0, { size: 0.42, face: 1 });
    drawWalker(g, 34, 120, 60, 1);
  } else if (p.kind === 'road' && p.won) {
    drawFlee(g, 62, 74, 40, {
      left: 2,
      arm: false,
      still: false,
      tag: false,
      heavy: true,
      glow: 0,
    });
    drawBody(g, HERO, 40, 116, 40, { back: true, moving: true, size: 1.15 });
  } else if (p.kind === 'road') {
    // 솔깃이 날개를 달고 수레를 "빌려" 간다
    g.strokeStyle = '#f5b301';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(50, 17, 13, 4, 0, 0, TAU);
    g.stroke();
    drawBody(g, SOLGIT, 50, 94, 0, { fly: true, size: 1.35 });
    drawFlee(g, 50, 122, 0, { left: 5, arm: false, still: true, tag: true, heavy: false, glow: 0 });
    drawBody(g, SOLGIT, 50, 88, 0, { fly: true, size: 1.35 });
  } else {
    const n = p.count;
    const spots = [
      [50, 116],
      [24, 118],
      [76, 118],
      [36, 96],
      [64, 96],
      [50, 78],
      [80, 98],
    ] as const;
    for (const [x, y] of spots.slice(0, n))
      drawBoar(g, x, y, 0, { dir: x < 50 ? 0 : Math.PI, over: 1, r: 15 });
    const top = n === 1 ? 96 : n === 3 ? 100 : 60;
    if (p.tool === 'pup') drawPup(g, 'pup', 76, top, 0, { face: -1, sit: true, bare: true });
    drawTool(g, p.tool, 50, top - 6, -1.5, -1);
    drawBody(g, HERO, 50, top, 0, { face: 0 });
  }
  g.restore();
}
