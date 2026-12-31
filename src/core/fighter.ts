/** 싸우러 나가는 나의 힘. 무기·장비·스탯·동료를 한데 모은다 */
import type { CombatConfig, GameData, ToolDef, TraitDef } from '../data';
import { withTrait, type DuelTalents, type ShieldTalent } from './duel';
import { hasTrick } from './fame';
import { gradeColor } from './rarity';
import { alloyOf, isAwake, traitOf } from './gear';
import { companion, duelPet, type DuelPet } from './pets';
import { petKit } from './petSkills';
import { computeStats } from './progression';
import { boonSum, boonTalents } from './abyss';
import { foodMulOf, maxHpOf } from './field';
import { gearInUse } from './repair';
import { shapeMods, toolShape, withShape } from './forge';
import { pathFor, withPath, type PathPower } from './paths';
import { gemGlow } from './gems';
import { soulKit } from './soulGear';
import type { BodyId } from './body';
import { bodyToday } from './mealBody';
import type { SoulKit } from './duelSoul';
import type { EvoKit } from './duelEvo';
import { evoKit } from './evolve';
import type { GameState } from './state';
import { STAT } from './statIds';

/** 싸우러 나가는 나: 무기·장비·스탯·동료에서 나온 힘. 필드의 싸움이 쓴다 */
export interface Fighter {
  weaponId: string;
  /** 무기에 새긴 버릇(M8-01) */
  trait: TraitDef | null;
  /** 두드린 모양의 배율(M9-20a) */
  shape: ReturnType<typeof shapeMods>;
  /** 고른 갈래(M9-20b) */
  path: PathPower | null;
  /** 무기에 든 넋(M9-105). 모아치기가 그 보스의 짓이 된다 */
  soul: SoulKit | null;
  /** 먹고 바뀐 몸(M9-107). 구르기가 그 몸대로 바뀐다 */
  body: BodyId | null;
  /** 진화한 힘, 또는 새는 힘(M9-89) */
  evo: EvoKit | null;
  /** 입힌 쇠의 빛깔(M8-09b) */
  blade: string | null;
  /** 박은 보석의 빛깔(M8-09b) */
  glow: string | null;
  /** 든 방패의 도구 ID(M9-20b). 활을 들었으면 null */
  shield: string | null;
  maxHp: number;
  attackMul: number;
  /** 먹은 것이 낫게 하는 양의 배율, 싸움 재주(M8-07b) */
  foodMul: number;
  talents: DuelTalents;
  /** 사냥꾼 비법(M8-08d): 덫 놓기·급소 보기 */
  trap: boolean;
  vital: boolean;
  /** 데려가는 동료(M5-05) */
  pet: DuelPet | null;
}

/** 날램과 보석을 아무리 겹쳐도 쉬는 시간은 이보다 짧아지지 않는다 */
const MIN_COOLDOWN = 0.4;

/** 방패의 힘(M9-20b). read = 능력치 읽기 */
const shieldTalent = (read: (stat: string) => number): ShieldTalent => ({
  cut: Math.min(0.9, read(STAT.combatGuard)),
  parry: read(STAT.combatParry),
  mirror: read(STAT.combatMirror),
  thorn: read(STAT.combatThorn),
  mend: read(STAT.combatMend),
  gong: read(STAT.combatGong),
});
/** 그 방패 하나만 들었을 때의 힘(연습·맛보기) */
export const shieldOf = (tool: ToolDef): ShieldTalent =>
  shieldTalent((id) =>
    tool.effects.reduce((n, e) => (e.stat === id && 'add' in e ? n + e.add : n), 0),
  );

/** 신난 동료(끝없는 굴의 힘) */
const cheered = (pet: DuelPet, mul: number): DuelPet => ({ ...pet, power: pet.power * mul });

/** 무기가 없으면 null */
export function fighterOf(state: GameState, data: GameData): Fighter | null {
  const weapon = gearInUse(state, data, data.jobs.explore.toolSlot);
  if (!weapon?.style) return null;
  const stats = computeStats(state, data);
  const friend = companion(state, data);
  // 활은 두 손으로 쏘므로 방패를 들지 못한다
  const twoHands = !!data.combat.weapons.find((w) => w.id === weapon.style)?.bow;
  const shield = stats[STAT.combatGuard]! > 0 && !twoHands;
  const trait = traitOf(state, data, weapon.id);
  const shape = shapeMods(data, toolShape(state, weapon.id));
  const path = pathFor(state, data, weapon.style);
  return {
    shield: shield ? (state.tools.equipped['slot.shield'] ?? null) : null,
    weaponId: weapon.style,
    trait,
    shape,
    path,
    soul: soulKit(state, data, weapon, {
      far: (shape?.reach ?? 1) * (path?.def.heavy.reach ?? 1),
      quick: (trait?.mods.charge ?? 1) * (path?.def.charge ?? 1),
    }),
    body: bodyToday(state),
    evo: evoKit(state, data, weapon.style),
    // 깨어난 무기는 제 빛을 낸다(M8-06d)
    blade: isAwake(state, weapon.id)
      ? gradeColor(data, 'mythic')
      : (alloyOf(state, data, weapon.id)?.color ?? null),
    glow: gemGlow(state, data, weapon.id),
    maxHp: maxHpOf(state, data),
    attackMul: (stats[STAT.combatAttack]! / 10) * (1 + boonSum(state, data, 'attack')),
    foodMul: foodMulOf(state, data),
    talents: boonTalents(state, data, {
      cooldown: Math.max(MIN_COOLDOWN, 1 - stats[STAT.combatQuick]!),
      stoneDelay: stats[STAT.combatStoneDelay]!,
      heavyStop: stats[STAT.combatHeavyStop]!,
      heavyEcho: stats[STAT.combatHeavyEcho]!,
      flame: stats[STAT.combatFlame]!,
      arc: stats[STAT.combatArc]!,
      shield: shield ? shieldTalent((id) => stats[id]!) : null,
      fang: stats[STAT.combatFang]!,
      back: stats[STAT.combatBack]!,
      ward: Math.floor(stats[STAT.combatWard]!),
      steady: stats[STAT.combatSteady]! > 0,
      endure: stats[STAT.combatEndure]!,
      dashes: stats[STAT.combatDashes]!,
      counter: stats[STAT.combatCounter]!,
      dashCut: stats[STAT.combatDashCut]!,
      open: stats[STAT.combatOpen]!,
    }),
    trap: hasTrick(state, data, data.jobs.explore.id, 2),
    vital: hasTrick(state, data, data.jobs.explore.id, 3),
    pet:
      friend &&
      cheered(duelPet(data, friend, petKit(state, data, friend)), 1 + boonSum(state, data, 'pal')),
  };
}

/** 버릇·갈래·두드린 모양을 차례로 얹은 싸움 규칙 */
export const combatFor = (config: CombatConfig, f: Pick<Fighter, 'trait' | 'path' | 'shape'>) =>
  withShape(withPath(withTrait(config, f.trait), f.path), f.shape);
