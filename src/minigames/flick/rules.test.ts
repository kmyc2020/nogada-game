import { describe, expect, it } from 'vitest';
import {
  flick,
  foresee,
  isStill,
  leftOf,
  powerOf,
  settle,
  setUp,
  SIZE,
  step,
  toEdge,
  type Board,
  type Hit,
  type Kind,
} from './rules';

const UP = -Math.PI / 2;
const five = (k: Kind): Kind[] => [k, k, k, k, k];
/** 둘만 남긴 판: 내 알과 상대 알을 놓고 싶은 자리에 */
function pair(
  mine: Kind,
  me: [number, number],
  foe: [number, number],
  theirs: Kind = 'clear',
): Board {
  const b = setUp([mine], [theirs, theirs]);
  Object.assign(b.stones[0]!, { x: me[0], y: me[1] });
  Object.assign(b.stones[1]!, { x: foe[0], y: foe[1] });
  b.stones[2]!.out = true;
  return b;
}
function roll(b: Board): Hit[] {
  const hits: Hit[] = [];
  for (let i = 0; i < 600 && !isStill(b); i++) hits.push(...step(b, 1 / 60));
  return hits;
}

describe('얼음 알까기의 규칙', () => {
  it('처음 다섯과 다섯은 겹치지 않고 다 판 위에 있다', () => {
    const b = setUp(five('clear'), five('clear'));
    expect(b.stones).toHaveLength(10);
    for (const s of b.stones) {
      expect(toEdge(s)).toBeGreaterThan(20);
      for (const o of b.stones)
        if (o !== s) expect(Math.hypot(o.x - s.x, o.y - s.y)).toBeGreaterThan(s.r + o.r);
    }
  });

  it('똑바로 세게 맞히면 끝의 알이 빠지고 내 알은 남는다', () => {
    const b = pair('clear', [160, 220], [160, 60]);
    flick(b, 0, UP, 1);
    const hits = roll(b);
    expect(hits.map((h) => h.type)).toEqual(['knock', 'plop']);
    expect([leftOf(b, 0), leftOf(b, 1)]).toEqual([1, 0]);
  });

  it('빗나가면 있는 힘껏 친 제 알이 빠지고, 살살 치면 판 위에 선다', () => {
    expect(leftOf(settle(pair('clear', [40, 280], [160, 60]), 0, UP, 1), 0)).toBe(0);
    expect(leftOf(settle(pair('clear', [40, 280], [160, 60]), 0, UP, 0.5), 0)).toBe(1);
  });

  it('하얀 길이 가리키는 것과 실제로 일어나는 일이 같다', () => {
    for (let i = 0; i < 40; i++) {
      const b = setUp(five('clear'), five('clear'));
      const dir = UP + (i / 40 - 0.5) * 1.6;
      const path = foresee(b, 4, dir, 0.9);
      flick(b, 4, dir, 0.9);
      const hits: Hit[] = [];
      while (!isStill(b) && !hits.length) hits.push(...step(b, 1 / 120));
      const first = hits[0];
      if (path.hit) {
        expect(first?.type).toBe('knock');
        if (first?.type === 'knock') expect([first.a, first.b]).toContain(path.hit.id);
      } else expect(first?.type === 'plop').toBe(path.wet);
    }
  });

  it('납작 알은 같은 힘에 덜 가고, 천천히 끝을 지나면 딱 선다', () => {
    const far = (k: Kind) => 280 - settle(pair(k, [40, 280], [300, 300]), 0, UP, 0.6).stones[0]!.y;
    expect(far('flat')).toBeLessThan(far('clear') * 0.75);
    const near = settle(pair('flat', [40, 60], [300, 300]), 0, UP, 0.48).stones[0]!;
    expect(near.out).toBe(false);
    expect(toEdge(near)).toBeLessThan(12);
    expect(settle(pair('clear', [40, 60], [300, 300]), 0, UP, 0.48).stones[0]!.out).toBe(true);
  });

  it('통통 알에 맞은 상대는 더 멀리 간다', () => {
    const far = (k: Kind) =>
      250 - settle(pair(k, [160, 300], [160, 250]), 0, UP, 0.45).stones[1]!.y;
    expect(far('bouncy')).toBeGreaterThan(far('clear') * 2);
  });

  it('불씨 알이 떠난 자리는 구멍이 되고, 그리로 간 알은 빠진다. 제자리에서는 안 빠진다', () => {
    const b = pair('ember', [160, 200], [160, 300]);
    flick(b, 0, UP, 0.5);
    expect(roll(b).map((h) => h.type)).toEqual(['melt']);
    expect(b.stones[0]!.out).toBe(false);
    expect(b.holes).toEqual([{ x: 160, y: 200, r: 24 }]);
    expect(leftOf(settle(b, 10, UP, 0.7), 1)).toBe(0);
    // 아주 살살 움직이면 자리가 안 녹는다
    const soft = settle(pair('ember', [160, 200], [160, 300]), 0, UP, powerOf(12));
    expect(soft.holes).toHaveLength(0);
  });

  it('구멍은 넷까지만 남는다', () => {
    const b = pair('ember', [160, 280], [20, 20]);
    for (let i = 0; i < 6; i++) {
      flick(b, 0, i % 2 ? Math.PI * 0.4 : UP + i * 0.12, 0.42);
      roll(b);
      if (b.stones[0]!.out) Object.assign(b.stones[0]!, { out: false, x: 40 + i * 40, y: 160 });
    }
    expect(b.holes.length).toBe(4);
  });

  it('짧게 당기면 없던 일이고, 길게 당겨도 1을 안 넘는다', () => {
    expect(powerOf(8)).toBe(0);
    expect(powerOf(400)).toBe(1);
    expect(powerOf(60)).toBeGreaterThan(0.4);
  });

  it('어떻게 튕겨도 반드시 멎고 판 위의 알은 겹치지 않는다', () => {
    for (let i = 0; i < 60; i++) {
      const b = settle(setUp(five('bouncy'), five('clear')), i % 5, i * 0.7, 1);
      expect(isStill(b)).toBe(true);
      for (const s of b.stones) {
        expect(Number.isFinite(s.x + s.y)).toBe(true);
        if (!s.out) expect(toEdge(s)).toBeGreaterThanOrEqual(0);
      }
      expect(SIZE).toBe(320);
    }
  });
});
