/** 업혀 내려오는 밤의 그림(jobs/lantern.md). 자리는 모두 화면의 것, k는 사람의 배율 */
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { noise } from '../../world/art';
import type { Point } from '../../world/walk';
import { disc, emojiAt } from '../duel/draw';
import { drawFoeBody } from '../duel/foeBody';
import { DALLAE } from './art';
import type { Kind } from './lantern';

const TAU = Math.PI * 2;
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
};

/** 숲 바닥과 길. lit: 불빛 안의 환한 쪽 */
export function drawFloor(g: Ctx, w: number, h: number, path: readonly Point[], lit: boolean) {
  g.fillStyle = lit ? '#5d7a45' : '#141d2b';
  g.fillRect(-20, -20, w + 40, h + 40);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const [wide, color] of lit
    ? ([
        [86, '#8a6a42'],
        [74, '#d3ae74'],
      ] as const)
    : ([[80, '#212b3b']] as const)) {
    g.lineWidth = wide;
    g.strokeStyle = color;
    g.beginPath();
    for (const p of path) g.lineTo(p.x, p.y);
    g.stroke();
  }
}
/** 풀숲 한 포기와 나무. n은 그 나무의 번호 */
export function drawTree(g: Ctx, x: number, y: number, n: number, k: number, lit: boolean) {
  const big = noise(n, 3) > 0.35;
  const [leaf, edge, trunk] = lit
    ? ['#3f7a3c', '#2c5a2e', '#7a5632']
    : ['#0c1420', '#0a101a', '#0a0f18'];
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  if (!big) {
    for (const [dx, r] of [
      [-12, 11],
      [10, 12],
      [0, 15],
    ] as const)
      disc(g, dx, -r * 0.6, r, dx ? edge : leaf);
    g.restore();
    return;
  }
  const r = 24 + noise(n, 7) * 10;
  g.fillStyle = trunk;
  g.fillRect(-5, -26, 10, 28);
  disc(g, -r * 0.5, -36, r * 0.75, edge);
  disc(g, r * 0.5, -38, r * 0.75, edge);
  disc(g, 0, -52, r, leaf);
  if (lit) disc(g, -r * 0.3, -60, r * 0.35, 'rgba(255,255,255,0.14)');
  g.restore();
}
/** 길 위의 돌. see: 어둠 속에서 보이는 정도, known: 달래가 안다 */
export function drawStone(
  g: Ctx,
  x: number,
  y: number,
  k: number,
  o: { lit: boolean; see: number; known: boolean },
) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.globalAlpha = o.lit ? 1 : o.known ? 0.75 : o.see;
  const [a, b] = o.lit ? ['#6b6f78', '#a8adb8'] : ['#2c3546', '#4a566b'];
  oval(g, 0, 3, 27, 10, 'rgba(0,0,0,0.3)');
  oval(g, 0, -5, 25, 15, a);
  oval(g, -5, -10, 15, 7, b);
  if (o.known) {
    g.strokeStyle = '#ffe066';
    g.lineWidth = 3;
    g.setLineDash([7, 5]);
    g.beginPath();
    g.ellipse(0, -4, 32, 20, 0, 0, TAU);
    g.stroke();
  }
  g.restore();
}
/** 등불의 빛: 부채꼴 안에 따뜻한 빛을 얹는다 */
export function glow(g: Ctx, at: Point, r: number, k: number) {
  const c = g.createRadialGradient(at.x, at.y, 4, at.x, at.y, r);
  c.addColorStop(0, `rgba(255,226,150,${0.5 * k})`);
  c.addColorStop(0.55, `rgba(255,205,110,${0.16 * k})`);
  c.addColorStop(1, 'rgba(20,29,43,0.62)');
  g.fillStyle = c;
  g.fillRect(-20, -20, 4000, 4000);
}
/** 어둠 속의 눈 둘. near: 다가온 정도(0~1), open: 뜬 정도 */
export function drawEyes(
  g: Ctx,
  kind: Kind,
  x: number,
  y: number,
  k: number,
  near: number,
  open: number,
) {
  const big = kind === 'boar' ? 2.3 : kind === 'owl' ? 1.5 : 1;
  const color =
    kind === 'boar' ? '#ff6b5a' : near > 0.6 ? '#ff9f43' : kind === 'pup' ? '#ffe9a8' : '#ffe066';
  const r = (4.2 + near * 2) * big * k;
  for (const s of [-1, 1]) {
    const cx = x + s * (8.5 + near * 2) * big * k;
    oval(g, cx, y - 14 * k, r * 2, r * 2 * open, `${color}33`);
    oval(g, cx, y - 14 * k, r, r * open, color);
    oval(g, cx, y - 14 * k, r * 0.34, r * 0.85 * open, '#1a1420');
  }
}
/** 불빛에 드러난 몸. fear: 겁먹은 정도(0~1) */
export function drawBeast(
  g: Ctx,
  kind: Kind,
  x: number,
  y: number,
  k: number,
  o: { face: number; fear: number; run: boolean; now: number },
) {
  const r = (kind === 'boar' ? 38 : 21) * k;
  const shake = o.run ? 0 : Math.sin(o.now / 20) * (0.8 + o.fear * 2.2);
  shadow(g, x, y + r * 0.6, r);
  g.save();
  g.translate(x + shake, y - r * 0.3 - (o.run ? Math.abs(Math.sin(o.now / 60)) * 12 * k : 0));
  const grow = 1 - o.fear * 0.12;
  g.scale(1 + o.fear * 0.06, grow);
  if (kind === 'owl') emojiAt(g, '🦉', 0, 0, 38 * k);
  else
    drawFoeBody(
      g,
      kind === 'boar' ? '🐗' : kind === 'fox' ? '🦊' : '🦝',
      r,
      o.face > 0 ? 0 : Math.PI,
      o.run ? Math.sin(o.now / 40) : 0,
    );
  g.restore();
  if (kind !== 'boar' && !o.run) {
    // 땀방울: 얼마나 더 비추면 되나
    g.strokeStyle = 'rgba(20,14,26,0.6)';
    g.lineWidth = 5 * k;
    g.beginPath();
    g.arc(x, y - r * 1.9, 8 * k, 0, TAU);
    g.stroke();
    g.strokeStyle = '#ffe066';
    g.lineWidth = 4 * k;
    g.beginPath();
    g.arc(x, y - r * 1.9, 8 * k, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, o.fear));
    g.stroke();
  }
}
/** 등불을 든 손이 있는 곳 */
export const lampAt = (at: Point, beam: number, k: number): Point => ({
  x: at.x + Math.cos(beam) * 27 * k,
  y: at.y - 52 * k + Math.sin(beam) * 20 * k,
});
function lamp(g: Ctx, p: Point, k: number, now: number) {
  disc(g, p.x, p.y, (15 + Math.sin(now / 90)) * k, 'rgba(255,220,130,0.35)');
  g.fillStyle = '#4a2f1a';
  g.fillRect(p.x - 6 * k, p.y - 10 * k, 12 * k, 3 * k);
  g.fillRect(p.x - 6 * k, p.y + 7 * k, 12 * k, 3 * k);
  g.fillStyle = '#ffd97a';
  g.beginPath();
  g.roundRect(p.x - 7 * k, p.y - 7 * k, 14 * k, 14 * k, 4 * k);
  g.fill();
}
export interface PairPose {
  step: number;
  /** 휘청인 정도(-1~1), 뛰어넘는 높이(px) */
  tilt: number;
  hop: number;
  beam: number;
  back: boolean;
  now: number;
  /** 아직 업히지 않았다: 달래 혼자 등불을 들었다 */
  alone?: boolean;
}
/** 나를 업은 달래. 원점은 발밑 */
export function drawPair(g: Ctx, at: Point, k: number, o: PairPose) {
  shadow(g, at.x, at.y, 17 * k);
  const look = Math.max(-1, Math.min(1, Math.cos(o.beam) * 1.2));
  const p = lampAt({ x: at.x, y: at.y - o.hop }, o.beam, k);
  const behind = Math.sin(o.beam) < -0.2;
  if (behind) lamp(g, p, k, o.now);
  g.save();
  g.translate(at.x, at.y - o.hop);
  g.rotate(o.tilt * 0.35);
  g.scale(k * 1.3, k * 1.3);
  const blink = o.now % 2900 < 110;
  const me = () => {
    g.save();
    g.translate(0, o.back ? -33 : -44);
    drawFigure(g, HERO, { look, back: o.back || behind, blink });
    g.restore();
  };
  if (!o.alone && !o.back) me();
  // 달래
  oval(g, -9, -33, 5, 6.5, '#3b2f26');
  g.save();
  g.translate(0, -19);
  drawFigure(g, DALLAE, { look: o.back ? 0.6 : look * 0.4, step: o.step, blink });
  g.fillStyle = '#3b2f26';
  g.beginPath();
  g.arc(0, -15.5, 8.2, Math.PI, 0);
  g.fill();
  g.fillStyle = '#fff6e6';
  g.beginPath();
  g.roundRect(-6, -1, 12, 11, 3);
  g.fill();
  g.restore();
  if (o.back) me();
  else if (!o.alone) {
    // 달래 허리에 걸친 내 두 다리와 받친 손
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.strokeStyle = '#4a3b2a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(s * 9, -19);
      g.lineTo(s * 13, -9);
      g.stroke();
      disc(g, s * 10, -16, 3, '#f3c9a2');
    }
  }
  g.restore();
  // 등불 쪽으로 뻗은 팔
  g.strokeStyle = o.alone ? DALLAE.shirt : HERO.shirt;
  g.lineWidth = 5 * k;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(at.x + Math.cos(o.beam) * 7 * k, at.y - o.hop - (o.alone ? 30 : 56) * k);
  g.lineTo(p.x, p.y - 8 * k);
  g.stroke();
  if (!behind) lamp(g, p, k, o.now);
}
/** 누워 있는 나 */
export function drawLying(g: Ctx, at: Point, k: number) {
  shadow(g, at.x, at.y + 4, 22 * k);
  g.save();
  g.translate(at.x, at.y);
  g.rotate(Math.PI / 2);
  g.scale(k * 1.3, k * 1.3);
  drawFigure(g, HERO, { blink: true });
  g.restore();
}
/** 마을 어귀의 등불 둘과 따뜻한 빛 */
export function drawGate(g: Ctx, x: number, y: number, k: number, now: number) {
  const c = g.createRadialGradient(x, y, 10, x, y, 210 * k);
  c.addColorStop(0, 'rgba(255,196,100,0.6)');
  c.addColorStop(1, 'rgba(255,196,100,0)');
  g.fillStyle = c;
  g.fillRect(x - 210 * k, y - 210 * k, 420 * k, 420 * k);
  for (const s of [-1, 1]) {
    const px = x + s * 62 * k;
    g.fillStyle = '#5b3f26';
    g.fillRect(px - 5 * k, y - 66 * k, 10 * k, 72 * k);
    disc(g, px, y - 72 * k, (19 + Math.sin(now / 130 + s) * 1.5) * k, 'rgba(255,210,120,0.4)');
    oval(g, px, y - 72 * k, 11 * k, 13 * k, '#ff9f43');
    oval(g, px, y - 72 * k, 6 * k, 9 * k, '#ffe8a8');
  }
  g.fillStyle = '#6e4c2d';
  g.fillRect(x - 74 * k, y - 62 * k, 148 * k, 9 * k);
}
/** 달래가 숯으로 그린 벽 지도. k: 그려진 정도(0~1) */
export function drawMap(g: Ctx, w: number, h: number, k: number, mark: string) {
  const s = Math.min(1.5, (w - 40) / 300, (h - 120) / 250);
  g.fillStyle = '#3a2718';
  g.fillRect(-20, -20, w + 40, h + 40);
  g.save();
  g.translate(w / 2, (h - 60) / 2);
  g.scale(s, s);
  g.rotate(-0.02);
  g.fillStyle = '#eadcb8';
  g.beginPath();
  g.roundRect(-145, -115, 290, 230, 6);
  g.fill();
  g.strokeStyle = '#3b3330';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 4;
  const show = (from: number, to: number) => Math.max(0, Math.min(1, (k - from) / (to - from)));
  const path = [
    [-105, 84],
    [-60, 62],
    [-72, 28],
    [-20, 12],
    [-6, -28],
    [44, -34],
    [72, -62],
  ] as const;
  // 산
  for (const [x, y, r] of [
    [-70, -46, 32],
    [-18, -70, 38],
    [104, 30, 30],
  ] as const) {
    g.beginPath();
    g.moveTo(x - r, y + r * 0.7);
    g.lineTo(x, y - r * 0.7);
    g.lineTo(x + r, y + r * 0.7);
    g.stroke();
  }
  // 주막
  g.strokeRect(-126, 74, 24, 18);
  g.beginPath();
  g.moveTo(-132, 75);
  g.lineTo(-114, 58);
  g.lineTo(-96, 75);
  g.stroke();
  g.setLineDash([9, 8]);
  g.beginPath();
  const n = show(0.1, 0.6) * (path.length - 1);
  for (const [i, [x, y]] of path.entries()) {
    if (i <= n) g.lineTo(x, y);
    else {
      const [px, py] = path[i - 1]!;
      const q = n - (i - 1);
      if (q > 0) g.lineTo(px + (x - px) * q, py + (y - py) * q);
      break;
    }
  }
  g.stroke();
  g.setLineDash([]);
  const x = show(0.65, 0.9);
  if (x > 0) {
    g.strokeStyle = '#c92a2a';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(60, -74);
    g.lineTo(60 + 26 * Math.min(1, x * 2), -74 + 26 * Math.min(1, x * 2));
    if (x > 0.5) {
      g.moveTo(86, -74);
      g.lineTo(86 - 52 * (x - 0.5), -74 + 52 * (x - 0.5));
    }
    g.stroke();
  }
  if (k >= 0.95) {
    emojiAt(g, '🎒', 112, -72, 26);
    g.fillStyle = '#3b3330';
    g.font = '800 17px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(mark, 78, -26);
  }
  g.restore();
}
