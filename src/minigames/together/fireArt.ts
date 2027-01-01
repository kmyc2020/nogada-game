/** 부뚜막과 불, 연기가 오르는 주막 밖(jobs/fire.md). 안쪽 그림의 원점은 아궁이 앞 바닥 한가운데 */
import { shadow, type Ctx } from '../../gfx/figure';
import { disc } from '../duel/draw';
import { FIRE, type Fire } from './fire';

const TAU = Math.PI * 2;
const INK = '#3a2718';
/** 불꽃의 밑동과 높이 1의 길이 */
export const HEARTH = { base: -14, tall: 138, wide: 62 } as const;
export const POT = { y: -206, rx: 92, ry: 20 } as const;
export const flameY = (f: number): number => HEARTH.base - f * HEARTH.tall;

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

export function drawKitchen(g: Ctx, half: number, up: number, down: number, glow: number): void {
  box(g, -half, -up, half * 2, up, '#6b4a30');
  g.fillStyle = `rgba(255,150,60,${(0.1 + glow * 0.22).toFixed(3)})`;
  g.fillRect(-half, -up, half * 2, up);
  for (let x = -Math.ceil(half / 120) * 120; x <= half; x += 120)
    box(g, x - 6 + 60, -up, 12, up, '#54371f');
  box(g, -half, 0, half * 2, down, '#8a6844');
  box(g, -half, 0, half * 2, 5, '#54371f');
  // 창. 냄새를 맡은 손님이 여기로 들여다본다
  box(g, -164, -250, 76, 66, INK, 6);
  box(g, -159, -245, 66, 56, '#232a4a', 3);
  disc(g, -107, -232, 6, '#f5e9b8');
}
/** 창밖에서 코를 킁킁대는 손님 n명 */
export function drawNoses(g: Ctx, n: number, now: number): void {
  g.save();
  g.beginPath();
  g.rect(-159, -245, 66, 56);
  g.clip();
  for (let i = 0; i < n; i++) {
    const [x, y] = [-143 + i * 33, -200 + Math.sin(now / 160 + i * 2) * 2.5];
    disc(g, x, y, 17, '#f0c9a0');
    oval(g, x, y - 14, 20, 7, i ? '#2f2a26' : '#d9b25f');
    oval(g, x, y - 17, 10, 8, i ? '#2f2a26' : '#d9b25f');
    for (const k of [-1, 1]) {
      g.strokeStyle = INK;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x + k * 6, y - 2, 3, 0, Math.PI, true);
      g.stroke();
    }
    oval(g, x, y + 4, 5 + Math.sin(now / 90 + i), 4.5, '#e09a7a');
  }
  g.restore();
  box(g, -129, -245, 5, 56, INK);
}

/** 흙 부뚜막과 아궁이, 그 안의 불 */
export function drawHearth(g: Ctx, s: Fire, now: number, lean: number): void {
  box(g, -112, -184, 224, 190, INK, 14);
  box(g, -108, -180, 216, 184, '#b98d62', 12);
  box(g, -108, -180, 216, 14, '#d1a87c', 10);
  const mouth = () => {
    g.beginPath();
    g.moveTo(-HEARTH.wide - 8, 2);
    g.lineTo(-HEARTH.wide - 8, -110);
    g.quadraticCurveTo(-HEARTH.wide - 8, -158, 0, -158);
    g.quadraticCurveTo(HEARTH.wide + 8, -158, HEARTH.wide + 8, -110);
    g.lineTo(HEARTH.wide + 8, 2);
    g.closePath();
  };
  mouth();
  g.fillStyle = '#2a1711';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  g.save();
  mouth();
  if (s.phase !== 'blast' && s.phase !== 'end') g.clip();
  for (const [x, turn] of [
    [-22, 0.25],
    [20, -0.22],
    [0, 0.03],
  ] as const) {
    g.save();
    g.translate(x, -8);
    g.rotate(turn);
    box(g, -38, -7, 76, 14, INK, 7);
    box(g, -36, -5, 72, 10, '#8a5a34', 5);
    disc(g, 34, 0, 4, '#d9a870');
    g.restore();
  }
  flame(g, s.flame, now, lean);
  g.restore();
}
function flame(g: Ctx, f: number, now: number, lean: number): void {
  const top = f * HEARTH.tall;
  for (const [k, wide, color] of [
    [1, 1, '#e8590c'],
    [0.78, 0.72, '#ff922b'],
    [0.5, 0.44, '#ffe066'],
  ] as const) {
    const h = top * k;
    const w = (16 + Math.min(1.2, f) * 44) * wide;
    const q = Math.sin(now / 70 + k * 9) * 5 * Math.min(1, f * 2) + lean * h * 0.5;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-w, HEARTH.base + 4);
    g.bezierCurveTo(
      -w * 1.15,
      HEARTH.base - h * 0.45,
      q - w * 0.2,
      HEARTH.base - h * 0.6,
      q,
      HEARTH.base - h,
    );
    g.bezierCurveTo(
      q + w * 0.25,
      HEARTH.base - h * 0.6,
      w * 1.15,
      HEARTH.base - h * 0.45,
      w,
      HEARTH.base + 4,
    );
    g.closePath();
    g.fill();
  }
}
/** 국이 끓는 높이의 노란 띠와, 불꽃 끝을 가리키는 세모 */
export function drawBand(g: Ctx, s: Fire, good: boolean): void {
  const [a, b] = [flameY(FIRE.band[1]), flameY(FIRE.band[0])];
  const w = HEARTH.wide + 8;
  g.fillStyle = `rgba(255,224,102,${good ? 0.34 : 0.2})`;
  g.fillRect(-w, a, w * 2, b - a);
  g.strokeStyle = '#ffe066';
  g.lineWidth = 3;
  g.setLineDash([9, 6]);
  g.beginPath();
  for (const y of [a, b]) {
    g.moveTo(-w, y);
    g.lineTo(w, y);
  }
  g.stroke();
  g.setLineDash([]);
  const y = Math.max(-176, flameY(s.flame));
  for (const k of [-1, 1]) {
    g.fillStyle = good ? '#69db7c' : '#ffffff';
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(k * (w + 4), y);
    g.lineTo(k * (w + 22), y - 12);
    g.lineTo(k * (w + 22), y + 12);
    g.closePath();
    g.stroke();
    g.fill();
  }
}

/** 솥. boil: 끓는 세기(0~1), lid: 뚜껑이 들린 높이(없으면 열려 있다) */
export function drawPot(
  g: Ctx,
  o: { meat: number; boil: number; lid: number | null; now: number; calm: boolean },
): void {
  const { y, rx, ry } = POT;
  g.fillStyle = INK;
  g.beginPath();
  g.ellipse(0, y, rx + 4, 42, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = '#4a4a52';
  g.beginPath();
  g.ellipse(0, y, rx, 38, 0, 0, Math.PI);
  g.fill();
  oval(g, 0, y, rx + 6, ry + 4, INK);
  oval(g, 0, y, rx + 2, ry, '#6b6b75');
  oval(g, 0, y + 1, rx - 8, ry - 5, '#d98e4a');
  for (let i = 0; i < o.meat; i++) {
    const bob = o.calm ? 0 : Math.sin(o.now / 180 + i * 2) * o.boil * 3;
    oval(g, -48 + i * 32, y + 2 + bob, 13, 6, '#8f4a32');
    oval(g, -51 + i * 32, y + bob, 6, 2.5, '#b9694a');
  }
  for (let i = 0; i < 9 * o.boil; i++) {
    const k = (o.now / 420 + i * 0.37) % 1;
    g.strokeStyle = `rgba(255,240,205,${(1 - k).toFixed(3)})`;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(((i * 53) % 150) - 75, y + 2 - k * 5, 3 + k * 7, 0, TAU);
    g.stroke();
  }
  if (o.lid === null) return;
  g.save();
  g.translate(0, y - o.lid);
  g.rotate(o.calm ? 0 : Math.sin(o.now / 35) * 0.05 * Math.min(1, o.lid / 6));
  g.fillStyle = INK;
  g.beginPath();
  g.ellipse(0, 2, rx + 8, 36, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#83838f';
  g.beginPath();
  g.ellipse(0, 0, rx + 3, 30, 0, Math.PI, 0);
  g.fill();
  disc(g, 0, -34, 9, INK);
  disc(g, 0, -34, 6, '#83838f');
  g.restore();
}
/** 솥에서 오르는 김 */
export function drawSteam(g: Ctx, k: number, now: number): void {
  for (let i = 0; i < 10; i++) {
    const q = (now / 1700 + i * 0.1) % 1;
    const a = k * (1 - q) * 0.5;
    if (a < 0.02) continue;
    const x = (((i * 47) % 120) - 60) * (1 - q * 0.4) + Math.sin(now / 400 + i) * 8;
    disc(g, x, POT.y - 14 - q * 110, 12 + q * 24, `rgba(255,255,255,${a.toFixed(3)})`);
  }
}
/** 국이 얼마나 끓었나. 냄비 옆의 눈금 */
export function drawGauge(g: Ctx, k: number, good: boolean): void {
  const [x, y, h] = [126, -306, 112];
  box(g, x - 13, y - 4, 26, h + 8, INK, 12);
  box(g, x - 9, y, 18, h, '#5b4636', 9);
  const fill = Math.max(0.02, k) * h;
  g.save();
  g.beginPath();
  g.roundRect(x - 9, y, 18, h, 9);
  g.clip();
  g.fillStyle = good ? '#69db7c' : '#ffa94d';
  g.fillRect(x - 9, y + h - fill, 18, fill);
  g.restore();
}
/** 부채. 원점은 손. swing: -1~1 */
export function drawFan(g: Ctx, swing: number): void {
  g.save();
  g.rotate(-1.15 + swing * 0.55);
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, 6);
  g.lineTo(0, -12);
  g.stroke();
  oval(g, 0, -28, 21, 19, INK);
  oval(g, 0, -28, 18, 16, '#f2d9a0');
  g.strokeStyle = '#b98a4a';
  g.lineWidth = 2;
  for (const a of [-0.6, 0, 0.6]) {
    g.beginPath();
    g.moveTo(0, -12);
    g.lineTo(Math.sin(a) * 18, -28 - Math.cos(a) * 13);
    g.stroke();
  }
  g.restore();
}
export function drawLog(g: Ctx, x: number, y: number, turn = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  box(g, -24, -8, 48, 16, INK, 8);
  box(g, -21, -5, 42, 10, '#a06a3c', 5);
  disc(g, 20, 0, 5, '#e0b27c');
  g.restore();
}

/** 밤의 주막 밖. 원점은 문 앞 땅. k: 연기가 국그릇 모양이 되는 정도 */
export function drawOutside(
  g: Ctx,
  half: number,
  up: number,
  down: number,
  k: number,
  now: number,
) {
  const sky = g.createLinearGradient(0, -up, 0, 0);
  sky.addColorStop(0, '#1b2350');
  sky.addColorStop(1, '#4b4a7c');
  g.fillStyle = sky;
  g.fillRect(-half, -up, half * 2, up + 2);
  for (let i = 0; i < 40; i++)
    disc(
      g,
      (((i * 0.618) % 1) * 2 - 1) * half,
      -60 - ((i * 0.347) % 1) * up,
      1.3,
      'rgba(255,255,230,0.7)',
    );
  oval(g, -half * 0.55, 6, half * 0.9, 74, '#33375f');
  oval(g, half * 0.6, 6, half * 0.8, 54, '#2c3056');
  g.fillStyle = '#5a6a48';
  g.fillRect(-half, 0, half * 2, down);
  // 연기: 굴뚝에서 올라 국그릇이 된다
  const bowl = { x: 0, y: -292 };
  for (let i = 0; i < 46; i++) {
    const rise = Math.min(1, Math.max(0, k * 1.7 - (i / 46) * 0.7));
    if (rise <= 0) continue;
    let to: [number, number];
    if (i < 18) to = [58 - (i / 17) * 46 + Math.sin(i) * 7, -146 - (i / 17) * 112];
    else if (i < 36) {
      const a = Math.PI * ((i - 18) / 17);
      to = [bowl.x + Math.cos(a) * 62, bowl.y + Math.sin(a) * 40];
    } else to = [bowl.x - 60 + (i - 36) * 13.3, bowl.y - 2];
    const x = 58 + (to[0] - 58) * rise + Math.sin(now / 500 + i) * 3;
    const y = -138 + (to[1] + 138) * rise + Math.cos(now / 600 + i * 2) * 2;
    disc(g, x, y, 9 + rise * 6, 'rgba(240,240,250,0.62)');
  }
  // 집
  box(g, -92, -84, 184, 88, INK, 4);
  box(g, -88, -82, 176, 84, '#c9a06e', 3);
  box(g, 48, -142, 22, 50, INK, 3);
  box(g, 51, -139, 16, 46, '#8a6a52', 2);
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(-124, -70);
  g.quadraticCurveTo(-60, -138, 0, -138);
  g.quadraticCurveTo(60, -138, 124, -70);
  g.closePath();
  g.fill();
  g.fillStyle = '#d2ae5c';
  g.beginPath();
  g.moveTo(-116, -74);
  g.quadraticCurveTo(-56, -133, 0, -133);
  g.quadraticCurveTo(56, -133, 116, -74);
  g.closePath();
  g.fill();
  box(g, -24, -62, 48, 64, INK, 3);
  box(g, -20, -58, 40, 60, '#ffcf70', 2);
  for (const x of [-66, 42]) {
    box(g, x, -56, 26, 24, INK, 3);
    box(g, x + 3, -53, 20, 18, '#ffcf70', 2);
  }
  shadow(g, 0, 6, 60);
}
