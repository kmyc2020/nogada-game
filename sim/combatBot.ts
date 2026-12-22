/** 전투 봇: 실력별 고르기 방식 (M5-01) */
import {
  act,
  canAct,
  currentMove,
  gearOf,
  hasOpening,
  maxPower,
  previewAction,
  startCombat,
  weaponOf,
  type CombatAction,
  type CombatSetup,
  type CombatState,
} from '../src/core/combat';
import { createRng, type Rng } from '../src/core/rng';
import type { CombatConfig } from '../src/data/schema';

export type CombatBot = (c: CombatConfig, s: CombatState, rng: Rng) => CombatAction;

const STRIKE: CombatAction = { type: 'strike' };
const GATHER: CombatAction = { type: 'gather' };
const BLOCK: CombatAction = { type: 'block' };

function options(c: CombatConfig, s: CombatState): CombatAction[] {
  return [
    STRIKE,
    GATHER,
    BLOCK,
    ...c.kit.map((k): CombatAction => ({ type: 'kit', kitId: k.id })),
  ].filter((a) => canAct(c, s, a));
}

function healIfLow(c: CombatConfig, s: CombatState, below: number): CombatAction | null {
  const food = c.kit.find((k) => k.heal && (s.kit[k.id] ?? 0) > 0);
  if (!food || s.hp > gearOf(c, s).hp * below) return null;
  return { type: 'kit', kitId: food.id };
}

/** 치기만 한다 */
const strikeOnly: CombatBot = () => STRIKE;

/** 아무거나 고른다 */
const random: CombatBot = (c, s, rng) => rng.pick(options(c, s))!;

/** 큰 공격을 절반쯤 막고, 가끔 힘을 모은다 */
const novice: CombatBot = (c, s, rng) => {
  const move = currentMove(c, s);
  if (move.big && rng.chance(0.6)) return BLOCK;
  const heal = healIfLow(c, s, 0.3);
  if (heal) return heal;
  if (!hasOpening(move, s) && s.power < 2 && rng.chance(0.3)) return GATHER;
  return STRIKE;
};

/** 행동을 읽는다: 큰 공격은 막고, 웅크리면 모으고, 빈틈에 터뜨린다 */
const normal: CombatBot = (c, s) => {
  const move = currentMove(c, s);
  const strike = previewAction(c, s, STRIKE)!;
  if (strike.dealt >= s.enemyHp || hasOpening(move, s)) return STRIKE;
  if (move.big) return BLOCK;
  const danger = (move.attack?.damage ?? 0) * (move.attack?.times ?? 0);
  if (!move.attack) {
    const heal = healIfLow(c, s, 0.5);
    if (heal) return heal;
  }
  if (danger >= s.hp) return healIfLow(c, s, 1) ?? BLOCK;
  if (move.breakAt && strike.dealt >= move.breakAt) return STRIKE;
  if (weaponOf(c, s).blockStagger && move.attack) return BLOCK;
  if (s.power < maxPower(weaponOf(c, s)) && !weaponOf(c, s).combo) return GATHER;
  return move.guard && s.power < maxPower(weaponOf(c, s)) ? GATHER : STRIKE;
};

/** 고를 수 있는 행동마다 앞일을 여러 번 그려 보고 가장 나은 것을 고른다(진짜 시드는 보지 않는다) */
const expert: CombatBot = (c, s, rng) => {
  let best: CombatAction = STRIKE;
  let bestScore = -Infinity;
  const seeds = Array.from({ length: 24 }, () => `guess${rng.int(0, 1e9)}`);
  for (const action of options(c, s)) {
    let score = 0;
    for (const seed of seeds) {
      const guess: CombatState = { ...s, setup: { ...s.setup, seed } };
      const end = play(c, act(c, guess, action)!.state, normal, rng);
      score += end.outcome === 'won' ? 100 + end.hp : -end.enemyHp;
    }
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  return best;
};

export const COMBAT_BOTS = { strikeOnly, random, novice, normal, expert } as const;

function play(c: CombatConfig, start: CombatState, bot: CombatBot, rng: Rng): CombatState {
  let s = start;
  for (let i = 0; i < 100 && s.outcome === 'playing'; i++) s = act(c, s, bot(c, s, rng))!.state;
  return s;
}

export function fight(c: CombatConfig, bot: CombatBot, setup: CombatSetup): CombatState {
  return play(c, startCombat(c, setup), bot, createRng(setup.seed, 'combat-bot'));
}
