/** 달 없는 밤의 난이도: 자리 잡기와 누구를 세우는지가 이기고 지는 까닭이다 (M9-20c) */
import { describe, expect, it } from 'vitest';
import type { Helper, HelpKind } from '../src/core/watch';
import { getGameData } from '../src/data';
import { playWatch, type WatchSkill } from './watchBot';

const { levels, foes } = getGameData().watch;
const team = (helps: HelpKind[], pets: number): Helper[] => [
  ...helps.map((help) => ({ id: help, help, power: 0 })),
  ...Array.from({ length: pets }, (_, i) => ({ id: `pet${i}`, help: 'pet' as const, power: 1 })),
];
const rate = (level: number, skill: WatchSkill, helpers: Helper[], prep: number, n = 40) => {
  let won = 0;
  for (let i = 0; i < n; i++)
    if (
      playWatch({ seed: `r${i}`, level: levels[level]!, foes, helpers, prep }, skill).phase ===
      'won'
    )
      won++;
  return won / n;
};
const last = levels.length - 1;

describe('달 없는 밤의 난이도', () => {
  it('아무것도 안 하면 첫 밤도 못 지킨다', () => {
    expect(rate(0, 'idle', [], 3)).toBeLessThan(0.1);
  });
  it('첫 밤은 돌만 던져도 지킨다', () => {
    expect(rate(0, 'stone', [], 3)).toBeGreaterThan(0.9);
  });
  it('마지막 밤은 돌만 던지거나 혼자 아무 데나 놓아서는 못 지킨다', () => {
    expect(rate(last, 'stone', team(['shoot', 'smash'], 2), 4)).toBeLessThan(0.05);
    expect(rate(last, 'random', [], 3)).toBeLessThan(0.1);
  });
  it('마지막 밤에 이웃과 펫을 아무 데나 세우면 절반쯤 지고, 잘 세우면 지킨다', () => {
    const helpers = team(['shoot', 'smash'], 1);
    const loose = rate(last, 'random', helpers, 4);
    expect(loose).toBeGreaterThan(0.05);
    expect(loose).toBeLessThan(0.6);
    expect(rate(last, 'smart', helpers, 4, 12)).toBeGreaterThan(0.9);
  });
});
