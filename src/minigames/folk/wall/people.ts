/** 곶감 서리에 나오는 사람들의 그림(M9-91): 돌쇠, 포졸, 순라꾼, 원님. 원점은 `drawFigure`와 같다 */
import type { Look } from '../../../data/schema';
import { drawFigure, HERO, shadow, type Ctx, type FigurePose } from '../../../gfx/figure';

export const DOL: Look = { shirt: '#8a7a5a', hat: 'scarf' };
const GUARD: Look = { shirt: '#3b4152', hat: 'none' };
const LORD: Look = { shirt: '#f4efe2', hat: 'none', beard: true };
export const FRUIT = '#e8752a';
/** 돌쇠의 손은 곱다 */
export const FINE_HAND = '#fdeadb';
const SKIN = '#f7d9b9';

const dot = (g: Ctx, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};
export function drawFruit(g: Ctx, x: number, y: number, r: number): void {
  dot(g, x, y, r, FRUIT);
  dot(g, x - r * 0.3, y - r * 0.35, r * 0.34, '#ffb46b');
  g.fillStyle = '#5b4a2a';
  g.fillRect(x - r * 0.35, y - r * 1.1, r * 0.7, r * 0.4);
}
/** 실에 꿴 곶감 한 줄 */
export function drawString(g: Ctx, x: number, top: number, sway: number, n = 5): void {
  g.strokeStyle = '#cbb68b';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x, top);
  g.quadraticCurveTo(x, top + 40, x + sway, top + 26 + n * 12);
  g.stroke();
  for (let i = 0; i < n; i++) {
    const k = (i + 1) / n;
    drawFruit(g, x + sway * k * k, top + 28 + i * 12, 5.6);
  }
}
/** 목에 건 줄들. 많아지면 얼굴이 묻힌다 */
export function drawNecklace(g: Ctx, got: number, bounce: number): void {
  for (let i = 0; i < got; i++) {
    const y = -2.5 - i * 2.2 + Math.sin(bounce + i) * (bounce ? 0.7 : 0);
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.08 + (k / 6) * 0.84);
      drawFruit(g, Math.cos(a) * (9.4 - i * 0.12), y + Math.sin(a) * 4.4, 2.25);
    }
  }
}
/** 장승 얼굴: 눈을 부릅뜨고 이를 드러낸다 */
export function drawTotem(g: Ctx): void {
  for (const x of [-3.4, 3.4]) {
    dot(g, x, -14, 3.1, '#fff');
    dot(g, x, -14, 1.3, '#26211c');
  }
  g.fillStyle = '#7c2f24';
  g.beginPath();
  g.roundRect(-4.6, -10.2, 9.2, 4, 1.4);
  g.fill();
  g.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) g.fillRect(-4 + i * 2.1, -9.9, 1.7, 3.3);
}
/** 바지 밑으로 비치는 비단 버선 */
export function drawSock(g: Ctx, x: number, y: number, dir: number, k = 1): void {
  g.fillStyle = '#f4eef8';
  g.beginPath();
  g.roundRect(x - 2.6 * k, y - 2.2 * k, 5.2 * k, 3.4 * k, 1.5 * k);
  g.fill();
  dot(g, x + dir * 2.6 * k, y - 0.2 * k, 1.1 * k, '#8d4fa8');
}

export interface DolPose extends FigurePose {
  got: number;
  /** 뛸 때 곶감이 출렁인다 */
  bounce?: number;
  totem?: boolean;
}
export function drawDol(g: Ctx, pose: DolPose): void {
  drawFigure(g, DOL, pose);
  const step = pose.step ?? 0;
  const dir = pose.look ?? 1;
  drawSock(g, -4, 14.6 - Math.max(0, step) * 5, dir * 0.8);
  drawSock(g, 4, 14.6 - Math.max(0, -step) * 5, dir * 0.8);
  if (pose.totem) drawTotem(g);
  if (!pose.back) drawNecklace(g, pose.got, pose.bounce ?? 0);
}

export function drawGuard(g: Ctx, pose: FigurePose & { club?: number; hat?: boolean }): void {
  const dir = Math.sign(pose.look ?? 1) || 1;
  drawFigure(g, GUARD, pose);
  g.fillStyle = '#c23b34';
  g.fillRect(-9, 2, 18, 2.8);
  if (pose.hat !== false) drawFelt(g);
  // 육모방망이
  g.save();
  g.translate(dir * 11, 0);
  g.rotate(dir * (0.5 + (pose.club ?? 0)));
  g.fillStyle = '#7a4a2a';
  g.beginPath();
  g.roundRect(-1.8, -15, 3.6, 17, 1.6);
  g.fill();
  g.restore();
  dot(g, dir * 11, 0.5, 2.6, SKIN);
}
/** 검은 벙거지에 붉은 술 */
export function drawFelt(g: Ctx): void {
  g.fillStyle = '#1d1c22';
  g.beginPath();
  g.ellipse(0, -18.5, 13.5, 3.6, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(0, -19.5, 7.4, Math.PI, 0);
  g.fill();
  g.strokeStyle = '#d8433b';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -26.5);
  g.quadraticCurveTo(7, -29, 9, -22);
  g.stroke();
}
export function drawLantern(g: Ctx, x: number, y: number, k = 1): void {
  g.strokeStyle = '#5b4a35';
  g.lineWidth = 1.6 * k;
  g.beginPath();
  g.moveTo(x, y - 9 * k);
  g.lineTo(x, y - 5 * k);
  g.stroke();
  dot(g, x, y, 11 * k, 'rgba(255,214,110,0.28)');
  g.fillStyle = '#ffd66e';
  g.beginPath();
  g.roundRect(x - 4 * k, y - 5 * k, 8 * k, 10 * k, 2 * k);
  g.fill();
  g.fillStyle = '#8c3a2c';
  g.fillRect(x - 4 * k, y - 5.6 * k, 8 * k, 1.6 * k);
  g.fillRect(x - 4 * k, y + 4 * k, 8 * k, 1.6 * k);
}
/** 잠옷 바람의 원님: 상투에 한쪽 버선 */
export function drawLord(g: Ctx, pose: FigurePose & { glad?: boolean }): void {
  drawFigure(g, LORD, pose);
  const step = pose.step ?? 0;
  g.fillStyle = '#f4efe2';
  g.beginPath();
  g.roundRect(-10, 1, 20, 11, 4);
  g.fill();
  g.fillStyle = '#fff';
  g.fillRect(1.5, 11 - Math.max(0, -step) * 5, 5.5, 4);
  // 상투
  g.fillStyle = '#3b2f26';
  g.beginPath();
  g.roundRect(-2.6, -28, 5.2, 7, 2.4);
  g.fill();
  g.fillStyle = '#c9a35a';
  g.fillRect(-3.4, -23.4, 6.8, 1.6);
  if (!pose.glad) return;
  // 웃는 눈
  const e = (pose.look ?? 0) * 2.5;
  g.fillStyle = SKIN;
  g.fillRect(e - 4.4, -15, 9, 4.2);
  g.strokeStyle = '#333';
  g.lineWidth = 1.2;
  for (const x of [-2.6, 2.4]) {
    g.beginPath();
    g.arc(e + x, -12.4, 1.7, Math.PI, 0);
    g.stroke();
  }
}

/** 삽살개: 눈이 털에 묻혔다. dir은 머리가 가는 쪽 */
export function drawShaggy(g: Ctx, dir: number, t: number, sniff: boolean, moving: boolean): void {
  g.save();
  g.scale(dir, 1);
  const wag = Math.sin(t * 9) * 4;
  g.lineCap = 'round';
  g.strokeStyle = '#b9ae98';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-15, -6);
  g.quadraticCurveTo(-23, -14, -20 + wag, -21);
  g.stroke();
  g.lineWidth = 5.5;
  for (const [x, k] of [
    [-10, 0],
    [-5, 1],
    [6, 1],
    [11, 0],
  ] as const) {
    const lift = moving ? Math.max(0, Math.sin(t * 16 + k * Math.PI)) * 4 : 0;
    g.beginPath();
    g.moveTo(x, 2);
    g.lineTo(x, 12 - lift);
    g.stroke();
  }
  g.fillStyle = '#d6ccb6';
  g.beginPath();
  g.ellipse(0, -3, 17, 10, 0, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 7; i++) dot(g, -14 + i * 4.6, 4 + (i % 2) * 2, 3.6, '#d6ccb6');
  const hy = sniff ? 1 + Math.sin(t * 14) : -12;
  const hx = sniff ? 19 : 15;
  dot(g, hx, hy, 9, '#e4dbc7');
  dot(g, hx - 7, hy + 2, 5, '#c4b89f');
  dot(g, hx - 1, hy - 4, 5.5, '#e4dbc7');
  dot(g, hx + 3, hy - 3, 5, '#e4dbc7');
  dot(g, hx + 9, hy + 2, 2.6, '#2b2520');
  g.restore();
}

/** 누운 사람: 벙거지는 날아갔다 */
export function drawFallen(g: Ctx, draw: () => void, t: number, dir: number): void {
  shadow(g, 0, 6, 15);
  g.save();
  g.rotate((dir * Math.PI) / 2);
  draw();
  g.restore();
  for (let i = 0; i < 3; i++) {
    const a = t * 5 + (i * Math.PI * 2) / 3;
    dot(g, -dir * -14 + Math.cos(a) * 9, -14 + Math.sin(a) * 3.5, 1.8, '#ffd43b');
  }
}

/** 발 넷 난 항아리. step이 0이면 발이 쏙 들어간다 */
export function drawOurJar(
  g: Ctx,
  o: { step: number; walking: boolean; peek: boolean; t: number },
) {
  shadow(g, 0, 24, 24);
  if (o.walking)
    for (const [i, x] of [-15, -6, 5, 14].entries()) {
      const lift = Math.max(0, Math.sin(o.step + (i % 2) * Math.PI)) * 6;
      if (i % 2) drawSock(g, x, 24 - lift, 1, 1.7);
      else {
        g.fillStyle = '#b98d4a';
        g.beginPath();
        g.roundRect(x - 5, 20 - lift, 10, 6, 3);
        g.fill();
      }
    }
  g.save();
  g.translate(0, o.walking ? -3 - Math.abs(Math.sin(o.step)) * 2 : 0);
  g.rotate(o.walking ? Math.sin(o.step) * 0.06 : 0);
  drawJar(g, o.peek ? 5 : 0, '#7d5636');
  if (o.peek) {
    // 틈으로 눈 넷
    for (const [i, x] of [-11, -4, 5, 12].entries()) {
      if ((o.t * 1.3 + (i > 1 ? 0.7 : 0)) % 2.1 < 0.14) continue;
      dot(g, x, -17.5, 2, '#fff');
      dot(g, x, -17.5, 0.9, '#111');
    }
  }
  g.restore();
}
/** 항아리. lift만큼 뚜껑이 들린다 */
export function drawJar(g: Ctx, lift = 0, tone = '#5a3f2e'): void {
  g.fillStyle = tone;
  g.beginPath();
  g.moveTo(-15, -20);
  g.bezierCurveTo(-30, -8, -26, 16, -14, 24);
  g.lineTo(14, 24);
  g.bezierCurveTo(26, 16, 30, -8, 15, -20);
  g.fill();
  if (lift > 0) {
    g.fillStyle = '#15100c';
    g.beginPath();
    g.ellipse(0, -19, 16, 5 + lift * 0.3, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(255,235,205,0.35)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-17, -8);
  g.quadraticCurveTo(-21, 2, -16, 12);
  g.stroke();
  g.save();
  g.translate(0, -lift * 1.4);
  g.fillStyle = '#6d4d38';
  g.beginPath();
  g.ellipse(0, -21, 19, 5.5, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(0, -24, 13, 4.5, 0, 0, Math.PI * 2);
  g.fill();
  dot(g, 0, -28, 3, '#7d5b44');
  g.restore();
}

const limb = (g: Ctx, color: string, w: number, ...p: (readonly [number, number])[]) => {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (const [i, [x, y]] of p.entries()) i ? g.lineTo(x, y) : g.moveTo(x, y);
  g.stroke();
};

/** 목말의 크기: 나는 2배, 돌쇠는 1.8배 */
const ME = 2;
const UP = 1.8;
const LEG = 54;
export interface PairPose {
  /** 도 */
  tilt: number;
  squat: number;
  got: number;
  /** 딴 만큼 0~1 */
  hold: number;
  /** 손이 닿는 곳(발끝에서 잰 자리). 없으면 허공을 휘젓는다 */
  target: { x: number; y: number } | null;
  glow: boolean;
  totem: boolean;
  step: number;
  t: number;
  calm: boolean;
}
/** 목말 탄 둘. 원점은 내 발끝이고, 둘이 한 몸처럼 그 점을 축으로 돈다 */
export function drawPair(g: Ctx, o: PairPose): void {
  const a = (o.tilt * Math.PI) / 180;
  const shake = o.calm || o.squat > 0 ? 0 : o.tilt > 20 ? 3 : o.tilt > 15 ? 1 : 0;
  g.save();
  g.translate(Math.sin(o.t * 47) * shake * 0.6, 0);
  g.rotate(a);
  const low = 1 - 0.3 * o.squat;
  // 나
  g.save();
  g.scale(ME, ME * low);
  g.translate(0, -14);
  drawFigure(g, HERO, { look: 0.3, step: o.step });
  if (o.totem) drawTotem(g);
  g.restore();
  const shoulder = -42 * low;
  const leg = LEG * (1 - 0.72 * o.squat);
  const hip = shoulder - leg;
  const knee = o.tilt > 15 && !o.calm ? Math.sin(o.t * 38) * shake : 0;
  for (const s of [-1, 1]) {
    // 돌쇠의 다리와 버선, 발목을 쥔 내 손
    limb(
      g,
      '#5d4c36',
      8,
      [s * 8, hip],
      [s * (13 + o.squat * 9) + knee, (hip + shoulder) / 2],
      [s * 16, shoulder - 5],
    );
    drawSock(g, s * 16, shoulder - 3, 1, 1.8);
    limb(g, '#2f6f8f', 7, [s * 19, shoulder + 14], [s * 25, shoulder + 2]);
    limb(g, SKIN, 6, [s * 25, shoulder + 1], [s * 19, shoulder - 7]);
  }
  g.save();
  g.translate(0, hip - 8 * UP);
  // 기울수록 왼팔이 벌어진다
  const wide = Math.min(1, o.tilt / 18);
  const flap = o.tilt > 15 && !o.calm ? Math.sin(o.t * 22) * 9 : 0;
  if (!o.totem) {
    limb(g, DOL.shirt, 7, [-14, -5], [-24 - wide * 8, 2 - wide * 14 + flap * 0.5]);
    limb(
      g,
      FINE_HAND,
      6,
      [-24 - wide * 8, 2 - wide * 14 + flap * 0.5],
      [-29 - wide * 12, -2 - wide * 20 + flap],
    );
  }
  g.save();
  g.scale(UP, UP);
  // 다리는 따로 그렸으니 허리 위만
  g.beginPath();
  g.rect(-40, -50, 80, 60);
  g.clip();
  drawFigure(g, DOL, { look: 1 });
  if (o.totem) drawTotem(g);
  drawNecklace(g, o.got, o.step ? o.t * 9 : 0);
  g.restore();
  if (!o.totem) {
    const from = [14, -7] as const;
    let hand: readonly [number, number] = [
      34 + (o.calm ? 0 : Math.sin(o.t * 6) * 4),
      -40 + (o.calm ? 0 : Math.cos(o.t * 6) * 3),
    ];
    if (o.target) {
      // 돌아간 몸에서 본 자리로
      const { x, y } = o.target;
      hand = [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a) - hip + 8 * UP];
    }
    const elbow = [(from[0] + hand[0]) / 2 + 5, (from[1] + hand[1]) / 2 + 3] as const;
    limb(g, DOL.shirt, 7, from, elbow);
    limb(g, FINE_HAND, 5.5, elbow, hand);
    drawHand(g, hand[0], hand[1], o.hold, o.glow);
  }
  g.restore();
  g.restore();
}
/** 손가락 다섯. 채워지는 만큼 하나씩 곶감을 감싼다 */
function drawHand(g: Ctx, x: number, y: number, hold: number, glow: boolean): void {
  if (glow) dot(g, x, y - 3, 13, 'rgba(255,255,255,0.35)');
  dot(g, x, y, 5, FINE_HAND);
  const done = Math.floor(hold * 5 + 0.001);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.42;
    const tip = [x + Math.cos(a) * 12, y + Math.sin(a) * 12] as const;
    if (i < done)
      limb(g, '#ffffff', 3.4, [x + Math.cos(a) * 5, y + Math.sin(a) * 5], tip, [
        x + Math.cos(a) * 6 + (2 - i) * 2.4,
        y - 13,
      ]);
    else limb(g, glow ? '#ffffff' : FINE_HAND, 2.6, [x, y], tip);
  }
}
export { SKIN, shadow };
