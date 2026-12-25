/** 모래 고장의 판(M9-60c): 달리기는 숨을 아껴야 잘되고, 붓질과 별 잇기는 어느 화면에서나 끝난다 */
import { describe, expect, it } from 'vitest';
import { bottleOf, catches, makeDunes, startRide, stepRide, type Ride } from './run';

type Rule = (r: Ride, toTop: number) => boolean;
function race(seed: string, rule: Rule): { got: number; sec: number } {
  const dunes = makeDunes(seed);
  const r = startRide();
  const got = new Set<number>();
  let ms = 0;
  while (r.x < dunes.at(-1)!.x + 480 && ms < 300_000) {
    const next = dunes.find((d) => d.x > r.x);
    stepRide(r, dunes, rule(r, next ? next.x - r.x : 9999), 1000 / 60);
    dunes.forEach((_, i) => catches(r, bottleOf(dunes, i)) && got.add(i));
    ms += 1000 / 60;
  }
  return { got: got.size, sec: ms / 1000 };
}
const mean = (rule: Rule) => {
  const runs = Array.from({ length: 20 }, (_, i) => race(`r${i}`, rule));
  return {
    got: runs.reduce((n, r) => n + r.got, 0) / 20,
    sec: runs.reduce((n, r) => n + r.sec, 0) / 20,
  };
};

describe('언덕 달리기', () => {
  it('숨을 아꼈다가 언덕 앞에서 달리면 거의 다, 그냥 걸으면 거의 못 모은다', () => {
    const walk = mean(() => false);
    const mash = mean(() => true);
    const wise = mean((_, top) => top < 330);
    console.log(walk, mash, wise);
    expect(walk.got).toBeLessThan(2);
    expect(wise.got).toBeGreaterThan(8);
    expect(mash.got).toBeLessThan(wise.got);
    expect(wise.sec).toBeLessThan(45);
  });
});
