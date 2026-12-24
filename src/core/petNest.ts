/** 내 펫이라는 느낌(M9-04 ③): 이름, 숨은 빛깔, 둘을 닮은 새끼. 무엇을 닮을지는 내가 고른다(뽑기 없음) */
import type { GameData } from '../data';
import { isMarketDay, seasonOf, skyOn } from './calendar';
import type { RejectReason } from './events';
import { addPet, petGrade, petOf, type OwnedPet, type Pet, type PetNest } from './pets';
import { canLearn, learn, skillOf } from './petSkills';
import type { GameState } from './state';
import { weatherOn } from './world';

export const NAME_MAX = 8;
/** 앞뒤 빈칸과 줄바꿈을 지우고 여덟 자까지. 비었으면 처음 이름으로 */
export const cleanName = (name: string | null): string | null =>
  [...(name ?? '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim() || null;

/** 지금 놀아 주면 찾을 빛깔. 한 번에 하나씩 */
export function findCoat(draft: GameState, data: GameData, { own }: Pet): string | null {
  const { day, hour } = draft.clock;
  const weather = weatherOn(data, draft.meta, day).id;
  const sky = skyOn(data, draft.meta, day).map((k) => k.id);
  const jewels = draft.pets.gear.filter((g) => g.on === own.no && g.gem).length;
  const found = data.pets.coats.find(
    ({ id, when: w }) =>
      !own.coats.includes(id) &&
      (!w.weather || w.weather.includes(weather)) &&
      (!w.season || w.season === seasonOf(data, day).id) &&
      (!w.fromHour || hour >= w.fromHour) &&
      (!w.sky || w.sky.some((k) => sky.includes(k))) &&
      (!w.market || isMarketDay(data, day)) &&
      own.bond >= (w.bond ?? 0) &&
      own.skills.known.length >= (w.known ?? 0) &&
      jewels >= (w.jewels ?? 0),
  );
  if (!found) return null;
  own.coats.push(found.id);
  own.coat ??= found.id;
  return found.id;
}

/** 새끼를 볼 수 있을 만큼 친한 펫(초전설은 세상에 하나뿐이라 빼고) */
export const canNest = (data: GameData, pet: Pet): boolean =>
  petGrade(pet.def) !== 'mythic' && pet.own.bond >= data.pets.nest.bond;

export interface NestWish {
  pets: [number, number];
  kind: string;
  coat: string | null;
  skill: string | null;
}

/** 두 부모가 물려줄 수 있는 빛깔과 재주 */
export function heritage(data: GameData, pair: readonly Pet[], kind: string) {
  const young: Pet = { own: pair[0]!.own, def: data.petById[kind]! };
  const known = [...new Set(pair.flatMap((p) => p.own.skills.known))];
  return {
    coats: [...new Set(pair.flatMap((p) => p.own.coats))],
    skills: known.filter((id) => {
      const skill = skillOf(data, id);
      return !!skill && canLearn(young, skill);
    }),
  };
}

export function nestBlock(state: GameState, data: GameData, wish: NestWish): RejectReason | null {
  const pair = wish.pets.flatMap((no) => petOf(state, data, no) ?? []);
  if (pair.length !== 2 || wish.pets[0] === wish.pets[1]) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (state.pets.nest) return 'already-done';
  if (!pair.every((p) => canNest(data, p))) return 'pet-shy';
  if (!pair.some((p) => p.own.kind === wish.kind)) return 'unknown-pet';
  const { coats, skills } = heritage(data, pair, wish.kind);
  const fits =
    (!wish.coat || coats.includes(wish.coat)) && (!wish.skill || skills.includes(wish.skill));
  return fits ? null : 'locked';
}

/** 모습을 물려주지 않은 쪽에게서는 속성을 물려받는다 */
export function makeNest(state: GameState, data: GameData, wish: NestWish): PetNest {
  const [a, b] = wish.pets.map((no) => petOf(state, data, no)!.own) as [OwnedPet, OwnedPet];
  return {
    day: state.clock.day + data.pets.nest.days,
    kin: [a.kind, b.kind],
    kind: wish.kind,
    attr: data.petById[wish.kind]!.attr ?? (a.kind === wish.kind ? b : a).attr,
    coat: wish.coat,
    skill: wish.skill,
  };
}

export function hatchNest(draft: GameState, data: GameData, nest: PetNest): OwnedPet {
  const { no } = addPet(draft, data, nest.kind, { attr: nest.attr, locked: true });
  const pet = petOf(draft, data, no)!;
  pet.own.kin = [...nest.kin];
  if (nest.coat) {
    pet.own.coats = [nest.coat];
    pet.own.coat = nest.coat;
  }
  if (nest.skill) learn(data, pet, nest.skill);
  draft.pets.nest = null;
  return pet.own;
}
