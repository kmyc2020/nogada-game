import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { BUMPS, openGreet, stepGreet, type Bump, type GreetEvent } from './greet';

const DT = 1000 / 60;
/** 기다릴 때마다 pick이 고른 것을 누른다 */
function play(pick: (right: Bump, n: number) => Bump | 'hum' | null, ms = 60_000, seed = 'g') {
  const rng = createRng(seed, 1);
  const g = openGreet(rng, 0);
  const all: GreetEvent[] = [];
  const shown: number[] = [];
  let n = 0;
  for (let t = DT; t < ms && g.phase !== 'over'; t += DT) {
    let input: { bump: Bump | null; hum: boolean } = { bump: null, hum: false };
    if (g.phase === 'wait') {
      const p = pick(g.show[g.done]!, n++);
      if (p !== 'hum') input = { bump: p, hum: false };
    } else if (g.phase === 'huh' && pick(g.show[g.done]!, n) === 'hum')
      input = { bump: null, hum: true };
    const out = stepGreet(g, input, rng, t);
    for (const e of out) if (e.type === 'show') shown[g.who] = (shown[g.who] ?? 0) + 1;
    all.push(...out);
  }
  return { g, all, shown };
}
const wrong = (b: Bump) => BUMPS.find((o) => o !== b)!;

describe('어깨 인사', () => {
  it('② 막내는 하나, 둘째는 둘, 맏이는 셋을 보여 주고 맏이의 끝은 엉덩이다', () => {
    for (const seed of ['a', 'b', 'c']) {
      const { g, shown, all } = play((b) => b, 60_000, seed);
      expect(shown).toEqual([1, 2, 3]);
      expect(g.busted).toBe(false);
      expect(g.show[2]).toBe('hip');
      expect(all.filter((e) => e.type === 'bump')).toHaveLength(6);
    }
  });
  it('③ 틀려도 에헴이면 넘어간다', () => {
    let slips = 0;
    const { g, all } = play((b) => (slips++ < 1 ? wrong(b) : 'hum'), 4000);
    expect(all.map((e) => e.type)).toContain('excused');
    expect(g.busted).toBe(false);
  });
  it('③ 아무것도 안 해도 3초는 기다리고, 그 뒤 처음부터 다시 보여 준다', () => {
    const { all, g } = play(() => null, 7000);
    expect(all.map((e) => e.type)).toEqual(['show', 'huh', 'again', 'show']);
    expect(g.hums).toBe(1);
  });
  it('④ 셋째로 틀리면 들통난다', () => {
    const { g, all } = play((b) => wrong(b));
    expect(all.filter((e) => e.type === 'huh')).toHaveLength(2);
    expect(g.busted).toBe(true);
  });
});
