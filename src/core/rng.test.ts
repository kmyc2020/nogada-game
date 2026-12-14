import { describe, expect, it } from 'vitest';
import { createRng, deriveRng, seedToString } from './rng';

const take = (rng: { next(): number }, n: number) => Array.from({ length: n }, () => rng.next());

describe('rng', () => {
  it('같은 키 → 같은 수열, 다른 키 → 다른 수열', () => {
    expect(take(createRng('a', 1), 5)).toEqual(take(createRng('a', 1), 5));
    expect(take(createRng('a', 1), 5)).not.toEqual(take(createRng('a', 2), 5));
    expect(take(deriveRng('s', 'market', 3, 8, 'fish.goby'), 3)).not.toEqual(
      take(deriveRng('s', 'market', 3, 8, 'fish.mackerel'), 3),
    );
  });

  it('키 조각의 경계가 섞이지 않는다 ("ab","c" ≠ "a","bc")', () => {
    expect(take(createRng('ab', 'c'), 3)).not.toEqual(take(createRng('a', 'bc'), 3));
  });

  it('고정된 기대값(엔진·버전이 달라도 같아야 한다)', () => {
    const rng = createRng('nogada', 'golden');
    const values = take(rng, 3).map((v) => Math.floor(v * 1e9));
    // 이 값이 바뀌면 기존 저장의 판 계획·시세 경로가 바뀐다. 의도한 변경일 때만 갱신한다.
    expect(values).toMatchInlineSnapshot(`
      [
        3550489,
        728124203,
        802947754,
      ]
    `);
  });

  it('next는 [0,1), int는 양 끝 포함', () => {
    const rng = createRng('range');
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      seen.add(rng.int(1, 3));
    }
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });

  it('normal은 평균 0·표준편차 1 근처', () => {
    const rng = createRng('normal');
    const n = 20000;
    let sum = 0;
    let sq = 0;
    for (let i = 0; i < n; i++) {
      const v = rng.normal();
      sum += v;
      sq += v * v;
    }
    const mean = sum / n;
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(Math.abs(Math.sqrt(sq / n - mean * mean) - 1)).toBeLessThan(0.03);
  });

  it('weightedIndex는 가중치에 비례하고 0 가중치는 고르지 않는다', () => {
    const rng = createRng('weights');
    const counts = [0, 0, 0];
    for (let i = 0; i < 30000; i++) counts[rng.weightedIndex([1, 0, 3])]!++;
    expect(counts[1]).toBe(0);
    expect(counts[2]! / counts[0]!).toBeGreaterThan(2.7);
    expect(counts[2]! / counts[0]!).toBeLessThan(3.3);
    expect(rng.weightedIndex([0, 0])).toBe(-1);
    expect(rng.weightedIndex([])).toBe(-1);
  });

  it('pick·chance·seedToString', () => {
    const rng = createRng('pick');
    expect(rng.pick([])).toBeUndefined();
    expect(['a', 'b']).toContain(rng.pick(['a', 'b']));
    expect(rng.chance(0)).toBe(false);
    expect(rng.chance(1)).toBe(true);
    expect(seedToString(123456789)).toBe('021i3v9');
    expect(seedToString(1)).toBe('0000001');
  });
});
