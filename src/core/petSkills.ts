/**
 * 펫의 재주와 장비(M9-04 ②, IDEAS '펫 키우기' 2).
 *
 * - 가르칠 재주는 내가 고른다. 놀아 줄 때마다 하트가 쌓이고, 다 차면 익힌다. 배우다 바꿔도 쌓인 하트는 남는다
 * - 끼우는 자리는 등급이 정한다. 싸움 재주는 맨 앞에서 싸우는 펫의 것만 듣고,
 *   나머지는 곁에서 걷는 펫(과 새끼 용)의 것이 듣는다. 같은 재주는 하나만 듣는다
 * - 장비는 내 것이라 펫끼리 옮겨 걸 수 있다. 싸움에 나선 펫의 것만 듣는다
 */
import type { Effect, GameData } from '../data';
import type { PetGearSlot, PetSkill } from '../data/schema';
import { isMarketDay } from './calendar';
import type { RejectReason } from './events';
import { gemOf } from './gems';
import {
  companions,
  petBurst,
  petGifts,
  petGrade,
  petOf,
  PET_RANKS,
  soarOf,
  type Pet,
  type PetGear,
  type PetKit,
} from './pets';
import { isSecretArt } from './ring';
import { itemCount } from './selectors';
import type { GameState } from './state';
import { canSpendHours } from './time';

export const skillOf = (data: GameData, id: string): PetSkill | undefined =>
  data.pets.skills.list.find((s) => s.id === id);

const rankOf = (pet: Pet): number => PET_RANKS.indexOf(petGrade(pet.def));

/** 끼우는 자리 */
export const skillSlots = (data: GameData, pet: Pet): number =>
  data.pets.skills.slots[petGrade(pet.def)];

/** 이 등급의 펫에게 가르칠 수 있는지 */
export const canLearn = (pet: Pet, skill: PetSkill): boolean =>
  rankOf(pet) >= PET_RANKS.indexOf(skill.min ?? 'common');

/** 끼운 재주(자리를 넘은 것은 듣지 않는다) */
export const skillsOn = (data: GameData, pet: Pet): PetSkill[] =>
  pet.own.skills.on.slice(0, skillSlots(data, pet)).flatMap((id) => skillOf(data, id) ?? []);

/** 곁의 펫들이 일과 길에서 보태는 효과 */
export function petSkillEffects(state: GameState, data: GameData): Effect[] {
  const near = [...companions(state, data), soarOf(state, data)].filter((p) => p !== null);
  const all = new Set(near.flatMap((p) => skillsOn(data, p)));
  return [...all].flatMap((s) => s.effects);
}

/** 싸움에 나선 펫에게 재주·장비·새끼 용이 보태는 몫 */
export function petKit(state: GameState, data: GameData, pet: Pet): PetKit {
  const dragon = soarOf(state, data);
  const kit: PetKit = {
    power: 0,
    ms: 0,
    pace: 0,
    quick: 0,
    gifts: { ...(dragon && petGifts(data, dragon)) },
    burst: dragon && petBurst(data, dragon),
  };
  const give = (kind: keyof PetKit['gifts'], value: number) =>
    (kit.gifts[kind] = (kit.gifts[kind] ?? 0) + value);
  for (const { duel, gift } of skillsOn(data, pet)) {
    for (const k of ['power', 'ms', 'pace', 'quick'] as const) kit[k] += duel?.[k] ?? 0;
    if (gift) give(gift.kind, gift.value);
  }
  for (const g of state.pets.gear) {
    if (g.on !== pet.own.no) continue;
    const def = gearDef(data, g.slot);
    kit[def.by] += def.value[g.tier - 1]!;
    const gem = g.gem && gemGift(data, g.gem);
    if (gem) give(gem.kind, gem.value);
  }
  return kit;
}

// ── 가르치기 ─────────────────────────────────────────────────

export function goalBlock(
  state: GameState,
  data: GameData,
  no: number,
  id: string,
): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  const skill = skillOf(data, id);
  if (!skill || !canLearn(pet, skill) || isSecretArt(state, data, id)) return 'locked';
  return pet.own.skills.known.includes(id) ? 'already-done' : null;
}

/** 놀아 줄 수 있는지. 배울 재주를 고르지 않아도 친해질 수는 있다 */
export function playBlock(state: GameState, data: GameData, no: number): RejectReason | null {
  if (!petOf(state, data, no)) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  return canSpendHours(state, data, data.pets.skills.hours) ? null : 'not-enough-time';
}

/** 하트를 얻는다. 이번에 익힌 재주가 있으면 그 ID. 자리가 비었으면 바로 끼운다 */
export function cherish(data: GameData, pet: Pet, hearts: number): string | null {
  const { own } = pet;
  const { skills } = own;
  own.bond += hearts;
  const skill = skills.goal && skillOf(data, skills.goal);
  if (!skill) return null;
  const now = (skills.hearts[skill.id] ?? 0) + hearts;
  if (now < skill.need) {
    skills.hearts[skill.id] = now;
    return null;
  }
  delete skills.hearts[skill.id];
  skills.goal = null;
  learn(data, pet, skill.id);
  return skill.id;
}

export function learn(data: GameData, pet: Pet, id: string): void {
  const { skills } = pet.own;
  if (!skills.known.includes(id)) skills.known.push(id);
  if (skills.on.length < skillSlots(data, pet) && !skills.on.includes(id)) skills.on.push(id);
}

export function equipBlock(
  state: GameState,
  data: GameData,
  no: number,
  id: string,
  on: boolean,
): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  const { known, on: now } = pet.own.skills;
  if (!known.includes(id)) return 'locked';
  if (now.includes(id) === on) return 'already-done';
  return on && now.length >= skillSlots(data, pet) ? 'skills-full' : null;
}

// ── 장날에 뽐내기 ────────────────────────────────────────────

export const showPay = (data: GameData, pet: Pet): number =>
  data.pets.skills.show.pay * pet.own.skills.known.length * (rankOf(pet) + 1);

export function showBlock(state: GameState, data: GameData, no: number): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (!isMarketDay(data, state.clock.day) || pet.own.skills.known.length === 0)
    return 'nothing-here';
  return state.pets.showed === state.clock.day ? 'already-done' : null;
}

// ── 장비 ─────────────────────────────────────────────────────

export const gearDef = (data: GameData, slot: PetGearSlot) =>
  data.pets.gear.slots.find((s) => s.id === slot)!;

/** 이 보석이 재주에 붙이는 힘 */
export function gemGift(data: GameData, itemId: string) {
  const gem = gemOf(data, itemId);
  const gift = gem && data.pets.gear.gems.find((g) => g.nature === gem.nature.id);
  return gift ? { kind: gift.kind, value: gift.value * gem.power } : null;
}

/** 다음 단계의 값(tier 0 = 새로 만들기). 끝 단계면 null */
export function gearCost(data: GameData, slot: PetGearSlot, tier: number) {
  const cost = data.pets.gear.cost[tier];
  return cost ? { money: cost.money, items: cost.items[slot]! } : null;
}

/** at = 고칠 장비의 자리. null이면 새로 만든다 */
export function makeGearBlock(
  state: GameState,
  data: GameData,
  slot: PetGearSlot,
  at: number | null,
): RejectReason | null {
  const now = at === null ? null : state.pets.gear[at];
  if (now === undefined || (now && now.slot !== slot)) return 'unknown-item';
  if (state.jobs.active) return 'job-in-progress';
  if (!now && state.pets.gear.filter((g) => g.slot === slot).length >= data.pets.gear.max)
    return 'already-done';
  const cost = gearCost(data, slot, now?.tier ?? 0);
  if (!cost) return 'already-done';
  if (state.player.money < cost.money) return 'not-enough-money';
  return cost.items.every((i) => itemCount(state, i.item) >= i.qty) ? null : 'not-enough-items';
}

/** 걸거나 푼다. 그 펫이 걸고 있던 같은 자리의 것은 내려온다 */
export function wearGear(draft: GameState, at: number, no: number | null): void {
  const gear = draft.pets.gear[at]!;
  if (no !== null)
    for (const g of draft.pets.gear) if (g.slot === gear.slot && g.on === no) g.on = null;
  gear.on = no;
}

export const gearOn = (state: GameState, no: number, slot: PetGearSlot): PetGear | null =>
  state.pets.gear.find((g) => g.on === no && g.slot === slot) ?? null;

/** 떠난 펫이 걸고 있던 것은 돌아온다 */
export function returnGear(draft: GameState, nos: readonly number[]): void {
  for (const g of draft.pets.gear) if (g.on !== null && nos.includes(g.on)) g.on = null;
}
