import type { Rect } from '../engine/grid';

/** 이삿짐 고르기 배치: 짐더미 칸들과 출발 단추. 테스트도 이 값으로 누를 곳을 찾는다 */
export function loadLayout(pile: number, width = 360): { crates: Rect[]; depart: Rect } {
  const cols = 5;
  const gap = 6;
  const w = (width - 24 - gap * (cols - 1)) / cols;
  const crates = Array.from({ length: pile }, (_, i) => ({
    x: 12 + (i % cols) * (w + gap),
    y: 424 + Math.floor(i / cols) * 52,
    w,
    h: 46,
  }));
  return { crates, depart: { x: 80, y: 584, w: width - 160, h: 48 } };
}
