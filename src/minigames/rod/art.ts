/** 막둥이와 낚싯줄, 함께 쓰는 그림(jobs/rod.md §6). 규칙은 모른다 */
import type { Catch, Line } from '../../core/pull';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc } from '../duel/draw';

const TAU = Math.PI * 2;
const KID = { shirt: '#3f8f86', hat: 'cone' } as const;
export const SIZE = 0.82;
/** 발이 (x, y)에 닿을 때 몸 가운데까지 */
const UP = 14 * SIZE;

export function box(g: Ctx, x: number, y: number, w: number, h: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}
export interface KidPose {
  look: -1 | 1;
  back?: boolean;
  moving?: boolean;
  running?: boolean;
  /** 뜬 높이 */
  lift?: number;
  /** 날아가는 중: 몸을 그쪽으로 눕힌다 */
  fly?: number | null;
  spin?: number;
  /** 막대기를 휘두르는 때(0~1) */
  swing?: number | null;
  hat?: boolean;
  scarf?: boolean;
  dizzy?: boolean;
  /** 낚싯대를 뻗은 쪽 */
  cast?: number | null;
}
/** 낚싯대 끝. 줄이 여기서 나간다 */
export function rodTip(me: Point, p: KidPose): Point {
  const y = me.y - UP - (p.lift ?? 0);
  if (p.cast != null) return { x: me.x + Math.cos(p.cast) * 24, y: y - 4 + Math.sin(p.cast) * 20 };
  return { x: me.x - p.look * 15, y: y - 22 };
}
export function drawKid(g: Ctx, me: Point, now: number, p: KidPose) {
  const lift = p.lift ?? 0;
  shadow(g, me.x, me.y, 10 * (lift > 14 ? 0.7 : 1));
  const tip = rodTip(me, p);
  const hand = { x: me.x + p.look * 5, y: me.y - UP - lift + 1 };
  const rod = () => {
    if (p.spin || p.swing != null) return;
    g.strokeStyle = '#a5813f';
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(hand.x, hand.y);
    g.quadraticCurveTo((hand.x + tip.x) / 2, (hand.y + tip.y) / 2 - 3, tip.x, tip.y);
    g.stroke();
  };
  if (p.cast == null) {
    rod();
    drawBarb(g, tip.x - p.look * 2, tip.y + 9 + Math.sin(now / 260) * 1.5, Math.PI / 2);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(tip.x, tip.y);
    g.lineTo(tip.x - p.look * 2, tip.y + 6);
    g.stroke();
  }
  g.save();
  g.translate(me.x, me.y - UP - lift);
  if (p.fly != null) g.rotate(Math.max(-0.7, Math.min(0.7, Math.cos(p.fly) * 0.8)));
  if (p.spin) g.rotate(p.spin * p.look);
  g.scale(SIZE, SIZE);
  drawFigure(g, HERO, {
    wear: KID,
    look: p.look,
    step: p.moving ? Math.sin(now / (p.running ? 48 : 75)) : p.fly != null ? 0.8 : 0,
    back: p.back ?? false,
    blink: p.dizzy ?? false,
  });
  if (p.scarf) {
    box(g, -8.5, -7.5, 17, 4.6, 2.3, '#e03131');
    g.fillStyle = '#c92a2a';
    g.beginPath();
    g.moveTo(-p.look * 7, -6);
    g.lineTo(-p.look * 18, -4 + Math.sin(now / 110) * 3);
    g.lineTo(-p.look * 17, 1 + Math.sin(now / 110) * 3);
    g.lineTo(-p.look * 6, -3);
    g.fill();
  }
  if (p.hat) drawTopHat(g, 0, -27, 0.9);
  g.restore();
  if (p.cast != null) rod();
  if (p.swing != null) drawBat(g, me.x, me.y - UP - lift, p.look, p.swing);
  if (p.dizzy)
    for (let i = 0; i < 3; i++) {
      const a = now / 240 + (i * TAU) / 3;
      star(g, me.x + Math.cos(a) * 14, me.y - 40 - lift + Math.sin(a) * 5, 4);
    }
}
/** 막대기로 톡 치는 반달 */
function drawBat(g: Ctx, x: number, y: number, look: number, q: number) {
  const a = (look > 0 ? 0 : Math.PI) + look * (-1.5 + q * 2.6);
  g.strokeStyle = `rgba(255,255,255,${0.75 * (1 - q)})`;
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(x, y, 29, a - look * 0.9, a, look < 0);
  g.stroke();
  g.strokeStyle = '#a5813f';
  g.lineWidth = 3.4;
  g.beginPath();
  g.moveTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7);
  g.lineTo(x + Math.cos(a) * 31, y + Math.sin(a) * 31);
  g.stroke();
}
export function star(g: Ctx, x: number, y: number, r: number, color = '#ffd43b') {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const far = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  g.fill();
}
/** 놋빛 갈고리. dir은 끝이 향한 쪽 */
export function drawBarb(g: Ctx, x: number, y: number, dir: number, k = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(dir - Math.PI / 2);
  g.scale(k, k);
  g.lineCap = 'round';
  for (const [color, wide] of [
    ['#5c3d12', 4.4],
    ['#f2c14e', 2.4],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.beginPath();
    g.moveTo(0, -5);
    g.lineTo(0, 2);
    g.arc(-3.4, 2, 3.4, 0, Math.PI * 0.95);
    g.lineTo(-6.4, -0.5);
    g.stroke();
  }
  g.restore();
}
/** 나갈 때는 처지고, 걸리면 곧다 */
export function drawLine(g: Ctx, l: Line, from: Point, lift = 8) {
  const tip = { x: l.tip.x, y: l.tip.y - lift };
  const slack = l.stage === 'out' || l.stage === 'back' ? 6 : 0;
  const mid = { x: (from.x + tip.x) / 2, y: (from.y + tip.y) / 2 + slack * 2 };
  for (const [color, wide] of [
    ['rgba(50,40,30,0.55)', 3.4],
    ['#ffffff', 1.6],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
    g.stroke();
  }
  drawBarb(g, tip.x, tip.y, Math.atan2(tip.y - from.y, tip.x - from.x));
}
/** 톡 누르면 걸릴 것의 빛 */
export function drawGlow(g: Ctx, c: Pick<Catch, 'x' | 'y' | 'r'>, now: number, lift = 8) {
  const r = c.r + 7 + Math.sin(now / 130) * 1.6;
  for (const [color, wide] of [
    ['rgba(80,50,0,0.5)', 5],
    ['#ffe27a', 2.6],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.beginPath();
    g.arc(c.x, c.y - lift, r, 0, TAU);
    g.stroke();
  }
}
/** 겨누는 줄기 */
export function drawBeam(g: Ctx, me: Point, dir: number, reach: number, half: number) {
  g.save();
  g.translate(me.x, me.y - 8);
  g.rotate(dir);
  const fade = g.createLinearGradient(12, 0, reach, 0);
  fade.addColorStop(0, 'rgba(255,240,170,0.65)');
  fade.addColorStop(1, 'rgba(255,240,170,0.08)');
  g.fillStyle = fade;
  g.fillRect(14, -half - 3, reach - 14, half * 2 + 6);
  g.restore();
}
/** 팽팽할 때: 옆으로 밀면 휘두른다 */
export function drawArrows(g: Ctx, me: Point, dir: number, now: number) {
  const k = Math.sin(now / 90) * 4;
  for (const s of [-1, 1]) {
    const a = dir + (s * Math.PI) / 2;
    const [x, y] = [me.x + Math.cos(a) * (38 + k), me.y - 10 + Math.sin(a) * (38 + k)];
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = '#fff3bf';
    g.strokeStyle = '#5c3d12';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(11, 0);
    g.lineTo(-3, -9);
    g.lineTo(-3, -4);
    g.lineTo(-12, -4);
    g.lineTo(-12, 4);
    g.lineTo(-3, 4);
    g.lineTo(-3, 9);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }
}
/** 휘두른 자리의 반달 먼지 */
export function drawSweep(g: Ctx, me: Point, l: Line, r: number) {
  const a = Math.atan2(l.tip.y - me.y, l.tip.x - me.x);
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = `rgba(255,248,225,${0.5 * (1 - i / 7)})`;
    g.lineWidth = r * 1.5 * (1 - i / 9);
    g.beginPath();
    const b = a - l.side * i * 0.17;
    g.arc(me.x, me.y - 8, Math.hypot(l.tip.x - me.x, l.tip.y - me.y), b - 0.09, b + 0.09);
    g.stroke();
  }
}
/** 두부 장수의 갓 */
export function drawTopHat(g: Ctx, x: number, y: number, k = 1) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#26231f';
  g.strokeStyle = '#6b6257';
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(0, 4, 15, 3.8, 0, 0, TAU);
  g.fill();
  g.stroke();
  box(g, -5.8, -7, 11.6, 11, 2, '#26231f');
  g.fillStyle = '#e03131';
  g.fillRect(-5.8, 0, 11.6, 2.4);
  g.restore();
}
/** 넉살의 부채. open 0~1 */
export function drawFan(g: Ctx, x: number, y: number, dir: number, k = 1, open = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(dir);
  g.scale(k, k);
  const half = 1.05 * open;
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, 15, -Math.PI / 2 - half, -Math.PI / 2 + half);
  g.closePath();
  g.fillStyle = '#fff6e0';
  g.fill();
  g.strokeStyle = '#7a3f2a';
  g.lineWidth = 1.4;
  g.stroke();
  g.beginPath();
  for (let i = -2; i <= 2; i++) {
    const a = -Math.PI / 2 + (i / 2.4) * half;
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
  }
  g.lineWidth = 0.9;
  g.stroke();
  disc(g, 0, -9, 3.2, '#e03131');
  g.restore();
}
export function drawPersimmon(g: Ctx, x: number, y: number, k = 1) {
  disc(g, x, y, 7 * k, '#f08c2e');
  disc(g, x - 2 * k, y - 2 * k, 2 * k, '#ffc078');
  g.fillStyle = '#4c7a34';
  g.beginPath();
  g.ellipse(x, y - 6 * k, 5 * k, 2 * k, 0, 0, TAU);
  g.fill();
}
/** 얼굴에서 터진 감 */
export function drawSplat(g: Ctx, x: number, y: number, k: number) {
  g.globalAlpha = k;
  for (const [dx, dy, r] of [
    [0, 0, 7],
    [-7, 3, 3.5],
    [7, 1, 4],
    [2, 7, 4.5],
    [-3, 11, 2.6],
    [4, -6, 3],
  ] as const)
    disc(g, x + dx, y + dy, r, '#f08c2e');
  g.globalAlpha = 1;
}
