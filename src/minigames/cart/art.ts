/** 수레·보따리·삼 형제의 그림(M9-84). 판정은 world.ts */
import type { Look } from '../../data/schema';
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { dirAt, middle, type Course } from './course';
import type { Thief } from './world';

const TAU = Math.PI * 2;
export const CLOTHS = ['#c94f4f', '#3f8f6f', '#4b6a8a', '#c98a3a', '#7a4f8a'] as const;
/** 한 층의 높이. 옆으로 밀리는 것은 11을 곱한다(막대 없이 이것만으로 기운 줄 안다) */
const LAYER = 9;

/** 매듭 묶은 보따리. 가운데가 (0,0). mark = 안에 든 물건 */
export function drawBundle(g: Ctx, id: number, k = 1, mark?: string): void {
  const color = CLOTHS[id % CLOTHS.length]!;
  const [w, h] = [28 * k, 20 * k];
  g.fillStyle = color;
  g.strokeStyle = 'rgba(50,30,20,0.55)';
  g.lineWidth = 1.6 * k;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, 7 * k);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath();
  g.roundRect(-w / 2 + 3 * k, -h / 2 + 2.5 * k, w - 6 * k, 5 * k, 3 * k);
  g.fill();
  // 매듭
  g.fillStyle = color;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * 5 * k, -h / 2 - 2 * k, 5.5 * k, 3 * k, s * 0.5, 0, TAU);
    g.fill();
    g.stroke();
  }
  g.fillStyle = '#fff6e0';
  g.beginPath();
  g.arc(0, -h / 2, 2.4 * k, 0, TAU);
  g.fill();
  if (!mark) return;
  g.beginPath();
  g.arc(0, k, 8.5 * k, 0, TAU);
  g.fill();
  textAt(g, mark, 0, 1.5 * k, 12 * k, '#000', false);
}

export function drawBell(g: Ctx, k = 1): void {
  g.fillStyle = '#b8862f';
  g.strokeStyle = '#6e4d14';
  g.lineWidth = 2 * k;
  g.beginPath();
  g.moveTo(-15 * k, 12 * k);
  g.quadraticCurveTo(-14 * k, -16 * k, 0, -17 * k);
  g.quadraticCurveTo(14 * k, -16 * k, 15 * k, 12 * k);
  g.closePath();
  g.fill();
  g.stroke();
  g.strokeStyle = '#e7bd62';
  g.beginPath();
  g.moveTo(-14 * k, 5 * k);
  g.lineTo(14 * k, 5 * k);
  g.stroke();
}

export interface CartLook {
  axle: Point;
  dir: number;
  tilt: number;
  rolled: number;
  stack: readonly number[];
  /** 지금 튀어 오르는 것(돌부리) */
  hop: number;
  /** 누가 맨 위 것을 잡고 낑낑댄다 */
  tugged: boolean;
  wagon: boolean;
  bell: boolean;
  now: number;
  /** 보따리에 든 물건의 그림 */
  mark: (id: number) => string | undefined;
}

/** 수레의 맨 위 자리(던져 올린 것이 닿는 곳) */
export function topOf(c: Pick<CartLook, 'axle' | 'dir' | 'tilt' | 'wagon'>, layer: number): Point {
  const lean = Math.sin((c.tilt * Math.PI) / 180) * 11 * layer * 1.4;
  return {
    x: c.axle.x + Math.sin(c.dir) * lean,
    y: c.axle.y - Math.cos(c.dir) * lean - 9 - layer * LAYER - (c.wagon ? 16 : 0),
  };
}

export function drawCart(g: Ctx, c: CartLook): void {
  const { axle, dir, now } = c;
  const [long, wide] = c.wagon ? [54, 34] : [38, 26];
  g.fillStyle = 'rgba(60,50,20,0.25)';
  g.beginPath();
  g.ellipse(axle.x, axle.y + 5, c.wagon ? 32 : 25, c.wagon ? 24 : 19, 0, 0, TAU);
  g.fill();
  g.save();
  g.translate(axle.x, axle.y - c.hop);
  g.rotate(dir);
  // 채
  g.strokeStyle = '#7d5128';
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(long / 2 - 4, s * 9);
    g.lineTo(long / 2 + 21, s * 7);
  }
  g.stroke();
  // 바퀴
  for (const s of [-1, 1]) {
    const y = s * (wide / 2 + 3);
    g.fillStyle = '#5b3a1c';
    g.beginPath();
    g.ellipse(0, y, 13, 5, 0, 0, TAU);
    g.fill();
    g.strokeStyle = '#c99a5b';
    g.lineWidth = 1.8;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const x = Math.cos(c.rolled / 13 + (i * Math.PI) / 4) * 11;
      g.moveTo(x, y - 3.5);
      g.lineTo(x, y + 3.5);
    }
    g.stroke();
  }
  g.fillStyle = '#a9743f';
  g.strokeStyle = '#6b4520';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(-long / 2, -wide / 2, long, wide, 4);
  g.fill();
  g.stroke();
  g.beginPath();
  for (const k of [-0.25, 0, 0.25]) {
    g.moveTo(k * long, -wide / 2 + 1);
    g.lineTo(k * long, wide / 2 - 1);
  }
  g.stroke();
  g.restore();

  if (c.bell) {
    g.save();
    g.translate(axle.x, axle.y - 12 - c.hop);
    drawBell(g, 1.1);
    g.restore();
  }
  const last = c.stack.length - 1;
  for (const [i, id] of c.stack.entries()) {
    const p = topOf(c, i);
    const tug = c.tugged && i === last ? Math.sin(now / 28) * 3 : 0;
    const creak = Math.abs(c.tilt) > 20 ? Math.sin(now / 24 + i) * 1.4 : 0;
    g.save();
    g.translate(p.x + tug + creak, p.y - c.hop * (1 + i * 0.12) - Math.abs(tug) * 0.8);
    const turn = (c.tilt * (i === last ? 0.5 : 0.25) * Math.PI) / 180;
    g.rotate(Math.sin(dir) * turn);
    drawBundle(g, id, 1, c.mark(id));
    g.restore();
  }
  if (c.wagon) {
    // 덮개 살 셋
    g.save();
    g.translate(axle.x, axle.y - 20);
    g.strokeStyle = 'rgba(255,246,224,0.6)';
    g.lineWidth = 3;
    for (const k of [-0.36, 0, 0.36]) {
      const [x, y] = [Math.cos(dir) * k * long, Math.sin(dir) * k * long];
      const [sx, sy] = [Math.sin(dir) * 22, -Math.cos(dir) * 22];
      g.beginPath();
      g.moveTo(x - sx, y - sy + 14);
      g.quadraticCurveTo(x, y - 92, x + sx, y + sy + 14);
      g.stroke();
    }
    g.restore();
  }
}

/** 길 위의 것: 돌부리, 널빤지, 진창, 오르막·내리막의 쐐기 */
export function drawRough(g: Ctx, course: Course): void {
  for (const zone of course.mud) {
    const m = middle(zone);
    g.save();
    g.translate(m.x, m.y);
    // 길을 가로질러 퍼진다
    if (Math.abs(Math.cos(dirAt(course, zone))) > 0.5) g.rotate(Math.PI / 2);
    g.fillStyle = '#8a6a45';
    g.beginPath();
    g.ellipse(0, 0, 50, 28, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#775836';
    for (const [x, y, r] of [
      [-22, -6, 15],
      [14, 6, 18],
      [30, -9, 9],
      [-8, 12, 9],
    ] as const) {
      g.beginPath();
      g.ellipse(x, y, r, r * 0.5, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  g.strokeStyle = 'rgba(90,60,30,0.55)';
  g.lineWidth = 2;
  for (const zone of course.bridges) {
    g.beginPath();
    if (Math.abs(Math.cos(dirAt(course, zone))) > 0.5)
      for (let x = zone.x0 + 13; x < zone.x1; x += 13) {
        g.moveTo(x, zone.y0 + 2);
        g.lineTo(x, zone.y1 - 2);
      }
    else
      for (let y = zone.y0 + 13; y < zone.y1; y += 13) {
        g.moveTo(zone.x0 + 2, y);
        g.lineTo(zone.x1 - 2, y);
      }
    g.stroke();
  }
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(120,85,45,0.5)';
  // 쐐기는 높은 쪽을 가리킨다
  for (const [zones, turn] of [
    [course.up, 0],
    [course.down, Math.PI],
  ] as const)
    for (const zone of zones) {
      const m = middle(zone);
      const dir = dirAt(course, zone);
      const long = Math.abs(Math.cos(dir)) > 0.5 ? zone.x1 - zone.x0 : zone.y1 - zone.y0;
      g.save();
      g.translate(m.x, m.y);
      g.rotate(dir + turn);
      g.beginPath();
      for (let x = -long / 2 + 16; x < long / 2; x += 26) {
        g.moveTo(x - 5, -13);
        g.lineTo(x + 5, 0);
        g.lineTo(x - 5, 13);
      }
      g.stroke();
      g.restore();
    }
  for (const { x, y } of course.stones) {
    shadow(g, x, y + 4, 12);
    g.fillStyle = '#8d8a82';
    g.beginPath();
    g.moveTo(x - 11, y + 5);
    g.lineTo(x - 7, y - 6);
    g.lineTo(x + 2, y - 9);
    g.lineTo(x + 10, y - 2);
    g.lineTo(x + 11, y + 5);
    g.closePath();
    g.fill();
    g.fillStyle = '#b5b2a8';
    g.beginPath();
    g.moveTo(x - 6, y - 5);
    g.lineTo(x + 2, y - 8);
    g.lineTo(x + 4, y - 3);
    g.lineTo(x - 4, y - 1);
    g.fill();
  }
}

/** 도적 삼 형제: 맏이 덥석, 둘째 살금, 막내 꾸벅 */
export const LOOKS: Record<Thief['who'], { look: Look; sx: number; sy: number }> = {
  deop: { look: { shirt: '#7a4f3a', hat: 'none', beard: true }, sx: 1.4, sy: 1.25 },
  sal: { look: { shirt: '#4f6b3a', hat: 'scarf' }, sx: 0.85, sy: 1.15 },
  kku: { look: { shirt: '#6a5a7a', hat: 'none' }, sx: 0.9, sy: 0.85 },
};

export function drawThief(g: Ctx, th: Thief, now: number): void {
  const { look, sx, sy } = LOOKS[th.who];
  const { mode } = th;
  const goes =
    (mode === 'come' || mode === 'haul' || mode === 'flee' || mode === 'push') && !th.nap;
  const pace = th.who === 'sal' ? 45 : 90;
  const step = goes ? Math.sin(now / pace) : mode === 'bit' ? Math.sin(now / 40) : 0;
  const sway = th.who === 'deop' && goes ? Math.sin(now / 90) * 3 : 0;
  const nod = th.who === 'kku' ? Math.max(0, Math.sin((now / 1200) * TAU)) * 2 : 0;
  shadow(g, th.x, th.y + 14 * sy, 12 * sx);
  g.save();
  g.translate(
    th.x + sway + (mode === 'bit' || mode === 'grab' ? Math.sin(now / 30) * 1.6 : 0),
    th.y,
  );
  if (mode === 'fly' && th.body) {
    g.rotate(th.body.turned);
    // 팔을 벌리고 난다
    g.strokeStyle = look.shirt;
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-22, -10);
    g.lineTo(22, -10);
    g.stroke();
  }
  // 납작 엎드려 절한다 / 등을 숙이고 민다
  const deep = mode === 'bow' ? 0.5 + Math.abs(Math.sin(now / 260)) * 0.12 : 1;
  if (mode === 'bow') g.translate(0, 9);
  if (mode === 'push') g.rotate(Math.cos(th.dir) * 0.35);
  g.scale(sx * (mode === 'bow' ? 1.15 : 1), sy * deep);
  g.translate(0, nod);
  drawFigure(g, look, {
    look: Math.cos(th.dir),
    step,
    blink: th.nap || (th.who === 'kku' && Math.floor(now / 160) % 3 > 0) || mode === 'fly',
  });
  g.restore();
  if (mode === 'windup' || (th.who === 'deop' && !['fly', 'flee', 'bow', 'push'].includes(mode))) {
    // 몽둥이
    const k = mode === 'windup' ? 1 - Math.max(0, (th.until - now) / 700) : 0;
    g.save();
    g.translate(th.x + 13, th.y - 4);
    g.rotate(mode === 'windup' ? -0.6 - k * 1.1 : 0.35);
    g.strokeStyle = '#6b4520';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -26);
    g.stroke();
    g.restore();
  }
  if (mode === 'dizzy') {
    for (let i = 0; i < 3; i++) {
      const a = now / 220 + (i * TAU) / 3;
      textAt(g, '★', th.x + Math.cos(a) * 15, th.y - 30 * sy + Math.sin(a) * 5, 12, '#f5b301');
    }
  }
  if (th.nap) textAt(g, 'z', th.x + 12 + Math.sin(now / 200) * 2, th.y - 30, 15, '#4b6a8a');
  if (mode === 'flee' || mode === 'bow')
    for (const s of [-1, 1]) {
      g.fillStyle = '#74c0fc';
      g.beginPath();
      g.arc(th.x + s * (8 + ((now / 60 + s) % 5)), th.y - 18, 2.4, 0, TAU);
      g.fill();
    }
}

/** 날아간 놈의 뒤에 남는 할퀸 자국 셋 */
export function drawClaw(g: Ctx, x: number, y: number, k: number): void {
  if (k >= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(-0.6);
  g.globalAlpha = 1 - k;
  g.strokeStyle = '#ffffff';
  g.lineCap = 'round';
  for (const s of [-13, 0, 13]) {
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(s - 4, -30);
    g.quadraticCurveTo(s + 7, 0, s - 4, -30 + 60 * Math.min(1, k * 4));
    g.stroke();
  }
  g.restore();
  g.globalAlpha = 1;
}

/** 옆에서 본 수레(싣는 자리와 장) */
export function drawSideCart(g: Ctx, x: number, y: number, rolled = 0): void {
  shadow(g, x, y + 32, 74);
  g.strokeStyle = '#7d5128';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 50, y + 2);
  g.lineTo(x - 108, y + 10);
  g.stroke();
  g.fillStyle = '#a9743f';
  g.strokeStyle = '#6b4520';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(x - 58, y - 8, 116, 18, 5);
  g.fill();
  g.stroke();
  g.fillStyle = '#5b3a1c';
  g.beginPath();
  g.arc(x, y + 14, 24, 0, TAU);
  g.fill();
  g.fillStyle = '#c99a5b';
  g.beginPath();
  g.arc(x, y + 14, 18, 0, TAU);
  g.fill();
  g.strokeStyle = '#5b3a1c';
  g.lineWidth = 4;
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = rolled + (i * Math.PI) / 4;
    g.moveTo(x - Math.cos(a) * 20, y + 14 - Math.sin(a) * 20);
    g.lineTo(x + Math.cos(a) * 20, y + 14 + Math.sin(a) * 20);
  }
  g.stroke();
}
