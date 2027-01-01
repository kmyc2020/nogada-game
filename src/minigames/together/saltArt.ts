/** 소금 붓기의 그림(jobs/salt.md). 원점은 부뚜막 앞 바닥 한가운데 */
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import type { Look } from '../../data/schema';
import { disc } from '../duel/draw';
import { DALLAE } from './art';
import type { Mode } from './salt';

const TAU = Math.PI * 2;
const INK = '#3a2718';
const WHITE = '#fdfdf8';
/** 솥 아가리의 높이 */
export const POT_Y = -100;
/** 그릇의 입이 있는 높이 */
export const LIP = -208;
/** 소금산의 반지름과, 가득 찼을 때(1)의 높이 */
const HILL = { rim: 80, tall: 88 } as const;
export const hillY = (level: number): number => POT_Y + 2 - level * HILL.tall;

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

/** 낮은 부뚜막과 작은 불 */
export function drawStove(g: Ctx, now: number): void {
  box(g, -112, -80, 224, 86, INK, 14);
  box(g, -108, -76, 216, 80, '#b98d62', 12);
  box(g, -108, -76, 216, 12, '#d1a87c', 10);
  g.fillStyle = INK;
  g.beginPath();
  g.roundRect(-44, -48, 88, 52, [30, 30, 0, 0]);
  g.fill();
  for (const [k, color] of [
    [1, '#e8590c'],
    [0.66, '#ffa94d'],
    [0.38, '#ffe066'],
  ] as const) {
    const h = (34 + Math.sin(now / 90) * 3) * k;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-30 * k, 2);
    g.quadraticCurveTo(-26 * k, -h * 0.6, Math.sin(now / 130) * 4, -h);
    g.quadraticCurveTo(26 * k, -h * 0.6, 30 * k, 2);
    g.fill();
  }
}
/** 솥 안의 산나물 */
export function drawGreens(g: Ctx, n: number, now: number): void {
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 3; j++) {
      const x = -46 + i * 44 + j * 9 - 9;
      const y = POT_Y + 2 + Math.sin(now / 300 + i * 2 + j) * 1.5 + (j % 2) * 4;
      oval(g, x, y, 9, 3, j % 2 ? '#5c940d' : '#82c91e');
    }
}

/** 솥 위에 쌓인 소금산. level 1이면 손님이 쓰러진다 */
export function drawHeap(g: Ctx, level: number): void {
  if (level < 0.02) return;
  const { rim } = HILL;
  const top = hillY(level);
  const wide = rim * Math.min(1, 0.45 + level * 0.8);
  const trace = () => {
    g.beginPath();
    g.moveTo(-wide, POT_Y + 4);
    g.quadraticCurveTo(-wide * 0.45, top + 8, -5, top);
    g.lineTo(6, top + 1);
    g.quadraticCurveTo(wide * 0.45, top + 12, wide, POT_Y + 4);
    g.quadraticCurveTo(0, POT_Y + 24, -wide, POT_Y + 4);
    g.closePath();
  };
  trace();
  g.strokeStyle = INK;
  g.lineJoin = 'round';
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = WHITE;
  g.fill();
  g.save();
  trace();
  g.clip();
  g.fillStyle = 'rgba(150,170,210,0.28)';
  g.beginPath();
  g.moveTo(8, top - 10);
  g.lineTo(rim + 10, top - 10);
  g.lineTo(rim + 10, POT_Y + 24);
  g.lineTo(30, POT_Y + 24);
  g.fill();
  for (let i = 0; i < 26; i++)
    disc(g, ((i * 61) % 156) - 78, POT_Y + 8 - ((i * 37) % 100), 1.5, '#c5d0e6');
  g.restore();
}
/** 소금산이 여기 닿으면 손님이 쓰러진다 */
export function drawLine(g: Ctx, hot: boolean): void {
  const y = hillY(1);
  g.strokeStyle = hot ? '#ff6b6b' : 'rgba(255,135,135,0.75)';
  g.lineWidth = hot ? 6 : 4;
  g.setLineDash([10, 7]);
  g.beginPath();
  g.moveTo(-100, y);
  g.lineTo(100, y);
  g.stroke();
  g.setLineDash([]);
}
/** 쏟아지는 소금 줄기 */
export function drawStream(
  g: Ctx,
  x: number,
  from: number,
  to: number,
  wide: number,
  now: number,
): void {
  g.fillStyle = 'rgba(253,253,248,0.9)';
  g.beginPath();
  g.moveTo(x - wide * 0.35, from);
  g.lineTo(x + wide * 0.35, from);
  g.lineTo(x + wide * 0.6, to);
  g.lineTo(x - wide * 0.6, to);
  g.fill();
  for (let i = 0; i < 12; i++) {
    const k = (now / 260 + i * 0.31) % 1;
    const q = ((i * 47) % 20) / 10 - 1;
    disc(g, x + q * wide * (0.5 + k * 0.5), from + (to - from) * k, 1.8, WHITE);
  }
}

/** 그릇. 원점은 소금이 나오는 입. pour: 기울어졌나(0~1) */
export function drawVessel(g: Ctx, stage: number, pour: number): void {
  g.save();
  if (stage === 0) {
    // 꼬집은 손
    oval(g, 0, -7, 9, 8, INK);
    oval(g, 0, -7, 7, 6, '#f0c9a0');
    oval(g, 0, 0, 4, 3, WHITE);
  } else if (stage === 1) {
    g.rotate(-0.15 - pour * 0.5);
    box(g, 16, -18, 40, 8, INK, 4);
    box(g, 18, -16, 36, 4, '#a9794a', 2);
    g.fillStyle = INK;
    g.beginPath();
    g.ellipse(12, -14, 21, 19, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = '#d9a866';
    g.beginPath();
    g.ellipse(12, -14, 18, 15, 0, 0, Math.PI);
    g.fill();
    oval(g, 12, -14, 21, 6, INK);
    oval(g, 12, -14, 18, 4, WHITE);
  } else if (stage === 2) {
    g.rotate(-0.5 - pour * 0.95);
    oval(g, 0, -34, 31, 30, INK);
    oval(g, 0, -34, 28, 27, '#7a4a30');
    oval(g, -9, -42, 9, 12, '#a06a48');
    box(g, -17, -12, 34, 13, INK, 5);
    box(g, -14, -10, 28, 9, '#8f5a3c', 4);
    oval(g, 0, 0, 13, 4, WHITE);
  } else {
    g.rotate(-0.25 - pour * 0.35);
    box(g, -36, -74, 72, 66, INK, 20);
    box(g, -33, -71, 66, 60, '#d8b878', 18);
    g.strokeStyle = '#b08d4c';
    g.lineWidth = 3;
    for (const y of [-56, -40, -24]) {
      g.beginPath();
      g.moveTo(-32, y);
      g.quadraticCurveTo(0, y + 6, 32, y);
      g.stroke();
    }
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(-22, -14);
    g.lineTo(22, -14);
    g.lineTo(12, 3);
    g.lineTo(-12, 3);
    g.fill();
    g.fillStyle = '#c9a564';
    g.beginPath();
    g.moveTo(-18, -13);
    g.lineTo(18, -13);
    g.lineTo(9, 0);
    g.lineTo(-9, 0);
    g.fill();
  }
  g.restore();
}

/** 손님. salty: 얼굴이 달아오름, statue: 온몸이 소금 기둥 */
export function drawGuest(
  g: Ctx,
  look: Look,
  o: { face: number; step: number; salty: boolean; statue: boolean; now: number },
): void {
  g.scale(1.25, 1.25);
  if (!o.statue) {
    drawFigure(g, look, { look: o.face, step: o.step, blink: o.salty });
    if (!o.salty) return;
    oval(g, o.face * 2, -11, 8, 7, 'rgba(230,60,40,0.45)');
    box(g, o.face * 3 - 2, -8, 5, 8, '#f06595', 2);
    return;
  }
  drawFigure(g, { ...look, shirt: '#eef1f6' }, { look: o.face, blink: true });
  g.globalAlpha = 0.8;
  box(g, -10, -22, 20, 36, WHITE, 8);
  g.globalAlpha = 1;
  for (const x of [-3.5, 3.5]) box(g, x - 2, -12, 4, 1.8, '#8c96ab');
  oval(g, 0, -5, 2.4, 3, '#8c96ab');
  for (let i = 0; i < 4; i++) {
    const k = (o.now / 1500 + i * 0.25) % 1;
    disc(g, ((i * 7) % 17) - 8, -8 + k * 24, 1.3, `rgba(255,255,255,${(1 - k).toFixed(2)})`);
  }
  oval(g, 0, 15, 15, 4, WHITE);
}

/** 부뚜막 옆 벽의 못 */
export const NAIL = { x: 138, y: -176 } as const;
export function drawNail(g: Ctx): void {
  disc(g, NAIL.x, NAIL.y, 4.5, INK);
  disc(g, NAIL.x - 1, NAIL.y - 1, 2, '#adb5bd');
}
/** 내 앞치마. 원점은 목 끈의 꼭대기 */
export function drawApron(g: Ctx, x: number, y: number, turn: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-9, 14);
  g.quadraticCurveTo(0, -8, 9, 14);
  g.stroke();
  box(g, -13, 11, 26, 22, INK, 4);
  box(g, -20, 27, 40, 32, INK, 6);
  box(g, -10.5, 13.5, 21, 20, '#4f8fb5', 3);
  box(g, -17.5, 29.5, 35, 27, '#4f8fb5', 5);
  box(g, -9, 38, 18, 11, '#3b7296', 3);
  g.restore();
}
/** 발판. 그릇이 클수록 높이 올라선다 */
export function drawCrates(g: Ctx, x: number, top: number): void {
  for (let y = -60; y > top; y -= 24) {
    box(g, x - 22, y - 26, 44, 27, INK, 3);
    box(g, x - 19, y - 23, 38, 21, '#9a7145', 2);
    box(g, x - 19, y - 14, 38, 3, '#7d5a38');
  }
}
export const guestShadow = (g: Ctx): void => shadow(g, 0, 0, 13);

/** 도마 앞의 달래. 원점은 발밑. pose: 지금 무엇을 보나, mad: 들켰다 */
export function drawCook(
  g: Ctx,
  o: { mode: Mode; age: number; now: number; mad: boolean; calm: boolean },
): void {
  const { mode, now } = o;
  const back = mode === 'back' || mode === 'hush' || mode === 'shine' || mode === 'mirror';
  const chop = mode === 'back' && !o.calm ? Math.abs(Math.sin(now / 105)) : 0;
  const still = mode === 'hush' ? Math.min(1, o.age / 120) : 0;
  // 도마가 놓인 선반
  if (back) {
    box(g, -38, -56, 76, 60, INK, 5);
    box(g, -35, -53, 70, 54, '#8f6a43', 3);
    box(g, -35, -53, 70, 8, '#b98d62', 3);
    for (const x of [-24, 22]) oval(g, x, -57, 9, 4, '#82c91e');
  }
  if (mode === 'stare') {
    box(g, -22, -16, 44, 8, INK, 3);
    for (const x of [-18, 12]) box(g, x, -10, 6, 14, INK);
  }
  shadow(g, 0, 2, 20);
  g.save();
  g.translate(0, -30 - chop * 2 - still * 5 - (mode === 'stare' ? 8 : 0));
  g.scale(2, 2);
  if (o.mad && !o.calm) g.translate(Math.sin(now / 22) * 1.2, 0);
  drawFigure(
    g,
    DALLAE,
    back ? { back: true } : { look: 0.9, ...(o.mad ? { flash: '#e03131' } : {}) },
  );
  g.fillStyle = '#3b2f26';
  g.beginPath();
  if (back) g.ellipse(0, -13, 8.6, 9.4, 0, 0, TAU);
  else g.arc(0, -15.5, 8.4, Math.PI, 0);
  g.fill();
  oval(g, back ? 0 : -9, back ? -23 : -15, 5, 5.5, '#3b2f26');
  if (back) {
    // 앞치마 끈
    box(g, -9, 1, 18, 3, '#fff6e6');
    oval(g, -3.5, 2.5, 3.5, 2.2, '#fff6e6');
    oval(g, 3.5, 2.5, 3.5, 2.2, '#fff6e6');
  } else {
    box(g, -6, -1, 12, 11, '#fff6e6', 3);
    // 부릅뜬 두 눈
    for (const x of [-1.5, 5]) {
      disc(g, x, -12, 2.9, '#ffffff');
      disc(g, x + 0.9, -12, 1.5, INK);
    }
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-5, -17);
    g.lineTo(0, -15.2);
    g.moveTo(8, -17.4);
    g.lineTo(3.6, -15.2);
    g.stroke();
  }
  g.restore();
  if (mode !== 'shine' && mode !== 'mirror') return;
  // 치켜든 국자. 반들반들해서 뒤가 비친다
  const k = mode === 'mirror' ? 1 : Math.min(1, o.age / 380);
  const y = -58 - k * 44;
  g.strokeStyle = INK;
  g.lineCap = 'round';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(20, -28);
  g.lineTo(27, y + 10);
  g.stroke();
  g.strokeStyle = '#a06a3c';
  g.lineWidth = 5;
  g.stroke();
  disc(g, 28, y, 19, INK);
  disc(g, 28, y, 16, '#ced4da');
  disc(g, 24, y - 4, 7, '#f1f3f5');
  if (mode === 'mirror') {
    oval(g, 28, y, 12, 8, '#ffffff');
    disc(g, 31, y, 5, '#7a2b2b');
    disc(g, 32, y, 2.4, INK);
    return;
  }
  const s = (0.5 + Math.abs(Math.sin(now / 90)) * 0.5) * 22 * k;
  g.fillStyle = '#fff3bf';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const r = i % 2 ? s * 0.25 : s;
    g.lineTo(36 + Math.cos(a) * r, y - 10 + Math.sin(a) * r);
  }
  g.fill();
}
/** 달래의 눈길이 솥에 닿는다 */
export function drawSight(g: Ctx, x: number, y: number, mad: boolean): void {
  const ray = g.createLinearGradient(x, 0, 90, 0);
  ray.addColorStop(0, mad ? 'rgba(255,80,80,0.75)' : 'rgba(255,224,102,0.7)');
  ray.addColorStop(1, mad ? 'rgba(255,80,80,0.12)' : 'rgba(255,224,102,0.1)');
  g.fillStyle = ray;
  g.beginPath();
  g.moveTo(x, y - 4);
  g.lineTo(92, -232);
  g.lineTo(92, -84);
  g.lineTo(x, y + 4);
  g.fill();
}
