/**
 * 마을이 고른 것과 원님이 정한 것의 그림과 자리(M9-40h). 있을 때만 뒤에서 받는다(scene.ts). 규칙과 저장은 모른다.
 * 모두 길을 막지 않는 작은 것이고, 고른 날은 비계만 서 있다가 이튿날 선다.
 */
import type { CourtView } from '../core/court';
import { drawFigure, shadow, type Ctx } from '../gfx/figure';
import { emoji } from './art';
import { drawScaffold } from './works';

interface Item {
  y: number;
  draw(): void;
}
type Draw = (g: Ctx, x: number, y: number, now: number) => void;

const rect = (g: Ctx, color: string, x: number, y: number, w: number, h: number, r = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const dot = (g: Ctx, color: string, x: number, y: number, rx: number, ry = rx) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, 7);
  g.fill();
};
const line = (g: Ctx, color: string, width: number, ...pts: [number, number][]) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
const poly = (g: Ctx, color: string, ...pts: [number, number][]) => {
  g.fillStyle = color;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.fill();
};
const WOOD = '#8a5a32';
const PAPER = ['#e8574a', '#f0b53c', '#5fae8b', '#5b8fd0', '#d97aa0'];

/** 고를 수 있는 것 열여섯. (x, y)는 발밑 가운데 */
export const BUILT: Record<string, Draw> = {
  rail(g, x, y) {
    // 세워 둔 난간 한 폭(잔교에서는 양옆에 길게 이어 그린다)
    for (const dx of [-30, 0, 30]) rect(g, WOOD, x + dx - 3, y - 26, 6, 26, 2);
    for (const dy of [-22, -11]) rect(g, '#b07a48', x - 33, y + dy, 66, 5, 2);
  },
  school(g, x, y) {
    shadow(g, x, y, 34);
    rect(g, '#efe2c4', x - 28, y - 30, 56, 30, 2);
    rect(g, WOOD, x - 7, y - 21, 14, 21, 1);
    for (const dx of [-21, 12]) rect(g, '#fff8e0', x + dx, y - 22, 9, 10, 1);
    poly(g, '#c96a3c', [x - 38, y - 27], [x - 24, y - 50], [x + 24, y - 50], [x + 38, y - 27]);
    for (let i = -2; i <= 2; i++) line(g, '#e08a58', 2, [x + i * 9, y - 48], [x + i * 13, y - 29]);
    emoji(g, '📖', x, y - 37, 13);
  },
  mill(g, x, y, now) {
    shadow(g, x + 14, y, 24);
    rect(g, '#d9c08e', x + 4, y - 32, 32, 32, 2);
    poly(g, '#7a8a5a', [x - 2, y - 30], [x + 20, y - 50], [x + 42, y - 30]);
    g.save();
    g.translate(x - 8, y - 18);
    g.rotate(now / 1300);
    g.strokeStyle = WOOD;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, 0, 18, 0, 7);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      g.rotate(Math.PI / 4);
      rect(g, '#a8743a', -1.5, 0, 3, 19);
      rect(g, WOOD, -5, 17, 10, 5, 1);
    }
    g.restore();
    dot(g, 'rgba(230,248,255,0.8)', x - 8, y + 3, 20 + Math.sin(now / 200) * 2, 4);
  },
  scarecrow(g, x, y, now) {
    [
      [-19, 1, '#b5533c'],
      [6, 0.86, '#5b8fd0'],
      [25, 0.62, '#e0b23c'],
    ].forEach(([dx, s, shirt], i) => {
      g.save();
      g.translate(x + (dx as number), y);
      g.scale(s as number, s as number);
      g.rotate(Math.sin(now / 900 + i) * 0.05);
      shadow(g, 0, 0, 9);
      line(g, WOOD, 4, [0, 0], [0, -30]);
      line(g, WOOD, 4, [-15, -25], [15, -25]);
      rect(g, shirt as string, -10, -30, 20, 18, 3);
      dot(g, '#ecd9a8', 0, -38, 8);
      rect(g, '#333', -4, -40, 2, 3);
      rect(g, '#333', 2, -40, 2, 3);
      line(g, '#a04a3a', 1.6, [-3, -34], [3, -34]);
      poly(g, '#d9a94a', [-14, -42], [0, -54], [14, -42]);
      g.restore();
    });
  },
  oven(g, x, y, now) {
    shadow(g, x, y, 24);
    dot(g, '#9a6a4a', x, y - 14, 24, 18);
    rect(g, '#9a6a4a', x - 24, y - 14, 48, 14, 2);
    rect(g, '#7a4f38', x + 6, y - 46, 10, 20, 2);
    dot(g, '#3a2018', x - 3, y - 8, 11, 9);
    dot(g, '#ff9a3c', x - 3, y - 5, 7 + Math.sin(now / 120), 5);
    for (let i = 0; i < 3; i++) {
      const k = (now / 2400 + i / 3) % 1;
      dot(g, `rgba(240,240,240,${0.55 * (1 - k)})`, x + 11 + k * 8, y - 48 - k * 24, 4 + k * 5);
    }
    emoji(g, '🍠', x + 24, y - 4, 15);
  },
  snowman(g, x, y) {
    [
      [-13, 1, '#d9564a'],
      [14, 0.8, '#5b8fd0'],
    ].forEach(([dx, s, scarf]) => {
      g.save();
      g.translate(x + (dx as number), y);
      g.scale(s as number, s as number);
      shadow(g, 0, 0, 14);
      dot(g, '#c9ced4', 0, -11, 14, 12);
      dot(g, '#dfe3e8', 0, -30, 10);
      rect(g, scarf as string, -9, -23, 18, 5, 2);
      rect(g, '#333', -4, -33, 2, 3);
      rect(g, '#333', 2, -33, 2, 3);
      poly(g, '#e88a3c', [0, -30], [8, -28], [0, -27]);
      dot(g, '#a8743a', 0, -39, 12, 3);
      dot(g, '#a8743a', 0, -42, 6, 5);
      g.restore();
    });
  },
  sundial(g, x, y) {
    dot(g, '#7a9a5a', x, y - 8, 32, 17);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      dot(g, PAPER[i % 5]!, x + Math.cos(a) * 27, y - 8 + Math.sin(a) * 13, 4);
    }
    dot(g, '#e6dfcf', x, y - 8, 20, 9.5);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      dot(g, '#8a8070', x + Math.cos(a) * 16, y - 8 + Math.sin(a) * 7, 1.3);
    }
    poly(g, 'rgba(60,50,40,0.35)', [x, y - 8], [x + 14, y - 5], [x + 2, y - 5]);
    poly(g, '#5a6470', [x - 5, y - 6], [x + 3, y - 30], [x + 4, y - 6]);
  },
  cherry(g, x, y, now) {
    shadow(g, x, y, 24);
    line(g, '#6f4a38', 9, [x, y], [x - 3, y - 26]);
    line(g, '#6f4a38', 5, [x - 3, y - 24], [x + 15, y - 40]);
    for (const [dx, dy, r, c] of [
      [-16, -40, 17, '#f29ab8'],
      [14, -44, 18, '#f7b3ca'],
      [-1, -56, 18, '#fbcddc'],
      [2, -39, 14, '#f7b3ca'],
    ] as const)
      dot(g, c, x + dx, y + dy, r);
    for (let i = 0; i < 4; i++) {
      const k = (now / 5200 + i / 4) % 1;
      dot(g, '#ffd9e5', x - 18 + i * 12 + Math.sin(k * 8 + i) * 7, y - 38 + k * 40, 2.4, 1.6);
    }
  },
  swing(g, x, y, now) {
    for (const s of [-1, 1]) {
      line(g, WOOD, 5, [x + s * 26, y], [x + s * 21, y - 62]);
      dot(g, 'rgba(40,30,15,0.2)', x + s * 26, y + 1, 7, 3);
    }
    line(g, WOOD, 6, [x - 25, y - 62], [x + 25, y - 62]);
    const a = Math.sin(now / 900) * 0.32;
    const [sx, sy] = [x + Math.sin(a) * 46, y - 62 + Math.cos(a) * 46];
    line(g, '#d9c9a0', 1.8, [x - 8, y - 61], [sx - 8, sy]);
    line(g, '#d9c9a0', 1.8, [x + 8, y - 61], [sx + 8, sy]);
    rect(g, '#b5533c', sx - 12, sy, 24, 5, 2);
  },
  brook(g, x, y, now) {
    dot(g, '#a8a294', x, y - 9, 34, 16);
    dot(g, '#6fbfd9', x, y - 9, 28, 11.5);
    for (let i = 0; i < 3; i++) {
      const k = (now / 2200 + i / 3) % 1;
      line(
        g,
        `rgba(255,255,255,${0.7 * (1 - k)})`,
        1.8,
        [x - 18 + k * 26, y - 13 + i * 4],
        [x - 8 + k * 26, y - 13 + i * 4],
      );
    }
    for (const dx of [-26, 24]) dot(g, '#c9c2b2', x + dx, y - 3, 7, 5);
    emoji(g, '👡', x + 24, y - 8, 11);
  },
  sotdae(g, x, y, now) {
    [
      [-19, 58],
      [0, 74],
      [19, 50],
    ].forEach(([dx, h], i) => {
      const [px, top] = [x + dx!, y - h!];
      line(g, WOOD, 4, [px, y], [px, top]);
      g.save();
      g.translate(px, top);
      g.rotate(Math.sin(now / 1500 + i * 2) * 0.12);
      dot(g, '#b98a58', 0, -4, 11, 5);
      line(g, '#b98a58', 4, [7, -5], [10, -13]);
      dot(g, '#b98a58', 12, -14, 4, 3);
      poly(g, '#e0a53c', [15, -15], [20, -13], [15, -12]);
      g.restore();
    });
    dot(g, '#a8a294', x, y, 26, 5);
  },
  drum(g, x, y, now) {
    shadow(g, x, y, 28);
    line(g, WOOD, 5, [x - 24, y], [x - 24, y - 50]);
    line(g, WOOD, 5, [x + 24, y], [x + 24, y - 50]);
    poly(g, '#3f4a5a', [x - 36, y - 48], [x, y - 66], [x + 36, y - 48]);
    dot(g, '#a83c32', x, y - 25, 20);
    dot(g, '#f2e4c4', x, y - 25, 15.5 + Math.sin(now / 300) * 0.5);
    dot(g, '#c9483c', x - 2, y - 27, 5);
    dot(g, '#3f6fa8', x + 3, y - 22, 5);
  },
  feeder(g, x, y, now) {
    shadow(g, x, y, 12);
    line(g, WOOD, 5, [x, y], [x, y - 28]);
    for (const dy of [-32, -48]) {
      rect(g, '#d9b276', x - 13, y + dy - 6, 26, 12, 1);
      rect(g, WOOD, x - 18, y + dy + 5, 36, 4, 1);
    }
    poly(g, '#a8483c', [x - 20, y - 53], [x, y - 68], [x + 20, y - 53]);
    for (const [i, dx] of [-15, 13].entries()) {
      const hop = Math.max(0, Math.sin(now / 260 + i * 2.4)) * 3;
      emoji(g, '🐦', x + dx, y - 32 - i * 16 - hop, 12);
    }
  },
  chime(g, x, y, now) {
    line(g, WOOD, 4, [x - 30, y], [x - 30, y - 46]);
    line(g, WOOD, 4, [x + 30, y], [x + 30, y - 46]);
    line(g, '#6a4a30', 2, [x - 30, y - 46], [x, y - 40], [x + 30, y - 46]);
    for (let i = 0; i < 5; i++) {
      const px = x - 22 + i * 11;
      const py = y - 43 + (2 - Math.abs(i - 2)) * 1.5;
      const a = Math.sin(now / 420 + i * 0.9) * 0.25;
      g.save();
      g.translate(px, py);
      g.rotate(a);
      line(g, '#6a4a30', 1, [0, 0], [0, 22]);
      dot(g, PAPER[i]!, 0, 8, 5, 4.5);
      rect(g, '#fff8e0', -2.5, 17, 5, 9, 1);
      g.restore();
    }
  },
  pinwheel(g, x, y, now) {
    [
      [-27, 26],
      [-13, 36],
      [2, 28],
      [16, 40],
      [29, 27],
    ].forEach(([dx, h], i) => {
      line(g, '#c9a878', 2.5, [x + dx!, y], [x + dx!, y - h!]);
      g.save();
      g.translate(x + dx!, y - h!);
      g.rotate(now / (260 + i * 60));
      for (let k = 0; k < 4; k++) {
        g.rotate(Math.PI / 2);
        poly(g, PAPER[(i + k) % 5]!, [0, 0], [10, -2], [8, 7]);
      }
      dot(g, '#fff8e0', 0, 0, 2);
      g.restore();
    });
  },
  cairn(g, x, y) {
    shadow(g, x, y, 22);
    [
      [22, 7, '#8f8a80'],
      [18, 6.5, '#a39d90'],
      [14, 6, '#8f8a80'],
      [10, 5.5, '#b0aa9c'],
      [6, 5, '#99938a'],
    ].forEach(([w, h, c], i) =>
      dot(g, c as string, x + (i % 2 ? 1.5 : -1), y - 5 - i * 10, w as number, h as number),
    );
  },
};

/** 고른 것이 설 자리(발밑). 있는 가게와 길을 피한 빈터 */
export const SPOTS: Record<string, readonly [number, number]> = {
  rail: [488, 905],
  school: [414, 742],
  mill: [632, 936],
  scarecrow: [348, 446],
  oven: [206, 736],
  snowman: [206, 736],
  sundial: [562, 806],
  cherry: [562, 812],
  swing: [895, 903],
  brook: [895, 903],
  sotdae: [660, 206],
  drum: [660, 208],
  feeder: [540, 208],
  chime: [540, 208],
  pinwheel: [68, 900],
  cairn: [68, 900],
};
const PIER = { left: 463, right: 513, top: 892, bottom: 1000 };

/** 놀이터 자리와 뛰노는 아이들 */
const PLAY: Record<string, readonly [number, number]> = {
  plaza: [628, 736],
  beach: [742, 904],
  hill: [916, 208],
};
const KIDS = ['#e07a5a', '#5b8fd0'];

function playground(g: Ctx, x: number, y: number, now: number) {
  const a = Math.sin(now / 420) * 0.24;
  poly(g, '#a8743a', [x - 8, y], [x, y - 13], [x + 8, y]);
  g.save();
  g.translate(x, y - 13);
  g.rotate(a);
  rect(g, '#d9564a', -32, -3, 64, 5, 2);
  g.restore();
  KIDS.forEach((shirt, i) => {
    const s = i ? 1 : -1;
    g.save();
    g.translate(x + s * 27, y - 22 + Math.sin(a) * s * 27);
    g.scale(0.72, 0.72);
    drawFigure(g, { shirt, hat: 'none' }, { look: -s });
    g.restore();
  });
}

const LAMPS: Record<string, readonly (readonly [number, number])[]> = {
  shore: [
    [30, 862],
    [128, 862],
    [350, 862],
    [580, 866],
    [690, 868],
    [780, 868],
    [946, 866],
  ],
  farm: [
    [40, 464],
    [170, 452],
    [222, 452],
    [346, 408],
    [346, 330],
    [346, 280],
  ],
  ridge: [
    [212, 252],
    [286, 252],
    [410, 252],
    [530, 252],
    [610, 252],
    [688, 252],
  ],
};
function lamp(g: Ctx, x: number, y: number, now: number, lit: boolean, i: number) {
  if (lit) {
    const r = 26 + Math.sin(now / 500 + i) * 2;
    const glow = g.createRadialGradient(x, y - 19, 2, x, y - 19, r);
    glow.addColorStop(0, 'rgba(255,214,120,0.75)');
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    g.fillStyle = glow;
    g.fillRect(x - r, y - 19 - r, r * 2, r * 2);
  }
  rect(g, '#a39d90', x - 3, y - 13, 6, 13, 1);
  rect(g, '#8f8a80', x - 7, y - 2, 14, 4, 1);
  rect(g, lit ? '#ffe08a' : '#efe6d0', x - 6, y - 24, 12, 11, 2);
  poly(g, '#7a756c', [x - 10, y - 23], [x, y - 31], [x + 10, y - 23]);
}

/** 장날에만 너른 마당 둘레에 걸린다 */
const POLES: readonly (readonly [number, number])[] = [
  [552, 706],
  [724, 640],
  [856, 712],
];
function fairDeco(g: Ctx, kind: string, x: number, y: number, now: number, n: number) {
  line(g, WOOD, 4, [x, y], [x, y - 62]);
  for (let i = 0; i < 3; i++) {
    const c = PAPER[(i + n) % 5]!;
    const w = Math.sin(now / 500 + i + n);
    if (kind === 'kite') {
      const [kx, ky] = [x - 24 + i * 24 + w * 4, y - 84 - (i % 2) * 20 + w * 3];
      line(g, 'rgba(90,70,50,0.6)', 1, [x, y - 60], [kx, ky]);
      poly(g, c, [kx, ky - 13], [kx + 9, ky], [kx, ky + 13], [kx - 9, ky]);
      line(g, c, 2, [kx, ky + 13], [kx + w * 5, ky + 22], [kx - w * 4, ky + 30]);
    } else if (kind === 'flower') {
      const [fx, fy] = [x - 14 + i * 14, y - 60 - (i === 1 ? 12 : 0)];
      for (let k = 0; k < 6; k++)
        dot(g, c, fx + Math.cos(k + w * 0.1) * 6.5, fy + Math.sin(k + w * 0.1) * 6.5, 4.5);
      dot(g, '#ffe08a', fx, fy, 4);
    } else {
      g.strokeStyle = c;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(x, y - 60 + i * 9);
      g.quadraticCurveTo(x + 16, y - 66 + i * 9 + w * 6, x + 36, y - 58 + i * 9 + w * 8);
      g.stroke();
    }
  }
}

/** 사람들 사이에 섞어 그릴 것 */
export function courtItems(
  g: Ctx,
  view: CourtView,
  now: number,
  lit: boolean,
  marketDay: boolean,
): Item[] {
  const out: Item[] = [];
  for (const { id, ready } of view.built) {
    const [x, y] = SPOTS[id]!;
    if (!ready) {
      out.push({ y, draw: () => drawScaffold(g, { x: x - 26, y: y - 46, w: 52, h: 46 }, now) });
    } else if (id === 'rail') {
      const side = (px: number) => () => {
        for (let py = PIER.top; py <= PIER.bottom; py += 27)
          rect(g, '#6f4526', px - 4, py - 20, 8, 22, 2);
        for (const dy of [-16, -7])
          rect(g, '#e0b070', px - 2.5, PIER.top + dy, 4, PIER.bottom - PIER.top, 1);
      };
      out.push({ y: PIER.top, draw: side(PIER.left) }, { y: PIER.top, draw: side(PIER.right) });
    } else out.push({ y, draw: () => BUILT[id]!(g, x, y, now) });
  }
  const { 'rule.play': play, 'rule.lamp': road, 'rule.fair': deco } = view.rules;
  const at = play && PLAY[play];
  if (at) out.push({ y: at[1], draw: () => playground(g, at[0], at[1], now) });
  for (const [i, [x, y]] of ((road && LAMPS[road]) || []).entries())
    out.push({ y, draw: () => lamp(g, x, y, now, lit, i) });
  if (deco && marketDay)
    for (const [i, [x, y]] of POLES.entries())
      out.push({ y, draw: () => fairDeco(g, deco, x, y, now, i) });
  return out;
}
