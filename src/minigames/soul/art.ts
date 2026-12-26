/** 넋 무기의 그림(M9-104 §6): 자국 셋(엄니·혀·물길), 뒷마당과 빈터의 땅, 짚단·바위·꽂힌 무기. 규칙은 모른다 */
import { shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc, textAt } from '../duel/draw';
import { ROOM, TAU } from '../horde/horde';
import { drawArm, SOUL_COLOR } from './deedArt';
import type { Bale, Block, Rack } from './yard';

const INK = '#3b2a1e';

/** 뒷마당은 흙과 나무 울, 빈터는 풀과 바위 벽. 한 번 구워 둔다 */
export function bakeYard(k: number, room: 0 | 1): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(ROOM.w * k);
  canvas.height = Math.ceil(ROOM.h * k);
  const g = canvas.getContext('2d')!;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = room === 0 ? '#a58658' : '#6f9150';
  g.fillRect(0, 0, ROOM.w, ROOM.h);
  // 얼룩과 풀포기: 자리마다 정해진 것
  for (let i = 0; i < 90; i++) {
    const x = (i * 97 + 31) % ROOM.w;
    const y = (i * 61 + 17) % ROOM.h;
    if (i % 3 === 0) {
      g.fillStyle = room === 0 ? 'rgba(70,46,20,0.10)' : 'rgba(30,60,20,0.12)';
      g.beginPath();
      g.ellipse(x, y, 26 + (i % 5) * 5, 12 + (i % 4) * 3, 0, 0, TAU);
      g.fill();
      continue;
    }
    g.strokeStyle = room === 0 ? 'rgba(240,214,140,0.5)' : 'rgba(190,225,130,0.55)';
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.beginPath();
    if (room === 0) {
      const a = i * 1.7;
      g.moveTo(x - Math.cos(a) * 7, y - Math.sin(a) * 4);
      g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 4);
    } else
      for (const s of [-4, 0, 4]) {
        g.moveTo(x + s * 0.5, y);
        g.lineTo(x + s, y - 8 + Math.abs(s) * 0.5);
      }
    g.stroke();
  }
  const { wall } = ROOM;
  if (room === 0) {
    // 널빤지 울
    for (let i = 0; i * 28 < ROOM.w; i++)
      for (const y of [0, ROOM.h - wall]) plank(g, i * 28 + 1, y, 26, wall, i);
    for (let i = 0; i * 28 < ROOM.h; i++)
      for (const x of [0, ROOM.w - wall]) plank(g, x, i * 28 + 1, wall, 26, i);
  } else {
    g.fillStyle = '#4c4a52';
    g.fillRect(0, 0, ROOM.w, wall);
    g.fillRect(0, ROOM.h - wall, ROOM.w, wall);
    g.fillRect(0, 0, wall, ROOM.h);
    g.fillRect(ROOM.w - wall, 0, wall, ROOM.h);
    for (let i = 0; i < 54; i++) {
      const long = i < 30;
      const n = long ? i : i - 30;
      const [x, y] = long
        ? [(Math.floor(n / 2) + 0.5) * 38, n % 2 ? ROOM.h - 8 : 8]
        : [n % 2 ? ROOM.w - 8 : 8, (Math.floor(n / 2) + 0.5) * 44];
      boulder(g, x, y, 17 + (i % 4) * 2, i);
    }
  }
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(wall, wall, ROOM.w - wall * 2, 9);
  return canvas;
}
function plank(g: Ctx, x: number, y: number, w: number, h: number, i: number): void {
  g.fillStyle = ['#7a5230', '#86592f', '#6f4a2b'][i % 3]!;
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x, y, w, h, 3);
  g.fill();
  g.stroke();
}
function boulder(g: Ctx, x: number, y: number, r: number, i: number): void {
  g.fillStyle = ['#7c7a85', '#6c6a75', '#8b8994'][i % 3]!;
  g.strokeStyle = '#2f2d35';
  g.lineWidth = 2.5;
  g.beginPath();
  for (let n = 0; n < 7; n++) {
    const a = (n / 7) * TAU + i;
    const far = r * (0.86 + (((n * 5 + i) % 4) / 4) * 0.22);
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far * 0.9);
  }
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath();
  g.ellipse(x - r * 0.25, y - r * 0.4, r * 0.4, r * 0.2, -0.4, 0, TAU);
  g.fill();
}

export function drawBlock(g: Ctx, b: Block): void {
  if (b.kind === 'rock') {
    shadow(g, b.x, b.y + b.r * 0.7, b.r);
    boulder(g, b.x, b.y - 2, b.r + 2, 3);
    if (b.hp < 2) {
      g.strokeStyle = '#1f1d24';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(b.x - 14, b.y - 16);
      g.lineTo(b.x - 2, b.y - 4);
      g.lineTo(b.x - 9, b.y + 8);
      g.moveTo(b.x - 2, b.y - 4);
      g.lineTo(b.x + 14, b.y + 3);
      g.stroke();
    }
    return;
  }
  // 통나무의 가운데 하나만 그린다: 셋이 한 토막이다
  if (b.id !== -22) return;
  shadow(g, b.x, b.y + 12, 46);
  g.fillStyle = '#8a5a34';
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.beginPath();
  g.roundRect(b.x - 47, b.y - 15, 94, 27, 13);
  g.fill();
  g.stroke();
  g.fillStyle = '#e0b98a';
  g.beginPath();
  g.ellipse(b.x + 41, b.y - 1.5, 7, 12, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.strokeStyle = 'rgba(59,42,30,0.5)';
  g.lineWidth = 2;
  for (const y of [-7, 1]) {
    g.beginPath();
    g.moveTo(b.x - 36, b.y + y);
    g.lineTo(b.x + 22, b.y + y + 1);
    g.stroke();
  }
}
export function drawBale(g: Ctx, b: Bale): void {
  const k = 0.7 + b.left * 0.1;
  shadow(g, b.x, b.y + 13, 21 * k);
  g.save();
  g.translate(b.x, b.y);
  g.scale(k, k);
  g.fillStyle = '#f0c95a';
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.beginPath();
  g.roundRect(-24, -17, 48, 32, 10);
  g.fill();
  g.stroke();
  g.strokeStyle = '#c99a2c';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    g.moveTo(-19 + i * 7.5, -12);
    g.lineTo(-17 + i * 7.5, 10);
  }
  g.stroke();
  g.strokeStyle = '#8a5a34';
  g.lineWidth = 3.5;
  g.beginPath();
  g.moveTo(-11, -17);
  g.lineTo(-11, 15);
  g.moveTo(11, -17);
  g.lineTo(11, 15);
  g.stroke();
  g.restore();
}
/** 너구리가 안은 짚 한 아름 */
export function drawArmful(g: Ctx, p: Point): void {
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = i % 2 ? '#f0c95a' : '#d9a93a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(p.x - 15 + i, p.y - 2 + i * 0.8);
    g.lineTo(p.x + 9 + i, p.y - 9 + i * 1.6);
    g.stroke();
  }
}

/** 땅에 꽂힌 무기. 든 것은 자리만 남는다 */
export function drawRack(g: Ctx, r: Rack, on: boolean, name: string, now: number): void {
  disc(g, r.x, r.y + 13, 15, 'rgba(60,40,20,0.35)');
  if (!on) {
    const q = 0.5 + Math.sin(now / 300 + r.x) * 0.5;
    disc(g, r.x, r.y - 6, 25 + q * 3, `${SOUL_COLOR[r.soul]}44`);
    g.save();
    g.translate(r.x, r.y - 28);
    g.rotate(Math.PI / 2);
    drawArm(g, r.hand, r.soul, 1.05);
    g.restore();
  }
  g.globalAlpha = on ? 0.5 : 1;
  g.font = '800 13px system-ui, sans-serif';
  const w = g.measureText(name).width + 14;
  g.fillStyle = 'rgba(20,16,26,0.72)';
  g.beginPath();
  g.roundRect(r.x - w / 2, r.y + 18, w, 19, 9);
  g.fill();
  textAt(g, name, r.x, r.y + 28, 13, '#ffffff', false);
  g.globalAlpha = 1;
}
