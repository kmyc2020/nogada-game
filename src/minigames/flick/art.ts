/** 얼음 알까기의 그림: 밤의 못, 얼음판, 표정 있는 알, 판 너머의 상대 얼굴 */
import type { Ctx } from '../../gfx/figure';
import { disc } from '../duel/draw';
import type { FoeId } from './foe';
import { isShaky, SIZE, type Board, type Hole, type Kind, type Path, type Side } from './rules';

const TAU = Math.PI * 2;
const INK = '#2a2130';
const speck = (i: number, k = 1): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU);
  g.fill();
};
const lump = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void => {
  oval(g, x, y, rx + 1.8, ry + 1.8, INK);
  oval(g, x, y, rx, ry, fill);
};
const line = (g: Ctx, color: string, w: number, ...p: number[]): void => {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
  g.stroke();
};

/** 밤의 물과 오로라. 화면 전체 */
export function drawPond(g: Ctx, w: number, h: number, now: number): void {
  const deep = g.createLinearGradient(0, 0, 0, h);
  deep.addColorStop(0, '#12305a');
  deep.addColorStop(1, '#0a1a33');
  g.fillStyle = deep;
  g.fillRect(0, 0, w, h);
  g.save();
  g.globalCompositeOperation = 'lighter';
  ['#2fbf9a', '#3f7fd6', '#7a5cd0'].forEach((tone, i) => {
    const y = h * (0.12 + i * 0.36) + Math.sin(now / 2300 + i * 2) * 18;
    const band = g.createLinearGradient(0, y - 70, 0, y + 70);
    band.addColorStop(0, `${tone}00`);
    band.addColorStop(0.5, `${tone}48`);
    band.addColorStop(1, `${tone}00`);
    g.fillStyle = band;
    g.fillRect(0, y - 70, w, 140);
  });
  g.restore();
  g.strokeStyle = 'rgba(190,230,255,0.25)';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const x = (speck(i) * w + now * 0.005 * (1 + speck(i, 5))) % w;
    const y = speck(i, 2) * h;
    const len = 8 + speck(i, 3) * 14;
    g.globalAlpha = 0.3 + 0.5 * Math.sin(now / 900 + i * 1.3) ** 2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + len / 2, y - 3, x + len, y);
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** 얼음판. 원점은 판의 왼쪽 위 */
export function drawIce(g: Ctx): void {
  g.fillStyle = 'rgba(98,190,226,0.2)';
  g.fillRect(-7, 6, SIZE + 14, SIZE + 22);
  g.fillStyle = '#3f86b4';
  g.fillRect(-1, 8, SIZE + 2, SIZE + 8);
  g.fillStyle = '#6fb4d9';
  g.fillRect(-1, 4, SIZE + 2, SIZE + 5);
  g.fillStyle = '#ffffff';
  g.fillRect(-1.5, -1.5, SIZE + 3, SIZE + 3);
  const top = g.createLinearGradient(0, 0, SIZE, SIZE);
  top.addColorStop(0, '#dff3fc');
  top.addColorStop(0.5, '#c4e6f6');
  top.addColorStop(1, '#d8effa');
  g.fillStyle = top;
  g.fillRect(3, 3, SIZE - 6, SIZE - 6);
  g.save();
  g.beginPath();
  g.rect(3, 3, SIZE - 6, SIZE - 6);
  g.clip();
  // 비친 빛과 긁힌 자국
  g.fillStyle = 'rgba(255,255,255,0.38)';
  for (const [x, w] of [
    [40, 34],
    [92, 12],
    [226, 22],
  ] as const) {
    g.beginPath();
    g.moveTo(x + 90, 0);
    g.lineTo(x + 90 + w, 0);
    g.lineTo(x - 90 + w, SIZE);
    g.lineTo(x - 90, SIZE);
    g.fill();
  }
  for (let i = 0; i < 16; i++) {
    const [x, y, a] = [speck(i) * SIZE, speck(i, 2) * SIZE, speck(i, 3) * Math.PI];
    const len = 10 + speck(i, 4) * 20;
    line(g, 'rgba(255,255,255,0.75)', 1.3, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
  }
  g.restore();
}

export function drawHole(g: Ctx, h: Hole, now: number, age: number): void {
  const k = Math.min(1, age / 260);
  disc(g, h.x, h.y, (h.r + 3) * k, '#ffffff');
  disc(g, h.x, h.y + 1, h.r * k, '#3f86b4');
  g.save();
  g.beginPath();
  g.arc(h.x, h.y, Math.max(0, h.r * k), 0, TAU);
  g.clip();
  disc(g, h.x, h.y + 5, h.r, '#12305a');
  g.strokeStyle = 'rgba(190,230,255,0.45)';
  g.lineWidth = 1.5;
  const w = (now / 26) % h.r;
  g.beginPath();
  g.ellipse(h.x, h.y + 5, w, w * 0.5, 0, 0, TAU);
  g.stroke();
  g.restore();
}

export const TONE: Readonly<Record<Side, { band: string; deep: string }>> = {
  0: { band: '#2f86e0', deep: '#164f91' },
  1: { band: '#e0483e', deep: '#8f1f1a' },
};
const BODY: Readonly<Record<Kind, string>> = {
  clear: '#f4fbff',
  flat: '#cdd6e4',
  bouncy: '#ffc2dd',
  ember: '#ffb066',
};

export interface StonePose {
  x: number;
  y: number;
  r: number;
  kind: Kind;
  side: Side;
  /** 얼마나 빠른가(0~1) */
  fast?: number;
  shaky?: boolean;
  /** 뒤로 당겨지는 중 */
  held?: boolean;
  now: number;
  id: number;
}
/** 얼음 알: 띠의 빛깔이 편이고, 속의 무늬가 성질이다 */
export function drawStone(g: Ctx, s: StonePose): void {
  const { r, now } = s;
  g.save();
  g.translate(s.x, s.y);
  oval(g, 1, r * 0.42, r * 1.02, r * 0.86, 'rgba(20,50,90,0.3)');
  if (s.shaky) {
    g.rotate(Math.sin(now / 80 + s.id) * 0.2);
    g.translate(Math.sin(now / 80 + s.id) * 1.4, 0);
  }
  const squash = s.kind === 'flat' ? 0.82 : 1;
  const hop = s.kind === 'bouncy' && !s.fast ? Math.abs(Math.sin(now / 260 + s.id)) * 1.6 : 0;
  g.translate(0, -hop - (s.kind === 'flat' ? 0 : 1.5));
  g.scale(1, squash);
  disc(g, 0, 3, r, TONE[s.side].deep);
  disc(g, 0, 0, r, TONE[s.side].band);
  disc(g, 0, -0.5, r * 0.76, BODY[s.kind]);
  if (s.kind === 'ember') {
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.76);
    glow.addColorStop(0, '#fff3b0');
    glow.addColorStop(0.55, '#ff9a3c');
    glow.addColorStop(1, '#e8501f');
    g.globalAlpha = 0.8 + Math.sin(now / 170 + s.id) * 0.2;
    disc(g, 0, -0.5, r * 0.76, '#ff9a3c');
    g.fillStyle = glow;
    g.fill();
    g.globalAlpha = 1;
  }
  if (s.kind === 'flat') line(g, '#8c9bb2', 1.6, -r * 0.5, r * 0.44, r * 0.5, r * 0.44);
  if (s.kind === 'bouncy')
    for (const k of [-1, 1]) oval(g, k * r * 0.46, r * 0.16, r * 0.16, r * 0.1, '#ff7eb0');
  // 얼굴
  const e = r * 0.28;
  const wide = s.shaky || s.held;
  for (const k of [-1, 1]) {
    if ((s.fast ?? 0) > 0.25) line(g, INK, 1.7, k * e - 2.4, -2.6 - k, k * e + 2.4, -2.6 + k);
    else if (wide) {
      disc(g, k * e, -2.4, r * 0.18, '#ffffff');
      disc(g, k * e, -2, r * 0.1, INK);
    } else oval(g, k * e, -2.4, r * 0.09, r * 0.13, INK);
  }
  if (wide || (s.fast ?? 0) > 0.25) oval(g, 0, r * 0.26, r * 0.12, r * 0.15, INK);
  else line(g, INK, 1.4, -r * 0.13, r * 0.2, 0, r * 0.28, r * 0.13, r * 0.2);
  // 반짝임
  oval(g, -r * 0.36, -r * 0.5, r * 0.2, r * 0.1, 'rgba(255,255,255,0.95)');
  g.restore();
}

/** 하얀 길: 가는 데까지 점선, 맞는 자리의 테, 맞은 알이 밀려가는 화살 */
export function drawPath(g: Ctx, b: Board, id: number, path: Path, now: number): void {
  const s = b.stones.find((o) => o.id === id)!;
  g.save();
  g.lineCap = 'round';
  for (const [color, w] of [
    ['rgba(20,60,110,0.55)', 6],
    ['#ffffff', 3.4],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.setLineDash([1, 9]);
    g.lineDashOffset = -now / 34;
    g.beginPath();
    g.moveTo(s.x, s.y);
    g.lineTo(path.end.x, path.end.y);
    g.stroke();
  }
  g.setLineDash([]);
  if (path.wet) {
    g.strokeStyle = '#ff6b6b';
    g.lineWidth = 4;
    for (const k of [-1, 1]) {
      g.beginPath();
      g.moveTo(path.end.x - 8, path.end.y - 8 * k);
      g.lineTo(path.end.x + 8, path.end.y + 8 * k);
      g.stroke();
    }
  } else {
    g.strokeStyle = 'rgba(20,60,110,0.5)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(path.end.x, path.end.y, s.r, 0, TAU);
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.stroke();
  }
  if (path.hit) {
    const { x, y, dir } = path.hit;
    const o = b.stones.find((k) => k.id === path.hit!.id)!;
    const color = o.side ? '#ffd43b' : '#ff6b6b';
    const at = (far: number, turn = 0): [number, number] => [
      x + Math.cos(dir + turn) * far,
      y + Math.sin(dir + turn) * far,
    ];
    const tip = at(o.r + 46);
    for (const [c, w] of [
      ['rgba(30,40,70,0.7)', 8],
      [color, 4.6],
    ] as const) {
      line(g, c, w, ...at(o.r + 6), ...tip);
      line(
        g,
        c,
        w,
        tip[0] - Math.cos(dir - 0.55) * 13,
        tip[1] - Math.sin(dir - 0.55) * 13,
        ...tip,
        tip[0] - Math.cos(dir + 0.55) * 13,
        tip[1] - Math.sin(dir + 0.55) * 13,
      );
    }
  }
  g.restore();
}

/** 당긴 고무줄과 세기 */
export function drawBand(
  g: Ctx,
  s: { x: number; y: number; r: number },
  dir: number,
  power: number,
): void {
  const far = s.r + 8 + power * 62;
  const [x, y] = [s.x - Math.cos(dir) * far, s.y - Math.sin(dir) * far];
  const tone = power > 0.85 ? '#ff6b6b' : power > 0.5 ? '#ffc53d' : '#8ce99a';
  line(g, 'rgba(20,30,60,0.6)', 9, s.x, s.y, x, y);
  line(g, tone, 5, s.x, s.y, x, y);
  disc(g, x, y, 9, 'rgba(20,30,60,0.6)');
  disc(g, x, y, 6.5, tone);
}

export type Mood = 'calm' | 'glad' | 'sad';
/** 상대의 얼굴. 눈이 `to`를 본다(원점은 얼굴 가운데, 크기 1은 반지름 34) */
export function drawFace(
  g: Ctx,
  foe: FoeId,
  to: { x: number; y: number } | null,
  mood: Mood,
  now: number,
): void {
  const breath = Math.sin(now / 620) * 1.2;
  const jump = mood === 'glad' ? -Math.abs(Math.sin(now / 110)) * 7 : 0;
  g.save();
  g.translate(0, breath + jump);
  const eyes = (y: number, gap: number, r: number) => {
    const far = to ? Math.max(1, Math.hypot(to.x, to.y - y)) : 1;
    const [lx, ly] = to ? [(to.x / far) * r * 0.42, ((to.y - y) / far) * r * 0.42] : [0, 0];
    for (const k of [-1, 1]) {
      if (mood === 'glad') {
        g.strokeStyle = INK;
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.beginPath();
        g.arc(k * gap, y + 3, r * 0.8, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
        continue;
      }
      disc(g, k * gap, y, r + 1.4, INK);
      disc(g, k * gap, y, r, '#ffffff');
      disc(g, k * gap + lx, y + ly, r * 0.52, INK);
      disc(g, k * gap + lx - r * 0.16, y + ly - r * 0.18, r * 0.16, '#ffffff');
    }
  };
  const mouth = (y: number, w: number) => {
    if (mood === 'glad') {
      lump(g, 0, y, w, w * 0.62, '#b3282d');
      oval(g, 0, y + w * 0.28, w * 0.6, w * 0.26, '#ff8a8a');
    } else if (mood === 'sad') lump(g, 0, y + 1, w * 0.4, w * 0.5, '#7a1f24');
    else line(g, INK, 2.6, -w * 0.5, y - 1, 0, y + 2, w * 0.5, y - 1);
  };
  if (foe === 'granpa') {
    lump(g, 0, 58, 46, 30, '#7f8ea3');
    lump(g, 0, 0, 32, 31, '#f3d3b0');
    // 수염
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(-27, 8);
    g.quadraticCurveTo(0, 82, 27, 8);
    g.fill();
    g.fillStyle = '#f2efe8';
    g.beginPath();
    g.moveTo(-24, 10);
    g.quadraticCurveTo(0, 74, 24, 10);
    g.quadraticCurveTo(0, 22, -24, 10);
    g.fill();
    eyes(-4, 12, 7);
    for (const k of [-1, 1]) line(g, '#f2efe8', 5, k * 6, -15, k * 19, -13);
    oval(g, 0, 6, 5, 4, '#e0a987');
    g.save();
    g.translate(0, 13);
    mouth(3, 11);
    g.restore();
    lump(g, 0, -23, 48, 7, '#26231f');
    g.fillStyle = INK;
    g.fillRect(-20, -54, 40, 30);
    g.fillStyle = '#3a3630';
    g.fillRect(-18, -52, 36, 28);
  } else if (foe === 'kid') {
    lump(g, 0, 50, 34, 24, '#f08c1a');
    for (const k of [-1, 1]) lump(g, k * 31, 2, 6, 7, '#ffd9b3');
    lump(g, 0, 0, 31, 29, '#ffd9b3');
    // 까치집 머리
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(-32, -4);
    for (const [x, y] of [
      [-36, -20],
      [-24, -22],
      [-24, -38],
      [-10, -30],
      [2, -46],
      [10, -31],
      [26, -36],
      [24, -21],
      [37, -18],
      [31, -4],
      [18, -14],
      [0, -16],
      [-18, -13],
    ] as const)
      g.lineTo(x, y);
    g.fill();
    eyes(1, 12, 8);
    for (const k of [-1, 1]) oval(g, k * 21, 11, 5, 3.4, '#ff9f9f');
    mouth(15, 12);
    // 뺨의 콧물
    oval(g, 5, 10, 2, 3, '#bfe6fb');
  } else {
    lump(g, 0, 62, 60, 36, '#9a6238');
    for (const k of [-1, 1]) lump(g, k * 32, -22, 12, 12, '#9a6238');
    lump(g, 0, 0, 42, 36, '#9a6238');
    lump(g, 0, 15, 20, 15, '#f1d3a8');
    eyes(-5, 16, 8);
    if (mood === 'calm') for (const k of [-1, 1]) line(g, INK, 4, k * 8, -15, k * 24, -19);
    lump(g, 0, 8, 7, 5, INK);
    mouth(21, 11);
    // 털모자
    lump(g, 0, -34, 34, 15, '#c0392b');
    lump(g, 0, -25, 37, 7, '#f7f2e8');
    lump(g, 0, -50, 8, 8, '#f7f2e8');
  }
  g.restore();
}

/** 판 전체의 알 */
export function drawStones(g: Ctx, b: Board, now: number, skip = -1): void {
  for (const s of [...b.stones].sort((p, q) => p.y - q.y)) {
    if (s.out || s.id === skip) continue;
    const v = Math.hypot(s.vx, s.vy);
    drawStone(g, { ...s, fast: v / 540, shaky: isShaky(s) && v === 0, now });
  }
}
