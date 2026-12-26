/** 주막 마당의 저녁(M9-71): 솥, 달래, 키 재는 기둥. 자라는 장면도 이 마당을 당겨서 쓴다 */
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, type Pup } from '../../gfx/pupArt';
import { disc, drawField, drawRim } from '../duel/draw';
import type { StageView } from '../engine/types';
import { drawFire } from '../field/draw';

export const POT = { x: 180, y: 150 } as const;
/** 솥 앞의 자리 */
export const BOWL = { x: 180, y: 192 } as const;
export const DALLAE = { x: 128, y: 158 } as const;
export const POST = { x: 306, y: 170 } as const;
const POST_TALL = 70;
const DALLAE_LOOK = { shirt: '#d9688a', hat: 'none' } as const;

export interface YardLook {
  now: number;
  calm: boolean;
  /** 기둥의 금: 자란 차례대로. 마지막 금은 fresh(0~1)만큼 그어졌다 */
  marks: readonly Pup[];
  fresh: number;
  dallae: { x: number; y: number; step: number; look: number };
  /** 불이 살아 있는 정도 */
  fire: number;
}

function drawPost(g: Ctx, marks: readonly Pup[], fresh: number): void {
  const { x, y } = POST;
  shadow(g, x, y, 13);
  g.fillStyle = '#7a5632';
  g.fillRect(x - 7, y - POST_TALL, 14, POST_TALL);
  g.fillStyle = '#96703f';
  g.fillRect(x - 7, y - POST_TALL, 5, POST_TALL);
  g.fillStyle = '#5d3f22';
  g.fillRect(x - 9, y - POST_TALL - 4, 18, 5);
  for (const [i, form] of marks.entries()) {
    const k = i === marks.length - 1 ? fresh : 1;
    const top = y - BUILD[form].tall;
    g.strokeStyle = '#fffbe8';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x - 9, top);
    g.lineTo(x - 9 + 18 * k, top);
    g.stroke();
    if (k < 1) continue;
    // 그날의 발바닥: 클수록 크다
    const r = BUILD[form].tall / 11;
    const px = x + 18;
    disc(g, px, top, r, '#fffbe8');
    for (const a of [-0.9, 0, 0.9])
      disc(g, px + Math.sin(a) * r * 1.7, top - Math.cos(a) * r * 1.7, r * 0.45, '#fffbe8');
  }
}

/** 땅과 붙박이. 나와 강아지는 부르는 쪽이 이 위에 그린다 */
export function drawYard(g: Ctx, view: StageView, o: YardLook): void {
  drawField(g, view, 'wood', 3);
  drawRim(g);
  const { x, y } = POT;
  if (o.fire > 0) {
    g.globalAlpha = o.fire;
    drawFire(g, x, y + 8, o.now, true);
    g.globalAlpha = 1;
  } else drawFire(g, x, y + 8, o.now, false);
  g.fillStyle = '#2b3035';
  g.beginPath();
  g.ellipse(x, y - 14, 27, 6, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3a3f46';
  g.beginPath();
  g.ellipse(x, y - 14, 23, 24, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = '#c98f4a';
  g.beginPath();
  g.ellipse(x, y - 14, 20, 4, 0, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 6 && !o.calm; i++) {
    const k = ((o.now + i * 167) % 1000) / 1000;
    const sway = Math.sin(o.now / 300 + i * 2) * 5;
    disc(
      g,
      x - 12 + i * 5 + sway * k,
      y - 20 - k * 38,
      3 + k * 6,
      `rgba(255,255,255,${0.35 * (1 - k)})`,
    );
  }
  drawPost(g, o.marks, o.fresh);
  shadow(g, o.dallae.x, o.dallae.y + 14, 12);
  g.save();
  g.translate(o.dallae.x, o.dallae.y);
  drawFigure(g, DALLAE_LOOK, { look: o.dallae.look, step: o.dallae.step });
  g.restore();
}

/** 저녁빛. 불 둘레는 밝게 남긴다 */
export function drawDusk(g: Ctx, view: StageView, deep = 1): void {
  const { x, y } = POT;
  const light = g.createRadialGradient(x, y, 70, x, y, 190);
  light.addColorStop(0, 'rgba(40,30,70,0)');
  light.addColorStop(1, 'rgba(40,30,70,0.3)');
  g.globalAlpha = deep;
  g.fillStyle = light;
  g.fillRect(0, 0, view.width, view.height);
  g.globalAlpha = 1;
}
