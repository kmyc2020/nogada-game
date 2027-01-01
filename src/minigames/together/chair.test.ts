import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import {
  aimOf,
  CHAIR,
  heightAt,
  judge,
  SITTERS,
  startChair,
  stepChair,
  type Chair,
  type ChairEvent,
} from './chair';

const DT = 1000 / 60;
/** goal만큼 힘이 모이면 떼는 손. slip은 손이 어긋나는 시간(ms) */
function play(seed: number, goal: (s: Chair) => number, slip: number, gap = 180) {
  const rng = createRng('chair.test', seed);
  const s = startChair();
  const seen: ChairEvent[] = [];
  let want = -1;
  let rest = 0;
  for (let i = 0; i < 9000 && s.phase !== 'end'; i++) {
    let hold = false;
    if (s.phase === 'fix' && s.t >= s.busy) {
      rest -= DT;
      if (want < 0 && rest <= 0) want = goal(s) + (rng.normal() * slip) / CHAIR.charge;
      if (want >= 0) {
        hold = s.power < want;
        if (!hold) [want, rest] = [-1, gap];
      }
    }
    const pressed = s.phase === 'saw' && i % 15 === 0;
    seen.push(...stepChair(s, { hold, pressed }, DT, rng.next));
  }
  return { s, seen };
}
const wins = (goal: (s: Chair) => number, slip: number, gap?: number) =>
  Array.from({ length: 40 }, (_, i) => play(i, goal, slip, gap)).filter((r) => r.s.won).length;

describe('의자 고치기', () => {
  it('초록 칸에서 떼면 다 이기고, 손이 좀 느리고 어긋나도 거의 이긴다', () => {
    const { s, seen } = play(1, aimOf, 0);
    expect([s.won, s.falls, s.hits]).toEqual([true, 0, 17]);
    expect(seen.filter((e) => e.type === 'sit')).toHaveLength(5);
    expect(wins(aimOf, 100, 400)).toBeGreaterThan(35);
  });

  it('가만히 있거나, 끝까지 누르기만 하거나, 겁나서 톡톡 치기만 하면 진다', () => {
    expect(wins(() => 2, 0)).toBe(0);
    expect(wins(() => 0.97, 0)).toBe(0);
    expect(wins(() => 0.14, 10, 0)).toBe(0);
  });

  it('손이 많이 어긋나면 지기도 한다', () => {
    const n = wins(aimOf, 220);
    expect(n).toBeGreaterThan(4);
    expect(n).toBeLessThan(32);
  });

  it('너무 세면 못이 휘어 처음부터, 조금 빗나가면 반만 들어간다', () => {
    const s = startChair();
    Object.assign(s, { phase: 'fix', aim: 0.6, depth: 0.5, power: 0.99 });
    expect(judge(s, 0.99)).toBe('bent');
    expect(stepChair(s, { hold: false, pressed: false }, DT, () => 0.5)).toContainEqual(
      expect.objectContaining({ how: 'bent' }),
    );
    expect(s.depth).toBe(0);
    expect(s.busy).toBeGreaterThan(s.t + 600);
    Object.assign(s, { busy: 0, power: 0.6 + SITTERS[0]!.zone / 2 + 0.05 });
    stepChair(s, { hold: false, pressed: false }, DT, () => 0.5);
    expect(s.depth).toBe(CHAIR.near);
  });

  it('엉덩이는 서서 시작해 의자에 닿아 끝난다', () => {
    for (const { path } of SITTERS) expect([heightAt(path, 0), heightAt(path, 1)]).toEqual([1, 0]);
  });
});
