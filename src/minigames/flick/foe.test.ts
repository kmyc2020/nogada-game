import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { choose, FOES, ORDER } from './foe';
import { leftOf, setUp, settle, toEdge, type Kind } from './rules';

const five: Kind[] = ['clear', 'clear', 'clear', 'clear', 'clear'];

describe('알까기 상대의 버릇', () => {
  it('할아범은 늘 살살, 꼬마는 늘 있는 힘껏 친다', () => {
    for (let i = 0; i < 12; i++) {
      const b = setUp(five, FOES.granpa.stones);
      expect(choose(b, 'granpa', createRng('t', i)).power).toBeLessThanOrEqual(0.5);
      expect(choose(b, 'kid', createRng('t', i)).power).toBe(1);
    }
  });

  it('할아범은 끝에 걸린 내 알부터 노린다', () => {
    const b = setUp(five, FOES.granpa.stones);
    Object.assign(b.stones[2]!, { x: 12, y: 170 });
    let edge = 0;
    for (let i = 0; i < 20; i++) if (choose(b, 'granpa', createRng('e', i)).target === 2) edge++;
    expect(edge).toBeGreaterThan(14);
  });

  it('곰의 알은 맑은 알로 한 번에 못 밀어낸다', () => {
    const b = setUp(five, FOES.bear.stones);
    expect(leftOf(settle(b, 4, -Math.PI / 2, 1), 1)).toBe(1);
  });

  it('곰은 알 하나로 나와도 둘 수 있고, 같은 씨앗이면 같은 수를 둔다', () => {
    const b = setUp(five, FOES.bear.stones);
    expect(b.stones.filter((s) => s.side === 1)).toHaveLength(1);
    expect(choose(b, 'bear', createRng('b', 1))).toEqual(choose(b, 'bear', createRng('b', 1)));
  });

  it('누구와 붙어도 서로 제 버릇대로 두면 판이 끝난다', () => {
    for (const foe of ORDER) {
      let b = setUp(five, FOES[foe].stones);
      let turns = 0;
      const rng = createRng('play', foe);
      while (leftOf(b, 0) && leftOf(b, 1) && turns < 80) {
        const mine = turns % 2 === 0;
        if (mine) {
          const s = b.stones.find((o) => o.side === 0 && !o.out)!;
          const t = b.stones
            .filter((o) => o.side === 1 && !o.out)
            .sort((p, q) => toEdge(p) - toEdge(q))[0]!;
          b = settle(b, s.id, Math.atan2(t.y - s.y, t.x - s.x), 0.8);
        } else {
          const m = choose(b, foe, rng);
          b = settle(b, m.id, m.dir, m.power);
        }
        turns++;
      }
      expect(turns, foe).toBeLessThan(80);
    }
  });
});
