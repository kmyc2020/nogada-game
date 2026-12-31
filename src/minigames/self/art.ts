/** 진화한 나의 그림(M9-87, jobs/self.md §6): 초승달과 둥근 달, 날리는 옷자락, 나를 닮은 그림자, 물 위의 싸움터 */
import type { Moon, Halo } from '../../core/moon';
import { haloR, MOON } from '../../core/moon';
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';

export const SILVER = '#cfe8ff';
const TAU = Math.PI * 2;
const DARK = '#1b2a49';

/** 초승달. 내 것은 흰빛에 푸른 테, 그의 것은 검은빛에 붉은 테. `a`는 볼록한 쪽 */
export function drawMoon(
  g: Ctx,
  x: number,
  y: number,
  a: number,
  mine: boolean,
  k = 1,
  alpha = 1,
): void {
  const r = MOON.r * 1.15 * k;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalAlpha *= alpha * (mine ? 0.85 : 0.95);
  g.shadowColor = mine ? '#5cb3ff' : '#ff4d4d';
  g.shadowBlur = 14;
  g.beginPath();
  g.arc(-r * 0.35, 0, r, -1.25, 1.25);
  g.quadraticCurveTo(r * 0.28, 0, -r * 0.35 + r * Math.cos(-1.25), r * Math.sin(-1.25));
  g.closePath();
  g.fillStyle = mine ? '#ffffff' : '#14060c';
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = mine ? 3 : 2.4;
  g.strokeStyle = mine ? '#1c7ed6' : '#ff3b3b';
  g.stroke();
  g.restore();
}
/** 날아가는 쪽으로 볼록하다. 돌아올 때는 돌면서 온다 */
export const drawFlying = (g: Ctx, m: Moon, mine: boolean, now: number, calm: boolean): void =>
  drawMoon(g, m.x, m.y, Math.atan2(m.dy, m.dx) + (m.back && !calm ? now / 60 : 0), mine);

export function drawHalo(g: Ctx, h: Halo, mine: boolean): void {
  const r = haloR(h);
  const k = Math.min(1, h.t / h.ms);
  g.save();
  g.globalAlpha *= 1 - k * 0.5;
  g.shadowColor = mine ? '#5cb3ff' : '#ff4d4d';
  g.shadowBlur = 12;
  for (const [w, c] of [
    [13 - k * 5, mine ? '#8cc8ff' : '#ff3b3b'],
    [7 - k * 3, mine ? '#ffffff' : '#14060c'],
  ] as const) {
    g.lineWidth = w;
    g.strokeStyle = c;
    g.beginPath();
    g.arc(h.x, h.y, r, 0, TAU);
    g.stroke();
  }
  g.restore();
}

/** 바람이 없어도 뒤로 날리는 옷자락 둘. 사람을 그리기 앞에 그린다 */
export function drawTails(g: Ctx, x: number, y: number, dir: number, now: number, k = 1): void {
  if (k <= 0) return;
  const back = Math.cos(dir) > 0 ? -1 : 1;
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  for (const [i, off] of [0, 0.9].entries()) {
    const wave = Math.sin((now / 1000) * TAU * 1.5 - off) * 5;
    const len = (24 + i * 8) * k;
    g.strokeStyle = i ? '#2f6f8f' : SILVER;
    g.lineWidth = i ? 5 : 3.5;
    g.beginPath();
    g.moveTo(back * 5, -3 + i * 5);
    g.quadraticCurveTo(
      back * (len * 0.55),
      -4 + i * 6 - wave,
      back * len,
      -7 + i * 9 + wave + Math.sin(dir) * -4,
    );
    g.stroke();
  }
  g.restore();
}

/** 은빛 발자국. 1초에 스러진다 */
export interface Step {
  x: number;
  y: number;
  at: number;
}
export function drawSteps(g: Ctx, steps: readonly Step[], now: number): void {
  for (const s of steps) {
    const k = 1 - (now - s.at) / 1000;
    if (k <= 0) continue;
    g.fillStyle = `rgba(190,222,255,${0.75 * k})`;
    g.beginPath();
    g.ellipse(s.x, s.y + 13, 5, 2.6, 0, 0, TAU);
    g.fill();
  }
}

let pad: HTMLCanvasElement | null = null;
/** 나와 같은 몸에 어둠을 씌운다. 눈만 은빛이다. shade가 0이면 그냥 나 */
export function drawShade(
  g: Ctx,
  pose: { step: number; look: number; back?: boolean },
  shade: number,
): void {
  if (typeof document === 'undefined') return;
  pad ??= document.createElement('canvas');
  const k = 4;
  const [w, h] = [64 * k, 64 * k];
  if (pad.width !== w) [pad.width, pad.height] = [w, h];
  const p = pad.getContext('2d')!;
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.globalCompositeOperation = 'source-over';
  p.globalAlpha = 1;
  p.clearRect(0, 0, w, h);
  p.setTransform(k, 0, 0, k, w / 2, h / 2 + 6 * k);
  drawFigure(p, HERO, pose);
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.globalCompositeOperation = 'source-atop';
  p.globalAlpha = 0.72 * shade;
  p.fillStyle = DARK;
  p.fillRect(0, 0, w, h);
  g.drawImage(pad, -32, -38, 64, 64);
  if (pose.back || shade < 0.5) return;
  const e = pose.look * 2.5;
  g.save();
  g.shadowColor = SILVER;
  g.shadowBlur = 6;
  g.fillStyle = '#f1f7ff';
  g.fillRect(e - 3.8, -14.5, 2.6, 3.4);
  g.fillRect(e + 1.2, -14.5, 2.6, 3.4);
  g.restore();
}

/** 은빛 새벽의 물. 싸움터의 밖까지 다 물이다 */
export function drawWater(g: Ctx, w: number, h: number, now: number, calm: boolean): void {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#9fb4c8');
  sky.addColorStop(1, '#e8eef4');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = 1.5;
  const t = calm ? 0 : now / 2600;
  for (let i = 0; i < 26; i++) {
    const x = ((i * 97.3) % (w + 60)) - 30;
    const y = (i * 61.7) % h;
    const l = 14 + ((i * 7) % 22);
    const s = Math.sin(t * TAU + i) * 5;
    g.beginPath();
    g.moveTo(x + s, y);
    g.quadraticCurveTo(x + s + l / 2, y - 2.5, x + s + l, y);
    g.stroke();
  }
}
/** 발밑에 뒤집혀 비친 사람. shade가 0이면 내 빛깔이다 */
export function drawReflection(
  g: Ctx,
  x: number,
  y: number,
  pose: { step: number; look: number },
  shade: number,
): void {
  g.save();
  g.translate(x, y + 30);
  g.scale(1, -0.85);
  g.globalAlpha *= 0.35;
  drawShade(g, pose, shade);
  g.restore();
}
export interface Ring {
  x: number;
  y: number;
  at: number;
  big?: boolean;
}
/** 걸을 때 번지는 물결 */
export function drawRings(g: Ctx, rings: readonly Ring[], now: number): void {
  g.lineWidth = 1.6;
  for (const r of rings) {
    const k = (now - r.at) / (r.big ? 900 : 700);
    if (k < 0 || k >= 1) continue;
    g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`;
    const far = (r.big ? 52 : 20) * k + 4;
    g.beginPath();
    g.ellipse(r.x, r.y + 14, far, far * 0.42, 0, 0, TAU);
    g.stroke();
  }
}
