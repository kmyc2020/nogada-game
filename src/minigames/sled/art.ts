/** 눈사태 썰매(M9-63)의 그림: 눈 비탈과 나무, 언 개울, 둔덕, 하얀 벽, 썰매에 탄 나와 강아지, 휩쓸린 곰 */
import type { Pup } from '../../core/duelMate';
import type { HatKind } from '../../data/sled';
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { disc } from '../duel/draw';
import { BEAR, EDGE, HALF, halfAt, PARTS, RAMPS, SNOWMAN, type Row } from './run';

const TAU = Math.PI * 2;
/** 어린 강아지에 맞춘 크기 k를 자란 모습에. 다 자라도 내가 가리지 않을 만큼만 크다 */
const FRONT: Record<Pup, number> = { pup: 1, friend: 0.9, guard: 0.76, sled: 0.7 };
const grown = (pup: Pup, k: number) => k * (BUILD[pup].k / BUILD.pup.k) * FRONT[pup];
const SHADE = 'rgba(70,105,160,0.28)';
/** 자리마다 늘 같은 0~1 */
const speck = (a: number, b = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string, a = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), a, 0, TAU);
  g.fill();
};
const poly = (g: Ctx, color: string, points: readonly (readonly [number, number])[]) => {
  g.fillStyle = color;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.fill();
};

/** 화면에 보이는 비탈: 가운데 x, 썰매의 y, 지금까지 온 길 */
export interface Cam {
  w: number;
  h: number;
  cx: number;
  sy: number;
  at: number;
}
const toY = (c: Cam, y: number) => c.sy + (y - c.at);

// ── 땅 ────────────────────────────────────────────

export function drawSlope(g: Ctx, c: Cam, now: number): void {
  g.fillStyle = '#c3d7ec';
  g.fillRect(-30, -30, c.w + 60, c.h + 60);
  const top = c.at - c.sy - 40;
  const low = top + c.h + 80;
  // 사람이 지나는 밝은 눈길
  const rim = (y: number) => HALF + 24 + Math.sin(y / 90) * 9 + Math.sin(y / 37) * 4;
  g.fillStyle = '#f4f9fe';
  g.beginPath();
  for (let y = top; y <= low; y += 24) g.lineTo(c.cx - rim(y), toY(c, y));
  for (let y = low; y >= top; y -= 24) g.lineTo(c.cx + rim(y + 700), toY(c, y));
  g.fill();
  const [from, to] = [PARTS[1] + 160, PARTS[2] - 60];
  if (low > from && top < to) brook(g, c, Math.max(from, top), Math.min(to, low), from, to, now);
  // 바람이 쓸고 간 눈결: 땅에 붙어 흘러 빠르기가 보인다
  g.strokeStyle = 'rgba(130,165,210,0.45)';
  g.lineCap = 'round';
  for (let i = Math.floor(top / 44); i * 44 < low; i++) {
    const x = (speck(i) - 0.5) * (c.w + 40);
    const y = toY(c, i * 44 + speck(i, 2) * 30);
    g.lineWidth = 2 + speck(i, 4) * 3;
    g.beginPath();
    g.moveTo(c.cx + x, y);
    g.lineTo(c.cx + x + (speck(i, 5) - 0.5) * 8, y + 16 + speck(i, 3) * 34);
    g.stroke();
  }
}
function brook(g: Ctx, c: Cam, a: number, b: number, from: number, to: number, now: number) {
  const bank = (y: number) => {
    const end = Math.min(1, (y - from) / 170, (to - y) / 170);
    return (HALF + 12 + Math.sin(y / 120) * 8) * Math.sqrt(Math.max(0, end));
  };
  const shape = (grow: number) => {
    g.beginPath();
    for (let y = a; y <= b + 1; y += 12) g.lineTo(c.cx - bank(y) - grow, toY(c, y));
    for (let y = b; y >= a - 1; y -= 12)
      g.lineTo(c.cx + bank(y + 500 > to ? y : y) + grow, toY(c, y));
  };
  g.fillStyle = '#ffffff';
  shape(9);
  g.fill();
  g.fillStyle = '#93cbe8';
  shape(0);
  g.fill();
  g.save();
  g.clip();
  for (let i = Math.floor(a / 70); i * 70 < b; i++) {
    const [x, y] = [c.cx + (speck(i, 8) - 0.5) * HALF * 2, toY(c, i * 70)];
    // 비친 하늘과 금
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x - 26, y + 20);
    g.lineTo(x + 26, y - 20);
    g.stroke();
    g.strokeStyle = 'rgba(60,130,175,0.4)';
    g.lineWidth = 1.6;
    g.beginPath();
    const z = c.cx + (speck(i, 9) - 0.5) * HALF * 2;
    g.moveTo(z, y);
    g.lineTo(z + 16, y + 11);
    g.lineTo(z + 10, y + 26);
    g.moveTo(z + 16, y + 11);
    g.lineTo(z + 34, y + 8);
    g.stroke();
    if (speck(i, 11) < 0.35) disc(g, z - 20, y + 34 + Math.sin(now / 500 + i) * 2, 4, '#c9ebfa');
  }
  g.restore();
}
/** 썰매가 지나온 자국 */
export function drawTrail(g: Ctx, c: Cam, trail: readonly { x: number; y: number; up: boolean }[]) {
  g.strokeStyle = 'rgba(110,150,205,0.6)';
  g.lineWidth = 3.4;
  g.lineJoin = 'round';
  for (const side of [-9, 9]) {
    g.beginPath();
    let pen = false;
    for (const p of trail) {
      if (p.up) pen = false;
      else if (pen) g.lineTo(c.cx + p.x + side, toY(c, p.y));
      else {
        g.moveTo(c.cx + p.x + side, toY(c, p.y));
        pen = true;
      }
    }
    g.stroke();
  }
}

// ── 길에 놓인 것 ──────────────────────────────────

export function drawPine(g: Ctx, x: number, y: number, k: number, lean = 0): void {
  oval(g, x + 9 * k, y + 5 * k, 25 * k, 8 * k, SHADE);
  g.fillStyle = '#6b4a32';
  g.fillRect(x - 5 * k, y - 14 * k, 10 * k, 19 * k);
  for (let i = 0; i < 3; i++) {
    const b = y - (9 + i * 20) * k;
    const s = (27 - i * 6) * k;
    const at = x + lean * (i + 1) * 3;
    poly(g, i % 2 ? '#3a7466' : '#2f6659', [
      [at - s, b],
      [at + lean * 4, b - 34 * k],
      [at + s, b],
    ]);
    g.fillStyle = '#f7fbff';
    g.beginPath();
    g.moveTo(at - s * 0.62, b - 13 * k);
    g.lineTo(at + lean * 4, b - 34 * k);
    g.lineTo(at + s * 0.62, b - 13 * k);
    g.quadraticCurveTo(at + s * 0.3, b - 6 * k, at, b - 13 * k);
    g.quadraticCurveTo(at - s * 0.3, b - 6 * k, at - s * 0.62, b - 13 * k);
    g.fill();
  }
}
function rock(g: Ctx, x: number, y: number, r: number, i: number) {
  oval(g, x + 5, y + r * 0.5, r * 1.2, r * 0.5, SHADE);
  const p = [0, 1, 2, 3, 4, 5, 6].map((j) => {
    const a = (j / 7) * TAU + speck(i, 3);
    const far = r * (0.95 + speck(i, j) * 0.28);
    return [x + Math.cos(a) * far, y - 3 + Math.sin(a) * far * 0.82] as const;
  });
  poly(g, '#6d7788', p);
  oval(g, x - r * 0.1, y - r * 0.55, r * 0.86, r * 0.42, '#ffffff', -0.08);
}
function hole(g: Ctx, x: number, y: number, r: number, now: number) {
  oval(g, x, y, r + 7, r * 0.72 + 6, '#e9f7ff');
  oval(g, x, y, r, r * 0.72, '#1f5f86');
  oval(g, x, y + 4, r * 0.86, r * 0.56, '#174a6b');
  g.strokeStyle = 'rgba(190,230,250,0.7)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(x, y + 3, r * 0.5 + Math.sin(now / 300 + x) * 4, r * 0.3, 0, 0, TAU);
  g.stroke();
}
/** 갈라진 틈: 빈 문만 눈다리로 이어진다 */
function crack(g: Ctx, c: Cam, row: Row, y: number, open: number) {
  const edges = [
    [-c.w / 2 - 40, row.gap - row.w / 2],
    [row.gap + row.w / 2, c.w / 2 + 40],
  ] as const;
  for (const [a, b] of edges) {
    const n = Math.ceil((b - a) / 22);
    const jag = (i: number, s: number) =>
      [c.cx + a + ((b - a) * i) / n, y + s * (13 + speck(i, s + a) * 11) * open] as const;
    const up = Array.from({ length: n + 1 }, (_, i) => jag(i, -1));
    const down = Array.from({ length: n + 1 }, (_, i) => jag(n - i, 1));
    poly(g, '#25507e', [...up, ...down]);
    poly(g, '#8fbbe0', [...up, ...up.map(([x, v]) => [x, v + 8 * open] as const).reverse()]);
  }
}
export function drawRow(g: Ctx, c: Cam, row: Row, i: number, now: number): void {
  const y = toY(c, row.y);
  if (row.kind === 'crack') {
    // 가까이 가면 쩍 벌어진다
    return crack(g, c, row, y, Math.min(1, Math.max(0.12, (c.h - y + 60) / 130)));
  }
  row.items.forEach((it, j) => {
    const x = c.cx + it.x;
    if (row.kind === 'hole') hole(g, x, y, it.r, now);
    else if (row.kind === 'rock') rock(g, x, y, it.r, i * 9 + j);
    else drawPine(g, x, y + (speck(i, j) - 0.5) * 12, 0.86 + speck(j, i) * 0.22);
  });
}
/** 길 밖의 숲. 화면이 넓으면 더 멀리까지. 벼랑 가까이는 비어 간다 */
export function drawWoods(g: Ctx, c: Cam): void {
  const top = c.at - c.sy - 20;
  for (let i = Math.floor(top / 58); i * 58 < top + c.h + 150; i++) {
    const wy = i * 58;
    if (wy > PARTS[3] - 200) break;
    const thin = wy > PARTS[2] ? 0.55 : 1;
    for (const side of [-1, 1])
      for (let n = 0; HALF + 50 + n * 58 < c.w / 2 + 50; n++) {
        if (speck(i, n * 2 + side) > thin) continue;
        const x = c.cx + side * (HALF + 52 + n * 58 + speck(i, n + side * 7) * 26);
        drawPine(g, x, toY(c, wy + speck(i, n + 40) * 40), 0.8 + speck(i, n + 9) * 0.5);
      }
  }
}
export function drawRamps(g: Ctx, c: Cam, ready: boolean): void {
  for (const at of RAMPS) {
    const y = toY(c, at);
    if (y < -60 || y > c.h + 80) continue;
    const s = g.createLinearGradient(0, y - 52, 0, y + 22);
    s.addColorStop(0, 'rgba(255,255,255,0)');
    s.addColorStop(0.7, '#ffffff');
    s.addColorStop(0.72, '#9dbbe0');
    s.addColorStop(1, 'rgba(157,187,224,0)');
    g.fillStyle = s;
    g.beginPath();
    g.moveTo(c.cx - HALF - 26, y - 52);
    g.quadraticCurveTo(c.cx, y - 62, c.cx + HALF + 26, y - 52);
    g.lineTo(c.cx + HALF + 26, y + 16);
    g.quadraticCurveTo(c.cx, y + 30, c.cx - HALF - 26, y + 16);
    g.fill();
    g.strokeStyle = ready ? '#f08c1a' : '#7fa6d8';
    g.lineWidth = 5;
    g.lineJoin = 'round';
    for (const x of [-90, 0, 90]) {
      g.beginPath();
      g.moveTo(c.cx + x - 13, y - 26);
      g.lineTo(c.cx + x, y - 13);
      g.lineTo(c.cx + x + 13, y - 26);
      g.stroke();
    }
  }
}
export function drawSnowman(g: Ctx, c: Cam, broken: boolean): void {
  const y = toY(c, SNOWMAN.y);
  if (y < -60 || y > c.h + 60) return;
  const x = c.cx + SNOWMAN.x;
  oval(g, x + 5, y + 12, 26, 9, SHADE);
  if (broken) {
    oval(g, x, y + 8, 26, 9, '#ffffff');
    return;
  }
  disc(g, x, y, 19, '#ffffff');
  disc(g, x, y - 24, 14, '#ffffff');
  g.strokeStyle = '#6b4a32';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x - 17, y - 6);
  g.lineTo(x - 34, y - 20);
  g.moveTo(x + 17, y - 6);
  g.lineTo(x + 34, y - 20);
  g.stroke();
  disc(g, x - 5, y - 27, 2, '#333333');
  disc(g, x + 5, y - 27, 2, '#333333');
  bucket(g, x, y - 35);
  poly(g, '#ef8432', [
    [x - 2, y - 24],
    [x + 12, y - 21],
    [x - 2, y - 19],
  ]);
}
const bucket = (g: Ctx, x: number, y: number) => {
  poly(g, '#a9653a', [
    [x - 11, y + 4],
    [x - 8, y - 11],
    [x + 8, y - 11],
    [x + 11, y + 4],
  ]);
  g.fillStyle = '#6d3f22';
  g.fillRect(x - 11, y + 1, 22, 3);
};

// ── 곰 ────────────────────────────────────────────

const FUR = '#7a5638';
/** look: -1~1. 앉아서 미끄러지는 곰 */
function bearBody(g: Ctx, o: { look: number; awake: boolean; wave: number }) {
  oval(g, 0, 6, 30, 26, FUR);
  oval(g, 0, 12, 18, 16, '#b08a62');
  for (const s of [-1, 1]) {
    oval(g, s * 17, 30, 11, 8, '#5f4129');
    disc(g, s * 14, -36, 7, FUR);
    disc(g, s * 14, -36, 3.4, '#b08a62');
  }
  oval(g, 0, -22, 21, 18, FUR);
  oval(g, o.look * 5, -16, 9, 7, '#c8a47c');
  oval(g, o.look * 5, -19, 3.6, 2.6, '#2c2018');
  for (const s of [-1, 1]) {
    const x = s * 8 + o.look * 5;
    if (o.awake) {
      disc(g, x, -26, 3.6, '#ffffff');
      disc(g, x + o.look * 1.6, -26, 2, '#22180f');
    } else {
      g.strokeStyle = '#22180f';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, -27, 3.4, 0.2, Math.PI - 0.2);
      g.stroke();
    }
  }
  g.strokeStyle = FUR;
  g.lineWidth = 12;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-24, -4);
  g.lineTo(-34, 12);
  g.moveTo(24, -4);
  g.lineTo(34 + o.wave * 4, 12 - o.wave * 40);
  g.stroke();
}
/** 잠꾸러기. 자고 있을 때 */
export function drawSleeper(g: Ctx, c: Cam, now: number, gone: boolean): void {
  const y = toY(c, BEAR.y);
  if (gone || y < -70 || y > c.h + 70) return;
  g.save();
  g.translate(c.cx + BEAR.x, y);
  oval(g, 4, 20, 46, 14, SHADE);
  g.rotate(1.35);
  g.scale(1, 1 + Math.sin(now / 420) * 0.03);
  bearBody(g, { look: 0, awake: false, wave: 0 });
  g.restore();
  for (let i = 0; i < 3; i++) {
    const q = (now / 1500 + i / 3) % 1;
    g.globalAlpha = 1 - q;
    g.fillStyle = '#5877a8';
    g.font = `900 ${10 + q * 12}px system-ui, sans-serif`;
    g.fillText('쿨', c.cx + BEAR.x + 34 + q * 16, y - 14 - q * 34);
  }
  g.globalAlpha = 1;
}
export function drawSlidingBear(
  g: Ctx,
  x: number,
  y: number,
  now: number,
  look: number,
  wave: number,
) {
  g.save();
  g.translate(x, y + Math.sin(now / 90) * 2);
  g.rotate(Math.sin(now / 260) * 0.09);
  bearBody(g, { look, awake: true, wave });
  g.restore();
  for (let i = 0; i < 7; i++)
    disc(
      g,
      x - 36 + i * 12,
      y + 34 + Math.sin(now / 70 + i * 2) * 4,
      11,
      i % 2 ? '#ffffff' : '#dfebf8',
    );
}

// ── 눈사태 ────────────────────────────────────────

/** 하얀 벽. front: 앞머리의 y. 안 보이는 위쪽까지 다 채운다 */
export function drawWall(g: Ctx, w: number, front: number, now: number): void {
  if (front < -70) return;
  const shade = g.createLinearGradient(0, front, 0, front + 80);
  shade.addColorStop(0, 'rgba(70,100,150,0.42)');
  shade.addColorStop(1, 'rgba(70,100,150,0)');
  g.fillStyle = shade;
  g.fillRect(-20, front, w + 40, 80);
  const n = Math.ceil(w / 40) + 2;
  for (const [back, r, color, speed] of [
    [58, 46, '#a9c0de', 700],
    [30, 40, '#d3e2f3', 460],
    [6, 32, '#ffffff', 300],
  ] as const) {
    g.fillStyle = color;
    g.fillRect(-20, -40, w + 40, Math.max(0, front - back + 44));
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const roll = now / speed + speck(i, r) * TAU;
      const x = i * 40 - 20 + Math.cos(roll) * 12;
      const y = front - back + Math.sin(roll) * 13;
      g.moveTo(x + r, y);
      g.arc(x, y, r * (0.72 + speck(i, r + 1) * 0.42), 0, TAU);
    }
    g.fill();
  }
  // 휩쓸려 구르는 나무와 바위
  for (let i = 0; i < Math.ceil(w / 130); i++) {
    const x = 50 + i * 130 + speck(i, 5) * 40;
    const y = front - 24 + Math.sin(now / 260 + i * 2) * 15;
    g.save();
    g.translate(x, y);
    g.rotate(now / 420 + i);
    if (i % 2) disc(g, 0, 0, 11, '#6d7788');
    else drawPine(g, 0, 28, 0.8);
    g.restore();
  }
}
/** 벼랑에서 양옆으로 앞지르는 눈 */
export function drawFlanks(g: Ctx, c: Cam, now: number): void {
  if (c.at + c.h < PARTS[3]) return;
  const [top, low] = [-20, c.h + 40];
  for (const side of [-1, 1]) {
    const far = side > 0 ? c.w + 30 : -30;
    for (const [back, r, color] of [
      [0, 24, '#b9cde6'],
      [14, 24, '#ffffff'],
    ] as const) {
      g.fillStyle = color;
      // 나보다 빨리 흘러 내려간다
      const slide = (now * 0.12) % 24;
      const rows: [number, number][] = [];
      for (let sy = top - 24; sy < low; sy += 24) {
        const half = halfAt(c.at + sy - c.sy);
        if (half > HALF - 4) continue;
        const wave = Math.sin(now / 200 + (sy / 24) * 1.7) * 5;
        rows.push([c.cx + side * (half + back + 16 + wave), sy + slide]);
      }
      const first = rows[0];
      const last = rows[rows.length - 1];
      if (!first || !last) continue;
      g.beginPath();
      g.moveTo(far, first[1]);
      for (const [x, y] of rows) g.lineTo(x, y);
      g.lineTo(far, last[1] + 30);
      g.fill();
      for (const [x, y] of rows) disc(g, x, y, r, color);
      if (!back) continue;
      // 넓은 화면: 쏟아지는 눈의 결과 휩쓸린 나무
      for (let n = 0; n * 70 < c.w / 2 - 110; n++)
        for (let k = 0; k < 4; k++) {
          const run = now * (0.3 + speck(n, k + side) * 0.2) + speck(k, n + side * 3) * 900;
          const y = (run % (c.h + 160)) - 80;
          if (y < first[1] + 20) continue;
          const x = c.cx + side * (110 + 40 + n * 70 + speck(k, n + 3) * 50);
          if (k === 0 && n % 2 === 0) {
            g.save();
            g.translate(x, y);
            g.rotate(now / 500 + n + side);
            drawPine(g, 0, 28, 0.8);
            g.restore();
          } else {
            oval(g, x, y, 5, 30 + speck(n, k + 5) * 26, 'rgba(150,180,220,0.35)');
          }
        }
    }
  }
}
/** 벼랑 끝: 땅이 끊기고 아래는 흐린 하늘 */
export function drawEdge(g: Ctx, c: Cam): void {
  const y = toY(c, EDGE);
  if (y > c.h + 60) return;
  const sky = g.createLinearGradient(0, y, 0, y + 420);
  sky.addColorStop(0, '#5d7ea9');
  sky.addColorStop(0.35, '#94b0d0');
  sky.addColorStop(1, '#dbe7f3');
  g.fillStyle = sky;
  g.fillRect(-30, y, c.w + 60, c.h - y + 60);
  const n = Math.ceil(c.w / 26) + 2;
  poly(g, '#ffffff', [
    [-30, y - 24],
    ...Array.from({ length: n }, (_, i) => [i * 26 - 20, y + 4 + speck(i, 2) * 14] as const),
    [c.w + 30, y - 24],
  ]);
}

// ── 얼음 밑 물고기 ────────────────────────────────

/** look: 0(앞을 봄) ~ 1(나를 올려다봄) */
export function drawUnderFish(g: Ctx, x: number, y: number, now: number, look: number) {
  g.save();
  g.translate(x, y);
  g.rotate(Math.sin(now / 260) * 0.08);
  g.globalAlpha = 0.62;
  oval(g, 0, 0, 19, 46, '#2b678c');
  const flap = Math.sin(now / 90) * 9;
  poly(g, '#2b678c', [
    [0, -38],
    [-17 + flap, -70],
    [17 + flap, -70],
  ]);
  g.globalAlpha = 1;
  for (const s of [-1, 1]) {
    const r = 5 + look * 3;
    disc(g, s * 10, 22 - look * 6, r, 'rgba(255,255,255,0.92)');
    disc(g, s * 10, 22 + (1 - look) * 2 - look * 8, r * 0.52, '#173b52');
  }
  g.restore();
}

// ── 나와 강아지 ───────────────────────────────────

function hat(g: Ctx, kind: HatKind, y: number, now: number, wob: number) {
  g.save();
  g.translate(wob, y);
  g.rotate(wob * 0.03);
  switch (kind) {
    case 'snow':
      oval(g, 0, 0, 15.5, 6.5, '#9db9da');
      oval(g, 0, -2, 14, 7, '#ffffff');
      break;
    case 'nest':
      oval(g, 0, 0, 13, 6, '#8a6238');
      oval(g, 0, -3, 9, 3, '#5d3f22');
      for (const s of [-1, 1]) {
        const up = Math.abs(Math.sin(now / 130 + s)) * 3;
        disc(g, s * 4, -7 - up, 4, '#ffd43b');
        poly(g, '#ef8432', [
          [s * 4 - 2, -8 - up],
          [s * 4, -4 - up],
          [s * 4 + 2, -8 - up],
        ]);
      }
      break;
    case 'bucket':
      bucket(g, 0, -1);
      break;
    case 'fish': {
      const flap = Math.sin(now / 70) * 0.35;
      g.rotate(flap * 0.4);
      oval(g, 0, -3, 14, 6, '#7fb3cf');
      poly(g, '#5f93b0', [
        [12, -3],
        [22, -10 + flap * 9],
        [22, 4 + flap * 9],
      ]);
      disc(g, -8, -4, 1.8, '#1c2b36');
      break;
    }
  }
  g.restore();
}
/** 모자처럼 얹힌 것들. 바닥은 밀짚모자 꼭대기 */
export function drawHats(g: Ctx, hats: readonly HatKind[], now: number, sway: number, up = 0) {
  hats.forEach((h, i) => hat(g, h, -27 - i * 10 - up * (i + 1) * 3, now + i * 90, sway * (i + 1)));
}
export interface RiderPose {
  x: number;
  y: number;
  /** 높이 0~1 */
  up: number;
  lean: number;
  /** 강아지가 보는 쪽. 0이면 앞 */
  dog: number;
  bark: boolean;
  crouch: boolean;
  /** 큰 뛰기: 강아지가 매달린다 */
  dangle: boolean;
  hurt: boolean;
  hats: readonly HatKind[];
  /** 끌어안음 */
  hug?: boolean;
  pup: Pup;
}
export function drawRider(g: Ctx, o: RiderPose, now: number): void {
  const lift = o.up * 74;
  oval(g, o.x + o.up * 16, o.y + 14 + o.up * 20, 25 - o.up * 7, 15 - o.up * 5, SHADE);
  g.save();
  g.translate(o.x, o.y - lift);
  g.rotate(o.lean + (o.hurt ? Math.sin(now / 50) * 0.14 : 0));
  const k = 1.24 + o.up * 0.3;
  g.scale(k, k);
  // 썰매: 앞(아래)으로 말린 날 둘과 널
  g.strokeStyle = '#7a4a26';
  g.lineWidth = 4;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * 12, -14);
    g.lineTo(s * 12, 22);
    g.quadraticCurveTo(s * 12, 30, s * 7, 29);
    g.stroke();
  }
  g.fillStyle = '#c98a4b';
  g.beginPath();
  g.roundRect(-14, -14, 28, 36, 5);
  g.fill();
  g.strokeStyle = '#9a6330';
  g.lineWidth = 1.6;
  g.beginPath();
  for (const y of [-4, 6, 15]) {
    g.moveTo(-13, y);
    g.lineTo(13, y);
  }
  g.stroke();
  if (o.dangle) {
    // 바람에 펄럭이며 옷자락에 매달린다
    g.save();
    g.translate(6, -16);
    g.rotate(-0.9 + Math.sin(now / 70) * 0.22);
    drawPup(g, o.pup, 0, -14, now, {
      k: grown(o.pup, 0.26),
      face: -1,
      moving: true,
      bare: true,
    });
    g.restore();
  }
  g.save();
  g.translate(0, o.crouch ? -1 : -6);
  if (o.crouch) g.scale(1.1, 0.82);
  drawFigure(g, HERO, { look: Math.max(-1, Math.min(1, o.lean * 4)), blink: o.hurt });
  // 벌린 팔
  g.strokeStyle = '#2f6f8f';
  g.lineWidth = 5;
  g.beginPath();
  const arm = o.hug ? 0 : o.dangle ? -17 : o.crouch ? 6 : -2 + Math.sin(now / 120) * 2;
  for (const s of [-1, 1]) {
    g.moveTo(s * 8, -3);
    if (o.hug) g.lineTo(s * 3, 8);
    else g.lineTo(s * 17, arm);
  }
  g.stroke();
  drawHats(g, o.hats, now, o.lean * -5 + Math.sin(now / 160) * 0.8, o.up);
  g.restore();
  if (!o.dangle)
    drawPup(g, o.pup, 0, 24 - (o.bark ? Math.abs(Math.sin(now / 70)) * 5 : 0), now, {
      k: grown(o.pup, 0.24),
      face: o.dog || -1,
      sit: !o.bark,
      bare: true,
    });
  g.restore();
}
/** 눈에 묻힘: 얼굴만 나오고 강아지가 판다 */
export function drawBuried(
  g: Ctx,
  x: number,
  y: number,
  q: number,
  hats: readonly HatKind[],
  now: number,
  pup: Pup,
) {
  const pop = Math.max(0, (q - 0.75) / 0.25);
  g.save();
  g.translate(x, y - pop * 12);
  g.scale(1.35, 1.35);
  drawFigure(g, HERO, { blink: Math.sin(now / 90) > 0.4 });
  drawHats(g, hats, now, 0);
  g.restore();
  for (let i = 0; i < 7; i++)
    disc(g, x - 45 + i * 15, y + 16 + (i % 2) * 5, 17 - pop * 6, i % 2 ? '#e3edf8' : '#ffffff');
  drawPup(g, pup, x + 40, y + 24, now, { k: grown(pup, 0.32), face: -1, moving: true });
  for (let i = 0; i < 5; i++) {
    const f = (now / 330 + i / 5) % 1;
    disc(g, x + 48 + f * 44, y + 14 - Math.sin(f * Math.PI) * 38, 5 * (1 - f * 0.5), '#ffffff');
  }
}

// ── 처음과 끝 ─────────────────────────────────────

/** 고요한 고갯마루. fright: 뒤를 돌아봄 */
export function drawPass(g: Ctx, c: Cam, now: number, fright: number): void {
  drawPine(g, c.cx - 118, c.sy + 14, 1.3, fright * Math.sin(now / 40) * 0.8);
  drawPine(g, c.cx + 126, c.sy - 34, 1.5, fright * Math.sin(now / 36) * 0.8);
  drawPine(g, c.cx - 74, c.sy - 74, 1.05, fright * Math.sin(now / 44) * 0.8);
}
/** 떨어진 곳: 대자로 눕고 머리맡에 얹혔던 것들 */
export function drawLanding(
  g: Ctx,
  w: number,
  h: number,
  now: number,
  o: { hats: readonly HatKind[]; lick: boolean; plop: number; awake: boolean; pup: Pup },
) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#b6cbe4');
  sky.addColorStop(1, '#e9f1fa');
  g.fillStyle = sky;
  g.fillRect(-30, -30, w + 60, h + 60);
  const [x, y] = [w / 2, h * 0.52];
  for (let i = 0; i < Math.ceil(w / 60) + 1; i++)
    drawPine(g, i * 60 - 10 + speck(i) * 26, h * 0.2 + speck(i, 3) * 26, 1 + speck(i, 2) * 0.5);
  oval(g, x, y + 4, 92, 66, '#cfdef0');
  oval(g, x, y + 7, 84, 58, '#dfe9f6');
  // 대자로 팔다리를 벌린 나
  g.save();
  g.translate(x, y);
  g.scale(2.1, 2.1);
  g.strokeStyle = '#2f6f8f';
  g.lineWidth = 5.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-7, -3);
  g.lineTo(-24, -13);
  g.moveTo(7, -3);
  g.lineTo(24, -13);
  g.stroke();
  g.strokeStyle = '#4a3b2a';
  g.beginPath();
  g.moveTo(-4, 8);
  g.lineTo(-14, 23);
  g.moveTo(4, 8);
  g.lineTo(14, 23);
  g.stroke();
  drawFigure(g, HERO, { blink: !o.awake, look: o.lick ? 0.7 : 0 });
  drawHats(g, o.hats, now, 0);
  g.restore();
  drawPup(g, o.pup, x + 50, y - 6 - (o.lick ? Math.abs(Math.sin(now / 110)) * 5 : 0), now, {
    k: grown(o.pup, 0.5),
    face: -1,
    nod: o.lick ? 0.3 + Math.sin(now / 90) * 0.12 : 0,
    moving: o.lick,
  });
  // 나뭇가지의 눈이 마지막으로 얼굴에
  if (o.plop > 0) {
    const q = Math.min(1, o.plop);
    const at = y - 26 - (1 - q) * 330;
    oval(g, x, at, 44, q < 1 ? 36 : 24, '#ffffff');
    oval(g, x - 18, at + 8, 26, q < 1 ? 22 : 15, '#e6eff9');
    oval(g, x + 20, at + 6, 24, q < 1 ? 20 : 14, '#f6faff');
  }
}
