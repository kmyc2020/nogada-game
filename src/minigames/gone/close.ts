/** 사라지는 아침의 가까운 그림(M9-65): 봇짐의 네 장, 눈 덮인 산자리, 언 보자기와 그 안의 것 */
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { disc, textAt } from '../duel/draw';
import type { StageView } from '../engine/types';
import { box, drawBundle, oval } from '../together/leakArt';
import type { Page } from './plan';

const INK = '#3b2a1e';
const PAPER = '#fff6e0';
const RED = '#c2435d';
const TAU = Math.PI * 2;
type Words = (key: string) => string;

const line = (g: Ctx, color: string, wide: number, pts: readonly (readonly [number, number])[]) => {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (const [i, [x, y]] of pts.entries())
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  g.stroke();
};

// ── 봇짐 ──────────────────────────────────────────────

/** 종이 한 장. 가운데가 원점이고 300×310이다 */
export function drawPage(
  g: Ctx,
  view: StageView,
  page: Page,
  at: number,
  many: number,
  L: Words,
  next: string,
): void {
  g.fillStyle = 'rgba(20,16,12,0.62)';
  g.fillRect(0, 0, view.width, view.height);
  const k = Math.min(1.35, (view.width - 24) / 320, (view.height - 16) / 350);
  g.save();
  g.translate(view.width / 2, view.height / 2);
  g.scale(k, k);
  box(g, INK, -154, -169, 308, 338, 12);
  box(g, PAPER, -151, -166, 302, 332, 10);
  textAt(g, L(`page.${page}`), 0, -144, 18, INK, false);
  if (page === 'lunch') lunch(g);
  else if (page === 'ledger') ledger(g, L);
  else if (page === 'folk') folk(g, L);
  else diary(g);
  textAt(g, L(`note.${page}`), 0, 118, 15, INK, false);
  for (let i = 0; i < many; i++)
    disc(g, (i - (many - 1) / 2) * 16, 138, 4, i === at ? INK : '#d9c8a4');
  textAt(g, next, 0, 155, 12, '#8d7a62', false);
  g.restore();
}

/** 빈 도시락: 펼친 보자기와 밥알 하나 */
function lunch(g: Ctx) {
  g.save();
  g.translate(0, -12);
  g.rotate(0.08);
  box(g, INK, -84, -76, 168, 152, 8);
  box(g, '#7fa3b8', -81, -73, 162, 146, 6);
  for (const s of [-54, 0, 54]) {
    line(g, 'rgba(255,255,255,0.35)', 4, [
      [s, -73],
      [s, 73],
    ]);
    line(g, 'rgba(255,255,255,0.35)', 4, [
      [-81, s],
      [81, s],
    ]);
  }
  box(g, INK, -52, -36, 104, 72, 8);
  box(g, '#a9743f', -49, -33, 98, 66, 6);
  box(g, '#6b4523', -42, -26, 84, 52, 4);
  g.restore();
}

/** 장부: 왼쪽은 적혀 있고 오른쪽은 하얗다 */
function ledger(g: Ctx, L: Words) {
  box(g, INK, -130, -116, 260, 214, 6);
  box(g, '#f3e6c4', -127, -113, 126, 208, 4);
  box(g, '#ffffff', 1, -113, 126, 208, 4);
  textAt(g, L('ledger.sold'), -64, -98, 13, INK, false);
  for (let i = 0; i < 9; i++) {
    const y = -74 + i * 18;
    line(g, '#5d4c36', 2.2, [
      [-116, y],
      [-116 + 34 + ((i * 17) % 26), y + ((i % 3) - 1)],
    ]);
    line(g, '#5d4c36', 2.2, [
      [-40, y],
      [-14, y + (i % 2)],
    ]);
  }
  // 적혀 있던 자국만 남았다
  for (let i = 0; i < 5; i++)
    line(g, '#f2eee4', 2, [
      [14, -74 + i * 18],
      [70 + ((i * 23) % 40), -74 + i * 18],
    ]);
}

const ROWS = [
  ['moru', { shirt: '#6b5a52', hat: 'none', beard: true }],
  ['salpi', { shirt: '#5d7a3f', hat: 'straw' }],
  ['ssuk', { shirt: '#e6e0cf', hat: 'gat', beard: true }],
  ['noeul', { shirt: '#d9803a', hat: 'straw', beard: true }],
] as const;
/** 이웃: 달래가 맨 위였다. 이제 첫 줄부터 다른 사람이다 */
function folk(g: Ctx, L: Words) {
  for (const [i, [id, look]] of ROWS.entries()) {
    const y = -98 + i * 50;
    box(g, '#f3e6c4', -130, y - 20, 260, 44, 8);
    g.save();
    g.beginPath();
    g.rect(-126, y - 20, 50, 44);
    g.clip();
    g.translate(-100, y + 11);
    g.scale(1.25, 1.25);
    drawFigure(g, look, { look: 1 });
    g.restore();
    textAt(g, L(`folk.${id}`), -46, y + 2, 15, INK, false);
    textAt(g, '♥'.repeat(4 - (i % 3)), 74, y + 2, 15, RED, false);
  }
}

/** 그림일기: 주막과 셋. 한 사람의 얼굴만 물에 번졌다 */
function diary(g: Ctx) {
  box(g, '#e9d9b0', -132, -118, 264, 214, 4);
  box(g, '#fffdf4', -126, -112, 252, 202, 2);
  const crayon = (color: string, wide: number, pts: readonly (readonly [number, number])[]) => {
    line(g, color, wide, pts);
    g.globalAlpha = 0.45;
    line(
      g,
      color,
      wide * 0.6,
      pts.map(([x, y]) => [x + 1.5, y + 1.5] as const),
    );
    g.globalAlpha = 1;
  };
  // 주막
  for (let i = 0; i < 7; i++)
    crayon('#d9a24a', 6, [
      [-96 + i * 3, -52 - i * 6],
      [96 - i * 3, -50 - i * 6],
    ]);
  crayon('#7a5632', 4, [
    [-84, -46],
    [-84, 30],
    [84, 30],
    [84, -46],
  ]);
  crayon('#e8752a', 5, [
    [-16, 30],
    [-16, -16],
    [16, -16],
    [16, 30],
  ]);
  crayon('#8ab65a', 5, [
    [-118, 74],
    [-60, 70],
    [0, 75],
    [60, 70],
    [118, 74],
  ]);
  // 나
  const kid = (x: number, coat: string, hat: string) => {
    for (let i = 0; i < 5; i++)
      crayon(coat, 6, [
        [x - 9 - i * 1.5, 18 + i * 8],
        [x + 9 + i * 1.5, 18 + i * 8],
      ]);
    for (const s of [-1, 1])
      crayon(INK, 3, [
        [x + s * 6, 56],
        [x + s * 7, 68],
      ]);
    disc(g, x, 0, 14, '#f7d9b9');
    crayon(hat, 5, [
      [x - 15, -9],
      [x, -17],
      [x + 15, -9],
    ]);
  };
  kid(-44, '#2f6f8f', '#d9a24a');
  disc(g, -49, 0, 1.8, INK);
  disc(g, -39, 0, 1.8, INK);
  crayon(INK, 2, [
    [-49, 6],
    [-44, 9],
    [-39, 6],
  ]);
  kid(44, '#d9688a', '#3b2f26');
  crayon('#fff6e6', 8, [
    [40, 30],
    [48, 44],
  ]);
  // 물에 번진 얼굴
  for (const [dx, dy, rx, ry, c] of [
    [0, 2, 27, 23, 'rgba(160,190,214,0.55)'],
    [-5, 5, 19, 20, 'rgba(226,200,186,0.95)'],
    [7, -3, 17, 14, 'rgba(148,128,120,0.6)'],
    [3, 14, 9, 17, 'rgba(160,140,150,0.5)'],
  ] as const)
    oval(g, c, 44 + dx, dy, rx, ry);
  g.strokeStyle = 'rgba(110,140,170,0.55)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.ellipse(44, 2, 28, 24, 0.2, 0, TAU);
  g.stroke();
  // 강아지의 붉은 끈은 그대로
  drawPup(g, 'friend', 0, 72, 0, { face: 1, sit: true, k: 0.3, bare: true });
}

// ── 눈 내리는 산자리 ─────────────────────────────────

/** 산자리의 판: 가운데가 보자기, 아래에서 걸어 올라온다 */
export const HILL = { top: -30, bottom: 190, half: 118 } as const;
export const hillFrame = (view: StageView) => {
  const z = Math.min(view.width / 330, view.height / 400, 1.7);
  return { z, x: view.width / 2, y: view.height / 2 - 40 * z };
};

export interface HillLook {
  now: number;
  calm: boolean;
  me: { x: number; y: number; face: number; moving: boolean; back: boolean };
  pup: { x: number; y: number; face: number; moving: boolean; sit: boolean };
  steps: readonly { x: number; y: number }[];
}
export function drawHill(g: Ctx, view: StageView, s: HillLook): void {
  const f = hillFrame(view);
  g.fillStyle = '#4f7f3c';
  g.fillRect(0, 0, view.width, view.height);
  g.save();
  g.translate(f.x, f.y);
  g.scale(f.z, f.z);
  const w = f.x / f.z + 30;
  const top = -f.y / f.z - 20;
  const low = (view.height - f.y) / f.z + 30;
  // 눈은 여기에만 쌓였다. 둘레는 봄이다
  oval(g, '#dbe7f2', 0, 74, 142, 132);
  oval(g, '#f4f9ff', 0, 70, 134, 124);
  const pines: { x: number; y: number }[] = [];
  for (let i = 0; i < 60; i++) {
    const x = -w + ((i * 83.7) % (w * 2));
    const y = top + ((i * 57.3) % (low - top));
    const d = Math.hypot(x / 152, (y - 74) / 146);
    if (d > 1.02 && !(y > 74 && Math.abs(x) < 42)) pines.push({ x, y });
  }
  pines.sort((a, b) => a.y - b.y);
  for (const p of s.steps) oval(g, '#c9d9ea', p.x, p.y, 3.4, 2);
  const tree = (p: { x: number; y: number }) => {
    shadow(g, p.x, p.y, 13);
    for (let i = 0; i < 3; i++) {
      const r = 21 - i * 5;
      g.fillStyle = ['#2f5d34', '#376b3c', '#417a45'][i]!;
      g.beginPath();
      g.moveTo(p.x - r, p.y - 4 - i * 15);
      g.lineTo(p.x + r, p.y - 4 - i * 15);
      g.lineTo(p.x, p.y - 32 - i * 15);
      g.fill();
    }
  };
  for (const p of pines) if (p.y < 74) tree(p);
  // 눈에 반쯤 묻힌 보자기
  drawBundle(g, 0, 6, 0.95);
  oval(g, '#ffffff', 0, 5, 25, 8);
  oval(g, 'rgba(255,255,255,0.9)', -5, -14, 11, 4);
  const acts = [
    {
      y: s.pup.y,
      draw: () =>
        drawPup(g, 'friend', s.pup.x, s.pup.y, s.calm ? 0 : s.now, {
          face: s.pup.face,
          moving: s.pup.moving,
          sit: s.pup.sit,
          k: 0.38,
        }),
    },
    {
      y: s.me.y,
      draw() {
        shadow(g, s.me.x, s.me.y, 12);
        g.save();
        g.translate(s.me.x, s.me.y - 15);
        g.scale(1.15, 1.15);
        drawFigure(g, HERO, {
          look: s.me.face,
          step: s.me.moving ? Math.sin(s.now / 75) : 0,
          back: s.me.back,
        });
        g.restore();
      },
    },
  ].sort((a, b) => a.y - b.y);
  for (const a of acts) a.draw();
  for (const p of pines) if (p.y >= 74) tree(p);
  flakes(g, { x: -150, y: -150, w: 300, h: 350 }, s.calm ? 0 : s.now, 60, 1);
  g.restore();
}

export function flakes(
  g: Ctx,
  r: { x: number; y: number; w: number; h: number },
  now: number,
  many: number,
  size: number,
): void {
  for (let i = 0; i < many; i++) {
    const k = (now / (3400 + (i % 5) * 420) + i * 0.381) % 1;
    const x = r.x + ((i * 97.3) % r.w) + Math.sin(now / 800 + i) * 8;
    disc(g, x, r.y + k * r.h, (1.7 + (i % 3) * 0.7) * size, 'rgba(255,255,255,0.9)');
  }
}

// ── 언 보자기 ─────────────────────────────────────────

/** 손을 대는 차례: 눈 둘 → 얼음 둘 → 매듭 하나 */
export const TOUCH = 5;
export interface WrapLook {
  now: number;
  calm: boolean;
  /** 손댄 수 */
  touch: number;
  /** 마지막으로 손댄 지 몇 ms */
  since: number;
  /** 보자기가 펼쳐진 정도와 앞치마를 들어 올린 정도 0~1 */
  open: number;
  lift: number;
  /** 무너지는 정도 0~1 */
  fall: number;
}
export function drawWrap(g: Ctx, view: StageView, s: WrapLook): void {
  const z = Math.min(view.width / 340, view.height / 400, 1.8);
  g.fillStyle = '#dbe7f2';
  g.fillRect(0, 0, view.width, view.height);
  g.save();
  g.translate(view.width / 2, view.height / 2 + 30 * z);
  g.scale(z, z);
  oval(g, '#f4f9ff', 0, 60, 250, 110);
  const jolt = s.calm ? 0 : Math.max(0, 1 - s.since / 160) * 5;
  const open = s.open;
  if (open < 1) {
    g.save();
    g.globalAlpha = 1 - open;
    g.translate(Math.sin(s.now / 18) * jolt, 0);
    drawBundle(g, 0, 76, 5.2 * (1 + open * 0.15));
    g.restore();
  }
  if (open > 0) {
    g.save();
    g.globalAlpha = open;
    // 네 귀가 펼쳐진 보자기
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(0, -34);
    g.lineTo(134 * open, 50);
    g.lineTo(0, 124);
    g.lineTo(-134 * open, 50);
    g.fill();
    g.fillStyle = RED;
    g.beginPath();
    g.moveTo(0, -29);
    g.lineTo(127 * open, 50);
    g.lineTo(0, 119);
    g.lineTo(-127 * open, 50);
    g.fill();
    g.restore();
    apron(g, s);
  }
  // 얼음과 눈
  const ice = Math.max(0, 1 - Math.max(0, s.touch - 2) / 2);
  if (ice > 0) {
    g.globalAlpha = 0.25 + ice * 0.4;
    oval(g, '#a5d8ff', 0, 16, 100, 72);
    g.globalAlpha = 0.9;
    for (const d of [-58, -14, 34])
      line(g, 'rgba(255,255,255,0.9)', 5, [
        [d, -26],
        [d - 18, 22],
      ]);
    if (s.touch >= 3)
      line(g, '#ffffff', 3.5, [
        [-60, 10],
        [-22, 26],
        [-4, 4],
        [26, 30],
        [66, 12],
      ]);
    g.globalAlpha = 1;
  }
  for (let i = s.touch; i < 2; i++) {
    const r = i ? 1 : 0.86;
    oval(g, i ? '#ffffff' : '#eef5fc', i ? 34 : -34, -22, 62 * r, 30 * r);
    oval(g, '#ffffff', i ? 60 : -62, 30, 42 * r, 40 * r);
  }
  oval(g, '#ffffff', 0, 102, 150 * (1 - open * 0.2), 24);
  // 손댈 때 튀는 조각
  if (s.since < 420 && s.touch > 0 && !s.calm) {
    const k = s.since / 420;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      disc(
        g,
        Math.cos(a) * (60 + k * 90),
        Math.sin(a) * (40 + k * 60) + k * k * 60,
        5 * (1 - k),
        s.touch > 2 ? '#c5e3fb' : '#ffffff',
      );
    }
  }
  g.restore();
  flakes(
    g,
    { x: 0, y: 0, w: view.width, h: view.height },
    s.calm ? 0 : s.now * (1 + s.fall * 3),
    46,
    1.5 + s.fall,
  );
  if (s.fall <= 0) return;
  // 위에서 덮쳐 오는 하얀 것
  const y = -60 + s.fall * s.fall * (view.height + 160);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, view.width, Math.max(0, y));
  // 그늘진 덩이를 먼저, 흰 덩이를 위에
  for (const i of [0, 3, 6, 1, 2, 4, 5, 7, 8]) {
    const r = 46 + ((i * 29) % 34);
    const bob = s.calm ? 0 : Math.sin(s.now / 70 + i * 2) * 8;
    disc(g, (i / 8) * view.width, y + bob, r, i % 3 ? '#ffffff' : '#e3edf7');
  }
}

/** 앞치마: 개켜 있다가 들어 올리면 펼쳐진다. 가슴에 이름이 수놓여 있다 */
function apron(g: Ctx, s: WrapLook) {
  const k = s.lift;
  g.save();
  g.globalAlpha = s.open;
  g.translate(0, 28 - k * 94);
  const half = 44 + k * 26;
  const long = 36 + k * 122;
  // 끈
  if (k > 0.3) {
    line(g, INK, 6, [
      [-half + 20, -4],
      [-18, -34 * k],
      [18, -34 * k],
      [half - 20, -4],
    ]);
    line(g, '#f2e6cf', 3, [
      [-half + 20, -4],
      [-18, -34 * k],
      [18, -34 * k],
      [half - 20, -4],
    ]);
  }
  const shape = (o: number) => {
    g.beginPath();
    g.moveTo(-half * 0.68 - o, -6 - o);
    g.lineTo(half * 0.68 + o, -6 - o);
    g.quadraticCurveTo(half * 0.72 + o, long * 0.3, half + o, long * 0.38);
    g.lineTo(half * 1.04 + o, long - 6 + o);
    g.quadraticCurveTo(0, long + 8 + o, -half * 1.04 - o, long - 6 + o);
    g.lineTo(-half - o, long * 0.38);
    g.quadraticCurveTo(-half * 0.72 - o, long * 0.3, -half * 0.68 - o, -6 - o);
    g.fill();
  };
  g.fillStyle = INK;
  shape(3);
  g.fillStyle = '#fffaf0';
  shape(0);
  if (k > 0.6) {
    g.globalAlpha = s.open * Math.min(1, (k - 0.6) / 0.3);
    // 주머니와 국자 수
    box(g, '#efe2c8', -26, long * 0.56, 52, 42, 6);
    line(g, '#b07a45', 3.4, [
      [-10, long * 0.56 + 9],
      [6, long * 0.56 + 25],
    ]);
    disc(g, 10, long * 0.56 + 29, 6, '#b07a45');
    // 삐뚤빼뚤한 글씨: 실로 꿰맨 내 이름. 글자로 읽히지는 않게 흘려 쓴다
    g.strokeStyle = RED;
    g.lineWidth = 3;
    g.setLineDash([5, 3.5]);
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * TAU * 4;
      const x = -30 + i + Math.sin(a) * 7;
      const y = long * 0.26 - Math.cos(a) * (8 - (i % 20) * 0.15) + Math.sin(i / 9) * 2;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
    g.setLineDash([]);
  }
  g.restore();
}
