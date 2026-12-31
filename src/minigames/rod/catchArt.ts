/** 막둥이가 낚은 것을 줄에 건 모습. 마을의 배(world/folk.ts)가 쓴다. (x, y)는 줄에 매단 자리 */
import type { CatchId } from '../../data/rod';
import type { Ctx } from '../../gfx/figure';
import { drawFan, drawPersimmon, drawTopHat } from './art';
import { drawKey, drawPotLid } from './denArt';
import { chime, cloth, hen, kiteBody, nest } from './roofArt';
import { drawCandy } from './wildArt';

/** 본디 그림에 맞춘 크기와, 매단 자리에서 그림까지 */
const LOOK: Record<CatchId, readonly [k: number, dy: number]> = {
  laundry: [0.8, 11],
  persimmon: [1.05, 9],
  chicken: [0.85, 0],
  fan: [0.8, 15],
  hat: [0.72, 17],
  nest: [0.72, 7],
  chime: [0.66, 26],
  kite: [0.5, 19],
  key: [0.8, 13],
  lid: [0.42, 12],
  sash: [0.8, 0],
  boar: [1, 0],
  candy: [0.85, 0],
};
export function drawCaught(g: Ctx, id: CatchId, x: number, y: number, now: number) {
  const [k, dy] = LOOK[id];
  g.save();
  g.translate(x, y);
  if (id !== 'chicken') {
    g.rotate(Math.sin(now / 620 + x) * 0.07);
    g.strokeStyle = '#7a5a34';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 5);
    g.stroke();
  }
  g.scale(k, k);
  switch (id) {
    case 'laundry':
      cloth(g, 0, dy, 0, now);
      break;
    case 'persimmon':
      drawPersimmon(g, 0, dy);
      break;
    case 'chicken':
      // 닭은 매단 것이 아니라 제가 올라앉았다
      hen(g, { x: 0, look: 1, mode: 'rest', vx: 0, id: 1 }, -2, now, true);
      break;
    case 'fan':
      drawFan(g, 0, dy, -Math.PI / 2);
      break;
    case 'hat':
      drawTopHat(g, 0, dy);
      break;
    case 'nest':
      nest(g, 0, dy, now, true);
      break;
    case 'chime':
      chime(g, { x: 0, y: dy }, false, now);
      break;
    case 'kite':
      g.translate(0, dy);
      kiteBody(g);
      break;
    case 'key':
      drawKey(g, 0, dy, 0);
      break;
    case 'lid':
      drawPotLid(g, 0, dy + 10, Math.PI / 2);
      break;
    case 'sash': {
      // 반으로 접어 건 허리띠
      const s = Math.sin(now / 300) * 2;
      for (const [w, c] of [
        [8, '#b98a18'],
        [5.5, '#e8b730'],
      ] as const) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.lineCap = 'round';
        g.beginPath();
        for (const d of [-4, 4]) {
          g.moveTo(d * 0.6, 1);
          g.quadraticCurveTo(d, 12, d + s, 22 + d);
        }
        g.stroke();
      }
      break;
    }
    case 'boar':
      // 갈기털 한 줌을 끈으로 묶은 것
      g.strokeStyle = '#4a3528';
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.beginPath();
      for (let i = -4; i <= 4; i++) {
        g.moveTo(i * 0.7, 6);
        g.quadraticCurveTo(i * 1.4, 13, i * 2.2 + Math.sin(now / 340 + i) * 0.8, 22 - Math.abs(i));
      }
      g.stroke();
      g.fillStyle = '#e0573a';
      g.fillRect(-4, 6, 8, 3.5);
      break;
    default:
      drawCandy(g, 0, dy);
  }
  g.restore();
}
