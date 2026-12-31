/** 도적 소굴의 그림: 이불말이, 솥, 삼 형제(jobs/rod.md §6). 규칙은 모른다 */
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { LOOKS } from '../cart/art';
import { disc, emojiAt } from '../duel/draw';
import { box, drawBarb, SIZE } from './art';
import { DEN, LOOT } from './den';

const TAU = Math.PI * 2;
const QUILT = '#d98a9a';
const WHO = ['deop', 'sal', 'kku'] as const;

export function drawDen(g: Ctx, open: number, key: boolean) {
  const { w, h } = DEN;
  box(g, -500, -300, w + 1000, h + 700, 0, '#241a16');
  // 흙바닥과 통나무 벽
  box(g, 0, 20, w, h, 14, '#8a6747');
  g.fillStyle = 'rgba(60,38,22,0.25)';
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    g.ellipse((i * 83) % w, 120 + ((i * 131) % 500), 9 + (i % 4) * 4, 3 + (i % 3), 0, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < 4; i++) {
    box(g, 0, 20 + i * 16, w, 15, 7, i % 2 ? '#6b4a2f' : '#775436');
    box(g, 0, 22 + i * 16, w, 3, 2, 'rgba(255,220,170,0.16)');
  }
  for (const x of [-8, w - 14]) box(g, x, 16, 22, h + 6, 8, '#5c3f28');
  box(g, 0, h, w, 24, 8, '#5c3f28');
  // 문
  box(g, DEN.door.x - 34, 18, 68, 72, 6, '#3c2819');
  if (open > 0) {
    box(g, DEN.door.x - 28, 24, 56, 66, 4, '#9fd0ea');
    box(g, DEN.door.x - 28, 66, 56, 24, 2, '#7fae5a');
  }
  const wide = 56 * (1 - open * 0.8);
  box(g, DEN.door.x - 28, 24, wide, 66, 4, '#94683c');
  g.fillStyle = 'rgba(50,30,15,0.4)';
  for (let i = 1; i < 4; i++) g.fillRect(DEN.door.x - 28 + (wide * i) / 4, 24, 1.6, 66);
  if (open < 0.5) disc(g, DEN.door.x + 18, 60, 3.4, '#e8b730');
  // 멍석과 살림
  box(g, 118, 520, 124, 78, 6, '#c9a862');
  g.strokeStyle = 'rgba(110,80,35,0.4)';
  g.lineWidth = 1.4;
  g.beginPath();
  for (let y = 530; y < 598; y += 9) {
    g.moveTo(120, y);
    g.lineTo(240, y);
  }
  g.stroke();
  for (const [x, y] of [
    [44, 330],
    [40, 372],
    [318, 210],
  ] as const) {
    shadow(g, x, y + 16, 17);
    box(g, x - 15, y - 18, 30, 34, 8, '#a5713f');
    box(g, x - 16, y - 10, 32, 4, 2, '#5b5d66');
    box(g, x - 16, y + 6, 32, 4, 2, '#5b5d66');
  }
  emojiAt(g, '🧅', 40, 460, 20);
  emojiAt(g, '🥬', 62, 470, 20);
  // 열쇠를 건 기둥
  box(g, LOOT.key.x + 16, LOOT.key.y - 34, 12, 74, 4, '#5c3f28');
  box(g, LOOT.key.x - 2, LOOT.key.y - 16, 22, 5, 2, '#5c3f28');
  if (key) drawKey(g, LOOT.key.x, LOOT.key.y, 0);
}
export function drawKey(g: Ctx, x: number, y: number, turn: number) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  for (const [color, wide] of [
    ['#5c3d12', 6],
    ['#f2c14e', 3.4],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, -8, 5, 0, TAU);
    g.moveTo(0, -3);
    g.lineTo(0, 12);
    g.moveTo(0, 7);
    g.lineTo(5, 7);
    g.moveTo(0, 12);
    g.lineTo(5, 12);
    g.stroke();
  }
  g.restore();
}
export function drawSash(g: Ctx, a: Point, b: Point, now: number) {
  g.strokeStyle = '#e8b730';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 12 + Math.sin(now / 70) * 5, b.x, b.y);
  g.stroke();
}
export function drawPotLid(g: Ctx, x: number, y: number, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.beginPath();
  g.ellipse(0, 0, 25, 9, 0, 0, TAU);
  g.fillStyle = '#4a4744';
  g.fill();
  g.beginPath();
  g.ellipse(0, -2, 20, 6, 0, 0, TAU);
  g.fillStyle = '#64605b';
  g.fill();
  box(g, -5, -10, 10, 7, 3, '#8d6b45');
  g.restore();
}
export function drawPot(g: Ctx, now: number, lid: boolean) {
  const { x, y } = DEN.pot;
  shadow(g, x, y + 20, 34);
  for (const dx of [-15, 0, 15]) emojiAt(g, '🔥', x + dx, y + 17, 13 + Math.sin(now / 80 + dx) * 2);
  g.fillStyle = '#33302f';
  g.beginPath();
  g.ellipse(x, y - 2, 30, 20, 0, 0, Math.PI);
  g.fill();
  g.beginPath();
  g.ellipse(x, y - 4, 30, 11, 0, 0, TAU);
  g.fill();
  if (lid) return;
  g.fillStyle = '#f3e3b8';
  g.beginPath();
  g.ellipse(x, y - 4, 25, 8, 0, 0, TAU);
  g.fill();
  for (let i = 0; i < 3; i++) {
    const q = (now / 1500 + i / 3) % 1;
    g.globalAlpha = 0.4 * (1 - q);
    disc(g, x - 12 + i * 12 + Math.sin(q * 6) * 5, y - 12 - q * 40, 5 + q * 7, '#ffffff');
  }
  g.globalAlpha = 1;
}

/** 통나무처럼 말린 이불. 얼굴과 낚싯대 끝만 나온다. dir은 얼굴 쪽, turns는 구른 만큼 */
export function drawRoll(
  g: Ctx,
  me: Point,
  dir: number,
  turns: number,
  tight: number,
  now: number,
) {
  const { x } = me;
  const y = me.y - 13;
  g.fillStyle = 'rgba(30,20,10,0.25)';
  g.beginPath();
  g.ellipse(x, y + 14, 34, 11, 0, 0, TAU);
  g.fill();
  g.save();
  g.translate(x, y);
  g.rotate(dir);
  g.scale(1, 1 - tight * 0.07);
  // 낚싯대
  g.strokeStyle = '#a5813f';
  g.lineWidth = 2.8;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(16, 9);
  g.lineTo(52, 11);
  g.stroke();
  // 삿갓은 등 뒤로, 얼굴은 앞으로
  disc(g, 29, 0, 13.5, '#c9a35a');
  disc(g, 31, 0, 9.4, '#f7d9b9');
  g.fillStyle = '#333';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(35, s * 3.6, now % 3100 < 130 ? 0.6 : 1.5, 0, TAU);
    g.fill();
  }
  box(g, -31, -15, 56, 30, 11, QUILT);
  g.save();
  g.beginPath();
  g.roundRect(-31, -15, 56, 30, 11);
  g.clip();
  // 구르면 무늬가 돌아간다
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const fy = ((((j * 14 + (i % 2) * 7 + turns * 26) % 42) + 42) % 42) - 21;
      const fx = -24 + i * 14;
      for (let k = 0; k < 5; k++)
        disc(
          g,
          fx + Math.cos((k / 5) * TAU) * 2.6,
          fy + Math.sin((k / 5) * TAU) * 2.6,
          1.9,
          '#fff',
        );
      disc(g, fx, fy, 1.6, '#f2c14e');
    }
  g.fillStyle = 'rgba(120,40,60,0.18)';
  g.fillRect(-31, 6, 56, 10);
  g.restore();
  // 묶은 끈
  for (const bx of [-17, 9, ...(tight > 0 ? [-4] : [])]) box(g, bx, -16, 4, 32, 2, '#7a4f3a');
  g.restore();
}
/** 이불이 풀려 펼쳐진 것 */
export function drawQuilt(g: Ctx, x: number, y: number, q: number) {
  g.save();
  g.translate(x, y);
  g.scale(q, 1);
  box(g, -50, -26, 100, 52, 10, QUILT);
  for (let i = 0; i < 15; i++)
    disc(g, -40 + (i % 5) * 20, -16 + Math.floor(i / 5) * 16, 3, '#ffffff');
  g.restore();
}

export interface BroPose {
  back?: boolean;
  side: number;
  step?: number;
  /** 팔: 0 내림 ~ 1 활짝 */
  arms?: number;
  /** 놀란 동그란 눈 */
  shock?: boolean;
  blink?: boolean;
  /** 어깨의 들썩임(px) */
  heave?: number;
  bare?: boolean;
  lift?: number;
  spin?: number;
  scarf?: boolean;
  dizzy?: boolean;
}
/** (x, y)는 발밑. i: 0 덥석 1 살금 2 꾸벅 */
export function drawBrother(g: Ctx, i: 0 | 1 | 2, x: number, y: number, now: number, p: BroPose) {
  const { look, sx, sy } = LOOKS[WHO[i]];
  const lift = p.lift ?? 0;
  shadow(g, x, y, 12 * sx * (lift > 8 ? 0.7 : 1));
  g.save();
  g.translate(x, y - 14 * sy - lift + (p.heave ?? 0));
  if (p.spin) g.rotate(p.spin);
  if (p.dizzy) {
    g.translate(0, 9);
    g.rotate(1.45 * (p.side || 1));
  }
  g.scale(sx, sy);
  const arm = p.arms ?? 0;
  if (arm > 0) {
    g.strokeStyle = look.shirt;
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const wave = Math.sin(now / 110 + s) * 2;
      g.beginPath();
      g.moveTo(s * 8, -3);
      g.lineTo(s * (8 + 13 * arm), -3 - 7 * arm + wave);
      g.stroke();
      disc(g, s * (9 + 14 * arm), -4 - 7 * arm + wave, 3.2, '#f7d9b9');
    }
  }
  drawFigure(g, look, {
    look: p.side,
    step: p.step ?? 0,
    back: p.back ?? false,
    blink: p.blink ?? false,
  });
  if (p.scarf) box(g, -8.5, -7.5, 17, 4.6, 2.3, '#e03131');
  if (p.bare) {
    // 흘러내린 바지와 물방울 속옷
    box(g, -9, 2, 18, 8, 3, '#fff6e0');
    for (const dx of [-5, 0, 5]) disc(g, dx, 6, 1.4, '#e03131');
    box(g, -8, 11, 16, 5, 2.4, '#4a3b2a');
  }
  if (p.shock) {
    const e = p.side * 2.5;
    for (const s of [-1, 1]) {
      disc(g, e + s * 3.4, -13, 3.5, '#ffffff');
      disc(g, e + s * 3.4, -12.6, 1.3, '#222222');
    }
    g.fillStyle = '#7a3f2a';
    g.beginPath();
    g.ellipse(e, -7.5, 1.8, 2.3, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}
/** 죽 한 숟갈 */
export function drawSpoon(g: Ctx, x: number, y: number) {
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x + 18, y - 8);
  g.lineTo(x + 3, y);
  g.stroke();
  g.beginPath();
  g.ellipse(x, y, 6, 4, 0, 0, TAU);
  g.fillStyle = '#8d6b45';
  g.fill();
  disc(g, x, y - 1.5, 3.6, '#f3e3b8');
}
/** 풀려난 막둥이가 데굴데굴 */
export function drawTumble(g: Ctx, me: Point, a: number) {
  shadow(g, me.x, me.y, 11);
  g.save();
  g.translate(me.x, me.y - 14 * SIZE);
  g.rotate(a);
  g.scale(SIZE, SIZE);
  drawFigure(g, HERO, { wear: { shirt: '#3f8f86', hat: 'cone' }, look: 1, blink: true });
  g.restore();
}
/** 바늘에 걸린 채 짤랑거리는 열쇠 */
export function drawHung(g: Ctx, at: Point, now: number) {
  drawBarb(g, at.x, at.y, Math.PI / 2);
  drawKey(g, at.x - 2, at.y + 14, Math.sin(now / 90) * 0.5);
}
