/**
 * 나를 닮은 그림자와의 싸움(M9-87, jobs/self.md §2.3). 숫자는 손으로 정한 목표.
 * combat.json에 넣으면 마을 연습장에 미리 나와 버리므로 첫 판에서만 끼워 넣는다.
 */
import type { DuelPlan } from '../../core/duel';
import type { CombatConfig, CombatEnemy } from '../../data/schema';

export const SHADOW_ID = 'foe.shadow_one';
export const SHADOW = { hp: 800, wakeAt: 0.25, again: 0.6, wake: 0.3, me: 96 } as const;

export interface ShadowWords {
  name: string;
  moons: string;
  halo: string;
  behind: string;
  rage: string;
}

const shadowFoe = (w: ShadowWords): CombatEnemy => {
  const damage = 10;
  const calm = { weight: 1, moves: ['move.moons', 'move.halo'] };
  return {
    id: SHADOW_ID,
    name: w.name,
    emoji: '👤',
    level: '100',
    desc: w.name,
    winText: w.name,
    loseText: w.name,
    hp: SHADOW.hp,
    radius: 13,
    speed: 120,
    gapMs: 900,
    moves: [
      {
        id: 'move.moons',
        kind: 'moons',
        name: w.moons,
        windup: 620,
        recover: 900,
        open: true,
        count: 3,
        every: 420,
        damage,
      },
      {
        id: 'move.halo',
        kind: 'halo',
        name: w.halo,
        windup: 1000,
        recover: 1100,
        open: true,
        from: 52,
        radius: 190,
        spread: 500,
        damage,
      },
      {
        id: 'move.behind',
        kind: 'behind',
        name: w.behind,
        windup: 560,
        recover: 800,
        open: true,
        radius: 60,
        arc: 120,
        damage,
      },
    ],
    phrases: [calm],
    rage: {
      below: 0.6,
      name: w.rage,
      phrases: [{ weight: 1, moves: ['move.behind', 'move.moons', 'move.halo'] }, calm],
    },
  };
};

/** from: 그림자가 이 비율의 체력으로 시작한다 */
export function shadowDuel(config: CombatConfig, w: ShadowWords, seed: string, from = 1): DuelPlan {
  return {
    config: {
      ...config,
      enemies: [...config.enemies.filter((e) => e.id !== SHADOW_ID), shadowFoe(w)],
    },
    seed,
    enemyId: SHADOW_ID,
    weaponId: 'style.sword',
    gearId: '',
    foe: { hp: 1, damage: 1 },
    kit: {
      hp: SHADOW.me,
      maxHp: SHADOW.me,
      attackMul: 1,
      foods: [],
      bombs: 0,
      evo: { level: 0, wakeAt: SHADOW.wakeAt, ...(from < 1 && { from }) },
    },
  };
}
