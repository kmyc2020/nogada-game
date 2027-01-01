/** 소금 붓기의 그림(jobs/salt.md). 원점은 부뚜막 앞 바닥 한가운데 */
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import type { Look } from '../../data/schema';
import { disc } from '../duel/draw';
import { POT } from './fireArt';
import { colX, SALT } from './salt';

const TAU = Math.PI * 2;
const INK = '#3a2718';
const WHITE = '#fdfdf8';
/** 솥 아가리의 높이 */
export const POT_Y = -100;
/** 그릇마다 소금이 나오는 높이 */
export const LIP = [-164, -178, -204, -262] as const;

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

/** 솥 위에 쌓인 소금산 */
export function drawHeap(g: Ctx, heap: readonly number[]): void {
  if (Math.max(...heap) < 1) return;
  const front = (x: number) =>
    POT_Y + (POT.ry - 7) * Math.sqrt(Math.max(0, 1 - (x / (SALT.rim + 4)) ** 2));
  const top = (i: number) => {
    const h = heap[i]!;
    const x = colX(i);
    return h < 0.6 ? front(x) : POT_Y + 2 - h;
  };
  const trace = () => {
    g.beginPath();
    g.moveTo(-SALT.rim, POT_Y + 2);
    for (let i = 0; i < heap.length; i++) g.lineTo(colX(i), top(i));
    g.lineTo(SALT.rim, POT_Y + 2);
    for (let i = heap.length - 1; i >= 0; i--) g.lineTo(colX(i), Math.max(top(i), front(colX(i))));
    g.closePath();
  };
  trace();
  g.strokeStyle = INK;
  g.lineJoin = 'round';
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = WHITE;
  g.fill();
  // 오른쪽 그늘과 반짝이
  g.save();
  trace();
  g.clip();
  g.fillStyle = 'rgba(150,170,210,0.28)';
  g.beginPath();
  g.moveTo(8, POT_Y - 180);
  g.lineTo(SALT.rim + 10, POT_Y - 180);
  g.lineTo(SALT.rim + 10, POT_Y + 24);
  g.lineTo(30, POT_Y + 24);
  g.fill();
  for (let i = 0; i < 26; i++)
    disc(g, ((i * 61) % 156) - 78, POT_Y + 8 - ((i * 37) % 100), 1.5, '#c5d0e6');
  g.restore();
}
/** 여기까지 쌓으라는 줄 */
export function drawLine(g: Ctx, close: boolean): void {
  const y = POT_Y + 2 - SALT.line;
  g.strokeStyle = close ? '#69db7c' : '#ffe066';
  g.lineWidth = 4;
  g.setLineDash([10, 7]);
  g.beginPath();
  g.moveTo(-104, y);
  g.lineTo(104, y);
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

/** 벽의 못과 내 앞치마. k: 걸리는 정도 */
export function drawApron(g: Ctx, k: number, now: number): void {
  const [x, y] = [138, -176];
  disc(g, x, y, 4.5, INK);
  disc(g, x - 1, y - 1, 2, '#adb5bd');
  if (k <= 0) return;
  g.save();
  g.translate(x, y - (1 - k) * 40);
  g.rotate(Math.sin(now / 260) * 0.12 * (1.2 - k));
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
  for (let y = -64; y > top; y -= 26) {
    box(g, x - 22, y - 26, 44, 27, INK, 3);
    box(g, x - 19, y - 23, 38, 21, '#9a7145', 2);
    box(g, x - 19, y - 14, 38, 3, '#7d5a38');
  }
}
export const guestShadow = (g: Ctx): void => shadow(g, 0, 0, 13);
/** 솥 밖으로 흘린 소금 더미. 왼쪽과 오른쪽 */
export function drawFloor(g: Ctx, [left, right]: readonly number[]): void {
  for (const [x, n] of [
    [-98, left!],
    [98, right!],
  ] as const) {
    const r = Math.min(40, Math.sqrt(n) * 1.1);
    if (r < 3) continue;
    for (const [k, color] of [
      [3, INK],
      [0, WHITE],
    ] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x - r - k * 1.4, 12 + k);
      g.quadraticCurveTo(x - r * 0.3, 10 - r * 0.9 - k, x, 10 - r * 0.9 - k);
      g.quadraticCurveTo(x + r * 0.3, 10 - r * 0.9 - k, x + r + k * 1.4, 12 + k);
      g.fill();
    }
  }
}
