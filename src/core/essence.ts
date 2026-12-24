/**
 * 펫의 정수 (LOOP §6.3, M8-08f): 남는 펫을 정수로 바꾸거나 팔고, 정수로 남은 펫의 레벨 상한을 올린다.
 *
 * - 보내는 펫이 쌓은 경험치는 고른 펫에게 그대로 옮겨진다. 잘못 키웠다고 손해 보는 일이 없다.
 * - 같은 정수 셋이 윗등급 하나가 되어 흔한 펫도 끝까지 쓸모가 있다.
 * - 잠근 펫과 함께 다니는 펫은 보내지 않는다.
 */
import { returnGear } from './petSkills';
import type { GameData } from '../data';
import type { RejectReason } from './events';
import { removeFromInventory } from './inventory';
import { itemCount } from './selectors';
import { growPet, petGrade, petOf, petsOf, type Pet, type PetGrade } from './pets';
import { unpost } from './posts';
import type { GameState } from './state';

/** 낮은 등급부터 */
export const petGrades = (data: GameData): PetGrade[] =>
  Object.keys(data.pets.grades) as PetGrade[];

export const essenceOf = (state: GameState, grade: string): number =>
  state.pets.essence[grade] ?? 0;

const isGrade = (data: GameData, grade: string): grade is PetGrade => grade in data.pets.grades;

/** 합치면 나오는 윗등급(없으면 null) */
export function fusesTo(data: GameData, grade: string): PetGrade | null {
  const all = petGrades(data);
  const i = all.findIndex((g) => g === grade);
  return i < 0 ? null : (all[i + 1] ?? null);
}

export function fuseBlock(state: GameState, data: GameData, grade: string): RejectReason | null {
  if (!isGrade(data, grade) || !fusesTo(data, grade)) return 'cap-max';
  return essenceOf(state, grade) < data.pets.fuse ? 'no-essence' : null;
}

export function fuse(draft: GameState, data: GameData, grade: string): PetGrade {
  const up = fusesTo(data, grade)!;
  const { essence } = draft.pets;
  essence[grade] = essenceOf(draft, grade) - data.pets.fuse;
  essence[up] = essenceOf(draft, up) + 1;
  return up;
}

/** 다음 상한을 올리는 데 드는 정수(끝이면 null) */
export function raiseCost(data: GameData, { own, def }: Pet) {
  const grade = petGrade(def);
  const { cost, step } = data.pets.grades[grade].raise;
  const need = cost[own.cap];
  return need === undefined ? null : { grade, need, step };
}

/** 끝 레벨 뒤에 해 조각으로 한 단계 더 올리는 데 드는 것. 그런 등급이 아니거나 아직 정수로 올릴 수 있으면 null(M8-11a) */
export function pastCost(data: GameData, pet: Pet) {
  const { past, step } = data.pets.grades[petGrade(pet.def)].raise;
  return past && !raiseCost(data, pet) ? { item: past.item, step } : null;
}

export function raiseBlock(state: GameState, data: GameData, no: number): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  const cost = raiseCost(data, pet);
  if (!cost) {
    const past = pastCost(data, pet);
    return past && itemCount(state, past.item) > 0 ? null : 'cap-max';
  }
  return essenceOf(state, cost.grade) < cost.need ? 'no-essence' : null;
}

export function raise(draft: GameState, data: GameData, no: number): void {
  const pet = petOf(draft, data, no)!;
  const cost = raiseCost(data, pet);
  if (cost) draft.pets.essence[cost.grade] = essenceOf(draft, cost.grade) - cost.need;
  else removeFromInventory(draft.inventory, pastCost(data, pet)!.item, 1);
  pet.own.cap += 1;
}

/** 이 펫을 보낼 수 없는 까닭 */
/** 새끼 용은 한 마리뿐이라 보내지 않는다(M8-06e) */
export function sendBlock(state: GameState, data: GameData, no: number): RejectReason | null {
  const own = state.pets.owned.find((p) => p.no === no);
  if (!own) return 'unknown-pet';
  if (data.petById[own.kind]?.soar) return 'pet-with';
  if (own.locked) return 'pet-locked';
  return state.pets.with.includes(no) ? 'pet-with' : null;
}

export interface SendOff {
  money: number;
  essence: Record<string, number>;
  exp: number;
}

/** 보내면 남는 것 */
export function sendGain(
  state: GameState,
  data: GameData,
  nos: readonly number[],
  to: 'essence' | 'sell',
): SendOff {
  const out: SendOff = { money: 0, essence: {}, exp: 0 };
  for (const { own, def } of petsOf(state, data)) {
    if (!nos.includes(own.no)) continue;
    out.exp += own.exp;
    // 새끼는 정수도 돈도 되지 않는다(M9-04 ③)
    if (own.kin) continue;
    const grade = petGrade(def);
    if (to === 'sell') out.money += data.pets.grades[grade].price;
    else out.essence[grade] = (out.essence[grade] ?? 0) + 1;
  }
  return out;
}

export function sendAllBlock(
  state: GameState,
  data: GameData,
  nos: readonly number[],
  heir: number | null,
): RejectReason | null {
  if (state.jobs.active) return 'job-in-progress';
  if (nos.length === 0 || new Set(nos).size !== nos.length) return 'invalid-amount';
  if (heir !== null && (nos.includes(heir) || !state.pets.owned.some((p) => p.no === heir)))
    return 'unknown-pet';
  return nos.map((no) => sendBlock(state, data, no)).find((r) => r !== null) ?? null;
}

/** 펫을 보낸다. 값(돈)은 부르는 쪽이 지갑에 넣는다. level = 물려받은 펫이 자랐으면 새 레벨 */
export function sendOff(
  draft: GameState,
  data: GameData,
  nos: readonly number[],
  to: 'essence' | 'sell',
  heir: number | null,
): SendOff & { level: number | null } {
  const { pets } = draft;
  const gain = sendGain(draft, data, nos, to);
  for (const [grade, n] of Object.entries(gain.essence))
    pets.essence[grade] = essenceOf(draft, grade) + n;
  // 도감에는 떠난 종류도 남는다
  for (const { no, kind, attr } of pets.owned)
    if (nos.includes(no))
      for (const key of [`pets.sent.${kind}`, `pets.sent.${kind}.${attr}`])
        draft.stats[key] = (draft.stats[key] ?? 0) + 1;
  pets.owned = pets.owned.filter((p) => !nos.includes(p.no));
  unpost(draft, nos);
  returnGear(draft, nos);
  // 숲으로 돌아간 동물은 처음부터 다시 사귄다
  for (const kind of Object.keys(pets.gifts))
    if (!pets.owned.some((p) => p.kind === kind) && data.petById[kind]?.meet)
      if (pets.gifts[kind]! >= data.petById[kind].meet.gifts) delete pets.gifts[kind];
  const level = heir === null ? null : growPet(draft, data, heir, gain.exp);
  return { ...gain, level };
}
