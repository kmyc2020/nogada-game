/**
 * 명절날의 마을 꾸밈(M9-40c). 그날에만 뒤에서 받는다(scene.ts). 보기만 하는 것이라 규칙과 저장은 모른다.
 */
import type { FeteDef } from '../data';
import { shadow, type Ctx } from '../gfx/figure';
import type { Rect } from './art';

export type FeteKind = FeteDef['kind'];
type Kind = FeteKind;
interface Item {
  y: number;
  draw(): void;
}

const PAPER = ['#ffd45e', '#ff8f6b', '#8fe3c7', '#9cc4ff', '#ff9fd0'];
const PINKS = ['#f79bb9', '#ffb9cf', '#ffd6e2'];
/** 장대 사이에 걸린 등 줄: 광장, 큰길, 바닷가 */
const LINES: readonly (readonly [number, number, number, number])[] = [
  [548, 618, 700, 612],
  [700, 612, 858, 618],
  [548, 812, 598, 742],
  [40, 545, 200, 545],
  [200, 545, 462, 545],
  [514, 545, 700, 545],
  [700, 545, 896, 545],
  [516, 440, 516, 392],
  [220, 884, 340, 878],
  [340, 878, 462, 884],
  [514, 884, 660, 890],
  [660, 890, 796, 884],
];
/** 명절마다 놓이는 것의 자리 */
const SPOTS: Record<Kind, readonly (readonly [number, number])[]> = {
  blossom: [
    [728, 706],
    [536, 604],
    [30, 612],
    [366, 604],
    [560, 896],
    [930, 610],
    [350, 250],
    [664, 252],
  ],
  river: [
    [600, 960],
    [686, 1000],
    [380, 950],
    [300, 1040],
    [60, 960],
    [740, 950],
    [560, 1070],
    [120, 1060],
  ],
  moon: [
    [728, 704],
    [540, 612],
    [30, 612],
    [366, 606],
    [250, 884],
    [560, 896],
    [700, 896],
    [930, 610],
  ],
  fire: [
    [728, 706],
    [250, 890],
    [600, 896],
    [36, 612],
  ],
};

/** 땅에 놓인 것과 사람들 사이에 섞어 그릴 것 */
export function feteItems(g: Ctx, kind: Kind, now: number): Item[] {
  const line = LINES.map(([x1, y1, x2, y2], i) => ({
    y: Math.max(y1, y2) + (Math.abs(x2 - x1) < 20 ? -1 : 0),
    draw: () => lampLine(g, x1, y1, x2, y2, now, i, kind),
  }));
  const art = { blossom: cherry, river: boat, moon: moonLamp, fire: brazier }[kind];
  return [
    ...line,
    ...SPOTS[kind].map(([x, y], i) => ({
      // 물에 뜬 배는 늘 사람 아래에
      y: kind === 'river' ? -1e4 + y : y + 4,
      draw: () => art(g, x, y, now, i),
    })),
  ];
}

function lampLine(
  g: Ctx,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  now: number,
  seed: number,
  kind: Kind,
) {
  const up = 58;
  g.fillStyle = '#7a5434';
  g.fillRect(x1 - 2, y1 - up, 4, up);
  g.fillRect(x2 - 2, y2 - up, 4, up);
  const mid = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 - up + 26 };
  g.strokeStyle = 'rgba(90,60,35,0.8)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x1, y1 - up);
  g.quadraticCurveTo(mid.x, mid.y, x2, y2 - up);
  g.stroke();
  const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 30));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = (1 - t) ** 2 * x1 + 2 * t * (1 - t) * mid.x + t * t * x2;
    const y = (1 - t) ** 2 * (y1 - up) + 2 * t * (1 - t) * mid.y + t * t * (y2 - up);
    const sway = Math.sin(now / 700 + i + seed) * 1.4;
    const color =
      kind === 'blossom' ? PINKS[(i + seed) % PINKS.length]! : PAPER[(i + seed) % PAPER.length]!;
    if (kind === 'moon' || kind === 'fire') {
      g.fillStyle = 'rgba(255,215,120,0.3)';
      g.beginPath();
      g.arc(x + sway, y + 9, 13, 0, 7);
      g.fill();
    }
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x + sway, y + 9, 6, 7.5, 0, 0, 7);
    g.fill();
    g.fillStyle = '#7a4a2a';
    g.fillRect(x + sway - 3, y + 1, 6, 2);
  }
}

function cherry(g: Ctx, x: number, y: number, now: number, i: number) {
  const s = i === 0 ? 1.25 : 0.85 + (i % 3) * 0.1;
  shadow(g, x, y + 2, 20 * s);
  g.fillStyle = '#7a5138';
  g.fillRect(x - 4 * s, y - 34 * s, 8 * s, 36 * s);
  const sway = Math.sin(now / 1400 + i) * 1.6;
  PINKS.forEach((color, k) => {
    g.fillStyle = color;
    g.beginPath();
    for (const [dx, dy, r] of [
      [-18, -38, 16],
      [18, -38, 16],
      [0, -56, 20],
      [-9, -44, 17],
      [10, -48, 17],
    ] as const) {
      const [px, py] = [x + (dx + sway * k * 0.6) * s, y + (dy - k * 6) * s];
      g.moveTo(px, py);
      g.arc(px, py, (r - k * 5) * s, 0, 7);
    }
    g.fill();
  });
}

function boat(g: Ctx, x: number, y: number, now: number, i: number) {
  const px = x + Math.sin(now / 2600 + i * 2) * 14;
  const py = y + Math.sin(now / 700 + i) * 2;
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(px, py + 7, 22, 4, 0, 0, 7);
  g.stroke();
  g.fillStyle = PAPER[i % PAPER.length]!;
  g.beginPath();
  g.moveTo(px - 20, py - 7);
  g.lineTo(px + 20, py - 7);
  g.lineTo(px + 12, py + 7);
  g.lineTo(px - 12, py + 7);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(px - 10, py - 7);
  g.lineTo(px, py - 25);
  g.lineTo(px + 10, py - 7);
  g.fill();
}

function moonLamp(g: Ctx, x: number, y: number, now: number, i: number) {
  const r = i === 0 ? 24 : 13;
  shadow(g, x, y + 2, r);
  g.fillStyle = '#7a5434';
  g.fillRect(x - 2, y - r * 1.6, 4, r * 1.6);
  const cy = y - r * 2.2;
  const beat = 1 + Math.sin(now / 900 + i) * 0.05;
  g.fillStyle = 'rgba(255,236,160,0.3)';
  g.beginPath();
  g.arc(x, cy, r * 1.7 * beat, 0, 7);
  g.fill();
  g.fillStyle = '#fff0b8';
  g.beginPath();
  g.arc(x, cy, r, 0, 7);
  g.fill();
  // 달토끼
  g.fillStyle = '#e2c275';
  g.beginPath();
  g.ellipse(x, cy + r * 0.25, r * 0.3, r * 0.36, 0, 0, 7);
  g.arc(x, cy - r * 0.18, r * 0.24, 0, 7);
  g.ellipse(x - r * 0.12, cy - r * 0.5, r * 0.08, r * 0.27, 0, 0, 7);
  g.ellipse(x + r * 0.14, cy - r * 0.5, r * 0.08, r * 0.27, 0, 0, 7);
  g.fill();
}

function brazier(g: Ctx, x: number, y: number, now: number, i: number) {
  const s = i === 0 ? 1.3 : 0.9;
  shadow(g, x, y + 3, 22 * s);
  g.fillStyle = 'rgba(255,165,70,0.22)';
  g.beginPath();
  g.arc(x, y - 16 * s, (52 + Math.sin(now / 160 + i) * 3) * s, 0, 7);
  g.fill();
  g.lineCap = 'round';
  g.lineWidth = 7 * s;
  for (const [a, b, c] of [
    [-17, 14, '#6b4226'],
    [17, -14, '#7d4f2d'],
  ] as const) {
    g.strokeStyle = c;
    g.beginPath();
    g.moveTo(x + a * s, y + 3);
    g.lineTo(x + b * s, y - 7 * s);
    g.stroke();
  }
  for (const [w, h, c] of [
    [16, 44, '#f2622e'],
    [11, 32, '#ff9a3c'],
    [6, 20, '#ffe08a'],
  ] as const) {
    const f = Math.sin(now / 110 + w + i) * 3;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x - w * s, y - 3);
    g.quadraticCurveTo(x - w * s, y - h * 0.5 * s, x + f, y - (h + f) * s);
    g.quadraticCurveTo(x + w * s, y - h * 0.5 * s, x + w * s, y - 3);
    g.fill();
  }
}

/** 하늘에서 날리는 것: 봄에는 꽃잎, 겨울에는 불티 */
export function drawFeteAir(g: Ctx, kind: Kind, rect: Rect, now: number): void {
  if (kind === 'river' || kind === 'moon') return;
  for (let i = 0; i < 34; i++) {
    const k = (now / (6200 + (i % 5) * 900) + i / 34) % 1;
    const x = rect.x + ((i * 97 + Math.sin(k * 7 + i) * 26) % rect.w);
    g.save();
    if (kind === 'blossom') {
      g.translate(x, rect.y + k * rect.h);
      g.rotate(k * 14 + i);
      g.fillStyle = PINKS[i % PINKS.length]!;
      g.beginPath();
      g.ellipse(0, 0, 4.5, 2.6, 0, 0, 7);
    } else {
      g.translate(x, rect.y + (1 - k) * rect.h);
      g.fillStyle = `rgba(255,190,90,${0.8 * (1 - k)})`;
      g.beginPath();
      g.arc(0, 0, 1.8, 0, 7);
    }
    g.fill();
    g.restore();
  }
}
