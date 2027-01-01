/** 서리댁의 밥상(M9-64c): 얼어붙은 국, 그릇이 하나 더 놓인 상 */
import type { Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { disc, textAt } from '../duel/draw';
import type { StageView } from '../engine/types';
import { flakes } from '../gone/close';
import { box, oval } from '../together/leakArt';
import { drawRime } from './town';

const INK = '#2f3a4c';

/** 국을 뜨는 횟수. 첫 번은 숟가락이 튕긴다 */
export const SIPS = 4;
export interface TableLook {
  now: number;
  calm: boolean;
  sips: number;
  /** 마지막으로 뜬 뒤 흐른 시간 */
  since: number;
  clang: string;
  bite: string;
}

function bowl(g: Ctx, x: number, y: number, k: number, left: number): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  oval(g, 'rgba(40,50,70,0.25)', 2, 21, 34, 9);
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(-36, -2);
  g.quadraticCurveTo(-30, 26, 0, 26);
  g.quadraticCurveTo(30, 26, 36, -2);
  g.fill();
  g.fillStyle = '#e4dccb';
  g.beginPath();
  g.moveTo(-33, 0);
  g.quadraticCurveTo(-27, 23, 0, 23);
  g.quadraticCurveTo(27, 23, 33, 0);
  g.fill();
  oval(g, INK, 0, -2, 36, 13);
  oval(g, '#f4eee0', 0, -2, 33.5, 11);
  oval(g, '#b9ab90', 0, -1, 29, 8.5);
  if (left > 0) {
    oval(g, '#9fc9e2', 0, -0.5, 28 * (0.55 + left * 0.45), 8 * (0.55 + left * 0.45));
    oval(g, '#d3ecfa', -6, -3, 12 * left, 2.4);
    disc(g, 9, 1, 2.6, '#6f9a58');
    disc(g, -12, 2, 2.2, '#6f9a58');
  }
  g.restore();
}

export function drawTable(g: Ctx, view: StageView, s: TableLook): void {
  const now = s.calm ? 0 : s.now;
  const z = Math.min(view.width / 350, view.height / 430, 1.7);
  g.fillStyle = '#4c5668';
  g.fillRect(0, 0, view.width, view.height);
  g.save();
  g.translate(view.width / 2, view.height * 0.4);
  g.scale(z, z);
  const w = view.width / 2 / z + 10;
  const top = -(view.height * 0.4) / z - 10;
  // 흙벽과 서까래. 벽 밑은 서리가 앉았다
  box(g, '#8f8a88', -w, top, w * 2, 70 - top, 0);
  for (let x = -Math.ceil(w / 90) * 90; x < w; x += 90)
    box(g, '#5d5551', x - 5, top, 10, 70 - top, 0);
  for (let i = 0; i < 26; i++) oval(g, '#dfeaf5', -w + (i * w * 2) / 25, 70, 24, 7 + (i % 3) * 4);
  // 눈 내리는 창
  box(g, INK, 64, -128, 74, 64, 4);
  box(g, '#a8bdd6', 68, -124, 66, 56, 2);
  g.save();
  g.beginPath();
  g.rect(68, -124, 66, 56);
  g.clip();
  flakes(g, { x: 68, y: -130, w: 66, h: 66 }, now, 14, 1);
  g.restore();
  box(g, INK, 99, -126, 4, 60, 0);
  box(g, INK, 66, -98, 70, 4, 0);
  // 불 꺼진 아궁이 위의 솥
  box(g, INK, -150, -6, 84, 78, 5);
  box(g, '#6f655f', -147, -3, 78, 75, 3);
  oval(g, '#1d2430', -108, 52, 24, 17);
  oval(g, '#e8f0f9', -108, 63, 22, 6);
  oval(g, INK, -108, -8, 36, 14);
  oval(g, '#59606c', -108, -10, 32, 11);
  oval(g, '#eff6fd', -108, -13, 24, 6);
  // 서리댁
  g.save();
  g.translate(0, 8);
  g.scale(4, 4);
  drawRime(g, s.now, { face: s.sips >= SIPS ? 0.1 : -0.15, step: 0 });
  g.restore();
  drawPup(g, 'friend', 112, 84, now, { face: -1, sit: true, k: 0.62, nod: 0.1 });
  // 상
  box(g, INK, -w, 82, w * 2, 260, 0);
  box(g, '#8a6a4c', -w, 86, w * 2, 260, 0);
  box(g, '#9c7a58', -w, 86, w * 2, 8, 0);
  for (let y = 128; y < 330; y += 42) box(g, 'rgba(60,40,24,0.25)', -w, y, w * 2, 2, 0);
  // 서리댁의 것, 그리고 아무도 앉지 않은 자리의 것
  bowl(g, -4, 104, 0.72, 1);
  bowl(g, -112, 124, 0.72, 1);
  box(g, INK, -84, 110, 5, 34, 2);
  box(g, '#c9b48c', -83, 111, 3, 32, 1);
  // 내 국
  const jolt = s.calm ? 0 : Math.max(0, 1 - s.since / 220) * 4;
  bowl(g, 22 + Math.sin(s.now / 16) * jolt, 178, 1.5, 1 - s.sips / SIPS);
  spoon(g, s);
  if (s.sips > 0 && s.since < 800)
    textAt(g, s.sips === 1 ? s.clang : s.bite, 76, 126 - s.since * 0.03, 22, '#1f4e7a');
  if (s.sips > 1 && s.since < 420 && !s.calm)
    for (let i = 0; i < 9; i++) {
      const k = s.since / 420;
      const a = -Math.PI * (0.1 + (i / 8) * 0.8);
      disc(
        g,
        22 + Math.cos(a) * k * 70,
        172 + Math.sin(a) * k * 60 + k * k * 40,
        4 * (1 - k) + 1,
        '#cfeafc',
      );
    }
  g.restore();
}

function spoon(g: Ctx, s: TableLook): void {
  const k = Math.min(1, s.since / 260);
  const hit = s.sips > 0 ? Math.sin(k * Math.PI) : 0;
  g.save();
  g.translate(74 - hit * 40, 148 + hit * 22);
  g.rotate(0.7 - hit * 0.5);
  box(g, INK, -3.5, -58, 7, 58, 3.5);
  box(g, '#c9b48c', -2, -56, 4, 55, 2);
  oval(g, INK, 0, 6, 11, 14);
  oval(g, '#dcc9a2', 0, 6, 8.6, 11.5);
  g.restore();
}
