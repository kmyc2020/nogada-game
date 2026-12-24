/** 싸우러 나가는 나의 힘. 무기·장비·스탯·동료를 한데 모은다 */
import type { GameData, TraitDef } from '../data';
import type { DuelTalents } from './duel';
import { hasTrick } from './fame';
import { gradeColor } from './rarity';
import { alloyOf, isAwake, traitOf } from './gear';
import { companion, duelPet, type DuelPet } from './pets';
import { petKit } from './petSkills';
import { computeStats } from './progression';
import { boonSum, boonTalents } from './abyss';
import { foodMulOf, maxHpOf } from './field';
import { gearInUse } from './repair';
import { shapeMods, toolShape } from './forge';
import { gemGlow } from './gems';
import type { GameState } from './state';
import { STAT } from './statIds';

/** 싸우러 나가는 나: 무기·장비·스탯·동료에서 나온 힘. 필드의 싸움이 쓴다 */
export interface Fighter {
  weaponId: string;
  /** 무기에 새긴 버릇(M8-01) */
  trait: TraitDef | null;
  /** 두드린 모양의 배율(M9-20a) */
  shape: ReturnType<typeof shapeMods>;
  /** 입힌 쇠의 빛깔(M8-09b) */
  blade: string | null;
  /** 박은 보석의 빛깔(M8-09b) */
  glow: string | null;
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

/** 신난 동료(끝없는 굴의 힘) */
const cheered = (pet: DuelPet, mul: number): DuelPet => ({ ...pet, power: pet.power * mul });

/** 무기가 없으면 null */
export function fighterOf(state: GameState, data: GameData): Fighter | null {
  const weapon = gearInUse(state, data, data.jobs.explore.toolSlot);
  if (!weapon?.style) return null;
  const stats = computeStats(state, data);
  const friend = companion(state, data);
  return {
    weaponId: weapon.style,
    trait: traitOf(state, data, weapon.id),
    shape: shapeMods(data, toolShape(state, weapon.id)),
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
