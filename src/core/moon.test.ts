/** 돌아오는 초승달(jobs/self.md §8 걸음 1) */
import { describe, expect, it } from 'vitest';
import { HALO, MOON, stepHalo, stepMoon, throwHalo, throwMoon, type Body, type Moon } from './moon';

const DT = 1000 / 60;
const box = { left: 0, right: 600, top: 0, bottom: 600 };
/** 끝날 때까지 날린다 */
function fly(m: Moon, home: { x: number; y: number }, bodies: Body[] = [], walk = { x: 0, y: 0 }) {
  const hits: number[] = [];
  const path: { x: number; y: number }[] = [];
  let ms = 0;
  let bounces = 0;
  for (; ms < 5000; ms += DT) {
    const out = stepMoon(m, { home, bodies, box }, DT);
    hits.push(...out.hits);
    path.push({ x: m.x, y: m.y });
    if (out.bounced) bounces++;
    home.x += (walk.x * DT) / 1000;
    home.y += (walk.y * DT) / 1000;
    if (out.done) return { hits, path, ms, bounces };
  }
  throw new Error('끝나지 않는다');
}

describe('초승달', () => {
  it('200px 나갔다가 손으로 돌아오고, 갈 때와 올 때 한 번씩 맞는다', () => {
    const me = { x: 100, y: 300 };
    const out = fly(throwMoon(me, 0, 'me'), { ...me }, [{ id: 7, x: 200, y: 300, r: 12 }]);
    expect(Math.max(...out.path.map((q) => q.x))).toBeCloseTo(100 + MOON.mine.out, 0);
    expect(out.hits).toEqual([7, 7]);
    expect(out.ms).toBeGreaterThan(600);
    expect(out.ms).toBeLessThan(1300);
    const last = out.path.at(-1)!;
    expect(Math.hypot(last.x - me.x, last.y - me.y)).toBeLessThanOrEqual(MOON.grab + 1);
  });
  it('내가 움직이면 돌아오는 길이 휘어, 옆에 있던 것도 벤다', () => {
    const aside: Body[] = [{ id: 1, x: 190, y: 380, r: 12 }];
    const still = fly(throwMoon({ x: 100, y: 300 }, 0, 'me'), { x: 100, y: 300 }, aside);
    expect(still.hits).toEqual([]);
    const walked = fly(throwMoon({ x: 100, y: 300 }, 0, 'me'), { x: 100, y: 300 }, aside, {
      x: 0,
      y: 190,
    });
    expect(walked.hits).toEqual([1]);
  });
  it('벽 앞에 선 것은 세 번 맞고, 벽에는 한 번만 튕긴다', () => {
    const out = fly(throwMoon({ x: 520, y: 300 }, 0, 'me'), { x: 520, y: 300 }, [
      { id: 3, x: 575, y: 300, r: 13 },
    ]);
    expect(out.hits).toEqual([3, 3, 3]);
    expect(out.bounces).toBe(1);
  });
  it('구석에 던져도 끝난다', () => {
    for (let a = 0; a < 16; a++) {
      const me = { x: 8, y: 8 };
      expect(fly(throwMoon(me, (a * Math.PI) / 8, 'me'), { ...me }).ms).toBeLessThan(2000);
    }
  });
});

describe('둥근 달', () => {
  const ring = (h: ReturnType<typeof throwHalo>, bodies: Body[]) => {
    const hits: number[] = [];
    for (;;) {
      const out = stepHalo(h, bodies, DT);
      hits.push(...out.hits);
      if (out.done) return hits;
    }
  };
  it('내 것은 붙은 것부터 160까지 한 번씩 맞힌다', () => {
    const at = [5, 60, 155, 200].map((x, id) => ({ id, x, y: 0, r: 12 }));
    expect(ring(throwHalo({ x: 0, y: 0 }, HALO), at)).toEqual([0, 1, 2]);
  });
  it('그림자의 것은 40 안에 붙어 있으면 안 맞는다', () => {
    const at = [30, 60, 180, 240].map((x, id) => ({ id, x, y: 0, r: 9 }));
    const h = throwHalo({ x: 0, y: 0 }, { from: 40, to: 190, ms: 500, hollow: true });
    expect(ring(h, at)).toEqual([1, 2]);
  });
});
