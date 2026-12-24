import { describe, expect, it } from 'vitest';
import { getGameData } from '../src/data';
import { combatOf } from '../src/data/foes';
import { DUEL_SKILLS, runDuel } from './duelBot';

const config = combatOf(getGameData().combat);
function many(skill: keyof typeof DUEL_SKILLS, enemyId: string, weaponId: string, gearId: string) {
  const list = Array.from({ length: 24 }, (_, i) =>
    runDuel({ config, seed: `b${i}`, enemyId, weaponId, gearId }, DUEL_SKILLS[skill]),
  );
  const ms = list.map((r) => r.ms).sort((a, b) => a - b);
  return {
    win: list.filter((r) => r.outcome === 'won').length / list.length,
    seconds: ms[Math.floor(ms.length / 2)]! / 1000,
  };
}

describe('전투 균형 (봇)', () => {
  it.each(config.weapons.map((w) => w.id))(
    '%s: 어려운 적은 마구 치면 지고, 피하며 싸우면 이긴다',
    (w) => {
      expect(many('masher', 'foe.boar', w, 'gear.cheap').win).toBeLessThanOrEqual(0.1);
      expect(many('normal', 'foe.boar', w, 'gear.cheap').win).toBeGreaterThanOrEqual(0.8);
    },
  );

  it('초보도 좋은 장비면 어려운 적을 절반 넘게 이긴다(돈으로 넘을 수 있다)', () => {
    for (const w of config.weapons) {
      const fine = many('novice', 'foe.boar', w.id, 'gear.fine').win;
      expect(fine).toBeGreaterThanOrEqual(0.5);
      expect(fine).toBeGreaterThan(many('novice', 'foe.boar', w.id, 'gear.cheap').win);
    }
  });

  // 적이 늘수록 오래 걸려 무기마다 나눠 잰다
  it.each(config.weapons.map((w) => w.id))(
    '보통 실력의 한 판은 20초~1분이다 (%s)',
    (weaponId) => {
      for (const e of config.enemies) {
        const { seconds } = many('normal', e.id, weaponId, 'gear.cheap');
        expect(seconds, e.id).toBeGreaterThanOrEqual(20);
        expect(seconds, e.id).toBeLessThanOrEqual(60);
      }
    },
    30_000,
  );
});
