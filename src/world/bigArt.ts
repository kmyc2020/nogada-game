/**
 * 큰 날씨가 온 마을(M9-50a): 밧줄로 묶은 지붕과 날리는 잎, 갈라진 땅과 물동이, 볏단과 고추잠자리.
 * 그 며칠에만 뒤에서 받는다(scene.ts). 보기만 하는 것이라 규칙과 저장은 모른다.
 */
import type { RegionMap } from '../data';
import { shadow, type Ctx } from '../gfx/figure';
import type { Rect } from './art';
import type { BigView } from './view';

interface Item {
  y: number;
  draw(): void;
}
type Spots = readonly (readonly [number, number])[];

const ROOFS = new Set(['house', 'hall', 'shop', 'bank']);
const CRACKS: Spots = [
  [250, 575],
  [640, 590],
  [860, 590],
  [488, 660],
  [250, 772],
  [700, 640],
  [620, 780],
  [840, 790],
  [488, 460],
  [400, 772],
];
const JARS: Spots = [
  [566, 540],
  [584, 548],
  [354, 470],
  [42, 470],
  [712, 610],
  [232, 610],
];
const SHEAVES: Spots = [
  [224, 610],
  [256, 616],
  [36, 612],
  [366, 606],
  [530, 606],
  [688, 632],
  [900, 612],
  [230, 812],
  [548, 716],
  [728, 716],
  [40, 470],
];
const BRANCHES: Spots = [
  [540, 610],
  [230, 612],
  [728, 720],
  [370, 600],
  [900, 616],
  [60, 806],
];

/** 땅에 놓인 것과 사람들 사이에 섞어 그릴 것 */
export function bigItems(g: Ctx, v: BigView, map: RegionMap, now: number): Item[] {
  const put = (spots: Spots, art: (x: number, y: number, i: number) => void, flat = false) =>
    spots.map(([x, y], i) => ({ y: flat ? -5e4 + y : y + 3, draw: () => art(x, y, i) }));
  if (v.kind === 'big.typhoon') {
    if (v.phase === 'after') return put(BRANCHES, (x, y, i) => branch(g, x, y, i));
    if (!v.ready) return [];
    return map.places
      .filter((p) => ROOFS.has(p.art.kind))
      .map(({ art }, i) => ({
        y: art.y + art.h - 3,
        draw: () => ropes(g, art, v.phase === 'now' ? now : 0, i),
      }));
  }
  if (v.kind === 'big.drought')
    return [
      ...(v.phase === 'now' ? put(CRACKS, (x, y, i) => crack(g, x, y, i), true) : []),
      ...(v.ready ? put(JARS, (x, y, i) => jar(g, x, y, i, now)) : []),
    ];
  // 오기 전에는 거든 만큼만, 풍년이 오면 온 마을에
  const n = v.phase === 'now' ? SHEAVES.length : v.ready ? 5 : 2;
  return put(SHEAVES.slice(0, n), (x, y, i) => sheaf(g, x, y, i, now));
}

/** 지붕을 넘겨 묶은 밧줄 둘과 끝에 매단 돌 */
function ropes(g: Ctx, a: Rect, now: number, seed: number) {
  const shake = now ? Math.sin(now / 90 + seed) * 1.5 : 0;
  g.save();
  g.lineCap = 'round';
  for (const [color, w] of [
    ['#6a4a22', 5],
    ['#e6c878', 2.6],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    for (const k of [0.24, 0.76]) {
      const x = a.x + a.w * k;
      g.moveTo(x, a.y + a.h * 0.02);
      g.quadraticCurveTo(x + shake, a.y + a.h * 0.3, x + shake, a.y + a.h * 0.62);
    }
    g.moveTo(a.x + 2, a.y + a.h * 0.32);
    g.quadraticCurveTo(a.x + a.w / 2, a.y + a.h * 0.42, a.x + a.w - 2, a.y + a.h * 0.32);
    g.stroke();
  }
  for (const k of [0.24, 0.76]) {
    const [x, y] = [a.x + a.w * k + shake, a.y + a.h * 0.66];
    g.fillStyle = '#5f5a52';
    g.beginPath();
    g.ellipse(x, y, 7.5, 6.5, 0, 0, 7);
    g.fill();
    g.fillStyle = '#a49d90';
    g.beginPath();
    g.ellipse(x - 1, y - 1.5, 5.5, 4, 0, 0, 7);
    g.fill();
  }
  g.restore();
}

function branch(g: Ctx, x: number, y: number, i: number) {
  g.save();
  g.translate(x, y);
  g.scale(i % 2 ? -1 : 1, 1);
  shadow(g, 0, 3, 18);
  g.strokeStyle = '#6d4a2c';
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-18, 2);
  g.lineTo(16, -4);
  g.moveTo(-2, -1);
  g.lineTo(8, -13);
  g.stroke();
  for (const [dx, dy] of [
    [16, -6],
    [22, -1],
    [9, -15],
    [14, -12],
    [4, -4],
  ] as const) {
    g.fillStyle = (dx + i) % 2 ? '#5c9c55' : '#7fb35f';
    g.beginPath();
    g.ellipse(dx, dy, 6, 3.4, dx, 0, 7);
    g.fill();
  }
  g.restore();
}

function crack(g: Ctx, x: number, y: number, i: number) {
  g.save();
  g.translate(x, y);
  g.scale(i % 2 ? -1 : 1, 0.6);
  g.rotate(i * 0.7);
  g.strokeStyle = 'rgba(92,62,34,0.62)';
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
    g.lineTo(Math.cos(a + 0.35) * 29, Math.sin(a + 0.35) * 29);
    g.stroke();
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15);
    g.lineTo(Math.cos(a - 0.45) * 27, Math.sin(a - 0.45) * 27);
    g.stroke();
  }
  g.restore();
}

function jar(g: Ctx, x: number, y: number, i: number, now: number) {
  shadow(g, x, y + 2, 11);
  g.fillStyle = '#7d4a2e';
  g.beginPath();
  g.ellipse(x, y - 9, 10, 11, 0, 0, 7);
  g.fill();
  g.fillStyle = '#9a6040';
  g.beginPath();
  g.ellipse(x - 3, y - 11, 4, 7, 0, 0, 7);
  g.fill();
  g.fillStyle = '#5a3420';
  g.beginPath();
  g.ellipse(x, y - 18, 8, 3.4, 0, 0, 7);
  g.fill();
  g.fillStyle = '#6fc0e6';
  g.beginPath();
  g.ellipse(x, y - 18, 6.2, 2.3, 0, 0, 7);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(x - 3 + Math.sin(now / 500 + i) * 2, y - 19, 3, 1.4);
}

function sheaf(g: Ctx, x: number, y: number, i: number, now: number) {
  const sway = Math.sin(now / 900 + i) * 1.2;
  shadow(g, x, y + 2, 14);
  g.lineCap = 'round';
  for (let k = -4; k <= 4; k++) {
    g.strokeStyle = k % 2 ? '#e8c25a' : '#c9962f';
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(x + k * 2.6, y);
    g.quadraticCurveTo(x + k * 0.9, y - 15, x + k * 3.6 + sway, y - 33 + Math.abs(k));
    g.stroke();
    g.fillStyle = '#f3dc92';
    g.beginPath();
    g.ellipse(x + k * 3.6 + sway, y - 34 + Math.abs(k), 2, 4, k * 0.15, 0, 7);
    g.fill();
  }
  g.fillStyle = '#a3482e';
  g.fillRect(x - 6, y - 18, 12, 4);
}

/** 하늘에 날리는 것. 보이는 곳(rect) 안에만 */
export function drawBigAir(g: Ctx, v: BigView, rect: Rect, now: number) {
  if (v.phase === 'after') return;
  const around = (i: number, vx: number, vy: number) => {
    const w = rect.w + 80;
    const h = rect.h + 80;
    const wrap = (n: number, m: number) => ((n % m) + m) % m;
    return [
      rect.x - 40 + wrap(i * 173 + now * vx - rect.x, w),
      rect.y - 40 + wrap(i * 97 + now * vy - rect.y, h),
    ] as const;
  };
  if (v.kind === 'big.typhoon') {
    const now2 = v.phase === 'now';
    for (let i = 0; i < (now2 ? 34 : 7); i++) {
      const [x, y] = around(i, now2 ? 0.42 + (i % 5) * 0.05 : 0.1, now2 ? 0.1 : 0.03);
      g.save();
      g.translate(x, y + Math.sin(now / 220 + i) * 9);
      g.rotate(now / 160 + i);
      g.fillStyle = ['#6fa34f', '#8fbf5f', '#c9a24a'][i % 3]!;
      g.beginPath();
      g.ellipse(0, 0, 6.5, 3, 0, 0, 7);
      g.fill();
      g.restore();
    }
    // 바람에 날아간 모자 하나
    if (!now2) return;
    const [x, y] = around(5, 0.3, 0.05);
    g.save();
    g.translate(x, y);
    g.rotate(now / 300);
    g.fillStyle = '#d9b45c';
    g.beginPath();
    g.ellipse(0, 0, 13, 5, 0, 0, 7);
    g.fill();
    g.fillStyle = '#c0963e';
    g.beginPath();
    g.ellipse(0, -4, 6.5, 5, 0, 0, 7);
    g.fill();
    g.restore();
    return;
  }
  if (v.phase !== 'now') return;
  if (v.kind === 'big.drought') {
    g.fillStyle = 'rgba(255,176,84,0.13)';
    g.fillRect(rect.x, rect.y, rect.w, rect.h);
    return;
  }
  for (let i = 0; i < 9; i++) {
    const [x0, y0] = around(i * 3 + 1, i % 2 ? 0.035 : -0.035, 0.008);
    const [x, y] = [x0 + Math.sin(now / 400 + i * 2) * 14, y0 + Math.sin(now / 310 + i) * 9];
    const dir = i % 2 ? 1 : -1;
    g.fillStyle = 'rgba(255,255,255,0.75)';
    for (const dy of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + 2 * dir, y + dy * (4 + Math.sin(now / 30 + i)), 2.6, 6, 0, 0, 7);
      g.fill();
    }
    g.fillStyle = '#d9432e';
    g.fillRect(x - 8, y - 1.3, 16, 2.6);
    g.beginPath();
    g.arc(x + 8 * dir, y, 2.8, 0, 7);
    g.fill();
  }
}
