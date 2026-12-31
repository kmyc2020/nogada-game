/** 달래의 주막과 취한 씨름꾼들(jobs/brawl.md). 자리는 방의 왼쪽 위가 0 */
import type { Look } from '../../data/schema';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import { disc } from '../duel/draw';
import { BRAWL, tapsOf, type Brawl, type Foe, type Who } from './brawl';

const TAU = Math.PI * 2;
const INK = '#3a2718';
export const DALLAE: Look = { shirt: '#d9688a', hat: 'none' };
const GUESTS: readonly Look[] = [
  { shirt: '#6f8f5a', hat: 'gat' },
  { shirt: '#8a6fb0', hat: 'none' },
  { shirt: '#4f7f9f', hat: 'scarf' },
  { shirt: '#b0803a', hat: 'straw' },
];
const SKIN: Record<Who, { sash: string; body: string }> = {
  small: { sash: '#2f7fd0', body: '#f3c9a2' },
  middle: { sash: '#2f9e5b', body: '#eab98c' },
  big: { sash: '#d6362f', body: '#e2a878' },
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
};
const box = (g: Ctx, x: number, y: number, w: number, h: number, color: string, r = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};

/** 바닥과 벽. hole: 문에 사람 모양 구멍이 났나 */
export function drawRoom(g: Ctx, s: Brawl, now: number, hole: boolean): void {
  const { w, h } = s;
  const mid = w / 2;
  box(g, -8, -52, w + 16, h + 60, '#5b3f26', 10);
  box(g, 0, 0, w, h, '#b98a57');
  g.strokeStyle = 'rgba(90,58,28,0.3)';
  g.lineWidth = 2;
  for (let y = 34; y < h; y += 34) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
  }
  for (let y = 0, i = 0; y < h; y += 34, i++)
    for (let x = (i % 2) * 60 + 40; x < w; x += 120) box(g, x, y, 2, 34, 'rgba(90,58,28,0.25)');
  // 엎어진 그릇과 쏟아진 술
  for (const [x, y, k] of [
    [0.32, 0.74, 1],
    [0.7, 0.8, -1],
    [0.52, 0.93, 1],
  ] as const) {
    oval(g, w * x + 12 * k, h * y + 4, 25, 9, 'rgba(255,248,225,0.4)');
    oval(g, w * x + 26 * k, h * y + 9, 10, 4, 'rgba(255,248,225,0.4)');
    oval(g, w * x - 8 * k, h * y, 9, 7, INK);
    oval(g, w * x - 8 * k, h * y, 7, 5, '#e7dcc4');
    oval(g, w * x - 5 * k, h * y + 0.5, 4, 3.6, '#a08a66');
  }
  // 넘어진 의자
  for (const [x, y] of [
    [0.2, 0.93],
    [0.84, 0.68],
  ] as const) {
    box(g, w * x - 20, h * y - 3, 24, 5, '#6a4a2c', 2);
    box(g, w * x - 20, h * y + 8, 24, 5, '#6a4a2c', 2);
    oval(g, w * x + 6, h * y + 5, 8, 17, INK);
    oval(g, w * x + 7, h * y + 5, 6.5, 15, '#a9794a');
  }
  // 뒷벽
  box(g, 0, -46, w, 52, '#e2c493');
  box(g, 0, 2, w, 6, '#7d5a38');
  for (let x = 24; x < w; x += 62) box(g, x, -46, 4, 50, '#8f6a43');
  // 문밖의 밤
  box(g, mid - BRAWL.door - 7, -50, BRAWL.door * 2 + 14, 58, '#6a4a2c', 4);
  box(g, mid - BRAWL.door, -46, BRAWL.door * 2, 54, '#1f2a4a');
  disc(g, mid + 20, -30, 7, '#fff3bf');
  for (const [x, y] of [
    [-26, -36],
    [-8, -24],
    [4, -40],
  ] as const)
    disc(g, mid + x, y, 1.3, '#ffffff');
  // 문짝 둘은 활짝
  for (const k of [-1, 1]) {
    const x = mid + k * (BRAWL.door + 6);
    box(g, k < 0 ? x - 30 : x, -44, 30, 52, '#c99a5f', 2);
    g.strokeStyle = '#8f6a43';
    g.lineWidth = 2;
    g.strokeRect(k < 0 ? x - 26 : x + 4, -40, 22, 44);
  }
  if (hole) {
    // 문 위 벽에 난 맏형 모양 구멍
    g.fillStyle = '#1f2a4a';
    g.beginPath();
    g.ellipse(mid, -10, 58, 34, 0, 0, TAU);
    g.ellipse(mid, -48, 19, 17, 0, 0, TAU);
    g.ellipse(mid - 62, -20, 22, 11, -0.6, 0, TAU);
    g.ellipse(mid + 62, -20, 22, 11, 0.6, 0, TAU);
    g.fill();
    disc(g, mid + 24, -30, 8, '#fff3bf');
  }
  // 등불 빛
  for (const x of [w * 0.14, w * 0.86]) {
    const glow = g.createRadialGradient(x, 6, 4, x, 6, 120);
    glow.addColorStop(0, `rgba(255,212,120,${0.4 + Math.sin(now / 240 + x) * 0.04})`);
    glow.addColorStop(1, 'rgba(255,212,120,0)');
    g.fillStyle = glow;
    g.fillRect(x - 120, 0, 240, 130);
    box(g, x - 8, -30, 16, 20, '#ffb347', 5);
    box(g, x - 9, -32, 18, 4, INK, 2);
  }
}

/** 구석에서 숨어 보는 손님들. 신나면 뛴다 */
export function drawGuests(g: Ctx, s: Brawl, now: number, joy: number): void {
  GUESTS.forEach((look, i) => {
    const right = i % 2 === 1;
    const x = right ? s.w - 15 : 15;
    const y = s.h * (i < 2 ? 0.62 : 0.86);
    const up = joy * Math.abs(Math.sin(now / 90 + i * 1.3)) * 11;
    g.save();
    g.translate(x, y - up);
    drawFigure(g, look, { look: right ? -1 : 1, blink: (now + i * 700) % 2900 < 110 });
    if (joy > 0.1) {
      g.strokeStyle = '#f7d9b9';
      g.lineWidth = 4;
      g.lineCap = 'round';
      for (const k of [-1, 1]) {
        g.beginPath();
        g.moveTo(k * 8, -3);
        g.lineTo(k * 13, -16);
        g.stroke();
      }
    }
    g.restore();
    // 엎어 놓은 상 뒤에 숨었다
    box(g, x - 19, y + 1, 38, 21, '#8f673c', 5);
    box(g, x - 19, y + 1, 38, 5, '#b98a55', 3);
  });
}

function ladle(g: Ctx, turn: number): void {
  g.save();
  g.rotate(turn);
  for (const [wide, color] of [
    [7, INK],
    [4, '#d8b27a'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 5);
    g.lineTo(0, -31);
    g.stroke();
  }
  oval(g, 0, -36, 12, 9.5, INK);
  oval(g, 0, -36, 9.6, 7.2, '#c9c4bb');
  oval(g, 0, -37.5, 6.4, 4, '#8d877c');
  g.restore();
}
/** 달래. 원점은 발밑. hit: 휘두른 정도(0~1, 1이면 끝) */
export function drawDallae(
  g: Ctx,
  now: number,
  o: { face: number; moving: boolean; ready: boolean; hit: number },
): void {
  shadow(g, 0, 0, 15);
  if (o.ready) {
    const k = (now / 700) % 1;
    g.strokeStyle = `rgba(255,212,59,${(1 - k).toFixed(3)})`;
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(0, 0, 22 + k * 24, 11 + k * 12, 0, 0, TAU);
    g.stroke();
  }
  g.save();
  g.translate(0, -19 - (o.ready ? Math.abs(Math.sin(now / 130)) * 4 : 0));
  g.scale(1.3, 1.3);
  // 묶은 머리
  oval(g, -o.face * 9, -14, 5, 6.5, '#3b2f26');
  drawFigure(g, DALLAE, {
    look: o.face,
    step: o.moving ? Math.sin(now / 65) : 0,
    blink: now % 2700 < 110,
  });
  g.fillStyle = '#3b2f26';
  g.beginPath();
  g.arc(0, -15.5, 8.2, Math.PI, 0);
  g.fill();
  // 앞치마
  box(g, -6, -1, 12, 11, '#fff6e6', 3);
  if (o.ready) disc(g, o.face * 2.5, -8.8, 2, '#7a2b2b');
  g.translate(o.face * 10, 0);
  const swing = o.hit < 1 ? -1.5 + Math.min(1, o.hit * 2.2) * 3.6 : o.ready ? -0.9 : 0.35;
  ladle(g, o.face * swing);
  g.restore();
}

/** 취한 씨름꾼. 원점은 발밑 */
export function drawFoe(g: Ctx, f: Foe, s: Brawl, now: number, calm: boolean): void {
  const { sash } = SKIN[f.who];
  // 연습 상대는 짚 인형
  const body = s.drill ? '#e3c069' : SKIN[f.who].body;
  const { r } = f;
  const air = f.mode === 'fly' || f.mode === 'back';
  const lift = air ? 26 : 0;
  const age = s.t - f.at;
  const hurt = s.t - f.hurtAt < 120;
  shadow(g, 0, 0, air ? r * 0.7 : r);
  g.save();
  const wob = calm
    ? 0
    : f.mode === 'dizzy'
      ? Math.sin(now / 120) * 0.2
      : Math.sin(now / 260 + f.id) * 0.07;
  const shiver = f.mode === 'wind' && !calm ? Math.sin(now / 18) * 2.4 : 0;
  g.translate(shiver + (hurt ? -f.face * 4 : 0), -r - 5 - lift);
  g.rotate(air ? f.spin : f.mode === 'charge' ? f.face * 0.35 : wob);
  // 튕기고 밀릴 때 물컹
  const squash = hurt ? 0.8 : f.mode === 'wind' ? 1.12 : air ? 1.06 : 1;
  g.scale(squash, 2 - squash);
  if (f.mode === 'stuck') g.scale(1.12, 0.96);
  // 다리와 팔
  const step =
    f.mode === 'walk' || f.mode === 'enter' || f.mode === 'flee' ? Math.sin(now / 110) * 4 : 0;
  const kick = air || f.mode === 'stuck' ? Math.sin(now / 45) * 7 : 0;
  for (const [wide, color] of [
    [r * 0.52, INK],
    [r * 0.52 - 4, body],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-r * 0.42, r * 0.6);
    g.lineTo(-r * 0.5 - kick, r + 1 - Math.max(0, step));
    g.moveTo(r * 0.42, r * 0.6);
    g.lineTo(r * 0.5 + kick, r + 1 + Math.min(0, step));
    const arm = f.mode === 'wind' ? -r * 0.9 : air ? -r * 0.6 : r * 0.35;
    g.moveTo(-r * 0.75, -r * 0.1);
    g.lineTo(-r * 1.2, arm + kick);
    g.moveTo(r * 0.75, -r * 0.1);
    g.lineTo(r * 1.2, arm - kick);
    g.stroke();
  }
  // 배
  oval(g, 0, 0, r + 2, r * 0.98 + 2, INK);
  oval(g, 0, 0, r, r * 0.98, hurt ? '#fff3bf' : body);
  if (f.mode === 'stuck') {
    // 안에서는 엉덩이만 보인다
    box(g, -r * 0.98, -r * 0.12, r * 1.96, r * 0.32, sash);
    g.strokeStyle = 'rgba(90,50,30,0.65)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, r * 0.25);
    g.lineTo(0, r * 0.86);
    g.stroke();
    g.restore();
    return;
  }
  if (s.drill) {
    g.strokeStyle = 'rgba(140,98,30,0.6)';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = -3; i <= 3; i++) {
      g.moveTo(i * r * 0.24, -r * 0.55);
      g.lineTo(i * r * 0.27, r * 0.45);
    }
    g.stroke();
  }
  oval(g, f.face * r * 0.2, r * 0.12, r * 0.6, r * 0.55, 'rgba(255,255,255,0.22)');
  disc(g, f.face * r * 0.2, r * 0.26, r * 0.07, '#9c6a48');
  g.save();
  g.beginPath();
  g.ellipse(0, 0, r, r * 0.98, 0, 0, TAU);
  g.clip();
  box(g, -r, r * 0.5, r * 2, r * 0.27, sash);
  box(g, -r * 0.24, r * 0.5, r * 0.48, r, sash);
  g.restore();
  // 머리
  const y = -r * 0.98;
  const q = r * 0.52 + 2;
  disc(g, 0, y - q * 0.95, q * 0.42, INK);
  disc(g, 0, y, q + 2, INK);
  disc(g, 0, y, q, body);
  g.fillStyle = INK;
  g.beginPath();
  g.arc(0, y - 1, q, Math.PI * 1.08, Math.PI * 1.92);
  g.fill();
  const e = f.face * q * 0.24;
  if (f.mode === 'dizzy' || air) {
    g.strokeStyle = INK;
    g.lineWidth = 2;
    for (const k of [-1, 1]) {
      const [cx, cy, d] = [e + k * q * 0.38, y - q * 0.05, q * 0.17];
      g.beginPath();
      g.moveTo(cx - d, cy - d);
      g.lineTo(cx + d, cy + d);
      g.moveTo(cx + d, cy - d);
      g.lineTo(cx - d, cy + d);
      g.stroke();
    }
    oval(g, e, y + q * 0.56, q * 0.2, q * 0.26, '#7a2b2b');
  } else {
    // 반쯤 감긴 눈과 성난 눈썹
    g.strokeStyle = INK;
    g.lineWidth = 2.4;
    const angry = f.mode === 'wind' || f.mode === 'charge' ? q * 0.22 : q * 0.06;
    for (const k of [-1, 1]) {
      disc(g, e + k * q * 0.36, y + 0.5, q * 0.14, INK);
      g.beginPath();
      g.moveTo(e + k * q * 0.58, y - q * 0.2 - angry);
      g.lineTo(e + k * q * 0.16, y - q * 0.2 + angry * 0.4);
      g.stroke();
    }
    g.beginPath();
    g.arc(e, y + q * 0.75, q * 0.24, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  }
  // 술에 달아오른 볼과 코
  for (const k of [-1, 1]) oval(g, e + k * q * 0.6, y + q * 0.28, q * 0.2, q * 0.14, '#f0806a');
  disc(g, e, y + q * 0.2, q * 0.18, '#e8604c');
  g.restore();
  if (f.mode === 'dizzy') {
    const left = 1 - age / BRAWL.dizzy;
    const top = -r * 3 - 6;
    for (let i = 0; i < 4; i++) {
      const a = now / 260 + (i / 4) * TAU;
      g.font = '15px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('⭐', Math.cos(a) * r * 0.9, top + Math.sin(a) * 5);
    }
    // 어질한 시간이 얼마나 남았나
    box(g, -22, top - 17, 44, 7, INK, 3.5);
    box(g, -20.5, top - 15.5, Math.max(0, 41 * left), 4, '#ffd43b', 2);
  } else if (f.taps > 0 && f.mode !== 'fly' && f.mode !== 'back') {
    const n = tapsOf(f.who);
    for (let i = 0; i < n; i++)
      disc(g, (i - (n - 1) / 2) * 11, -r * 3 - 6, 4, i < f.taps ? '#ffd43b' : 'rgba(40,26,16,0.6)');
  }
}
/** 배치기가 지나갈 길 */
export function drawRush(g: Ctx, f: Foe, k: number): void {
  g.save();
  g.translate(f.x, f.y);
  g.rotate(f.dir);
  const long = (BRAWL.chargeSpeed * BRAWL.charge) / 1000;
  g.fillStyle = 'rgba(224,49,49,0.22)';
  g.fillRect(0, -f.r, long, f.r * 2);
  g.fillStyle = 'rgba(224,49,49,0.42)';
  g.fillRect(0, -f.r, long * k, f.r * 2);
  g.strokeStyle = '#e03131';
  g.lineWidth = 2.5;
  g.strokeRect(0, -f.r, long, f.r * 2);
  g.restore();
}
/** 지금 치면 날아갈 길 */
export function drawLine(
  g: Ctx,
  from: { x: number; y: number },
  to: { x: number; y: number },
  good: boolean,
  now: number,
): void {
  for (const [wide, color] of [
    [9, 'rgba(40,26,16,0.75)'],
    [5, good ? '#ffd43b' : '#ffffff'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.setLineDash([12, 13]);
    g.lineDashOffset = -now / 22;
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(to.x, to.y);
    g.stroke();
  }
  g.setLineDash([]);
}
export function drawHearts(g: Ctx, x: number, y: number, n: number): void {
  g.font = '17px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < BRAWL.hearts; i++) {
    g.globalAlpha = i < n ? 1 : 0.25;
    g.fillText('❤️', x + i * 20, y);
  }
  g.globalAlpha = 1;
}
