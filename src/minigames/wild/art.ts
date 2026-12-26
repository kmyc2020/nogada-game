/** 숲의 주인(M9-96)의 그림: 굵은 대나무, 떨어질 자리, 산삼, 멧돼지, 마을 문, 끝 화면의 세 장 */
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import type { Look } from '../../data/schema';
import { drawPup } from '../../gfx/pupArt';
import { drawPet } from '../../gfx/pet';
import type { Point } from '../../world/walk';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawFoeBody } from '../duel/foeBody';
import { drawBamboo } from '../field/draw';

const TAU = Math.PI * 2;
const TALL = 150;

// ── 여느 대나무 ───────────────────────────────────────

const LEAFY = { w: 68, h: 102, x: 34, y: 94, kinds: 5, sways: 5 };
let leafy: { k: number; list: HTMLCanvasElement[] } | null = null;
/** 화면을 당기고 미는 동안에도 다시 그리지 않게, 한 크기로 구워 두고 늘려 붙인다 */
export function leafyAt(g: Ctx, k: number, x: number, y: number, now: number, bend: number): void {
  if (leafy?.k !== k)
    leafy = {
      k,
      list: Array.from({ length: LEAFY.kinds * LEAFY.sways }, (_, i) => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(LEAFY.w * k);
        canvas.height = Math.ceil(LEAFY.h * k);
        const c = canvas.getContext('2d')!;
        const [at, down] = [Math.floor(i / LEAFY.sways) * 137, 50];
        c.setTransform(k, 0, 0, k, (LEAFY.x - at) * k, (LEAFY.y - down) * k);
        const lean = ((i % LEAFY.sways) / (LEAFY.sways - 1)) * 2 - 1;
        drawBamboo(c, at, down, (Math.asin(lean) - at * 0.7) * 1100, 0);
        return canvas;
      }),
    };
  const kind = Math.abs(Math.round(x * 7 + y * 3)) % LEAFY.kinds;
  const wind = Math.round(((Math.sin(now / 1100 + x * 0.7) + 1) / 2) * (LEAFY.sways - 1));
  const pic = leafy.list[kind * LEAFY.sways + wind]!;
  if (!bend) return g.drawImage(pic, x - LEAFY.x, y - LEAFY.y, LEAFY.w, LEAFY.h);
  g.save();
  g.translate(x, y);
  g.transform(1, 0, -bend / 70, 1, 0, 0);
  g.drawImage(pic, -LEAFY.x, -LEAFY.y, LEAFY.w, LEAFY.h);
  g.restore();
}
/** 밀려 쓰러진 대나무. 땅에 구워 넣는다 */
export function drawFelled(g: Ctx, x: number, y: number, dir: number): void {
  g.save();
  g.lineCap = 'round';
  for (const [off, long, color] of [
    [-0.24, 52, '#5f8a3a'],
    [0.2, 58, '#74a047'],
    [0, 64, '#86b355'],
  ] as const) {
    const [dx, dy] = [Math.cos(dir + off), Math.sin(dir + off) * 0.7];
    g.strokeStyle = color;
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx * long, y + dy * long);
    g.stroke();
    g.fillStyle = '#5c8c38';
    for (let i = 0; i < 4; i++) {
      const a = dir + off + (i - 1.5) * 0.5;
      g.beginPath();
      g.ellipse(x + dx * long + Math.cos(a) * 8, y + dy * long + Math.sin(a) * 6, 9, 3, a, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}
/** 멧돼지 발자국 한 쌍. 땅에 구워 넣는다 */
export function drawPrint(g: Ctx, x: number, y: number, dir: number, wet: boolean): void {
  g.fillStyle = wet ? 'rgba(52,64,80,0.5)' : 'rgba(74,50,28,0.42)';
  for (const s of [-1, 1]) {
    const [px, py] = [x - Math.sin(dir) * 9 * s, y + Math.cos(dir) * 7 * s];
    for (const t of [-1, 1]) {
      g.beginPath();
      g.ellipse(px - Math.sin(dir) * 2.4 * t, py + Math.cos(dir) * 2.4 * t, 5, 2.4, dir, 0, TAU);
      g.fill();
    }
  }
}

// ── 굵은 대나무 ───────────────────────────────────────

/** 우듬지의 잎 아홉 */
function crown(g: Ctx, tip: Point, low: number, now: number): void {
  for (let i = 0; i < 9; i++) {
    const a = i * 0.75 + Math.sin(now / 260 + i) * 0.12 * (1 + low);
    g.fillStyle = i % 2 ? '#5c8c38' : '#7ab04a';
    g.beginPath();
    g.ellipse(tip.x + Math.cos(a) * 15, tip.y + Math.sin(a) * 9, 14, 4.2, a, 0, TAU);
    g.fill();
  }
}

/** lean: 우듬지가 땅에서 얼마나 밀려갔나(px). 길수록 낮게 휜다 */
export function drawPole(g: Ctx, x: number, y: number, lean: Point, now: number): void {
  const far = Math.hypot(lean.x, lean.y);
  const low = Math.min(1, far / 86);
  const breeze = far < 4 ? Math.sin(now / 900 + x) * 3 : 0;
  const tip = { x: lean.x + breeze, y: lean.y - TALL * (1 - low * 0.86) };
  const mid = { x: lean.x * 0.12, y: -TALL * (0.6 + low * 0.24) };
  const at = (t: number) => ({
    x: 2 * t * (1 - t) * mid.x + t * t * tip.x,
    y: 2 * t * (1 - t) * mid.y + t * t * tip.y,
  });
  shadow(g, x, y + 1, 15);
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const N = 12;
  const line = (wide: number, color: string, from: number, to: number) => {
    g.strokeStyle = color;
    for (let i = from; i < to; i++) {
      const [a, b] = [at(i / N), at((i + 1) / N)];
      g.lineWidth = wide * (1 - (i / N) * 0.5);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
  };
  line(16, '#355c22', 0, N);
  line(12, '#6fa63e', 0, N);
  g.save();
  g.translate(-2, 0);
  line(4, '#a9d574', 0, N);
  g.restore();
  // 노란 띠: 멀리서도 '잡을 수 있는 것'이 보인다
  line(13, '#e8c33a', 1, 4);
  line(5, '#fff0a3', 1, 4);
  // 마디
  for (const t of [0.12, 0.36, 0.54, 0.7, 0.86]) {
    const [p, q] = [at(t), at(t + 0.03)];
    const a = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2;
    const wide = 8 * (1 - t * 0.5);
    g.strokeStyle = '#355c22';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(p.x - Math.cos(a) * wide, p.y - Math.sin(a) * wide);
    g.lineTo(p.x + Math.cos(a) * wide, p.y + Math.sin(a) * wide);
    g.stroke();
  }
  crown(g, tip, low, now);
  g.restore();
}
/** 부러진 굵은 대나무: 천천히 넘어가고 그루터기가 남는다. q 0~1 */
export function drawStump(g: Ctx, x: number, y: number, dir: number, q: number): void {
  shadow(g, x, y + 1, 13);
  if (q < 1) {
    const k = q * q;
    g.globalAlpha = q > 0.8 ? (1 - q) * 5 : 1;
    const tip = {
      x: x + Math.cos(dir) * TALL * Math.sin((k * Math.PI) / 2),
      y: y - 14 - TALL * Math.cos((k * Math.PI) / 2) + Math.sin(dir) * 60 * k,
    };
    g.lineCap = 'round';
    for (const [w, c] of [
      [14, '#355c22'],
      [10, '#6fa63e'],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y - 16);
      g.lineTo(tip.x, tip.y);
      g.stroke();
    }
    crown(g, tip, 0.4, 0);
    g.globalAlpha = 1;
  }
  g.fillStyle = '#355c22';
  g.beginPath();
  g.roundRect(x - 8, y - 16, 16, 17, 4);
  g.fill();
  g.fillStyle = '#dff0b8';
  g.beginPath();
  g.moveTo(x - 7, y - 14);
  for (const [i, h] of [-22, -15, -25, -16, -20].entries()) g.lineTo(x - 7 + i * 3.5, y + h);
  g.lineTo(x + 7, y - 13);
  g.fill();
}

/** 떨어질 자리: 희면 땅, 노라면 붙잡음, 붉으면 옮겨짐 */
export function drawTarget(
  g: Ctx,
  from: Point,
  to: Point,
  o: { kind: 'ok' | 'catch' | 'bad'; ready: boolean; now: number; high: number },
): void {
  const color = { ok: '#ffffff', catch: '#ffd43b', bad: '#ff6b5e' }[o.kind];
  g.save();
  g.globalAlpha = o.ready ? 1 : 0.4;
  // 휜 끝에서 날아갈 쪽으로 점 다섯
  for (let i = 1; i <= 5; i++) {
    const q = (i - 1 + ((o.now / 260) % 1)) / 5;
    const x = from.x + (to.x - from.x) * q;
    const y = from.y + (to.y - from.y) * q - Math.sin(q * Math.PI) * o.high;
    disc(g, x, y, 5.5, 'rgba(40,46,24,0.55)');
    disc(g, x, y, 4, color);
  }
  const beat = 1 + Math.sin(o.now / 110) * 0.07;
  g.fillStyle = 'rgba(24,30,14,0.4)';
  g.beginPath();
  g.ellipse(to.x, to.y, 18 * beat, 12 * beat, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(40,46,24,0.6)';
  g.lineWidth = 7;
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.stroke();
  g.restore();
}

// ── 산삼 ──────────────────────────────────────────────

export type RootLook = 'in' | 'hum' | 'wide' | 'shut' | 'tongue' | 'yell';
/** (x, y)는 발. 심겨 있으면 잎만 보인다. pull: 뽑히는 정도 */
export function drawRoot(
  g: Ctx,
  x: number,
  y: number,
  now: number,
  look: RootLook,
  pull = 0,
): void {
  g.save();
  g.translate(x + (pull > 0 ? Math.sin(now / 22) * 2.4 : 0), y);
  const buried = look === 'in';
  const up = buried ? 20 * (1 - pull * 0.75) : 0;
  if (!buried) shadow(g, 0, 0, 9);
  if (buried) {
    g.save();
    g.beginPath();
    g.rect(-30, -70, 60, 70);
    g.clip();
  }
  g.translate(0, up);
  const kick = buried ? 0 : Math.sin(now / (look === 'yell' ? 40 : 170)) * 4;
  g.strokeStyle = '#c99a5b';
  g.lineCap = 'round';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-3, -6);
  g.quadraticCurveTo(-7, -2, -8 + kick, 2);
  g.moveTo(3, -6);
  g.quadraticCurveTo(7, -2, 8 + kick, 2);
  const arm = look === 'yell' ? -12 : 3;
  g.moveTo(-7, -14);
  g.quadraticCurveTo(-13, -14, -15, -14 + arm + kick);
  g.moveTo(7, -14);
  g.quadraticCurveTo(13, -14, 15, -14 + arm - kick);
  g.stroke();
  g.fillStyle = '#e8c48a';
  g.beginPath();
  g.ellipse(0, -15, 9, 13, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#c99a5b';
  g.lineWidth = 1.2;
  g.beginPath();
  for (const h of [-9, -5]) {
    g.moveTo(-5, h);
    g.lineTo(3, h + 1);
  }
  g.stroke();
  // 잎 셋과 붉은 열매
  g.strokeStyle = '#4c7d39';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(0, -27);
  g.lineTo(0, -36);
  g.stroke();
  for (const a of [-2.7, -1.57, -0.45]) {
    g.fillStyle = '#5f9e3f';
    g.beginPath();
    g.ellipse(Math.cos(a) * 9, -36 + Math.sin(a) * 7, 10, 4.4, a, 0, TAU);
    g.fill();
  }
  for (const [bx, by] of [
    [-3, -38],
    [3, -38],
    [0, -42],
  ] as const)
    disc(g, bx, by, 3, '#e03131');
  // 얼굴
  g.fillStyle = '#3b2a1e';
  g.strokeStyle = '#3b2a1e';
  g.lineWidth = 1.8;
  if (look === 'shut') {
    g.beginPath();
    for (const s of [-1, 1]) {
      g.moveTo(s * 5.5, -20);
      g.lineTo(s * 2, -18);
      g.lineTo(s * 5.5, -16);
    }
    g.stroke();
  } else if (look === 'wide' || look === 'yell') {
    for (const s of [-3.7, 3.7]) {
      disc(g, s, -18, 3.4, '#fff');
      disc(g, s, -18, 1.4, '#3b2a1e');
    }
  } else {
    disc(g, -3.4, -18, 1.6, '#3b2a1e');
    disc(g, 3.4, -18, 1.6, '#3b2a1e');
  }
  if (look === 'yell') {
    g.fillStyle = '#7a2b2b';
    g.beginPath();
    g.ellipse(0, -9.5, 4, 5.5, 0, 0, TAU);
    g.fill();
  } else if (look === 'tongue') {
    g.fillStyle = '#f06595';
    g.beginPath();
    g.roundRect(-2.5, -12, 5, 7, 2.5);
    g.fill();
  } else {
    g.beginPath();
    g.arc(0, -13, 2.4, 0.2, Math.PI - 0.2);
    g.stroke();
  }
  g.restore();
  if (buried) {
    g.restore();
    g.fillStyle = '#7d5a34';
    g.beginPath();
    g.ellipse(x, y + 1, 13 + pull * 6, 5 + pull * 2, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#9c7446';
    for (const s of [-1, 0, 1])
      disc(g, x + s * (9 + pull * 5), y - pull * 5 * (s ? 1 : 0), 3.5, '#9c7446');
  } else if (look === 'hum' && now % 2400 < 1300)
    textAt(g, '♪', x + 15, y - 40 - ((now % 2400) / 1300) * 12, 15, '#3f7a2c');
}

// ── 짐승 ──────────────────────────────────────────────

export interface BoarPose {
  dir: number;
  moving?: boolean;
  /** 발 긁기, 몸을 비비기 */
  scrape?: boolean;
  /** 벌러덩: 0이면 서 있고 1이면 누웠다 */
  over?: number;
  kick?: number;
  /** 눈이 마주친 순간의 얼굴 */
  shock?: boolean;
  hit?: boolean;
  r?: number;
}
/** (x, y)는 발밑 */
export function drawBoar(g: Ctx, x: number, y: number, now: number, p: BoarPose): void {
  const r = p.r ?? 31;
  const over = p.over ?? 0;
  shadow(g, x, y + 3, r * 0.95);
  g.save();
  const hop = p.moving ? Math.abs(Math.sin(now / 95)) * 6 : 0;
  const lift = Math.sin(Math.min(1, over) * Math.PI) * 58;
  const jig = p.scrape || p.shock ? Math.sin(now / 24) * 1.8 : 0;
  g.translate(x + jig, y - r * 0.72 - hop - lift);
  if (over > 0) g.rotate(over < 1 ? over * Math.PI * 3 : Math.PI);
  const kick = p.kick ? Math.sin(now / 60) * p.kick : p.moving ? Math.sin(now / 70) * 0.7 : 0;
  drawFoeBody(g, '🐗', r, p.dir, kick);
  if (over >= 1) {
    // 허연 배와 버둥거리는 다리
    g.fillStyle = '#d9b08c';
    g.beginPath();
    g.ellipse(0, r * 0.22, r * 0.62, r * 0.4, 0, 0, TAU);
    g.fill();
  }
  if (p.shock) {
    const [fx, fy] = [0.62 * r * Math.cos(p.dir), 0.4 * r * Math.sin(p.dir) - 0.12 * r];
    // 접힌 귀
    g.fillStyle = '#57392a';
    for (const s of [-1, 1]) {
      g.save();
      g.translate(fx + s * r * 0.62, fy - r * 0.5);
      g.rotate(s * 1.9);
      g.beginPath();
      g.ellipse(0, 0, r * 0.17, r * 0.4, 0, 0, TAU);
      g.fill();
      g.restore();
    }
    for (const s of [-1, 1]) {
      disc(g, fx + s * r * 0.27, fy - r * 0.18, r * 0.25, '#fff');
      g.strokeStyle = '#3b2a1e';
      g.lineWidth = 1.5;
      g.stroke();
      disc(g, fx + s * r * 0.27, fy - r * 0.16, r * 0.07, '#111');
    }
  }
  g.restore();
}
/** 둥지: 짚과 부러진 대나무로 쌓은 자리 */
export function drawNest(g: Ctx, x: number, y: number): void {
  g.fillStyle = 'rgba(92,66,34,0.55)';
  g.beginPath();
  g.ellipse(x, y + 2, 62, 32, 0, 0, TAU);
  g.fill();
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const [px, py] = [x + Math.cos(a) * 54, y + 2 + Math.sin(a) * 27];
    g.strokeStyle = ['#d9b56a', '#b8924a', '#86a84e'][i % 3]!;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(px - Math.sin(a + 0.4) * 13, py + Math.cos(a + 0.4) * 7);
    g.lineTo(px + Math.sin(a - 0.3) * 13, py - Math.cos(a - 0.3) * 7);
    g.stroke();
  }
}
export function drawBird(g: Ctx, x: number, y: number, now: number, i: number): void {
  const up = Math.sin(now / 55 + i * 1.7) * 7;
  g.strokeStyle = '#2f3524';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 10, y - up);
  g.quadraticCurveTo(x - 4, y - 3, x, y);
  g.quadraticCurveTo(x + 4, y - 3, x + 10, y - up);
  g.stroke();
}

// ── 마을 문 ───────────────────────────────────────────

const CROWD: readonly Look[] = [
  { shirt: '#c0582b', hat: 'gat' },
  { shirt: '#5f7f3f', hat: 'straw' },
  { shirt: '#8a5a9c', hat: 'scarf' },
  { shirt: '#d6a63a', hat: 'gat' },
  { shirt: '#3f7f8a', hat: 'none', beard: true },
  { shirt: '#b5495b', hat: 'none' },
];
const NEOKSAL: Look = { shirt: '#8a3f7a', hat: 'gat' };

/** 멧돼지를 타고(ride가 아니면 걸어서) 산삼을 지고 마을로 들어선다. t는 초. 돌려주는 것은 넉살의 머리 위 */
export function drawGate(
  g: Ctx,
  w: number,
  h: number,
  t: number,
  now: number,
  roots: number,
  ride = true,
): Point {
  const floor = h * 0.62;
  const sky = g.createLinearGradient(0, 0, 0, floor);
  sky.addColorStop(0, '#f7b267');
  sky.addColorStop(1, '#ffe8b8');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#7f9a5a';
  g.beginPath();
  g.moveTo(0, floor - 60);
  for (let x = 0; x <= w; x += 30) g.lineTo(x, floor - 66 - Math.sin(x / 74) * 26);
  g.lineTo(w, h);
  g.lineTo(0, h);
  g.fill();
  g.fillStyle = '#dcc393';
  g.fillRect(0, floor - 26, w, h);
  g.fillStyle = '#c9ad7a';
  for (let i = 0; i < 26; i++)
    g.fillRect((i * 97 + 20) % w, floor + ((i * 61) % (h - floor)), 14, 3);
  // 문
  const gate = w * 0.7;
  const post = (x: number) => {
    g.fillStyle = '#6e4427';
    g.fillRect(x - 9, floor - 170, 18, 160);
    g.fillStyle = '#8d5a35';
    g.fillRect(x - 9, floor - 170, 6, 160);
    g.fillStyle = '#8c8577';
    g.fillRect(x - 14, floor - 18, 28, 12);
  };
  post(gate - 78);
  post(gate + 78);
  g.fillStyle = '#5a3520';
  g.fillRect(gate - 96, floor - 178, 192, 16);
  g.fillStyle = '#3f4a52';
  g.beginPath();
  g.moveTo(gate - 126, floor - 176);
  g.quadraticCurveTo(gate - 70, floor - 196, gate - 58, floor - 226);
  g.lineTo(gate + 58, floor - 226);
  g.quadraticCurveTo(gate + 70, floor - 196, gate + 126, floor - 176);
  g.fill();
  g.strokeStyle = '#2b343b';
  g.lineWidth = 3;
  g.beginPath();
  for (let i = -5; i <= 5; i++) {
    g.moveTo(gate + i * 11, floor - 224);
    g.lineTo(gate + i * 20, floor - 180);
  }
  g.stroke();
  g.fillStyle = '#4c5963';
  g.beginPath();
  g.roundRect(gate - 64, floor - 233, 128, 10, 5);
  g.fill();
  const x = -70 + (gate + 60) * Math.min(1, t / 3.4) + Math.max(0, t - 3.4) * 9;
  // 뒤를 따르는 열둘
  for (let i = 11; i >= 0; i--) {
    const px = x - 74 - Math.floor(i / 2) * 27 - (i % 2) * 11;
    const py = floor + 6 + (i % 2) * 30;
    if (px < -20) continue;
    const jump = Math.abs(Math.sin(now / 150 + i * 1.3)) * 7;
    shadow(g, px, py + 14, 10);
    g.save();
    g.translate(px, py - jump);
    drawFigure(g, CROWD[i % CROWD.length]!, { look: 1, step: Math.sin(now / 80 + i) });
    g.restore();
  }
  if (ride) drawRider(g, x, floor + 24, now, roots, 1.35);
  else {
    const hop = Math.abs(Math.sin(now / 110)) * 5;
    shadow(g, x, floor + 26, 15);
    for (let i = roots - 1; i >= 0; i--)
      drawRoot(g, x - 13 - (i % 2) * 9, floor - 2 - hop - i * 12, now + i * 700, 'hum');
    g.save();
    g.translate(x, floor + 6 - hop);
    g.scale(1.45, 1.45);
    drawFigure(g, HERO, { look: 1, step: Math.sin(now / 75) });
    g.restore();
  }
  const nx = Math.min(w - 40, x + 66);
  const ny = floor + Math.min(124, (h - floor) * 0.6);
  shadow(g, nx, ny + 14, 11);
  g.save();
  g.translate(nx, ny - Math.abs(Math.sin(now / 95)) * 5);
  g.scale(1.2, 1.2);
  drawFigure(g, NEOKSAL, { look: -0.8, step: Math.sin(now / 65) });
  g.restore();
  return { x: nx, y: ny - 34 };
}

/** 멧돼지를 탄 나. 등에 산삼 */
export function drawRider(
  g: Ctx,
  x: number,
  y: number,
  now: number,
  roots: number,
  k = 1,
  dir = 0.15,
  moving = true,
): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  const bob = moving ? Math.abs(Math.sin(now / 95)) * 6 : 0;
  const side = Math.cos(dir) < 0 ? -1 : 1;
  drawBoar(g, 0, 0, now, { dir, moving });
  for (let i = 0; i < roots; i++)
    drawRoot(g, -side * (14 + i * 9), -44 - bob - (i % 2) * 5, now + i * 700, 'hum');
  g.save();
  g.translate(-side * 2, -62 - bob);
  drawFigure(g, HERO, { look: Math.cos(dir), step: 0, back: Math.sin(dir) < -0.8 });
  g.restore();
  g.restore();
}

// ── 끝 화면의 세 장 ───────────────────────────────────

/** 100 × 130: 도망치는 나 / 겨루는 나 / 타고 있는 나 */
export function drawCard(g: Ctx, nth: 1 | 2 | 3, now: number): void {
  const back = { 1: '#b9c79a', 2: '#e2c58c', 3: '#a9d08e' }[nth];
  g.fillStyle = back;
  g.fillRect(0, 0, 100, 130);
  g.fillStyle = 'rgba(80,60,30,0.18)';
  g.beginPath();
  g.ellipse(50, 112, 60, 26, 0, 0, TAU);
  g.fill();
  if (nth === 1) {
    drawBoar(g, 30, 74, now, { dir: 0.5, moving: true, r: 27 });
    g.save();
    g.translate(70, 98);
    g.rotate(0.16);
    drawFigure(g, HERO, { look: 1, step: Math.sin(now / 60) });
    g.restore();
    drawRoot(g, 58, 100, now, 'shut');
    drawPup(g, 'pup', 88, 122, now, { face: 1, moving: true });
  } else if (nth === 2) {
    drawPole(g, 74, 108, { x: 26, y: 8 }, now);
    drawBoar(g, 44, 70, now, { dir: 0, over: 1, kick: 0.8, r: 27 });
    g.save();
    g.translate(28, 104);
    drawFigure(g, HERO, { look: 1 });
    g.strokeStyle = '#dee2e6';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(9, 0);
    g.lineTo(22, -18);
    g.stroke();
    g.restore();
    drawPup(g, 'friend', 82, 124, now, { face: -1 });
  } else {
    drawPet(g, '🐯', 20, 58, now, { face: 1, moving: true, size: 26, glow: '#8fd3ff', rank: 3 });
    drawRider(g, 52, 116, now, 3, 0.95);
    emojiAt(g, '⭐', 88, 32, 15);
  }
}
