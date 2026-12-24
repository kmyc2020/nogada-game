/** 하늘의 자리 배치(M9-05 ③). 순수 함수: 같은 날이면 늘 같다 */
import { createRng } from '../../core/rng';

export interface Point {
  x: number;
  y: number;
}
export const SKY_SIZE = 2600;

const CLEAR = 190;

/** 섬은 가운데에서 세 갈래로 멀찍이, 가는 길마다 바람 고리, 길 옆에 먹구름 */
export function skyMap(seed: string, count: number) {
  const rng = createRng(seed, 'sky.map');
  const mid = SKY_SIZE / 2;
  const turn = rng.range(0, Math.PI * 2);
  const at = (a: number, r: number): Point => ({
    x: mid + Math.cos(a) * r,
    y: mid + Math.sin(a) * r,
  });
  const ways = Array.from({ length: count }, (_, i) => ({
    a: turn + ((i + rng.range(-0.16, 0.16)) / count) * Math.PI * 2,
    r: rng.range(860, 1080),
  }));
  const isles = ways.map((w) => at(w.a, w.r));
  const rings = ways.flatMap((w, i) => {
    const next = isles[(i + 1) % count]!;
    const out = [0.28, 0.46, 0.64].map((k) => at(w.a + Math.sin(k * 9 + i) * 0.13, w.r * k));
    // 섬에서 다음 섬으로 가는 길
    const over = [0.3, 0.5, 0.7].map((k) => {
      const p = {
        x: isles[i]!.x + (next.x - isles[i]!.x) * k,
        y: isles[i]!.y + (next.y - isles[i]!.y) * k,
      };
      return p;
    });
    return [...out, ...over];
  });
  const storms: Point[] = [];
  for (let tries = 0; storms.length < 9 && tries < 400; tries++) {
    const p = at(rng.range(0, Math.PI * 2), rng.range(330, 1150));
    const free = (list: readonly Point[], gap: number) =>
      list.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > gap);
    if (free(isles, CLEAR + 90) && free(storms, 300) && free(rings, 130)) storms.push(p);
  }
  return { isles, rings, storms };
}
