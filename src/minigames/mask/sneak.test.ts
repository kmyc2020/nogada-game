import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { openSnore, SNORE, stepSnore, type SnoreEvent } from './sneak';

const DT = 1000 / 60;
const STEP = (55 * DT) / 1000;
function sleep(ms: number, walks: (phase: string) => boolean, holds = false) {
  const rng = createRng('z', 1);
  const s = openSnore(0);
  const out: SnoreEvent[] = [];
  for (let t = DT; t < ms; t += DT)
    out.push(...stepSnore(s, walks(s.phase) ? STEP : 0, holds, rng, t, DT));
  return { s, types: out.map((e) => e.type) };
}

describe('코골이', () => {
  it('⑤ 멈춰 있으면 절대 안 깬다', () => {
    expect(sleep(120_000, () => false).s.brows).toBe(0);
  });
  it('⑥ 컥 하는 0.5초에 움직인 것은 안 센다', () => {
    const { s, types } = sleep(60_000, (p) => p !== 'quiet');
    expect(s.brows).toBe(0);
    expect(types).toContain('catch');
  });
  it('⑦ 조용할 때 움직이면 한 번에 하나씩, 셋째에 깬다', () => {
    const { types } = sleep(20_000, () => true);
    const told = types.filter((x) => x === 'brow' || x === 'wake');
    expect(told.slice(0, SNORE.brows)).toEqual(['brow', 'brow', 'wake']);
  });
  it('쥐고 0.8초면 들린다. 조용해져도 멈춰만 있으면 이어진다', () => {
    const { s, types } = sleep(1500, () => false, true);
    expect(types).toContain('lift');
    expect(s.brows).toBe(0);
  });
});
