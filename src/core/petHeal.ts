/** 다친 펫 낫기(M9-73, design/PET §4). 다친 펫은 쉬면 낫고, 쓰러진 펫은 부활약을 먹어야 일어난다 */
import type { GameData } from '../data';
import raw from '../data/mates.json';
import type { RejectReason } from './events';
import { petGrade, petOf, petsOf, type OwnedPet, type Pet, type PetGrade } from './pets';
import { itemCount } from './selectors';
import type { GameState } from './state';

export const petCare = raw.care as {
  salve: { item: string; heal: number };
  /** 부활약을 먹고 일어날 때의 체력 */
  wake: number;
  revive: Readonly<Record<PetGrade, string>>;
};

export const isDown = (own: OwnedPet): boolean => own.hp <= 0;
export const isHurt = (own: OwnedPet): boolean => own.hp > 0 && own.hp < 1;

/** 그 펫에게 지금 듣는 약 */
export const cureOf = ({ own, def }: Pet): string =>
  isDown(own) ? petCare.revive[petGrade(def)] : petCare.salve.item;

export function healBlock(state: GameState, data: GameData, no: number): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (pet.own.hp >= 1) return 'pet-well';
  return itemCount(state, cureOf(pet)) > 0 ? null : 'not-enough-items';
}

/** 약을 먹인 뒤의 체력 */
export const healed = (own: OwnedPet): number =>
  isDown(own) ? petCare.wake : Math.min(1, Math.round((own.hp + petCare.salve.heal) * 100) / 100);

/** 나들이에 함께 있는 펫: 데리고 다니는 펫과 하늘의 용 */
export const isAlong = (state: GameState, { own, def }: Pet): boolean =>
  state.pets.with.includes(own.no) || !!def.soar;

/** 걷다가 바로 약을 먹일 만한 펫: 쓰러진 펫이 먼저, 그다음 가장 많이 다친 펫 */
export function needsCare(state: GameState, data: GameData, below = 0.6): Pet | null {
  return (
    petsOf(state, data)
      .filter((p) => isAlong(state, p) && p.own.hp < below)
      .sort((a, b) => a.own.hp - b.own.hp)
      .find((p) => healBlock(state, data, p.own.no) === null) ?? null
  );
}

/** 모닥불 곁에서 나을 펫이 있나 */
export const anyHurt = (state: GameState, data: GameData): boolean =>
  petsOf(state, data).some((p) => isAlong(state, p) && isHurt(p.own));

/** 함께 있는 다친 펫이 모두 낫는다. wake면 쓰러진 펫도 일어난다 */
export function restPets(draft: GameState, data: GameData, wake = false): void {
  for (const p of petsOf(draft, data))
    if (isAlong(draft, p) && (wake || isHurt(p.own))) p.own.hp = 1;
}
