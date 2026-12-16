/**
 * 격자 입력 도우미(PLAN M2-01): 칸으로 된 판(광맥·밭·진열 칸 등)이 함께 쓴다.
 * 좌표는 논리 해상도(360×640). 칸 번호는 행 우선(index = row × cols + col).
 */
import type { Command } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Grid {
  /** 왼쪽 위 칸의 왼쪽 위 모서리 */
  x0: number;
  y0: number;
  cols: number;
  rows: number;
  /** 칸 한 변(정사각형) */
  cell: number;
  /** 칸 사이 틈 */
  gap: number;
}

export function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/** 점이 놓인 칸. 판 밖이나 칸 사이 틈이면 null */
export function gridCellAt(grid: Grid, x: number, y: number): number | null {
  const step = grid.cell + grid.gap;
  const col = Math.floor((x - grid.x0) / step);
  const row = Math.floor((y - grid.y0) / step);
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return null;
  if (x - grid.x0 - col * step > grid.cell || y - grid.y0 - row * step > grid.cell) return null;
  return row * grid.cols + col;
}

/** 칸의 사각형 */
export function gridCellRect(grid: Grid, index: number): Rect {
  const step = grid.cell + grid.gap;
  return {
    x: grid.x0 + (index % grid.cols) * step,
    y: grid.y0 + Math.floor(index / grid.cols) * step,
    w: grid.cell,
    h: grid.cell,
  };
}

/** 칸 가운데(E2E가 칸을 누를 때도 쓴다) */
export function gridCellCenter(grid: Grid, index: number): { x: number; y: number } {
  const r = gridCellRect(grid, index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** 방향 명령으로 커서를 한 칸 옮긴다(가장자리에서 멈춤). 방향이 아닌 명령은 그대로 */
export function stepCursor(grid: Grid, cursor: number, command: Command): number {
  const delta: Partial<Record<Command, [number, number]>> = {
    up: [0, -1],
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
  };
  const d = delta[command];
  if (!d) return cursor;
  const col = Math.min(grid.cols - 1, Math.max(0, (cursor % grid.cols) + d[0]));
  const row = Math.min(grid.rows - 1, Math.max(0, Math.floor(cursor / grid.cols) + d[1]));
  return row * grid.cols + col;
}
