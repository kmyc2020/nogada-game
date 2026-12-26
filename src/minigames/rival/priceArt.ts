/** 넉살과 값 싸움의 그림(M9-82): 장터·좌판·징검돌·손님·넉살의 부채와 얼굴·돈통. 규칙은 모른다 */
import type { Look } from '../../data/schema';
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import { noise } from '../../world/art';
import { disc } from '../duel/draw';
import { box, FONT, person, write } from '../fair/frame';
import type { Move, Side } from './price';

const TAU = Math.PI * 2;
const INK = '#3b2a1e';
export const NEOKSAL: Look = { shirt: '#8a3f7a', hat: 'gat' };
export const GUESTS: readonly Look[] = [
  { shirt: '#d9688a', hat: 'none' },
  { shirt: '#5d7a3f', hat: 'straw' },
  { shirt: '#c98a2b', hat: 'scarf' },
];
/** 징검돌이 놓인 줄. 규칙의 +는 내 쪽이고 내 좌판은 왼쪽이다 */
export const PATH_Y = 312;
export const stoneAt = (x: number) => 180 - x * 42;
export const SELLER = { me: { x: 60, y: 424 }, him: { x: 296, y: 424 } } as const;
export const JAR = { me: { x: 44, y: 70 }, him: { x: 316, y: 70 } } as const;

export function drawMarket(g: Ctx, w: number, h: number) {
  g.fillStyle = '#cfe3e6';
  g.fillRect(0, 0, w, 220);
  // 먼 집들과 차일
  for (const [x, wide, y, color] of [
    [-10, 96, 128, '#b98a62'],
    [98, 76, 144, '#a87a56'],
    [186, 84, 134, '#b98a62'],
    [280, 100, 124, '#a87a56'],
  ] as const) {
    g.fillStyle = '#efe0c0';
    g.fillRect(x + 8, y + 22, wide - 16, 90);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x - 6, y + 28);
    g.quadraticCurveTo(x + wide / 2, y - 18, x + wide + 6, y + 28);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#e6d3a8';
  g.fillRect(0, 212, w, h - 212);
  for (let i = 0; i < 60; i++)
    disc(g, noise(i, 3) * w, 222 + noise(i, 8) * (h - 222), 1.4 + noise(i, 5) * 2, '#d8c190');
  // 가운데 길
  g.fillStyle = '#dcc593';
  g.beginPath();
  g.roundRect(26, PATH_Y + 4, w - 52, 42, 20);
  g.fill();
  for (let i = -3; i <= 3; i++) {
    const end = Math.abs(i) === 3;
    g.fillStyle = 'rgba(90,70,40,0.25)';
    g.beginPath();
    g.ellipse(stoneAt(i), PATH_Y + 28, 19, 8, 0, 0, TAU);
    g.fill();
    g.fillStyle = end ? (i > 0 ? '#93bcc7' : '#c99bc0') : '#b9b2a4';
    g.beginPath();
    g.ellipse(stoneAt(i), PATH_Y + 25, 18, 7.5, 0, 0, TAU);
    g.fill();
  }
}

/** 돈통. 동전은 정말로 쌓인다 */
export function drawJar(g: Ctx, side: Side, coins: number, shake: number) {
  const at = JAR[side];
  const x = at.x + shake;
  box(g, x - 32, at.y - 34, 64, 66, 'rgba(255,255,255,0.55)', '#8d6b45', 10);
  g.save();
  g.beginPath();
  g.roundRect(x - 31, at.y - 40, 62, 71, 9);
  g.clip();
  for (let i = 0; i < Math.min(54, coins); i++) {
    const row = Math.floor(i / 6);
    coin(g, x - 25 + (i % 6) * 10 + (row % 2) * 1.5, at.y + 26 - row * 6.6, 5.4);
  }
  g.restore();
}
export function coin(g: Ctx, x: number, y: number, r: number) {
  disc(g, x, y, r, '#a8741a');
  disc(g, x, y - r * 0.18, r * 0.82, '#ffd43b');
  g.fillStyle = '#a8741a';
  g.fillRect(x - r * 0.22, y - r * 0.4, r * 0.44, r * 0.44);
}

function bundle(g: Ctx, x: number, y: number, k: number) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.strokeStyle = '#7a2f3f';
  g.lineWidth = 1.6;
  g.fillStyle = '#e0566f';
  g.beginPath();
  g.roundRect(-9, -7, 18, 14, 5);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(-6, -12);
  g.lineTo(0, -6);
  g.lineTo(6, -12);
  g.stroke();
  g.restore();
}

export interface Panel {
  price: number;
  /** 깎기 전 값 */
  was: number | null;
  /** null이면 '?' */
  cost: number | null;
  gifts: number;
  /** null이면 안 적는다 */
  keep: number | null;
  words: { price: string; cost: string; keep: string };
}
/** 좌판과 그 앞의 나무패 */
export function drawStall(g: Ctx, side: Side, p: Panel) {
  const me = side === 'me';
  const x = me ? 4 : 226;
  const w = 130;
  const color = me ? '#3f7f8f' : '#8a3f7a';
  g.fillStyle = 'rgba(60,40,20,0.2)';
  g.fillRect(x + 4, 536, w, 6);
  g.fillStyle = color;
  g.fillRect(x, 452, w, 86);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let i = 0; i < 5; i++) g.fillRect(x + 6 + i * 26, 452, 11, 86);
  g.fillStyle = '#b98a57';
  g.beginPath();
  g.roundRect(x - 3, 440, w + 6, 14, 4);
  g.fill();
  // 팔 물건과 얹은 덤
  const at = me ? x + 100 : x + 26;
  g.fillStyle = '#6b8f4e';
  g.beginPath();
  g.ellipse(at, 434, 15, 9, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#87ad66';
  g.beginPath();
  g.ellipse(at - 3, 431, 10, 5, 0, 0, TAU);
  g.fill();
  for (let i = 0; i < p.gifts; i++)
    bundle(
      g,
      at - 14 + (i % 3) * 14 + (Math.floor(i / 3) % 2) * 3,
      424 - Math.floor(i / 3) * 12,
      0.72,
    );
  // 나무패
  box(g, x + 7, 460, w - 14, 72, '#fff6e0', '#8d6239', 7);
  const l = x + 15;
  const r = x + w - 15;
  write(g, p.words.price, l, 474, 13, INK, 'left', false);
  write(g, String(p.price), r, 474, 18, INK, 'right');
  if (p.was !== null) {
    write(g, String(p.was), r - 34, 474, 13, '#9a8a74', 'right', false);
    g.strokeStyle = '#d43d3d';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(r - 58, 477);
    g.lineTo(r - 32, 471);
    g.stroke();
  }
  write(g, p.words.cost, l, 495, 13, INK, 'left', false);
  write(
    g,
    p.cost === null ? '?' : String(p.cost),
    r,
    495,
    16,
    p.cost === null ? '#8a3f7a' : INK,
    'right',
  );
  if (p.keep !== null) {
    write(g, p.words.keep, l, 517, 13, INK, 'left', false);
    write(g, String(p.keep), r, 517, 21, p.keep < 0 ? '#d43d3d' : '#2f8f4a', 'right');
  }
}

export type Mood = 'calm' | 'grin' | 'panic' | 'sour' | 'glad';
export interface NeoksalView {
  mood: Mood;
  /** 부채가 한 번 오가는 시간 */
  beat: number;
  /** 진짜 밑질 때 올라가는 한쪽 눈썹 */
  brow: boolean;
  folded: boolean;
  /** 얼굴을 가린 만큼 0~1 */
  hide: number;
  /** 두 손을 뻗은 만큼 0~1 */
  grab: number;
  hop: number;
}
export function drawNeoksal(g: Ctx, o: NeoksalView, now: number) {
  const { x, y } = SELLER.him;
  const k = 2.25;
  const fast = o.beat < 600;
  const shiver = o.mood === 'panic' ? Math.sin(now / 22) * 1.6 : 0;
  g.save();
  g.translate(x + shiver, y - o.hop);
  g.scale(k, k);
  if (fast) {
    // 갓끈이 바람에 날린다
    g.strokeStyle = '#2b2b2b';
    g.lineWidth = 1.2;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * 7, -10);
      g.quadraticCurveTo(
        s * 7 + 6,
        -6 + Math.sin(now / 45 + s) * 3,
        s * 7 + 12,
        -9 + Math.sin(now / 38) * 4,
      );
      g.stroke();
    }
  }
  drawFigure(g, NEOKSAL, { look: -0.7, blink: o.mood === 'grin' || o.mood === 'glad' });
  face(g, o);
  g.restore();
  hands(g, o, x + shiver, y - o.hop, now);
}
function face(g: Ctx, o: NeoksalView) {
  const e = -1.6;
  g.strokeStyle = '#2b1d14';
  g.lineCap = 'round';
  g.lineWidth = 1.7;
  const sad = o.mood === 'panic' ? -1.4 : o.mood === 'sour' ? 1.2 : 0;
  g.beginPath();
  g.moveTo(e - 5.4, -14.6 - sad * 0.5);
  g.lineTo(e - 1.6, -14.6 + sad);
  g.moveTo(e + 1.6, -14.6 + sad);
  if (!o.brow) g.lineTo(e + 5.4, -14.6 - sad * 0.5);
  g.stroke();
  if (o.brow) {
    // 진짜로 밑질 때만 한쪽 눈썹이 갓 위로 치솟는다
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4.4;
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.moveTo(e + 2, -18);
      g.quadraticCurveTo(e + 4.6, -23.5, e + 8, -19.5);
      g.stroke();
      g.strokeStyle = '#2b1d14';
      g.lineWidth = 2.2;
    }
  }
  // 가는 콧수염 둘
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(e - 0.6, -9.6);
  g.quadraticCurveTo(e - 3, -10.4, e - 5, -8);
  g.moveTo(e + 0.6, -9.6);
  g.quadraticCurveTo(e + 3, -10.4, e + 5, -8);
  g.stroke();
  g.fillStyle = '#7c2f22';
  g.beginPath();
  if (o.mood === 'panic') {
    g.ellipse(e, -6.4, 2.6, 3, 0, 0, TAU);
    g.fill();
  } else if (o.mood === 'grin' || o.mood === 'glad') {
    g.arc(e, -8, 3.2, 0.05, Math.PI - 0.05);
    g.fill();
  } else if (o.mood === 'sour') {
    g.lineWidth = 1.3;
    g.arc(e, -5, 2, Math.PI + 0.4, TAU - 0.4);
    g.stroke();
  } else {
    g.lineWidth = 1.3;
    g.arc(e, -8.6, 2, 0.4, Math.PI - 0.4);
    g.stroke();
  }
}
function hands(g: Ctx, o: NeoksalView, x: number, y: number, now: number) {
  const sleeve = NEOKSAL.shirt;
  const arm = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    for (const [w, c] of [
      [13, 'rgba(50,20,40,0.45)'],
      [10, sleeve],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.quadraticCurveTo((from.x + to.x) / 2 - 4, Math.max(from.y, to.y) + 8, to.x, to.y);
      g.stroke();
    }
    disc(g, to.x, to.y, 6.4, 'rgba(50,20,40,0.45)');
    disc(g, to.x, to.y, 5.2, '#f7d9b9');
  };
  if (o.grab > 0) {
    // 날아가는 동전을 붙잡으려고 두 손을 하늘로
    const w = Math.sin(now / 60) * 8;
    arm({ x: x - 16, y: y + 2 }, { x: x - 22 + w, y: y + 6 - 84 * o.grab });
    arm({ x: x + 16, y: y + 2 }, { x: x + 22 - w, y: y + 6 - 88 * o.grab });
    return;
  }
  const sway = Math.sin((now / o.beat) * TAU);
  const hx = x - 34 + o.hide * 26;
  const hy = y + 16 - o.hide * 34;
  arm({ x: x - 15, y: y + 4 }, { x: hx, y: hy });
  g.save();
  g.translate(hx, hy);
  g.rotate(-0.75 + o.hide * 0.7 + (o.folded ? 0 : sway * 0.34));
  if (o.folded) {
    g.fillStyle = '#f2e2b8';
    g.strokeStyle = '#7a4d2a';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(-5, -44, 10, 46, 3);
    g.fill();
    g.stroke();
  } else {
    const r = 42;
    g.fillStyle = '#fff3d0';
    g.strokeStyle = '#7a4d2a';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, r, -Math.PI / 2 - 0.85, -Math.PI / 2 + 0.85);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = 'rgba(122,77,42,0.5)';
    g.lineWidth = 1.2;
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      const a = -Math.PI / 2 + i * 0.28;
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.stroke();
    disc(g, 0, -r * 0.68, 7, '#d9688a');
  }
  g.restore();
  if (o.beat < 600 && !o.folded && o.hide < 0.1) {
    // 바람 줄
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const q = (now / 260 + i / 3) % 1;
      const wy = y - 30 + i * 13;
      g.moveTo(x - 60 + q * 10, wy - 4);
      g.lineTo(x - 48 + q * 12, wy - 6);
    }
    g.stroke();
  }
}
export function drawSelf(g: Ctx, hop: number, glad: boolean, arms: number) {
  const { x, y } = SELLER.me;
  g.save();
  g.translate(x, y - hop);
  g.scale(2.25, 2.25);
  drawFigure(g, HERO, { look: 0.7, blink: glad });
  g.restore();
  if (arms <= 0) return;
  g.strokeStyle = HERO.shirt;
  g.lineWidth = 10;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + s * 16, y + 2 - hop);
    g.lineTo(x + s * 26, y - 38 * arms - hop);
    g.stroke();
    disc(g, x + s * 26, y - 40 * arms - hop, 5.4, '#f7d9b9');
  }
}

export interface GuestView {
  look: Look;
  x: number;
  y: number;
  hop: number;
  step: number;
  face: number;
  likes: Move;
  /** 남은 참을성. null이면 안 그린다 */
  beans: number | null;
  /** 산 물건을 들었다 */
  bag: boolean;
  /** 발을 구르거나 하품 */
  mood: 'plain' | 'yawn' | 'stomp';
}
export function drawGuest(g: Ctx, o: GuestView, now: number) {
  const stomp = o.mood === 'stomp' ? Math.abs(Math.sin(now / 90)) * 4 : 0;
  person(g, o.look, o.x, o.y, 1.9, {
    look: o.face,
    hop: o.hop,
    step: o.mood === 'stomp' ? Math.sin(now / 90) : o.step,
  });
  if (o.mood === 'yawn') {
    disc(g, o.x + o.face * 3, o.y - 17 - o.hop, 4.5, '#7c2f22');
  }
  if (o.bag) bundle(g, o.x + 17, o.y + 4 - o.hop, 1.3);
  if (o.beans === null) return;
  for (let i = 0; i < o.beans; i++)
    disc(
      g,
      o.x + (i - (o.beans - 1) / 2) * 9,
      o.y + 46 + stomp * 0.3,
      3.6,
      o.beans <= 3 ? '#d9480f' : '#5d7a3f',
    );
  // 좋아하는 것
  const by = o.y - 78 - o.hop + Math.sin(now / 420) * 2;
  box(g, o.x - 22, by - 19, 44, 38, '#ffffff', '#b59a72', 14);
  disc(g, o.x + 6, by + 25, 3.4, '#ffffff');
  if (o.likes === 'gift') bundle(g, o.x, by + 3, 1.45);
  else {
    coin(g, o.x - 6, by + 2, 9);
    g.strokeStyle = '#2f8f4a';
    g.lineWidth = 3.4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(o.x + 12, by - 8);
    g.lineTo(o.x + 12, by + 9);
    g.moveTo(o.x + 7, by + 4);
    g.lineTo(o.x + 12, by + 10);
    g.lineTo(o.x + 17, by + 4);
    g.stroke();
  }
}

/** 두 좌판 사이의 말풍선. 손님도 얼굴도 가리지 않는다 */
export function drawTalk(g: Ctx, text: string, side: Side, big = false) {
  const size = big ? 20 : 14;
  const wide = 122;
  g.font = `bold ${size}px ${FONT}`;
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > wide && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  const lh = size + 5;
  const h = lines.length * lh + 14;
  const w = Math.min(wide, Math.max(...lines.map((s) => g.measureText(s).width))) + 20;
  const x = side === 'him' ? 232 - w : 98;
  const y = 404 - h / 2;
  box(g, x, y, w, h, '#ffffff', '#b59a72', 12);
  g.fillStyle = '#ffffff';
  g.beginPath();
  if (side === 'him') {
    g.moveTo(x + w - 2, 398);
    g.lineTo(x + w + 11, 404);
    g.lineTo(x + w - 2, 411);
  } else {
    g.moveTo(x + 2, 398);
    g.lineTo(x - 9, 404);
    g.lineTo(x + 2, 411);
  }
  g.fill();
  lines.forEach((s, i) => write(g, s, x + w / 2, y + 7 + lh * (i + 0.5), size, INK));
}
