/** 용의 숨결 첫 판의 싸움 둘(M9-80b): 흰 그늘 범, 물빛 용. 숫자는 손으로 정한 목표(jobs/max.md §4.1) */
import type { DuelPlan } from '../../core/duel';
import { BREATH_MATES } from '../../core/duelMate';
import type { CombatConfig } from '../../data/schema';

/** 펫의 차례(단추 1·2) */
export const RABBIT = 0;
export const DRAGON = 1;
const HIT = 9;
const FOOD = { emoji: '🍙', heal: 30 };

/** wait: 첫 숨결까지. nod: 용이 토끼를 인정했는가 */
const FIGHTS = [
  { id: 'foe.breath_tiger', from: 'foe.white_tiger', hp: 2000, wait: 9000, nod: false },
  { id: 'foe.breath_dragon', from: 'foe.water_dragon', hp: 24000, wait: 14000, nod: true },
] as const;
/** 짓을 단순하게: 펫 둘이 하는 일이 보여야 한다 */
const ORDER: Record<string, readonly string[]> = {
  'foe.white_tiger': ['move.claw', 'move.hop', 'move.claw_big', 'move.scratch'],
  'foe.water_dragon': ['move.embers', 'move.tail', 'move.dive', 'move.breath'],
};

export function breathConfig(config: CombatConfig): CombatConfig {
  const mine = FIGHTS.map(({ id, from, hp }) => {
    const { rage: _r, last: _l, end: _e, ...rest } = config.enemies.find((e) => e.id === from)!;
    const order = ORDER[from]!;
    const moves = rest.moves
      .filter((m) => order.includes(m.id))
      .map((m) => ('damage' in m ? { ...m, damage: HIT } : m));
    return { ...rest, id, hp, moves, phrases: [{ weight: 1, moves: [...order] }] };
  });
  const ids: string[] = FIGHTS.map((f) => f.id);
  return { ...config, enemies: [...config.enemies.filter((e) => !ids.includes(e.id)), ...mine] };
}

export function breathDuel(config: CombatConfig, step: number, seed: string): DuelPlan {
  const f = FIGHTS[step]!;
  return {
    config,
    seed,
    enemyId: f.id,
    weaponId: 'style.sword',
    gearId: '',
    foe: { hp: 1, damage: 1 },
    kit: {
      hp: 100,
      maxHp: 100,
      attackMul: 1,
      bombs: 0,
      foods: [FOOD, FOOD],
      pack: {
        mates: BREATH_MATES.map((def, i) => ({
          def,
          hp: def.maxHp,
          down: false,
          ...(i === DRAGON && { wait: f.wait }),
        })),
        sweep: false,
        retreat: true,
        boss: true,
        nod: f.nod ? [RABBIT] : [],
      },
    },
  };
}
