/** 의자 고치기의 그림(jobs/chair.md). 원점은 부서진 의자 밑 바닥 한가운데 */
import type { Look } from '../../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { disc } from '../duel/draw';
import { DALLAE } from './art';

const TAU = Math.PI * 2;
const INK = '#3a2718';
const WOOD = '#c8955c';
const DARK = '#9a6b3c';
/** 앉는 판의 높이와 엉덩이가 내려오는 길이, 못의 길이 */
export const SEAT = -66;
export const DROP = 96;
const NAIL = 24;
/** 힘 막대의 자리 */
export const BAR = { w: 236, y: 16, h: 20 } as const;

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
/** 테 두른 나무 토막 */
const plank = (g: Ctx, x: number, y: number, w: number, h: number, color = WOOD) => {
  box(g, x - 3, y - 3, w + 6, h + 6, INK, 5);
  box(g, x, y, w, h, color, 3);
};

export const nailX = (i: number, of: number): number => -48 + (96 * i) / (of - 1);

/** 고치는 의자. 못을 박을수록 다리가 반듯해진다. bite: 이빨 자국 */
export function drawChair(g: Ctx, fixed: number, wobble: number, bite: boolean): void {
  const loose = 1 - fixed;
  for (const k of [-1, 1]) {
    g.save();
    g.translate(k * 46, SEAT + 8);
    g.rotate(-k * loose * 0.24 + wobble * 0.05 * k);
    plank(g, -6, 0, 12, 56, DARK);
    if (bite && k > 0) for (const y of [20, 29, 38]) disc(g, 8, y, 4.5, INK);
    g.restore();
  }
  g.save();
  g.translate(0, SEAT);
  g.rotate(loose * 0.05 + wobble * 0.02);
  plank(g, -64, -4, 128, 14);
  box(g, -58, 1, 90, 2, DARK);
  g.restore();
}
/** 못 하나. depth 1이면 다 박혔다 */
export function drawNail(
  g: Ctx,
  x: number,
  depth: number,
  o: { now: boolean; bent: boolean; t: number },
): void {
  const y = SEAT - 4;
  const up = NAIL * (1 - depth);
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.lineCap = 'round';
  const draw = () => {
    g.beginPath();
    g.moveTo(x, y);
    if (o.bent) {
      g.lineTo(x, y - 9);
      g.lineTo(x + 15, y - 13);
    } else g.lineTo(x, y - up);
    g.stroke();
  };
  if (up > 1) {
    draw();
    g.strokeStyle = '#ced4da';
    g.lineWidth = 3;
    draw();
  }
  if (o.bent) return;
  box(g, x - 8, y - up - 5, 16, 6, INK, 3);
  box(g, x - 6, y - up - 4, 12, 3.5, depth >= 1 ? '#8ce99a' : '#f1f3f5', 2);
  if (!o.now) return;
  const a = y - up - 24 - Math.abs(Math.sin(o.t / 180)) * 5;
  g.fillStyle = '#ffe066';
  g.beginPath();
  g.moveTo(x - 7, a);
  g.lineTo(x + 7, a);
  g.lineTo(x, a + 10);
  g.fill();
}
/** 와르르 무너진 조각. k: 0~1 */
export function drawWreck(g: Ctx, k: number): void {
  const bits = [
    [-58, 1.2, 56],
    [50, -1, 56],
    [-6, 0.25, 120],
    [26, 2.4, 44],
  ] as const;
  for (const [x, turn, len] of bits) {
    g.save();
    g.translate(x * (0.4 + k * 0.9), -6 - Math.sin(k * Math.PI) * 54);
    g.rotate(turn * k * 1.3);
    plank(g, -len / 2, -5, len, 10, len > 100 ? WOOD : DARK);
    g.restore();
  }
}
/** 망치. 머리가 (x, y)를 때린다. turn: 들린 만큼 */
export function drawHammer(g: Ctx, x: number, y: number, turn: number): void {
  g.save();
  g.translate(x - 62, y + 2);
  g.rotate(-turn);
  g.strokeStyle = INK;
  g.lineCap = 'round';
  g.lineWidth = 11;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(58, -14);
  g.stroke();
  g.strokeStyle = '#a06a3c';
  g.lineWidth = 6;
  g.stroke();
  box(g, 50, -34, 25, 34, INK, 5);
  box(g, 53, -31, 19, 28, '#868e96', 3);
  box(g, 53, -31, 6, 28, '#ced4da', 3);
  disc(g, 2, -1, 9, INK);
  disc(g, 2, -1, 7, '#f7d9b9');
  g.restore();
}
/** 쪼그려 앉아 망치질하는 나 */
export function drawMaker(
  g: Ctx,
  x: number,
  y: number,
  o: { now: number; squash: number; worry: boolean },
): void {
  shadow(g, x, 0, 20);
  g.save();
  g.translate(x, y - 26 + o.squash * 3);
  g.scale(1.95 + o.squash * 0.08, 1.9 - o.squash * 0.12);
  drawFigure(g, HERO, { look: 1, blink: o.now % 2900 < 110 });
  if (o.worry) disc(g, 10, -18 + ((o.now / 45) % 12), 2, '#a5d8ff');
  g.restore();
}

/** 뒤돌아 앉는 손님. y는 엉덩이의 바닥. legs: 서 있을 때의 발까지의 길이 */
export function drawSitter(
  g: Ctx,
  look: Look | 'dallae',
  y: number,
  o: { big: number; step: number; wiggle: number; face: number },
): void {
  const pants = look === 'dallae' ? '#b94f72' : '#5b4a3a';
  const b = o.big;
  const wide = 37 * b;
  // 길쭉한 다리. 내려앉을수록 벌어진다
  const bend = Math.min(1, Math.max(0, 1 + (y + 70) / 90));
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [color, w] of [
    [INK, 20],
    [pants, 14],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w * Math.sqrt(b);
    for (const k of [-1, 1]) {
      const foot = -5 - Math.max(0, k * o.step) * 12;
      g.beginPath();
      g.moveTo(k * 17 * b, y - 16);
      g.lineTo(k * (20 + bend * 40), (y + foot) / 2 - bend * 6);
      g.lineTo(k * (22 + bend * 12), foot);
      g.stroke();
    }
  }
  g.save();
  g.translate(o.wiggle * 3, y - 30 * b - 20);
  g.scale(2.7 * Math.sqrt(b), 2.7);
  const back = o.face === 0;
  drawFigure(g, look === 'dallae' ? DALLAE : look, back ? { back: true } : { look: o.face });
  if (look === 'dallae') {
    oval(g, 0, -13, 8.6, 9.2, '#3b2f26');
    oval(g, 0, -23, 5, 5.5, '#3b2f26');
    box(g, -9, 1, 18, 3, '#fff6e6');
  }
  g.restore();
  // 다가오는 엉덩이
  g.save();
  // 옆을 볼 때는 뒤로 삐죽
  g.translate(-Math.sign(o.face) * 16 * b, y - 26 * b);
  g.rotate(o.wiggle * 0.09);
  oval(g, 0, 0, wide + 4, 27 * b + 3, INK);
  oval(g, 0, 0, wide, 27 * b - 1, pants);
  oval(g, -wide * 0.45, -7 * b, wide * 0.3, 8 * b, 'rgba(255,255,255,0.14)');
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, -4 * b);
  g.quadraticCurveTo(-3, 10 * b, 0, 24 * b);
  g.stroke();
  // 기운 자리
  box(g, wide * 0.28, -5 * b, 15 * b, 13 * b, INK, 3);
  box(g, wide * 0.28 + 2, -5 * b + 2, 15 * b - 4, 13 * b - 4, '#c9a06a', 2);
  g.restore();
}

/** 톱질하는 통나무. cut: 0~1, slide: 톱이 나간 만큼 -1~1 */
export function drawSawing(g: Ctx, cut: number, slide: number): void {
  for (const x of [-62, 62]) {
    g.save();
    g.translate(x, -22);
    for (const k of [-1, 1]) {
      g.save();
      g.rotate(k * 0.55);
      plank(g, -5, -30, 10, 58, DARK);
      g.restore();
    }
    g.restore();
  }
  const sag = cut >= 1 ? 0.16 : cut * 0.03;
  for (const k of [-1, 1]) {
    g.save();
    g.translate(k * 62, -62);
    g.rotate(k * -sag);
    plank(g, k < 0 ? -40 : -60, -13, 100, 26);
    oval(g, k * 40, 0, 7, 14, INK);
    oval(g, k * 40, 0, 4.5, 11, '#e9c48f');
    g.restore();
  }
  const y = -78 + cut * 26;
  box(g, -2, -78, 4, cut * 28, INK);
  g.save();
  g.translate(slide * 36, y);
  box(g, -72, -19, 130, 21, INK, 3);
  box(g, -69, -16, 124, 13, '#ced4da', 2);
  g.fillStyle = '#ced4da';
  g.beginPath();
  for (let x = -68; x < 54; x += 10) {
    g.moveTo(x, -4);
    g.lineTo(x + 5, 3);
    g.lineTo(x + 10, -4);
  }
  g.fill();
  box(g, -98, -27, 32, 34, INK, 8);
  box(g, -94, -23, 24, 26, '#a06a3c', 6);
  box(g, -88, -16, 12, 12, INK, 4);
  g.restore();
}

/** 힘 막대. 초록 칸에서 떼고, 붉은 끝에 닿으면 휜다 */
export function drawBar(
  g: Ctx,
  o: { power: number; aim: number; zone: number; bend: number; hot: boolean },
): void {
  const { w, y, h } = BAR;
  const x = (k: number) => -w / 2 + w * k;
  box(g, -w / 2 - 5, y - 5, w + 10, h + 10, INK, 9);
  box(g, -w / 2, y, w, h, '#6d5644', 5);
  box(g, x(o.bend), y, w * (1 - o.bend), h, '#e03131', 4);
  box(g, x(o.aim - o.zone / 2), y, w * o.zone, h, o.hot ? '#b2f2bb' : '#40c057', 4);
  if (o.power < 0) return;
  box(g, -w / 2, y + 6, Math.max(4, w * o.power), h - 12, '#ffe066', 3);
  box(g, x(o.power) - 5, y - 9, 10, h + 18, INK, 4);
  box(g, x(o.power) - 2.5, y - 6.5, 5, h + 13, '#ffffff', 2);
}
/** 위에 늘어놓는 작은 의자. 앉았나, 무너졌나, 아직인가 */
export function drawTally(g: Ctx, x: number, y: number, state: boolean | null, on: boolean): void {
  const c = state === null ? (on ? '#ffe066' : '#8a7462') : state ? '#8ce99a' : '#ff8787';
  g.save();
  g.translate(x, y);
  if (state === false) {
    g.rotate(0.9);
    box(g, -8, -2, 16, 4, c, 1);
    g.rotate(-1.7);
    box(g, -9, 3, 14, 3.5, c, 1);
  } else {
    box(g, -9, -3, 18, 4, c, 1);
    for (const k of [-7, 4]) box(g, k, 0, 3, 9, c, 1);
  }
  g.restore();
}
/** 앞을 보고 앉은 사람과 의자(끝 장면). 원점은 의자 밑 바닥 */
export function drawSeat(
  g: Ctx,
  look: Look | 'dallae' | null,
  o: { ok: boolean; bite: boolean; now: number; face: number },
): void {
  shadow(g, 0, 2, 26);
  if (o.ok) {
    g.save();
    g.scale(0.5, 0.5);
    drawChair(g, 1, 0, o.bite);
    g.restore();
  } else {
    g.save();
    g.translate(0, -2);
    g.scale(0.42, 0.42);
    drawWreck(g, 1);
    g.restore();
  }
  if (!look) return;
  g.save();
  g.translate(0, (o.ok ? SEAT / 2 - 14 : -18) + Math.sin(o.now / 260 + o.face * 4) * 1.2);
  g.scale(1.45, 1.45);
  drawFigure(g, look === 'dallae' ? DALLAE : look, { look: o.face, blink: o.now % 2600 < 110 });
  if (look === 'dallae') {
    g.fillStyle = '#3b2f26';
    g.beginPath();
    g.arc(0, -15.5, 8.4, Math.PI, 0);
    g.fill();
    oval(g, 7, -19, 4.5, 5, '#3b2f26');
    box(g, -6, -1, 12, 10, '#fff6e6', 3);
  }
  g.restore();
}
