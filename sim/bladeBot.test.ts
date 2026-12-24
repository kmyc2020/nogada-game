/** 떠돌이 고수(M9-20c): 찍어서는 못 이기고, 수첩을 채워 읽으면 이긴다 */
import { describe, expect, it } from 'vitest';
import { bladeWon } from '../src/core/blade';
import { getGameData } from '../src/data';
import { bladeBot, playBlade, type BladeSkill } from './bladeBot';

const { people } = getGameData().wanderers;
const BOUTS = 120;
const rate = (n: number, skill: BladeSkill, full: boolean) => {
  const foe = people[n]!;
  let won = 0;
  for (let i = 0; i < BOUTS; i++) {
    const seed = `${n}/${i}`;
    const known = full ? 2 ** foe.forms.length - 1 : 0;
    won += +(bladeWon(playBlade({ seed, foe, edge: 1, known }, bladeBot(skill, seed))) === true);
  }
  return won / BOUTS;
};

describe('칼 맞대기 봇', () => {
  it.each(people.map((p, i) => [p.name, i] as const))('%s', (_, n) => {
    expect(rate(n, 'blind', false)).toBeLessThan(0.05);
    // 첫 사람만 보이는 대로 막아도 된다
    if (n > 0) expect(rate(n, 'shown', false)).toBeLessThan(0.25);
    expect(rate(n, 'reader', true)).toBeGreaterThan(0.9);
  });
  it('뒤로 갈수록 처음 보고는 이기기 어렵다', () => {
    expect(rate(0, 'reader', false)).toBeGreaterThan(0.8);
    expect(rate(5, 'reader', false)).toBeLessThan(0.3);
  });
});
