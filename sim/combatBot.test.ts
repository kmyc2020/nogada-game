import { describe, expect, it } from 'vitest';
import { getGameData } from '../src/data';
import { COMBAT_BOTS, fight } from './combatBot';

const c = getGameData().combat;

describe('전투 균형 (봇)', () => {
  const winRate = (
    bot: keyof typeof COMBAT_BOTS,
    enemyId: string,
    weaponId: string,
    gearId: string,
  ) => {
    const n = bot === 'expert' ? 15 : 60;
    let wins = 0;
    for (let i = 0; i < n; i++)
      if (
        fight(c, COMBAT_BOTS[bot], { seed: `b${i}`, enemyId, weaponId, gearId }).outcome === 'won'
      )
        wins += 1;
    return wins / n;
  };

  it.each(c.weapons.map((w) => w.id))(
    '%s: 멧돼지는 연타로 못 이기고, 잘 읽거나 좋은 장비면 이긴다',
    (w) => {
      expect(winRate('strikeOnly', 'foe.boar', w, 'gear.cheap')).toBe(0);
      expect(winRate('expert', 'foe.boar', w, 'gear.cheap')).toBeGreaterThanOrEqual(0.5);
      expect(winRate('normal', 'foe.boar', w, 'gear.fine')).toBeGreaterThanOrEqual(0.9);
    },
  );

  it('쉬운 적은 보통 실력이면 싼 장비로 이긴다', () => {
    for (const w of c.weapons)
      expect(winRate('normal', 'foe.raccoon', w.id, 'gear.cheap')).toBeGreaterThanOrEqual(0.7);
  });
});
