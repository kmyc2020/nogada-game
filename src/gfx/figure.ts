/**
 * 사람 그림: 전투·마을·장소 창이 함께 쓰는 아주 간단한 2D 캐릭터.
 * 원점은 몸 가운데, 발끝은 약 +14, 모자 꼭대기는 약 -27.
 */
import type { Look } from '../data/schema';

export type Ctx = CanvasRenderingContext2D;

/** 주인공: 밀짚모자에 파란 저고리 */
export const HERO: Look = { shirt: '#2f6f8f', hat: 'straw' };

/** 다섯 문을 잇달아 이긴 이의 무지개 옷(M8-11b). 주인공을 그리는 모든 곳에 듣는다 */
const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa'];
let robe = false;
export const setRobe = (on: boolean): void => {
  robe = on;
};
/** 무지개 옷을 입었을 때의 칼빛. 천천히 빛깔이 돈다 */
export const robeGlow = (now: number): string | null =>
  robe ? `hsl(${Math.round(now / 14) % 360} 95% 66%)` : null;

export interface FigurePose {
  /** 바라보는 쪽 -1(왼쪽)~1(오른쪽) */
  look?: number;
  /** 걸음 -1~1. 0이면 서 있음 */
  step?: number;
  /** 옷 대신 쓸 색(맞아서 번쩍일 때) */
  flash?: string;
  /** 뒷모습(위로 걸을 때) */
  back?: boolean;
  /** 눈 감음 */
  blink?: boolean;
}

export function shadow(g: Ctx, x: number, y: number, r: number): void {
  g.fillStyle = 'rgba(60,50,20,0.22)';
  g.beginPath();
  g.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2);
  g.fill();
}

export function drawFigure(g: Ctx, look: Look, pose: FigurePose = {}): void {
  const step = pose.step ?? 0;
  const dir = pose.look ?? 0;
  // 다리
  g.strokeStyle = '#4a3b2a';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-4, 5);
  g.lineTo(-4, 14 - Math.max(0, step) * 5);
  g.moveTo(4, 5);
  g.lineTo(4, 14 - Math.max(0, -step) * 5);
  g.stroke();
  // 몸
  g.fillStyle = pose.flash ?? look.shirt;
  g.beginPath();
  g.roundRect(-9, -7, 18, 17, 6);
  g.fill();
  if (robe && look === HERO && !pose.flash) {
    g.save();
    g.clip();
    RAINBOW.forEach((c, i) => {
      g.fillStyle = c;
      g.fillRect(-9 + i * 3, -7, 3.2, 17);
    });
    // 흰 깃과 금빛 띠
    g.fillStyle = '#fffdf4';
    g.fillRect(-9, -7, 18, 3);
    g.fillStyle = '#e8b730';
    g.fillRect(-9, 2, 18, 3);
    g.restore();
  }
  // 머리
  g.fillStyle = '#f7d9b9';
  g.beginPath();
  g.arc(0, -13, 8, 0, Math.PI * 2);
  g.fill();
  if (pose.back) {
    g.fillStyle = '#3b2f26';
    g.beginPath();
    g.arc(0, -13, 8, Math.PI * 0.95, Math.PI * 2.05);
    g.fill();
  } else {
    const e = dir * 2.5;
    g.fillStyle = '#333';
    const h = pose.blink ? 1 : 3;
    g.fillRect(e - 3.5, -14 + (3 - h), 2, h);
    g.fillRect(e + 1.5, -14 + (3 - h), 2, h);
    if (look.beard) {
      g.fillStyle = '#d8d2c6';
      g.beginPath();
      g.moveTo(e - 5, -9.5);
      g.quadraticCurveTo(e, -8, e + 5, -9.5);
      g.quadraticCurveTo(e + 2, 1, e, 2);
      g.quadraticCurveTo(e - 2, 1, e - 5, -9.5);
      g.fill();
    }
  }
  drawHat(g, look.hat);
}

function drawHat(g: Ctx, hat: Look['hat']): void {
  const dome = (color: string, r: number, y: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, y, r, Math.PI, 0);
    g.fill();
  };
  const brim = (color: string, w: number, h: number, y: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(0, y, w, h, 0, 0, Math.PI * 2);
    g.fill();
  };
  if (hat === 'straw') {
    brim('#e0b04b', 14, 4.5, -18);
    dome('#e0b04b', 7, -19);
  } else if (hat === 'gat') {
    brim('#26231f', 15, 3.6, -18);
    g.fillStyle = '#26231f';
    g.fillRect(-5.5, -28, 11, 10);
  } else if (hat === 'scarf') {
    dome('#f1ead9', 8.6, -14.5);
    g.fillStyle = '#d9cfb8';
    g.fillRect(-8.6, -16, 17.2, 2.4);
  } else if (hat === 'helmet') {
    dome('#f0b429', 9, -15);
    brim('#d99a13', 10, 2, -15);
    g.fillStyle = '#fff6c9';
    g.beginPath();
    g.arc(0, -19, 2.6, 0, Math.PI * 2);
    g.fill();
  } else {
    dome('#3b2f26', 8.4, -14);
  }
}
