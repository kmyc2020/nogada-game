/** 달래 주막의 간판(M9-76g). 마을과 판이 같이 쓴다. 원점은 널의 한가운데. 거꾸로 걸려 있다 */
import type { Ctx } from './figure';

export const SOUPS = ['🐗', '🌿', '🐟', '❔'] as const;
const INK = '#3a2718';
export const BOARD = { w: 150, h: 36 } as const;

/** name이 없으면 뒷면. turn: 돌아간 만큼(π면 거꾸로) */
export function drawBoard(g: Ctx, name: string | null, sign: number, turn = Math.PI): void {
  const { w, h } = BOARD;
  g.save();
  g.rotate(turn);
  for (const [c, k] of [
    [INK, 0],
    ['#b9854d', 3],
    ['#d9ab6c', 6],
  ] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(-w / 2 + k, -h / 2 + k, w - k * 2, h - k * 2, 7 - k);
    g.fill();
  }
  if (name) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = INK;
    g.font = '800 18px system-ui, sans-serif';
    g.fillText(name, 11, 1);
    const wide = g.measureText(name).width;
    g.font = '17px system-ui, sans-serif';
    g.fillText(SOUPS[sign - 1] ?? '🍲', 11 - wide / 2 - 14, 1);
  }
  g.restore();
}
