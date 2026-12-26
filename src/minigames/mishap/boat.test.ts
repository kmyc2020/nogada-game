import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { HITS, startDrag, startSide, stepDrag, stepSide, type Side, type SideEvent } from './boat';

const DT = 1000 / 60;
/** 문을 지나고 0.3초 뒤에 다음 문을 보고, 자리에 조금 어긋나게 서는 사람 */
function ride(seed: number, greedy: boolean) {
  const rng = createRng('boat', seed);
  const d = startDrag(rng);
  let goal = d.rows[0]!.gap;
  let last = -1;
  let seeAt = 0;
  while (!d.end && d.t < 120_000) {
    const row = d.rows[d.passed]!;
    if (d.passed !== last) [last, seeAt] = [d.passed, d.t + 300];
    if (seeAt >= 0 && d.t >= seeAt) [goal, seeAt] = [row.gap + (rng.next() - 0.5) * 70, -1];
    const off = goal - d.x;
    const steer = Math.abs(off) < 4 ? 0 : Math.sign(off);
    stepDrag(d, steer, greedy || (seeAt < 0 && Math.abs(off) < 14), DT);
  }
  return d;
}
const many = (greedy: boolean) => Array.from({ length: 200 }, (_, i) => ride(i, greedy));

describe('끌려가기', () => {
  it('빈 문은 늘 물 안에 있고 앞의 문에서 닿을 만큼만 옮겨 간다', () => {
    for (let i = 0; i < 100; i++) {
      const { rows } = startDrag(createRng('rows', i));
      let was = 180;
      for (const r of rows) {
        expect(r.gap).toBeGreaterThanOrEqual(62);
        expect(r.gap).toBeLessThanOrEqual(298);
        expect(Math.abs(r.gap - was)).toBeLessThanOrEqual(150);
        was = r.gap;
      }
    }
  });
  it('늘 당기면 뒤집히고, 자리를 잡고 당기면 40초 안에 지친다', () => {
    expect(many(true).filter((d) => d.end === 'sunk').length).toBeGreaterThan(160);
    const good = many(false);
    expect(good.filter((d) => d.end === 'caught').length).toBeGreaterThan(180);
    expect(good.reduce((s, d) => s + d.t, 0) / good.length).toBeLessThan(40_000);
  });
  it('부딪히고 0.9초 안에는 또 세지 않는다', () => {
    const d = startDrag(createRng('b'));
    d.rows = [20, 60, 100, 1000].map((y) => ({ y, gap: 300, w: 60, kind: 'rock' as const }));
    d.x = 60;
    for (let i = 0; i < 40; i++) stepDrag(d, -1, false, DT);
    expect(d.cracks).toBe(1);
  });
});

describe('뱃전', () => {
  const until = (s: Side, type: SideEvent['type'], rng = createRng('s'), dog = false) => {
    for (let i = 0; i < 2000; i++)
      if (stepSide(s, 0, false, dog, rng, DT).some((e) => e.type === type)) return;
    throw new Error(type);
  };
  it('머리가 나와 있을 때 그쪽을 보고 쳐야 맞는다', () => {
    const rng = createRng('a');
    const s = startSide(rng, 0);
    expect(stepSide(s, s.angle, true, false, rng, DT)[0]!.type).toBe('miss');
    until(s, 'up', rng);
    s.ready = 0;
    expect(stepSide(s, s.angle + 2, true, false, rng, DT)[0]!.type).toBe('miss');
    s.ready = 0;
    expect(stepSide(s, s.angle + 0.8, true, false, rng, DT)[0]!.type).toBe('hit');
  });
  it('세 대면 잡고, 금 셋이면 뒤집힌다', () => {
    const rng = createRng('c');
    const s = startSide(rng, 0);
    for (let i = 0; i < HITS; i++) {
      until(s, 'up', rng);
      stepSide(s, s.angle, true, false, rng, DT);
    }
    expect(s.end).toBe('landed');
    const lose = startSide(rng, 2);
    expect(lose.cracks).toBe(1);
    until(lose, 'sunk', rng);
    expect(lose.cracks).toBe(3);
  });
  it('강아지가 물면 1초 더 떠 있고, 두 번 솟을 동안 쉰다', () => {
    const rng = createRng('d');
    const s = startSide(rng, 0);
    until(s, 'bite', rng, true);
    expect(s.until - s.t).toBeCloseTo(2600);
    expect(s.bite).toBe('rest');
    until(s, 'ram', rng);
    until(s, 'boil', rng);
    expect(s.bite).toBe('rest');
  });
});
