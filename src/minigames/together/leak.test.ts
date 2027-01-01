/** 비 새는 밤(M9-76h): 미리 맺히고, 손가락으로도 닿고, 서른 초면 끝난다 */
import { expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { LEAK, leakX, startLeak, stepLeak } from './leak';

const DT = 1000 / 60;
/** 맺힌 것을 늦게 보고 걸어가는 손 */
function play(seed: number, late: number, speed: number) {
  const s = startLeak(createRng('leak', String(seed)));
  const kinds = new Set(s.list.map((l) => l.kind));
  while (!s.over) {
    const next = s.list.find((l) => !l.done && s.t > l.at + late);
    const gap = next ? leakX(next, s.t) - s.x : 0;
    const step = (speed * DT) / 1000;
    stepLeak(s, null, Math.max(-step, Math.min(step, gap)), DT);
  }
  return { ...s, kinds, rate: s.caught / (s.caught + s.missed) };
}
const mean = (late: number, speed: number) =>
  Array.from({ length: 30 }, (_, i) => play(i, late, speed).rate).reduce((a, b) => a + b) / 30;

it('보고 따라가면 거의 다 받고, 가만히 있으면 많이 놓친다', () => {
  const table = { usual: mean(300, LEAK.speed), slow: mean(500, 240), idle: mean(1e9, 0) };
  expect(table.usual, JSON.stringify(table)).toBeGreaterThan(0.93);
  expect(table.slow, JSON.stringify(table)).toBeGreaterThan(0.6);
  expect(table.idle, JSON.stringify(table)).toBeLessThan(0.45);
});

it('서른 초에 끝나고 물방울·물줄기·큰 물줄기가 모두 나온다', () => {
  const s = play(2, 300, LEAK.speed);
  expect(s.t).toBeLessThan(LEAK.ms + 50);
  expect(s.kinds).toEqual(new Set(['drop', 'pour', 'big']));
  expect(s.list.every((l) => l.done)).toBe(true);
  expect(LEAK.warn).toBeGreaterThanOrEqual(480);
});
