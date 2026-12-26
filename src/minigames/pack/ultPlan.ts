/** 달을 찧는 토끼 첫 판의 싸움(M9-80b): 물빛 용의 짓 다섯을 늘 같은 차례로. 숫자는 손으로 정한 목표(jobs/max.md §3.1) */
import type { DuelPlan } from '../../core/duel';
import { MOON_MATE } from '../../core/duelMate';
import type { CombatConfig, CombatMove } from '../../data/schema';

const ID = 'foe.ult_dragon';
const HP = 76000;
const HIT = 12;
const ORDER = ['move.embers', 'move.dive', 'move.tail', 'move.breath', 'move.embers'];
const FOOD = { emoji: '🍙', heal: 30 };

/** foes.json에 적으면 용의 짓을 통째로 베끼게 되어 여기서 고쳐 쓴다 */
export function ultConfig(config: CombatConfig, name: string): CombatConfig {
  const dragon = config.enemies.find((e) => e.id === 'foe.water_dragon')!;
  const { rage: _rage, last: _last, end: _end, ...rest } = dragon;
  const moves = dragon.moves
    .filter((m) => ORDER.includes(m.id))
    .map((m): CombatMove => {
      // 온 싸움터에 흩어져 떨어진다. 한 줄로는 열넷이 다 들어가지 않는다
      if (m.kind === 'rain') return { ...m, damage: HIT, shape: 'scatter', count: 14, delay: 1600 };
      return 'damage' in m ? { ...m, damage: HIT } : m;
    });
  const phrases = [{ weight: 1, moves: ORDER }];
  const foe = { ...rest, id: ID, name, hp: HP, moves, phrases };
  return { ...config, enemies: [...config.enemies.filter((e) => e.id !== ID), foe] };
}

export const ultDuel = (config: CombatConfig, seed: string): DuelPlan => ({
  config,
  seed,
  enemyId: ID,
  weaponId: 'style.sword',
  gearId: '',
  foe: { hp: 1, damage: 1 },
  kit: {
    hp: 100,
    maxHp: 100,
    attackMul: 15,
    bombs: 0,
    foods: [FOOD, FOOD],
    pack: {
      mates: [{ def: MOON_MATE, hp: MOON_MATE.maxHp, down: false, zeal: 1 }],
      sweep: false,
      retreat: true,
      boss: true,
    },
  },
});
