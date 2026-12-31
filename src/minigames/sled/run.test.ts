import { describe, expect, it } from 'vitest';
import {
  EDGE,
  halfAt,
  inAir,
  RAMPS,
  ROWS,
  startRun,
  stepRun,
  type Run,
  type RunEvent,
} from './run';

const DT = 1000 / 60;
type Hand = (r: Run) => { steer: number; tuck?: boolean; jump?: boolean };
function ride(hand: Hand, r = startRun(), until: (r: Run) => boolean = () => false) {
  const seen: RunEvent[] = [];
  for (let i = 0; i < 60 * 240 && !r.end && !until(r); i++)
    seen.push(...stepRun(r, { tuck: false, jump: false, ...hand(r) }, DT));
  return { r, seen };
}
/** 느린 손: 새 문은 see만큼 늦게 알아보고, 제 자리는 lag만큼 늦게 안다 */
function slow(see: number, lag: number): Hand {
  const xs: number[] = [];
  let [row, at, goal] = [-1, 0, 0];
  return (r) => {
    if (row !== r.passed) [row, at] = [r.passed, r.t + see];
    if (r.t >= at) goal = ROWS[r.passed]?.gap ?? 0;
    xs.push(r.x);
    const off = goal - xs[Math.max(0, xs.length - 1 - Math.round(lag / DT))]!;
    return { steer: Math.abs(off) < 26 ? 0 : Math.sign(off) };
  };
}

describe('눈사태 썰매', () => {
  it('문마다 닿을 수 있고 문 안에는 막는 것이 없다', () => {
    ROWS.forEach((row, i) => {
      for (const it of row.items)
        expect(Math.abs(it.x - row.gap) - it.r).toBeGreaterThanOrEqual(row.w / 2 - 1);
      expect(Math.abs(row.gap)).toBeLessThan(halfAt(row.y) - 11);
      const prev = ROWS[i - 1];
      if (!prev) return;
      expect(Math.abs(row.gap - prev.gap) / 250).toBeLessThan(((row.y - prev.y) / 280) * 0.7);
    });
  });
  it('느린 손도 안 묻히고 끝까지 간다', () => {
    const { r } = ride(slow(600, 150));
    expect(r.end).toBe(true);
    expect(r.buried).toBe(0);
    expect(r.bumps).toBeLessThan(3);
    expect(ride(slow(600, 250)).r.buried).toBeLessThan(2);
    expect(r.t).toBeGreaterThan(55_000);
    expect(r.t).toBeLessThan(75_000);
  });
  it('가만히 있으면 묻히지만 끝까지는 간다', () => {
    const { r } = ride(() => ({ steer: 0 }));
    expect(r.buried).toBeGreaterThan(0);
    expect(r.y).toBeGreaterThanOrEqual(EDGE);
  });
  it('둔덕 앞에서 누르면 웅크렸다가 바위를 넘고, 안 누르면 부딪힌다', () => {
    for (const jump of [true, false]) {
      const from = startRun(2);
      from.x = 100;
      let done = false;
      const { seen } = ride(
        (r) => {
          const now = jump && !done && RAMPS[0] - r.y < 200;
          if (now) done = true;
          return { steer: 0, jump: now };
        },
        from,
        (r) => r.y > RAMPS[0] + 320,
      );
      const names = seen.map((e) => e.type);
      expect(names.includes('big')).toBe(jump);
      expect(names.includes('bump')).toBe(!jump);
    }
  });
  it('물구멍은 뛰어넘지만 나무는 못 넘는다', () => {
    for (const [part, kind] of [
      [1, 'hole'],
      [0, 'pine'],
    ] as const) {
      const from = startRun(part);
      const row = ROWS[from.passed]!;
      expect(row.kind).toBe(kind);
      from.x = row.items[0]!.x;
      const { seen } = ride(
        (r) => ({ steer: 0, jump: !inAir(r) && row.y - r.y < 50 }),
        from,
        (r) => r.y > row.y + 40,
      );
      expect(seen.some((e) => e.type === 'bump')).toBe(kind === 'pine');
    }
  });
  it('부딪혀도 머리에는 다섯까지만 쌓이고, 한 번 부딪혀서는 안 묻힌다', () => {
    const { r } = ride(() => ({ steer: 1 }));
    expect(r.hats.length).toBeLessThanOrEqual(5);
    const one = startRun();
    one.x = 140;
    ride(
      () => ({ steer: 0 }),
      one,
      (x) => x.bumps === 1 && x.t > x.hurtUntil,
    );
    expect(one.buried).toBe(0);
  });
});
