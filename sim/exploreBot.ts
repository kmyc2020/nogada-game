/** 탐험 봇의 차림(M5-04). 걸어 다니는 것은 `fieldBot.ts` */
import { xpForLevel } from '../src/core/growth';
import { addPet } from '../src/core/pets';
import { createInitialState, type GameState } from '../src/core/state';
import type { GameData, SelfStat } from '../src/data';

export interface Outfit {
  weapon: string;
  weaponPlus?: number;
  armor?: string;
  armorPlus?: number;
  foods: string[];
  bombs?: number;
  /** 데려가는 동료와 단계(M5-05) */
  pet?: string;
  petLevel?: number;
  /** 찍은 스탯(M8-07b) */
  points?: Partial<Record<SelfStat, number>>;
}

/** 차림을 갖춘 새 상태 */
export function outfitState(data: GameData, outfit: Outfit, seed: string): GameState {
  const state = structuredClone(createInitialState(data, { seed, now: 0 }));
  for (const id of [outfit.weapon, outfit.armor]) {
    if (!id) continue;
    state.tools.owned.push(id);
    state.tools.equipped[data.toolById[id]!.slot] = id;
  }
  Object.assign(state.self.points, outfit.points);
  state.gear.plus[outfit.weapon] = outfit.weaponPlus ?? 0;
  if (outfit.armor) state.gear.plus[outfit.armor] = outfit.armorPlus ?? 0;
  // 동물은 모두 친해진 뒤로 본다(만남 길이 없는 길을 잰다)
  // 새끼 용은 뺀다. 데리고 있기만 해도 운이 두 배라 갓 나선 사람의 벌이가 부풀려진다
  for (const p of data.pets.pets.filter((x) => !x.soar))
    addPet(state, data, p.id, {
      exp: p.id === outfit.pet ? xpForLevel(data, outfit.petLevel ?? 1) : 0,
    });
  state.pets.with = state.pets.owned.filter((p) => p.kind === outfit.pet).map((p) => p.no);
  return state;
}
