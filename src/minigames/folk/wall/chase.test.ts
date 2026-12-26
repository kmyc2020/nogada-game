import { describe, expect, it } from 'vitest';
import {
  ALLEY,
  cellAt,
  DOL_ROUTE,
  isOpen,
  mid,
  onRoute,
  ROUTE_LONG,
  startChase,
  stepChase,
  wayTo,
  type Chase,
  type ChaseEvent,
} from './chase';

const DT = 1 / 60;
/** 돌쇠의 길을 그대로 따라 뛴다: 늘 조금 앞을 보고 간다 */
function follow(c: Chase, sec = 60, lag = 0) {
  const seen: (ChaseEvent & { t: number })[] = [];
  for (let t = 0; t < sec && !c.end; t += DT) {
    const to = onRoute(c.mine + 14);
    const d = Math.max(1, Math.hypot(to.x - c.me.x, to.y - c.me.y));
    const go = t >= lag;
    seen.push(
      ...stepChase(c, go ? (to.x - c.me.x) / d : 0, go ? (to.y - c.me.y) / d : 0, DT).map((e) => ({
        ...e,
        t: c.t,
      })),
    );
  }
  return seen;
}

describe('뒷골목', () => {
  it('모든 칸이 시작점에서 닿는다', () => {
    for (const [y, row] of ALLEY.entries())
      for (const [x, at] of [...row].entries()) {
        if (at === '#' || (x === 1 && y === 1)) continue;
        expect(wayTo({ x: 1, y: 1 }, { x, y }, true).length, `${x},${y}`).toBeGreaterThan(0);
      }
  });
  it('돌쇠의 길은 뚫린 칸으로만 이어진다. 문은 걷어찬 뒤에 지난다', () => {
    let doors = 0;
    for (let s = 0; s <= ROUTE_LONG; s += 10) {
      const c = cellAt(onRoute(s));
      expect(isOpen(c, true), `${c.x},${c.y}`).toBe(true);
      if (!isOpen(c, false)) doors++;
    }
    expect(doors).toBeGreaterThan(0);
    for (const [i, [x, y]] of DOL_ROUTE.entries()) {
      const [px, py] = DOL_ROUTE[Math.max(0, i - 1)]!;
      expect(x === px || y === py).toBe(true);
    }
  });
  it('마당 문으로 가는 지름길이 없다: 통과 물통을 지나야 한다', () => {
    expect(wayTo({ x: 1, y: 1 }, { x: 14, y: 1 }, true).length).toBeGreaterThan(50);
  });
  it('아홉 줄을 걸고 돌쇠만 따라 뛰면 셋 넘게 남는다. 문·통·물통이 차례로 나온다', () => {
    const c = startChase(9);
    const seen = follow(c);
    expect(c.end).toBe('out');
    expect(c.strings).toBeGreaterThan(3);
    expect(c.t).toBeGreaterThan(24);
    expect(c.t).toBeLessThan(36);
    const kinds = seen.map((e) => e.type);
    for (const k of ['kick', 'roll', 'bowled', 'spill', 'slip'] as const)
      expect(kinds).toContain(k);
    expect(kinds.indexOf('kick')).toBeLessThan(kinds.indexOf('roll'));
    expect(kinds.indexOf('roll')).toBeLessThan(kinds.indexOf('spill'));
  });
  it('빈손이어도 달아날 수 있다', () => {
    const c = startChase(0);
    follow(c);
    expect(c.end).toBe('out');
  });
  it('서 있으면 하나씩 뺏기고, 빈손이 되면 붙잡힌다', () => {
    const c = startChase(2);
    const seen = follow(c, 20, 99);
    expect(seen.filter((e) => e.type === 'grab')).toHaveLength(2);
    expect(c.end).toBe('caught');
  });
  it('벽을 뚫지 않는다', () => {
    const c = startChase(0);
    c.guards = [];
    c.guards.push(...startChase(0).guards.map((g) => ({ ...g, from: 1e9 })));
    for (let i = 0; i < 1200; i++) {
      stepChase(c, Math.cos(i / 7), Math.sin(i / 11), DT);
      expect(isOpen(cellAt(c.me), c.doorOpen)).toBe(true);
    }
    expect(mid({ x: 1, y: 1 })).toEqual({ x: 60, y: 60 });
  });
});
