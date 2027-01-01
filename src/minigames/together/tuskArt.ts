/** 엄니 거는 날의 그림(jobs/tusk.md). 원점은 발밑 */
import type { Look } from '../../data/schema';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import { disc } from '../duel/draw';
import { DALLAE } from './art';
import type { BoarMode, Pt } from './tusk';

const TAU = Math.PI * 2;
const INK = '#3a2718';
const IVORY = '#fff6de';
export const GUESTS: readonly Look[] = [
  { shirt: '#8d8676', hat: 'straw', beard: true },
  { shirt: '#c2543f', hat: 'scarf' },
  { shirt: '#8a6fb0', hat: 'gat' },
  { shirt: '#6f8f5a', hat: 'none' },
  { shirt: '#4f7f9f', hat: 'scarf' },
  { shirt: '#b0803a', hat: 'straw' },
];
const box = (g: Ctx, x: number, y: number, w: number, h: number, color: string, r = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
};

/** 휘어 올라간 엄니 하나. side: 어느 쪽으로 휘나 */
export function drawTusk(g: Ctx, x: number, y: number, side: number, k: number): void {
  g.save();
  g.translate(x, y);
  g.scale(side * k, k);
  g.beginPath();
  g.moveTo(-5, 0);
  g.quadraticCurveTo(14, 4, 15, -22);
  g.quadraticCurveTo(7, -8, -5, -9);
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = IVORY;
  g.fill();
  g.strokeStyle = 'rgba(160,120,60,0.6)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, -3);
  g.quadraticCurveTo(10, -2, 12.5, -14);
  g.stroke();
  g.restore();
}

/** 솥뚜껑을 쓰고 엄니를 든 달래. ring: 막 맞아 울리는 정도(0~1) */
export function drawBoar(
  g: Ctx,
  o: {
    mode: BoarMode;
    face: number;
    age: number;
    now: number;
    lift: number;
    ring: number;
    taps: number;
    of: number;
    left: number;
    calm: boolean;
  },
): void {
  const { mode, now, face } = o;
  const run = mode === 'rush';
  shadow(g, 0, 0, o.lift ? 15 : 24);
  g.save();
  const shiver = !o.calm && (mode === 'wind' || mode === 'crouch') ? Math.sin(now / 20) * 2 : 0;
  const wob = mode === 'dizzy' && !o.calm ? Math.sin(now / 130) * 0.14 : 0;
  g.translate(shiver, -o.lift);
  g.rotate(run ? face * 0.2 : wob);
  const low = mode === 'crouch' || mode === 'flat' ? 0.78 : mode === 'air' ? 1.1 : 1;
  g.scale(1.04 / Math.sqrt(low), low);
  if (mode === 'flat') {
    // 네 활개를 펴고 뻗었다
    g.strokeStyle = INK;
    g.lineWidth = 9;
    g.lineCap = 'round';
    g.beginPath();
    for (const k of [-1, 1]) {
      g.moveTo(k * 18, -10);
      g.lineTo(k * 38, -4);
    }
    g.stroke();
  }
  // 새끼줄 꼬리
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.lineCap = 'round';
  const wag = Math.sin(now / (run ? 40 : 150)) * 6;
  const tail = () => {
    g.beginPath();
    g.moveTo(-face * 20, -18);
    g.quadraticCurveTo(-face * 34, -22, -face * 33, -33 + wag);
    g.stroke();
  };
  tail();
  g.strokeStyle = '#d8b878';
  g.lineWidth = 3;
  tail();
  // 몸은 쪼그려 걷는 달래
  g.save();
  g.translate(face * 4, -21);
  g.scale(1.42, 1.34);
  const step = run ? Math.sin(now / 28) : mode === 'stroll' ? Math.sin(now / 90) : 0;
  const paw = mode === 'wind' ? Math.max(0, Math.sin(now / 75)) : 0;
  drawFigure(g, DALLAE, {
    look: face * 0.9,
    step: step || paw,
    blink: mode === 'dizzy' || mode === 'flat',
  });
  box(g, -6, -1, 12, 10, '#fff6e6', 3);
  // 얼굴 위에 씌운 코. 무를 잘라 묶었다
  oval(g, face * 5, -7, 5.4, 4.6, INK);
  oval(g, face * 5, -7, 4.2, 3.4, '#f3e9ef');
  for (const k of [-1.3, 1.3]) disc(g, face * 5 + k, -7, 0.8, '#8a5a6a');
  if (mode === 'dizzy') {
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    for (const k of [-1.2, 5]) {
      g.beginPath();
      g.arc(face * k, -12, 2, now / 90, now / 90 + 5);
      g.stroke();
    }
  }
  g.restore();
  // 두 손에 든 엄니
  for (const k of [-1, 1]) {
    disc(g, face * 6 + k * 17, -23, 5.5, INK);
    disc(g, face * 6 + k * 17, -23, 4, '#f7d9b9');
    drawTusk(g, face * 6 + k * 18, -23, k, 0.95);
  }
  // 솥뚜껑
  const hum = o.ring > 0 && !o.calm ? Math.sin(now / 11) * 3.5 * o.ring : 0;
  g.save();
  g.translate(hum, -47 - o.ring * 2);
  g.rotate(face * 0.08 + wob * 1.6);
  const dome = (r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-r, 4);
    g.quadraticCurveTo(-r * 0.92, -r * 0.72, 0, -r * 0.74);
    g.quadraticCurveTo(r * 0.92, -r * 0.72, r, 4);
    g.quadraticCurveTo(0, 12, -r, 4);
    g.fill();
  };
  dome(34, INK);
  dome(30.5, o.ring > 0.55 ? '#fff3bf' : '#4c5359');
  g.strokeStyle = 'rgba(255,255,255,0.38)';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(-3, 1, 21, Math.PI * 1.12, Math.PI * 1.5);
  g.stroke();
  box(g, -9, -31, 18, 8, INK, 4);
  box(g, -6.5, -29, 13, 4, '#868e96', 2);
  // 뚜껑에 붙인 나뭇잎 귀
  for (const k of [-1, 1]) {
    g.save();
    g.translate(k * 21, -17);
    g.rotate(k * 0.7);
    oval(g, 0, -6, 6.5, 11, INK);
    oval(g, 0, -6, 4.3, 8.6, '#82a35a');
    g.restore();
  }
  g.restore();
  g.restore();
  if (mode !== 'dizzy') return;
  for (let i = 0; i < 4; i++) {
    const a = now / 240 + (i / 4) * TAU;
    g.font = '15px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('⭐', Math.cos(a) * 28, -84 + Math.sin(a) * 6);
  }
  // 몇 번 더 칠 수 있나와 남은 시간
  for (let i = 0; i < o.of; i++) {
    disc(g, (i - (o.of - 1) / 2) * 18, -104, 7.5, INK);
    disc(g, (i - (o.of - 1) / 2) * 18, -104, 5.5, i < o.taps ? '#ffd43b' : '#8b7a68');
  }
  box(g, -27, -94, 54, 6, INK, 3);
  box(g, -25.5, -92.5, 51 * o.left, 3, '#ffd43b', 1.5);
}

/** 들이받을 길. k: 얼마나 찼나, sure: 더는 안 바뀐다 */
export function drawWay(
  g: Ctx,
  from: Pt,
  dir: number,
  long: number,
  wide: number,
  k: number,
  sure: boolean,
): void {
  g.save();
  g.translate(from.x, from.y);
  g.rotate(dir);
  g.fillStyle = sure ? 'rgba(224,49,49,0.3)' : 'rgba(240,140,26,0.2)';
  g.fillRect(0, -wide, long + wide, wide * 2);
  g.fillStyle = sure ? 'rgba(224,49,49,0.45)' : 'rgba(240,140,26,0.25)';
  g.fillRect(0, -wide, (long + wide) * k, wide * 2);
  g.strokeStyle = sure ? '#e03131' : '#f08c1a';
  g.lineWidth = 3;
  if (!sure) g.setLineDash([10, 8]);
  g.strokeRect(0, -wide, long + wide, wide * 2);
  g.restore();
}
/** 뛰어내릴 자리 */
export function drawLand(g: Ctx, at: Pt, r: number, k: number, sure: boolean): void {
  g.fillStyle = sure ? 'rgba(224,49,49,0.34)' : 'rgba(240,140,26,0.24)';
  disc(g, at.x, at.y, r, g.fillStyle);
  disc(g, at.x, at.y, r * k, 'rgba(60,30,20,0.35)');
  g.strokeStyle = sure ? '#e03131' : '#f08c1a';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(at.x, at.y, r, 0, TAU);
  g.stroke();
}

/** 벽 앞의 걸상에 앉은 손님. joy: 신난 정도, bored: 하품하며 나가는 정도(0~1, 1이면 없음) */
export function drawSeatGuest(
  g: Ctx,
  i: number,
  at: Pt,
  now: number,
  o: { joy: number; bored: number; door: Pt; look: number },
): void {
  if (o.bored >= 1) {
    box(g, at.x - 15, at.y + 8, 30, 6, INK, 2);
    box(g, at.x - 13, at.y + 9, 26, 4, '#a9794a', 2);
    return;
  }
  const walk = Math.max(0, o.bored - 0.45) / 0.55;
  const x = at.x + (o.door.x - at.x) * walk;
  const y = at.y + (o.door.y - at.y) * walk - o.joy * Math.abs(Math.sin(now / 85 + i * 1.4)) * 13;
  if (walk === 0) box(g, at.x - 15, at.y + 8, 30, 6, '#8f673c', 2);
  g.save();
  g.globalAlpha = walk > 0.75 ? (1 - walk) * 4 : 1;
  g.translate(x, y);
  g.scale(1.25, 1.25);
  drawFigure(g, GUESTS[i]!, {
    look: walk ? (o.door.x < at.x ? -1 : 1) : o.look,
    step: walk ? Math.sin(now / 75) : 0,
    blink: o.bored > 0 || (now + i * 700) % 2900 < 110,
  });
  if (o.bored > 0 && walk === 0) {
    oval(g, o.look * 2, -6, 3, 4, '#7a2b2b');
  } else if (o.joy > 0.1) {
    oval(g, o.look * 2, -7, 2.8, 2.4, '#7a2b2b');
    g.strokeStyle = '#f7d9b9';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    for (const k of [-1, 1]) {
      g.moveTo(k * 8, -3);
      g.lineTo(k * 13, -16);
    }
    g.stroke();
  }
  g.restore();
}

/** 잔. fill: 얼마나 찼나 */
export function drawCup(
  g: Ctx,
  x: number,
  y: number,
  k: number,
  turn: number,
  kind: 'cup' | 'bowl',
) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(k, k);
  const wide = kind === 'bowl' ? 17 : 13;
  const trace = (w: number, h: number) => {
    g.beginPath();
    g.moveTo(-w, -8);
    g.lineTo(w, -8);
    g.quadraticCurveTo(w * 0.8, h, 0, h);
    g.quadraticCurveTo(-w * 0.8, h, -w, -8);
    g.fill();
  };
  g.fillStyle = INK;
  trace(wide + 2.5, 15);
  g.fillStyle = kind === 'bowl' ? '#7fb0cf' : '#e9d6ae';
  trace(wide, 12);
  oval(g, 0, -8, wide + 2, 5.5, INK);
  oval(g, 0, -8, wide, 4, '#fffaf0');
  g.restore();
}
/** 외상 장부 */
export function drawBook(g: Ctx, x: number, y: number, k: number, now: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(Math.sin(now / 160) * 0.08);
  g.scale(k, k);
  box(g, -22, -26, 44, 50, INK, 4);
  box(g, -19, -23, 38, 44, '#3f6b8a', 3);
  box(g, -10, -19, 20, 34, '#fff6e0', 1);
  g.font = '800 14px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = INK;
  g.fillText('외', 0, -9);
  g.fillText('상', 0, 7);
  g.restore();
}
/** 문 위에 걸린 엄니 한 쌍. turn: 비뚤어진 정도 */
export function drawHung(g: Ctx, x: number, y: number, k: number, turn: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(k, k);
  box(g, -24, -6, 48, 13, INK, 5);
  box(g, -21.5, -4, 43, 9, '#a06a3c', 4);
  for (const s of [-1, 1]) drawTusk(g, s * 12, 3, s, 1.15);
  disc(g, 0, 0, 3, '#adb5bd');
  g.restore();
}
