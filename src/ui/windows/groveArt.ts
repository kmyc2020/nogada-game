/** 뒤뜰 마당의 그림(M9-30e). 누르는 곳은 grove.tsx가 같은 좌표에 올린다 */
import { seasonOf } from '../../core/calendar';
import {
  animalDef,
  blooms,
  flowerDef,
  fruitOn,
  giftOf,
  honeyIn,
  isGrown,
  treeDef,
  type Tree,
} from '../../core/grove';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { shadow, type Ctx } from '../../gfx/figure';

export const W = 360;
export const H = 298;
/** 자리의 가운데와 크기 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const treeBox = (i: number): Box => ({ x: 40 + i * 74, y: 92, w: 70, h: 116 });
export const hiveBox = (i: number): Box => ({ x: 326, y: 68 + i * 66, w: 62, h: 60 });
export const penBox = (i: number): Box => ({
  x: 66 + (i % 3) * 114,
  y: 206 + Math.floor(i / 3) * 62,
  w: 100,
  h: 62,
});

const LEAF: Record<string, [string, string]> = {
  'season.spring': ['#7cb85c', '#9bd077'],
  'season.summer': ['#4f9a45', '#6fb95c'],
  'season.autumn': ['#c9803a', '#e0a34f'],
  'season.winter': ['#8a9a86', '#e9f1f2'],
};
const GROUND: Record<string, [string, string]> = {
  'season.spring': ['#a9d585', '#93c56f'],
  'season.summer': ['#8fc66d', '#79b45a'],
  'season.autumn': ['#d3bf76', '#bfa95f'],
  'season.winter': ['#e6edf0', '#d2dde3'],
};
const FLOWER: Record<string, string> = {
  'flower.rape': '#f6d33c',
  'flower.acacia': '#fffbe8',
  'flower.buckwheat': '#f3e4ea',
  'flower.camellia': '#d9384a',
  'flower.fruit': '#f7b7c6',
};

const dot = (g: Ctx, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};
const oval = (g: Ctx, x: number, y: number, a: number, b: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, a, b, 0, 0, 7);
  g.fill();
};

/** 잎 사이 열매 자리 */
const FRUIT: [number, number][] = [
  [-18, -52],
  [14, -58],
  [-4, -70],
  [22, -42],
  [-24, -38],
  [4, -44],
  [-12, -30],
  [16, -28],
];

function drawTree(
  g: Ctx,
  state: GameState,
  data: GameData,
  tree: Tree,
  x: number,
  y: number,
  now: number,
) {
  const { day } = state.clock;
  const k = isGrown(tree, day)
    ? 1
    : Math.max(0.28, 1 - (tree.grown - day) / (data.grove.growDays + 1));
  const [dark, light] = LEAF[seasonOf(data, day).id] ?? LEAF['season.summer']!;
  shadow(g, x, y, 24 * k);
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.rotate(Math.sin(now / 1500 + x) * 0.012);
  g.fillStyle = '#7a5231';
  g.beginPath();
  g.moveTo(-6, 0);
  g.lineTo(-3, -34);
  g.lineTo(4, -34);
  g.lineTo(7, 0);
  g.fill();
  for (const [dx, dy, r] of [
    [-17, -42, 19],
    [17, -42, 19],
    [0, -60, 22],
    [0, -38, 18],
  ] as const)
    dot(g, dx, dy, r, dark);
  for (const [dx, dy, r] of [
    [-18, -48, 12],
    [13, -49, 12],
    [-3, -68, 14],
  ] as const)
    dot(g, dx, dy, r, light);
  const kinds = [tree, ...(tree.graft ? [tree.graft] : [])];
  if (tree.graft) {
    g.fillStyle = '#e8d9a8';
    g.fillRect(-5, -26, 11, 5);
  }
  kinds.forEach((b, i) => {
    const { n } = fruitOn(state, data, b);
    const color = data.itemById[treeDef(data, b.kind)!.item]!.color ?? FRUIT_COLOR[b.kind]!;
    FRUIT.filter((_, j) => kinds.length === 1 || j % 2 === i)
      .slice(0, n * (kinds.length === 1 ? 2 : 1))
      .forEach(([fx, fy]) => {
        dot(g, fx, fy, 5.5, 'rgba(60,30,10,0.35)');
        dot(g, fx, fy - 0.6, 4.8, color);
        dot(g, fx - 1.5, fy - 2.2, 1.4, 'rgba(255,255,255,0.7)');
      });
  });
  g.restore();
}
const FRUIT_COLOR: Record<string, string> = {
  'tree.plum': '#b9d84a',
  'tree.peach': '#f59a8c',
  'tree.apple': '#d93a2f',
  'tree.persimmon': '#f0791f',
  'tree.tangerine': '#f7a21b',
};

function drawHen(g: Ctx, peck: number, tint: number) {
  g.fillStyle = '#d9912e';
  g.fillRect(-4, 8, 2, 8);
  g.fillRect(3, 8, 2, 8);
  const body = ['#fdf6e8', '#c9793f', '#e9c48c'][tint]!;
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(-10, -2);
  g.lineTo(-20, -12);
  g.lineTo(-13, 6);
  g.fill();
  oval(g, 0, 1, 13, 10, body);
  oval(g, -2, 1, 7, 5, 'rgba(90,50,20,0.18)');
  g.save();
  g.translate(10, -6);
  g.rotate(peck);
  dot(g, 1, -5, 6.5, body);
  for (const cx of [-2, 1.5, 5]) dot(g, cx, -11.5, 2.4, '#d93a2f');
  g.fillStyle = '#f0a62a';
  g.beginPath();
  g.moveTo(7, -7);
  g.lineTo(13, -4);
  g.lineTo(7, -2);
  g.fill();
  dot(g, 3, -6, 1.3, '#3a2a1c');
  dot(g, 7, 0, 2, '#d93a2f');
  g.restore();
}
function drawFour(g: Ctx, cow: boolean, peck: number, tint: number) {
  const s = cow ? 1.18 : 0.95;
  g.scale(s, s);
  const body = cow
    ? ['#fbf3e6', '#c58a52', '#fbf3e6'][tint]!
    : ['#fffaf0', '#b9a58e', '#8d7660'][tint]!;
  const leg = cow && tint !== 1 ? '#5b4636' : '#6b5442';
  g.fillStyle = body;
  for (const lx of [-15, -8, 7, 13]) g.fillRect(lx, 4, 4.5, 12);
  g.fillStyle = leg;
  for (const lx of [-15, -8, 7, 13]) g.fillRect(lx, 13, 4.5, 4);
  oval(g, 0, -2, 20, 11.5, body);
  if (cow && tint !== 1) {
    oval(g, -7, -5, 7, 5, '#5b4636');
    oval(g, 7, 1, 5, 4, '#5b4636');
  }
  g.strokeStyle = leg;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-19, -5);
  g.quadraticCurveTo(-25, -2, -23, cow ? 8 : -9);
  g.stroke();
  g.save();
  g.translate(17, -7);
  g.rotate(peck);
  // 뿔과 귀, 얼굴
  g.strokeStyle = '#cbb48a';
  g.lineWidth = 2.6;
  g.beginPath();
  if (cow) {
    g.moveTo(0, -12);
    g.quadraticCurveTo(-3, -17, 0, -19);
    g.moveTo(8, -12);
    g.quadraticCurveTo(11, -17, 8, -19);
  } else {
    g.moveTo(2, -11);
    g.quadraticCurveTo(-1, -20, -8, -18);
  }
  g.stroke();
  oval(g, -5, -7, 5, 2.6, body);
  oval(g, 4, -5, 8, 8.5, body);
  oval(g, 9, -1, 5.5, 4.5, cow ? '#f2b9a7' : '#ead8c4');
  dot(g, 5, -7, 1.5, '#2f2218');
  dot(g, 11, -2, 0.9, '#7a4a3a');
  if (!cow) {
    g.fillStyle = '#efe6d8';
    g.beginPath();
    g.moveTo(5, 3);
    g.lineTo(10, 3);
    g.lineTo(7, 11);
    g.fill();
  }
  g.restore();
}

function drawHive(g: Ctx, x: number, y: number, color: string, open: boolean, now: number) {
  // 꽃밭
  for (let i = 0; i < 9; i++) {
    const fx = x - 26 + ((i * 23) % 53);
    const fy = y + 14 + ((i * 7) % 11);
    g.fillStyle = '#5f9a4a';
    g.fillRect(fx - 0.5, fy, 1.4, 6);
    dot(g, fx, fy, open ? 3.4 : 1.7, open ? color : '#8aa572');
    if (open) dot(g, fx, fy, 1.1, '#c98a1e');
  }
  shadow(g, x, y + 13, 17);
  g.fillStyle = '#8a5a2f';
  g.fillRect(x - 14, y + 7, 4, 7);
  g.fillRect(x + 10, y + 7, 4, 7);
  g.fillStyle = '#e0b264';
  g.fillRect(x - 16, y - 13, 32, 21);
  g.fillStyle = '#c8964a';
  g.fillRect(x - 16, y - 3, 32, 2);
  g.fillStyle = '#a86a38';
  g.fillRect(x - 19, y - 18, 38, 6);
  g.fillStyle = '#5a3a1e';
  g.fillRect(x - 6, y + 2, 12, 3);
  if (!open) return;
  for (let i = 0; i < 3; i++) {
    const a = now / 520 + i * 2.1;
    const bx = x + Math.cos(a) * 21;
    const by = y - 6 + Math.sin(a * 1.7) * 13;
    oval(g, bx, by - 2.4, 2.4, 1.6, 'rgba(255,255,255,0.85)');
    oval(g, bx, by, 3, 2.1, '#f2b21c');
    g.fillStyle = '#3a2a1c';
    g.fillRect(bx - 0.6, by - 2, 1.3, 4);
  }
}

function plus(g: Ctx, x: number, y: number) {
  g.setLineDash([4, 4]);
  g.strokeStyle = 'rgba(90,60,30,0.55)';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(x, y, 20, 11, 0, 0, 7);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(90,60,30,0.7)';
  g.fillRect(x - 6, y - 1.2, 12, 2.4);
  g.fillRect(x - 1.2, y - 6, 2.4, 12);
}

export function drawGrove(
  g: Ctx,
  data: GameData,
  state: GameState,
  now: number,
  /** 쓰다듬은 뒤 하트가 떠오르는 짐승과 지난 시간(0~1) */
  love: { id: number; k: number } | null,
): void {
  const { grove, clock } = state;
  const season = seasonOf(data, clock.day).id;
  const [ground, tuft] = GROUND[season] ?? GROUND['season.summer']!;
  // 하늘과 먼 산
  const sky = g.createLinearGradient(0, 0, 0, 70);
  sky.addColorStop(0, season === 'season.winter' ? '#cfe0ea' : '#a9dcf0');
  sky.addColorStop(1, '#f3f6e6');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, 80);
  oval(g, 70, 74, 110, 34, '#b8d3bd');
  oval(g, 250, 78, 150, 42, '#a8c8ae');
  g.fillStyle = ground;
  g.fillRect(0, 62, W, H - 62);
  g.fillStyle = tuft;
  for (let i = 0; i < 46; i++) {
    const x = (i * 83) % W;
    const y = 72 + ((i * 57) % (H - 80));
    g.fillRect(x, y, 5, 2);
    g.fillRect(x + 2, y - 2, 1.5, 3);
  }
  // 과수원의 흙과 목장 울타리
  for (let i = 0; i < data.grove.spots; i++) {
    const { x } = treeBox(i);
    oval(g, x, 140, 27, 9, '#b48a5c');
    const tree = grove.trees[i];
    if (tree) drawTree(g, state, data, tree, x, 140, now);
    else plus(g, x, 138);
  }
  for (let i = 0; i < data.grove.hives; i++) {
    const { x, y } = hiveBox(i);
    const hive = grove.hives[i];
    if (hive) {
      const f = flowerDef(data, hive.flower)!;
      const open = blooms(state, data, f, clock.day);
      drawHive(g, x, y, FLOWER[f.id] ?? '#fff', open, now);
      const { n } = honeyIn(state, data, hive);
      for (let j = 0; j < n; j++) oval(g, x - 10 + j * 7, y - 21, 2.8, 3.6, '#f0a51e');
    } else if (i === grove.hives.length) plus(g, x, y + 4);
  }
  g.fillStyle = '#a97a4a';
  for (let x = 6; x < W; x += 29) g.fillRect(x, 158, 5, 17);
  g.fillStyle = '#c4935c';
  g.fillRect(0, 162, W, 3.5);
  g.fillRect(0, 169, W, 3.5);

  for (let i = 0; i < data.grove.pens; i++) {
    const { x, y } = penBox(i);
    const a = grove.animals[i];
    if (!a) {
      if (i === grove.animals.length) plus(g, x, y + 8);
      continue;
    }
    const def = animalDef(data, a.kind)!;
    const t = now / 1000 + a.id * 7.3;
    const dx = Math.sin(t * 0.35) * 14;
    const left = Math.cos(t * 0.35) < 0;
    const eat = Math.max(0, Math.sin(t * 0.8)) * (a.kind === 'animal.hen' ? 0.7 : 0.35);
    shadow(g, x + dx, y + 15, a.kind === 'animal.hen' ? 13 : 22);
    g.save();
    g.translate(x + dx, y);
    if (left) g.scale(-1, 1);
    const tint = a.id % 3;
    if (a.kind === 'animal.hen') drawHen(g, eat, tint);
    else drawFour(g, a.kind === 'animal.cow', eat, tint);
    g.restore();
    const { goods } = giftOf(state, data, a);
    goods.slice(0, 1).forEach(({ qty }) => {
      for (let j = 0; j < Math.min(4, qty); j++)
        if (a.kind === 'animal.hen') oval(g, x - 30 + j * 8, y + 18, 3.2, 4.2, '#f3dcb8');
        else {
          const color = data.itemById[def.item]!.color!;
          g.fillStyle = '#8b98a0';
          g.fillRect(x - 40 + j * 9, y + 11, 6, 3);
          g.fillStyle = color;
          g.fillRect(x - 41 + j * 9, y + 14, 8, 9);
        }
    });
    if (love?.id === a.id) {
      g.globalAlpha = 1 - love.k;
      g.font = '18px sans-serif';
      g.textAlign = 'center';
      g.fillText('💗', x + dx, y - 20 - love.k * 18);
      g.globalAlpha = 1;
    }
  }
}
