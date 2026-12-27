/** 톱질 겨루기의 그림(M9-82): 공방 마당·통나무·톱·마주 선 둘·톱밥. 규칙은 모른다 */
import type { Look } from '../../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { noise } from '../../world/art';
import { disc } from '../duel/draw';

const TAU = Math.PI * 2;
export const FLOOR = 484;
export const MAT = { x: 180, y: 352 } as const;
export const BLADE = 115;
export const SIZE = 2.1;
export const DAEPAE: Look = { shirt: '#a8743a', hat: 'none' };
const SKIN = '#f7d9b9';

export function drawYard(g: Ctx, w: number, h: number) {
  g.fillStyle = '#f3e3c3';
  g.fillRect(0, 0, w, h);
  // 처마와 세워 둔 널
  g.fillStyle = '#b98a57';
  g.fillRect(0, 92, w, 9);
  const planks = [
    [18, 250, '#c99d68'],
    [58, 214, '#d9b07c'],
    [240, 232, '#c79a64'],
    [282, 258, '#dcb684'],
    [322, 206, '#cda06c'],
  ] as const;
  for (const [x, tall, color] of planks) {
    g.fillStyle = color;
    g.globalAlpha = 0.75;
    g.fillRect(x, 448 - tall, 24, tall + 22);
    g.globalAlpha = 0.3;
    g.fillStyle = '#7a5230';
    g.fillRect(x + 8, 448 - tall, 1.5, tall + 22);
    g.fillRect(x + 17, 448 - tall, 1.5, tall + 22);
  }
  g.globalAlpha = 1;
  g.fillStyle = '#d9b98a';
  g.fillRect(0, 462, w, h - 462);
  g.fillStyle = '#e9d2a8';
  for (let i = 0; i < 70; i++)
    disc(g, noise(i, 3) * w, 470 + noise(i, 9) * (h - 470), 1.5 + noise(i, 5) * 2, '#ecd9b4');
}
/** 바닥에 쌓인 톱밥. 켠 만큼 높아진다 */
export function drawPile(g: Ctx, n: number) {
  if (n <= 0) return;
  const tall = Math.min(40, 4 + n * 0.9);
  const wide = Math.min(118, 46 + n * 1.9);
  g.fillStyle = '#e3bd77';
  g.beginPath();
  g.moveTo(180 - wide, FLOOR + 14);
  g.quadraticCurveTo(180 - wide * 0.35, FLOOR + 12 - tall, 180, FLOOR + 14 - tall);
  g.quadraticCurveTo(180 + wide * 0.35, FLOOR + 12 - tall, 180 + wide, FLOOR + 14);
  g.fill();
  for (let i = 0; i < 26; i++) {
    const k = noise(i, 21) * 2 - 1;
    disc(
      g,
      180 + k * wide * 0.8,
      FLOOR + 12 - noise(i, 4) * tall * (1 - Math.abs(k)) * 0.9,
      1.8,
      i % 2 ? '#f4d999' : '#c99a52',
    );
  }
}
export function drawHorse(g: Ctx, bottom: number, wide: number) {
  g.strokeStyle = '#7d5631';
  g.lineWidth = 9;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(MAT.x + s * (wide * 0.5 + 12), bottom - 24);
    g.lineTo(MAT.x + s * (wide * 0.5 - 16), FLOOR + 6);
    g.moveTo(MAT.x + s * (wide * 0.5 - 16), bottom - 6);
    g.lineTo(MAT.x + s * (wide * 0.5 + 14), FLOOR + 6);
    g.stroke();
  }
}

export interface LogView {
  x: number;
  y: number;
  r: number;
  rings: number;
  knots: readonly number[];
  /** 켜진 결(움직이는 동안은 소수) */
  cut: number;
  /** 밝힐 결 수 */
  lit: number;
  turn: number;
  /** 뒷토막 */
  back?: boolean;
}
export const rowOf = (o: { r: number; rings: number }) => (o.r * 2) / o.rings;
export const topOf = (o: { y: number; r: number }) => o.y - o.r;

export function drawLog(g: Ctx, o: LogView) {
  const { r } = o;
  const row = rowOf(o);
  g.save();
  g.translate(o.x, o.y);
  g.rotate(o.turn);
  disc(g, 0, 0, r + 5, o.back ? '#5f3d22' : '#7f5430');
  disc(g, 0, 0, r, o.back ? '#b98a57' : '#e6be88');
  if (o.back) {
    g.restore();
    return;
  }
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.clip();
  // 나이테는 아주 옅게, 켜는 결은 가로로
  g.strokeStyle = 'rgba(160,110,60,0.22)';
  g.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    g.beginPath();
    g.arc(r * 0.06, r * 0.04, (r * i) / 6, 0, TAU);
    g.stroke();
  }
  if (o.cut > 0) {
    g.fillStyle = 'rgba(112,66,28,0.42)';
    g.fillRect(-r, -r, r * 2, row * o.cut);
  }
  if (o.lit > 0) {
    g.fillStyle = 'rgba(255,205,40,0.82)';
    g.fillRect(-r, -r + row * o.cut, r * 2, row * o.lit);
  }
  g.strokeStyle = 'rgba(150,98,48,0.6)';
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 1; i < o.rings; i++) {
    g.moveTo(-r, -r + row * i);
    g.lineTo(r, -r + row * i);
  }
  g.stroke();
  for (const k of o.knots) {
    const y = -r + row * k;
    const done = o.cut >= k;
    g.globalAlpha = done ? 0.45 : 1;
    // 옹이를 지나는 줄은 굵다: 여기서 선다
    g.strokeStyle = '#6b3f1d';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-r, y);
    g.lineTo(r, y);
    g.stroke();
    const x = r * 0.3;
    for (const [w, h, c] of [
      [21, 11, '#a56f3c'],
      [15, 7.5, '#6b3f1d'],
      [7, 3.6, '#3f2310'],
    ] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, y, w, h, 0, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  g.restore();
}

/** bend: 휘어진 만큼(px) */
export function drawSaw(g: Ctx, x: number, y: number, bend: number, tight: boolean) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#cfd6da';
  g.strokeStyle = '#6d777d';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-BLADE, -11);
  g.quadraticCurveTo(0, -11 - bend, BLADE, -11);
  g.lineTo(BLADE, 0);
  const n = 18;
  for (let i = n; i > 0; i--) {
    const k = (i - 0.5) / n;
    const at = -BLADE + BLADE * 2 * k;
    const sag = -bend * (1 - (k * 2 - 1) ** 2) * 0.5;
    g.lineTo(at + BLADE / n, sag);
    g.lineTo(at, 5 + sag);
  }
  g.lineTo(-BLADE, 0);
  g.closePath();
  g.fill();
  g.stroke();
  for (const s of [-1, 1]) {
    g.fillStyle = tight ? '#fff3d6' : '#8d5a2f';
    g.beginPath();
    g.roundRect(s * BLADE - 5, -26, 10, 36, 5);
    g.fill();
    g.stroke();
  }
  g.restore();
}

export type Face = 'plain' | 'hum' | 'stiff' | 'lost' | 'glad';
export interface Sawyer {
  side: 'me' | 'him';
  /** 몸 가운데 */
  y: number;
  hand: { x: number; y: number };
  /** 뒤로 젖힌 만큼 0~1 */
  lean: number;
  /** 어깨가 오른 만큼(px) */
  shoulder: number;
  face: Face;
  /** 자빠진 만큼 0~1 */
  fallen: number;
  /** 톱밥을 이고 있다 */
  dusty: boolean;
  /** 꽉 쥐었다 */
  tight: boolean;
  /** 한 발을 나무에 올렸다 */
  foot: boolean;
}
export const standAt = (side: 'me' | 'him') => (side === 'me' ? 42 : 318);

/** 딛고 선 널. 톱이 내려가면 하나씩 뺀다 */
export function drawStand(g: Ctx, side: 'me' | 'him', y: number) {
  const x = standAt(side);
  const feet = y + 14 * SIZE;
  shadow(g, x, FLOOR + 6, 34);
  for (let at = FLOOR + 6, i = 0; at - 10 >= feet - 2; at -= 10, i++) {
    g.fillStyle = i % 2 ? '#c99d68' : '#b58650';
    g.fillRect(x - 31 + (i % 3) * 2, at - 10, 60, 9.4);
    g.fillStyle = 'rgba(80,50,20,0.35)';
    g.fillRect(x - 31 + (i % 3) * 2, at - 1.6, 60, 1.6);
  }
}
export function drawSawyer(g: Ctx, o: Sawyer, now: number) {
  const s = o.side === 'me' ? 1 : -1;
  const x = standAt(o.side) - s * o.lean * 9;
  const look = o.side === 'me' ? HERO : DAEPAE;
  const drop = o.fallen * (FLOOR - 12 - o.y);
  const y = o.y + drop;
  g.save();
  g.translate(x + s * o.fallen * 30, y);
  g.rotate(-s * (o.lean * 0.3 + o.fallen * 1.25));
  g.scale(SIZE, SIZE);
  if (o.foot) {
    g.strokeStyle = '#4a3b2a';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(s * 4, 6);
    g.lineTo(s * 20, 3);
    g.stroke();
  }
  if (o.lean > 0.75) {
    // 셋을 켜려면 한 발이 뒤로 빠진다
    g.strokeStyle = '#4a3b2a';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-s * 4, 6);
    g.lineTo(-s * 14, 14);
    g.stroke();
  }
  drawFigure(g, look, { look: s * 0.8, blink: o.face === 'hum' });
  // 톱을 쥔 쪽 어깨
  g.fillStyle = look.shirt;
  g.beginPath();
  g.arc(s * 5.6, 1 - o.shoulder / SIZE, 4.8, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(50,30,15,0.45)';
  g.lineWidth = 1;
  g.stroke();
  mug(g, o.face, s, o.side === 'him');
  if (o.dusty) {
    g.fillStyle = '#e8bf5e';
    g.beginPath();
    g.moveTo(-8, -20);
    g.quadraticCurveTo(-3, -25, 0, -28);
    g.quadraticCurveTo(4, -25, 8, -20);
    g.quadraticCurveTo(0, -17, -8, -20);
    g.fill();
    for (const [a, b] of [
      [-4, -21],
      [1, -24],
      [4, -21],
    ] as const)
      disc(g, a, b, 0.9, '#fff0bd');
  }
  g.restore();
  if (o.fallen > 0.05) return;
  // 두 팔은 톱 손잡이까지
  // 몸을 젖히면 어깨도 같이 돈다. 얼굴을 가리지 않게 가슴께에서 뻗는다
  const a = -s * o.lean * 0.3;
  const root = {
    x: x + Math.cos(a) * s * 13 - Math.sin(a) * 5,
    y: y + Math.sin(a) * s * 13 + Math.cos(a) * 5 - o.shoulder * 0.7,
  };
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const d of [0, 1]) {
    const from = { x: root.x - s * d * 9, y: root.y + d * 5 };
    const to = { x: o.hand.x, y: o.hand.y - 14 + d * 13 };
    const elbow = {
      x: (from.x + to.x) / 2 - s * 7,
      y: Math.max(from.y, to.y) + 7 - o.shoulder * 1.6,
    };
    for (const [w, c] of [
      [12, 'rgba(50,30,15,0.45)'],
      [9.5, look.shirt],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(from.x, from.y);
      g.quadraticCurveTo(elbow.x, elbow.y, to.x, to.y);
      g.stroke();
    }
    disc(g, to.x, to.y, 7, 'rgba(50,30,15,0.45)');
    disc(g, to.x + (o.tight ? Math.sin(now / 18) : 0), to.y, 5.8, o.tight ? '#ffffff' : SKIN);
  }
}
function mug(g: Ctx, face: Face, s: number, brow: boolean) {
  const e = s * 2;
  g.lineCap = 'round';
  g.strokeStyle = '#3b2f26';
  if (brow || face === 'stiff') {
    const down = face === 'stiff' ? 1.6 : face === 'lost' ? -1.4 : 0;
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(e - 5, -16.6 - down * 0.4);
    g.lineTo(e - 1.4, -16.4 + down);
    g.moveTo(e + 1.4, -16.4 + down);
    g.lineTo(e + 5, -16.6 - down * 0.4);
    g.stroke();
  }
  g.lineWidth = 1.3;
  g.fillStyle = '#7c2f22';
  g.beginPath();
  if (face === 'hum') {
    g.arc(e, -8.6, 1.5, 0, TAU);
    g.fill();
  } else if (face === 'lost') {
    g.ellipse(e, -8, 2.4, 2.8, 0, 0, TAU);
    g.fill();
  } else if (face === 'stiff') {
    g.moveTo(e - 2.4, -8);
    g.lineTo(e + 2.4, -8.6);
    g.stroke();
  } else if (face === 'glad') {
    g.arc(e, -9.6, 2.8, 0.1, Math.PI - 0.1);
    g.fill();
  } else {
    g.arc(e, -10, 2.2, 0.4, Math.PI - 0.4);
    g.stroke();
  }
}

/** 분필로 적은 남은 결 수. 한 번 진 뒤부터 */
export function drawChalk(g: Ctx, n: number | string, x: number, y: number, w = 36) {
  g.fillStyle = '#3f4a45';
  g.strokeStyle = '#8d6239';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(x - w / 2, y - 15, w, 30, 5);
  g.fill();
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = '700 18px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), x, y + 1);
}

/** 콧노래 음표. 글자로 쓰면 얇아서 놓친다 */
export function drawNote(g: Ctx, x: number, y: number, k: number) {
  g.save();
  g.translate(x, y);
  g.rotate(Math.sin(k * 9) * 0.25);
  g.globalAlpha = Math.min(1, (1 - k) * 2.5);
  for (const [w, c] of [
    [9, '#ffffff'],
    [4, '#d9480f'],
  ] as const) {
    g.strokeStyle = g.fillStyle = c;
    g.lineWidth = w;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    g.ellipse(-5, 9, 5, 3.6, -0.3, 0, TAU);
    g.moveTo(0, 8);
    g.lineTo(0, -12);
    g.quadraticCurveTo(9, -10, 9, -2);
    g.stroke();
  }
  g.fill();
  g.restore();
}

export type Made = 'wheel' | 'house' | 'chair';
export const MADE: readonly Made[] = ['wheel', 'house', 'chair'];
/** 이긴 통나무로 만드는 것 셋. 높이 80쯤 */
export function drawMade(g: Ctx, id: Made, x: number, y: number, k: number) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#6b4424';
  if (id === 'wheel') {
    g.lineWidth = 9;
    g.beginPath();
    g.arc(0, 0, 32, 0, TAU);
    g.stroke();
    g.strokeStyle = '#d8a767';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 32, 0, TAU);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI;
      g.moveTo(Math.cos(a) * 30, Math.sin(a) * 30);
      g.lineTo(-Math.cos(a) * 30, -Math.sin(a) * 30);
    }
    g.stroke();
    disc(g, 0, 0, 8, '#6b4424');
    disc(g, 0, 0, 4, '#e6be88');
  } else if (id === 'house') {
    g.fillStyle = '#d8a767';
    g.lineWidth = 3;
    g.beginPath();
    g.rect(-26, -8, 52, 40);
    g.fill();
    g.stroke();
    g.fillStyle = '#b5533c';
    g.beginPath();
    g.moveTo(-36, -6);
    g.lineTo(0, -36);
    g.lineTo(36, -6);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#3f2a18';
    g.beginPath();
    g.moveTo(-12, 32);
    g.lineTo(-12, 12);
    g.arc(0, 12, 12, Math.PI, 0);
    g.lineTo(12, 32);
    g.fill();
  } else {
    g.fillStyle = '#d8a767';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(-22, -36, 44, 34, 6);
    g.fill();
    g.stroke();
    g.beginPath();
    g.roundRect(-28, 0, 56, 11, 4);
    g.fill();
    g.stroke();
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(-20, 14);
    g.lineTo(-23, 34);
    g.moveTo(20, 14);
    g.lineTo(23, 34);
    g.stroke();
  }
  g.restore();
}
