/**
 * 전설 펫의 알 (LOOP §6.2, M8-06c).
 *
 * - 최종 보스를 이기면 25%로 알을 남긴다(못 얻을 때마다 +15%). 알은 창고의 물건이다.
 * - 어느 부뚜막에서든 음식 세 그릇을 주면 깨어난다. 준 그릇 수는 `pets.gifts`에 종류로 적는다.
 * - 마지막 그릇이 타고나는 속성을 정한다: 큰 사냥의 준비와 같은 짝이다(해물은 물, 산나물은 바람 …).
 * - 새끼 용의 알만 다르다(M8-06e): 초전설 재료 다섯을 모두 바치고 전설 음식 한 그릇을 주면 바로 깨어난다.
 */
import type { GameData, PetDef } from '../data';
import { dishOf } from './cooking';
import type { RejectReason } from './events';
import { natureOfMeal } from './hunts';
import { isSpoiled } from './market';
import { addPet, giftsOf, rollAttr, type OwnedPet, type PetAttr } from './pets';
import { deriveRng } from './rng';
import { itemCount } from './selectors';
import type { GameState } from './state';

export interface Egg {
  itemId: string;
  def: PetDef;
  /** 지금까지 준 음식 그릇과, 깨어나기까지 줄 그릇 */
  bowls: number;
  need: number;
  /** 음식과 함께 바칠 것(새끼 용) */
  offer: { itemId: string; ok: boolean }[];
}

export const petOfEgg = (data: GameData, itemId: string): PetDef | undefined =>
  data.pets.pets.find((p) => p.from?.egg === itemId);

/** 깨어나기까지 줄 음식 그릇 */
const bowlsOf = (data: GameData, def: PetDef): number => (def.soar ? 1 : data.pets.promote.bowls);

/** 품고 있는 알. 같은 알이 여럿이면 하나씩 깨운다 */
export const eggsOf = (state: GameState, data: GameData): Egg[] =>
  data.pets.pets.flatMap((def) => {
    const itemId = def.from?.egg;
    return itemId && itemCount(state, itemId) > 0
      ? [
          {
            itemId,
            def,
            bowls: giftsOf(state, def.id),
            need: bowlsOf(data, def),
            offer: (def.soar?.offer ?? []).map((id) => ({
              itemId: id,
              ok: itemCount(state, id) > 0,
            })),
          },
        ]
      : [];
  });

/** 이 음식을 마지막으로 주면 타고나는 속성(짝이 없는 음식이면 null = 깨어나 봐야 안다) */
export const mealAttr = (data: GameData, itemId: string): PetAttr | null =>
  natureOfMeal(data, itemId)?.pet ?? null;

export function eggBlock(
  state: GameState,
  data: GameData,
  egg: string,
  meal: { itemId: string; age: number; quality: number },
): RejectReason | null {
  if (state.jobs.active) return 'job-in-progress';
  const def = petOfEgg(data, egg);
  if (!def || itemCount(state, egg) <= 0) return 'unknown-pet';
  if (def.soar) {
    if (def.soar.offer.some((id) => itemCount(state, id) <= 0)) return 'egg-offer';
    if (meal.quality < def.soar.tier) return 'egg-meal';
  }
  return dishOf(data, meal.itemId) && !isSpoiled(data, meal.itemId, meal.age)
    ? null
    : 'not-enough-items';
}

/** 음식 한 그릇을 준다. 다 먹으면 깨어난 펫을 돌려준다. 음식과 알을 치우는 것은 부르는 쪽이 한다 */
export function feedEgg(
  draft: GameState,
  data: GameData,
  egg: string,
  mealId: string,
): { def: PetDef; bowls: number; own: OwnedPet | null } {
  const def = petOfEgg(data, egg)!;
  const bowls = giftsOf(draft, def.id) + 1;
  if (bowls < bowlsOf(data, def)) {
    draft.pets.gifts[def.id] = bowls;
    return { def, bowls, own: null };
  }
  delete draft.pets.gifts[def.id];
  const rng = deriveRng(draft.meta.seed, 'egg', draft.clock.day, draft.pets.nextNo, egg);
  const attr = mealAttr(data, mealId) ?? rollAttr(data, rng);
  return { def, bowls, own: addPet(draft, data, def.id, { attr, locked: true }) };
}
