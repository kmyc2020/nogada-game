/** 그림패의 난이도: 버릇을 읽으면 이기고, 참말만 하거나 아무렇게나 두면 진다 (M9-20d) */
import { describe, expect, it } from 'vitest';
import { cardsWon, spread } from '../src/core/cardPlay';
import { getGameData } from '../src/data';
import { playCards, type CardSkill } from './cardBot';

const { cards: c } = getGameData();
const rate = (i: number, skill: CardSkill) => {
  let won = 0;
  let rounds = 0;
  for (let k = 0; k < 100; k++) {
    const setup = {
      seed: `c${k}`,
      cards: c.cards,
      deck: spread(c.starter),
      rival: c.rivals[i]!,
      beans: c.beans,
      rounds: c.rounds,
    };
    const g = playCards(setup, skill, `b${k}`);
    if (cardsWon(g)) won++;
    rounds += g.round;
  }
  return { won: won / 100, rounds: rounds / 100 };
};

describe('처음 받은 묶음으로 두어도', () => {
  c.rivals.forEach((r, i) =>
    it(`${r.id}: 버릇을 읽는 사람이 이긴다`, () => {
      const reader = rate(i, 'reader');
      expect(reader.won).toBeGreaterThan(0.55);
      // 두세 번 만에 끝나지도, 늘어지지도 않는다
      expect(reader.rounds).toBeGreaterThan(3);
      expect(reader.rounds).toBeLessThan(12);
      expect(rate(i, 'honest').won).toBeLessThan(0.35);
      expect(rate(i, 'blind').won).toBeLessThan(0.35);
    }),
  );
});
