import { describe, expect, it } from 'vitest';
import { gridCellAt, gridCellCenter, gridCellRect, inRect, stepCursor, type Grid } from './grid';

const grid: Grid = { x0: 10, y0: 100, cols: 4, rows: 3, cell: 50, gap: 4 };

describe('격자 입력 도우미', () => {
  it('점 → 칸(행 우선), 판 밖과 칸 사이 틈은 null', () => {
    expect(gridCellAt(grid, 10, 100)).toBe(0);
    expect(gridCellAt(grid, 60, 150)).toBe(0); // 칸 끝(경계 포함)
    expect(gridCellAt(grid, 62, 120)).toBeNull(); // 틈
    expect(gridCellAt(grid, 64, 154)).toBe(5);
    expect(gridCellAt(grid, 9, 120)).toBeNull();
    expect(gridCellAt(grid, 10 + 54 * 4, 120)).toBeNull(); // 오른쪽 밖
    expect(gridCellAt(grid, 20, 100 + 54 * 3)).toBeNull(); // 아래 밖
  });

  it('칸 사각형·가운데는 칸 번호와 왕복한다', () => {
    for (let i = 0; i < grid.cols * grid.rows; i++) {
      const c = gridCellCenter(grid, i);
      expect(gridCellAt(grid, c.x, c.y)).toBe(i);
      expect(inRect(gridCellRect(grid, i), c.x, c.y)).toBe(true);
    }
  });

  it('방향 명령으로 커서를 옮기고 가장자리에서 멈춘다', () => {
    expect(stepCursor(grid, 0, 'left')).toBe(0);
    expect(stepCursor(grid, 0, 'up')).toBe(0);
    expect(stepCursor(grid, 0, 'right')).toBe(1);
    expect(stepCursor(grid, 0, 'down')).toBe(4);
    expect(stepCursor(grid, 3, 'right')).toBe(3);
    expect(stepCursor(grid, 11, 'down')).toBe(11);
    expect(stepCursor(grid, 5, 'mark')).toBe(5);
  });
});
