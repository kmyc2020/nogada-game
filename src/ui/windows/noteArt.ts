/**
 * 찢어진 풍경 그림(M9-30i, IDEAS 24가): 진짜 마을과 숲의 땅·나무·집을 그 자리만큼 잘라 낡은 종이에 옮긴다.
 * 그래서 그림 속 나무와 바위가 걸어 다니며 보는 것과 똑같다. 지금 없는 것(사람·적·짐승)은 그리지 않는다.
 */
import type { GameData } from '../../data';
import { fillFieldProps } from '../../data/fieldProps';
import type { Ctx } from '../../gfx/figure';
import { drawBamboo, drawFire } from '../../minigames/field/draw';
import { drawGround, drawPlace, drawProp, drawWaves } from '../../world/art';

/** 그림의 크기(그림 px = 지도 px) */
export const PIC = { w: 300, h: 210 } as const;

/** 0~1. 같은 그림은 늘 같게 찢어져 있다 */
const dent = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

/** 가장자리가 해지고 한 귀퉁이가 떨어져 나간 종이 */
function tornPath(g: Ctx, seed: number): void {
  const { w, h } = PIC;
  const corner = Math.floor(dent(seed) * 4);
  const pts: [number, number][] = [];
  const edge = (x0: number, y0: number, x1: number, y1: number, k: number) => {
    const cut = 46 + dent(seed + k) * 26;
    // 이 변의 시작 귀퉁이나 끝 귀퉁이가 떨어져 나갔으면 그만큼 건너뛴다
    const len = Math.abs(x1 - x0) + Math.abs(y1 - y0);
    const from = corner === k ? cut / len : 0;
    const to = corner === (k + 1) % 4 ? 1 - cut / len : 1;
    for (let i = 0; i <= 12; i++) {
      const t = from + ((to - from) * i) / 12;
      const inset = 2 + dent(seed + k * 31 + i * 7) * 6;
      pts.push([
        x0 + (x1 - x0) * t + (y1 === y0 ? 0 : x0 === 0 ? inset : -inset),
        y0 + (y1 - y0) * t + (x1 === x0 ? 0 : y0 === 0 ? inset : -inset),
      ]);
    }
  };
  edge(0, 0, w, 0, 0);
  edge(w, 0, w, h, 1);
  edge(w, h, 0, h, 2);
  edge(0, h, 0, 0, 3);
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

export interface PicOf {
  /** 마을 또는 필드 */
  where: string;
  at: readonly [number, number];
  /** 그림 속에서 ✕가 있는 곳(0~1) */
  mark: readonly [number, number];
}

export function drawPicture(g: Ctx, data: GameData, pic: PicOf, seed: number): void {
  fillFieldProps(data);
  const { w, h } = PIC;
  const field = data.fieldById[pic.where];
  const region = data.mapByRegion[pic.where];
  const map = (field ?? region)!;
  const [ax, ay] = pic.at;
  const fit = (v: number, view: number, size: number) => Math.max(0, Math.min(size - view, v));
  const rect = {
    x: fit(ax - w * pic.mark[0], w, map.width),
    y: fit(ay - h * pic.mark[1], h, map.height),
    w,
    h,
  };
  const season = field?.high ? 'season.winter' : 'season.summer';
  g.save();
  tornPath(g, seed);
  g.fillStyle = '#e9d5a8';
  g.fill();
  g.clip();
  g.translate(-rect.x, -rect.y);
  drawGround(g, map, season, rect);
  drawWaves(g, map, rect, 0);
  const items: { y: number; draw(): void }[] = [];
  const near = (x: number, y: number, m: number) =>
    x > rect.x - m && x < rect.x + w + m && y > rect.y - m && y < rect.y + h + 90;
  for (const p of map.props)
    if (near(p.x, p.y, 50))
      items.push({
        y: p.kind === 'flower' ? -1e6 + p.y : p.y,
        draw: () =>
          p.kind === 'bamboo' ? drawBamboo(g, p.x, p.y, 0, 0) : drawProp(g, p, season, 0, 0),
      });
  if (region)
    for (const p of region.places)
      if (near(p.art.x + p.art.w / 2, p.art.y + p.art.h / 2, 130))
        items.push({
          y: p.art.kind === 'farm' || p.art.kind === 'spot' ? -1e5 : p.art.y + p.art.h - 4,
          draw: () => drawPlace(g, p, { locked: false, lit: false }, season, 0),
        });
  if (field && near(...field.fire, 20))
    items.push({ y: field.fire[1] + 8, draw: () => drawFire(g, ...field.fire, 0, false) });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  g.translate(rect.x, rect.y);

  // 누렇게 바랜 종이. 빛깔만 눌러 모양은 또렷하게 남긴다
  g.globalAlpha = 0.72;
  g.globalCompositeOperation = 'color';
  g.fillStyle = '#b98d52';
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.28;
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#d9b679';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 0.16;
  g.strokeStyle = '#5b3d1c';
  g.lineWidth = 2;
  for (const x of [w / 3, (w * 2) / 3]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 3, h);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(0, h / 2);
  g.lineTo(w, h / 2 - 3);
  g.stroke();
  g.globalAlpha = 1;
  g.save();
  g.translate(-rect.x, -rect.y);
  // 묻힌 자리의 붉은 ✕
  g.strokeStyle = '#b3261e';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(ax - 10, ay - 8);
  g.lineTo(ax + 10, ay + 9);
  g.moveTo(ax + 9, ay - 9);
  g.lineTo(ax - 10, ay + 8);
  g.stroke();
  g.restore();
  tornPath(g, seed);
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(94,61,26,0.45)';
  g.stroke();
  g.restore();
}
