/**
 * 펫의 승급과 짝패 (LOOP §6.3·§8, M8-10b).
 *
 * - 끝 레벨까지 키운 펫은 윗등급 정수 셋과 그 등급 재료 하나로 등급이 오른다(전설은 전설 음식도 한 그릇).
 *   종류와 레벨은 그대로여서 처음 사귄 친구를 끝까지 데리고 갈 수 있다. 초전설로는 오르지 않는다.
 * - 정해진 두 종류를 함께 데리고 다니면 짝패의 덤이 붙는다. 싸움에는 맨 앞 하나만 나서도 덤은 늘 듣는다.
 */
import type { Effect, GameData, PetDuo } from '../data';
import { essenceOf, raiseCost } from './essence';
import type { RejectReason } from './events';
import { isSpoiled } from './market';
import {
  companions,
  knewPet,
  petCap,
  petForms,
  petGrade,
  petLevel,
  petOf,
  type Pet,
  type PetGrade,
} from './pets';
import { lotRarity } from './rarity';
import type { GameState, Lot } from './state';

/** 다음 등급(더 오를 수 없으면 null) */
export const promotesTo = (data: GameData, { own }: Pet): PetGrade | null =>
  petForms(data, own.kind)[own.up + 1]?.rarity ?? null;

/** 끝 레벨: 상한을 다 올린 레벨 */
export function lastLevel(data: GameData, { def }: Pick<Pet, 'def'>): number {
  const { cap, raise } = data.pets.grades[petGrade(def)];
  return cap + raise.step * raise.cost.length;
}

/** 승급에 바칠 수 있는 재료: 그 등급의 음식 아닌 물건 */
export const promoteItems = (state: GameState, data: GameData, to: PetGrade): Lot[] =>
  state.inventory.filter(
    (l) =>
      data.itemById[l.itemId]?.rarity === to &&
      data.itemById[l.itemId]?.category !== 'meal' &&
      !isSpoiled(data, l.itemId, l.age),
  );

/** 전설로 오를 때 함께 주는 전설 음식(필요 없으면 undefined, 없으면 null) */
export function promoteMeal(
  state: GameState,
  data: GameData,
  to: PetGrade,
): Lot | null | undefined {
  if (to !== 'legend') return undefined;
  return (
    state.inventory.find(
      (l) =>
        data.dishByItem[l.itemId] &&
        // 초전설 재료로 끓인 하늘 상은 저절로 쓰지 않는다
        l.itemId !== data.cooking.sky.dish.item &&
        lotRarity(data, l.itemId, l.quality) === 'legend' &&
        !isSpoiled(data, l.itemId, l.age),
    ) ?? null
  );
}

export function promoteBlock(
  state: GameState,
  data: GameData,
  no: number,
  itemId: string,
): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  const to = promotesTo(data, pet);
  if (!to) return 'rank-max';
  if (raiseCost(data, pet) || petLevel(data, pet) < lastLevel(data, pet)) return 'not-last-level';
  if (essenceOf(state, to) < data.pets.promote.essence) return 'no-essence';
  if (!promoteItems(state, data, to).some((l) => l.itemId === itemId)) return 'not-enough-items';
  return promoteMeal(state, data, to) === null ? 'no-legend-meal' : null;
}

/** 등급을 올린다. 재료와 음식을 치우는 것은 부르는 쪽이 한다. 상한은 지금 레벨을 담을 만큼 이미 올라 있다 */
export function promote(draft: GameState, data: GameData, no: number): PetGrade {
  const pet = petOf(draft, data, no)!;
  const to = promotesTo(data, pet)!;
  const level = petLevel(data, pet);
  const { cap, raise } = data.pets.grades[to];
  draft.pets.essence[to] = essenceOf(draft, to) - data.pets.promote.essence;
  pet.own.up += 1;
  pet.own.cap = Math.max(0, Math.ceil((level - cap) / raise.step));
  pet.own.locked = true;
  return to;
}

// ── 짝패 ────────────────────────────────────────────────────

/** 이 둘의 짝패 */
export const duoOf = (data: GameData, kinds: readonly string[]): PetDuo | null =>
  data.pets.duos.find((d) => d.pets.every((id) => kinds.includes(id))) ?? null;

/** 지금 데리고 다니는 둘의 짝패 */
export const activeDuo = (state: GameState, data: GameData): PetDuo | null =>
  state.pets.with.length < 2
    ? null
    : duoOf(
        data,
        companions(state, data).map((p) => p.own.kind),
      );

export const duoEffects = (state: GameState, data: GameData): Effect[] =>
  activeDuo(state, data)?.effects ?? [];

/** 둘 다 사귀어 본 짝패는 조합 사전에 적힌다 */
export const knowsDuo = (state: GameState, duo: PetDuo): boolean =>
  duo.pets.every((id) => knewPet(state, id));

/** 짝패를 이루려면 데리고 나설 두 마리(잘 자란 것부터). 하나라도 없으면 null */
export function duoPets(state: GameState, data: GameData, duo: PetDuo): [Pet, Pet] | null {
  const best = (kind: string) =>
    state.pets.owned
      .filter((p) => p.kind === kind)
      .map((p) => petOf(state, data, p.no)!)
      .sort(
        (a, b) => b.own.up - a.own.up || petCap(data, b) - petCap(data, a) || b.own.exp - a.own.exp,
      )[0];
  const [a, b] = [best(duo.pets[0]), best(duo.pets[1])];
  return a && b ? [a, b] : null;
}
