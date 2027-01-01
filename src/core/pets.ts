/**
 * 동료 (PLAN §4.9, LOOP §6.3): 일반 여섯은 숲에서 만나 먹이를 주면 친해지고, 레어는 정예를 이기면 따라온다.
 *
 * - 일반이 만나는 곳은 정해져 있고 몇 번 더 주면 되는지 늘 보인다. 레어는 못 얻을 때마다 확률이 오르고 그 값도 보인다.
 * - 내가 얻은 경험치를 함께 얻어 자란다. 먹이는 지름길이다. 상한 레벨은 등급이 정한다.
 * - 날마다 챙길 의무가 없다. 굶거나 떠나지 않으므로 정산에서 하는 일이 없다.
 * - 효과는 함께하는 펫(`with`)만 낸다. 자리는 내 레벨로 늘고 물약·음식이 며칠 더 늘려 준다(M8-10e).
 *   앞의 둘(`company`)은 곁에서 걸으며 판 재주를 부리고, 맨 앞이 싸움에 나선다. 나머지는 도움만 준다.
 */
import { inBundle } from './inventory';
import type { FavorsState } from './petFavor';
import type { SkyState } from './petSky';
import type { GameData, PetDef, PetGift, PetTrickKind } from '../data';
import type { Pup } from './duelMate';
import type { PetBurst, PetGearSlot, PetRide, RideWay } from '../data/schema';
import type { RejectReason } from './events';
import { levelForXp, selfLevel, xpForLevel } from './growth';
import { isSpoiled } from './market';
import { isUnlocked, priced } from './progression';
import { STAT } from './statIds';
import { deriveRng, type Rng } from './rng';
import type { GameState } from './state';
import type { SettleStep } from './time';

/** 펫의 속성(LOOP §6.3). 저마다 보스의 성질 하나를 이긴다 */
export type PetAttr = NonNullable<PetDef['attr']>;
export type PetGrade = keyof GameData['pets']['grades'];

/** 내 펫 한 마리(M8-08e). 같은 종류가 여럿 있을 수 있어 번호로 가리킨다 */
export interface OwnedPet {
  no: number;
  /** pets.json의 종류 */
  kind: string;
  attr: PetAttr;
  /** 지금까지 얻은 경험치. 상한 레벨에서 멈춘다 */
  exp: number;
  /** 정수로 레벨 상한을 올린 횟수(M8-08f) */
  cap: number;
  /** 별식으로 정해진 자라는 방향(M8-02c). rank 1 = 귀한 음식, 2 = 그보다 좋은 음식 */
  way: { id: string; rank: number } | null;
  /** 실수로 보내지 않게 잠갔는지(M8-08f) */
  locked: boolean;
  /** 얻은 날 */
  day: number;
  /** 승급한 횟수(M8-10b). 등급은 태어난 등급에서 이만큼 위다 */
  up: number;
  /** 지어 준 이름(M9-04 ③) */
  name: string | null;
  /** 찾아낸 숨은 빛깔들과 지금 입은 것 */
  coats: string[];
  coat: string | null;
  /** 놀아 주며 쌓인 친함(하트) */
  bond: number;
  /** 익힌 재주, 끼운 재주, 배우는 재주마다 쌓인 하트, 지금 배우는 것(M9-04 ②) */
  skills: { known: string[]; on: string[]; hearts: Record<string, number>; goal: string | null };
  /** 닮은 부모 둘의 종류. 새끼는 정수나 돈이 되지 않는다 */
  kin: [string, string] | null;
  /** 남은 체력의 비율(M9-73). 1 = 가득, 0 = 쓰러짐(부활약을 써야 일어난다) */
  hp: number;
  /** 국을 먹고 자란 횟수와 고른 갈래(M9-75). 지금은 강아지만 쓴다 */
  form: number;
  branch: 'a' | 'b' | null;
  /** 함께 이긴, 자라는 데 드는 적. 두 갈래의 적을 다 이겼으면 오갈 수 있다 */
  deeds: string[];
}

/** 펫 장비 하나(M9-04 ②). on = 걸고 있는 펫의 번호 */
export interface PetGear {
  slot: PetGearSlot;
  tier: number;
  gem: string | null;
  on: number | null;
}

/** 품고 있는 둥지(M9-04 ③). day = 깨어나는 날 */
export interface PetNest {
  day: number;
  kin: [string, string];
  kind: string;
  attr: PetAttr;
  coat: string | null;
  skill: string | null;
}

export interface PetExtra {
  add: number;
  until: number;
}

export interface PetsState {
  owned: OwnedPet[];
  nextNo: number;
  /** 숲에서 만난 동물이 먹이를 받은 횟수(친해지기까지) */
  gifts: Record<string, number>;
  /** 정예를 이기고도 못 얻은 횟수(종류마다). 얻으면 지운다 */
  misses: Record<string, number>;
  /** 함께하는 펫의 번호(앞의 둘이 곁에서 걷는다) */
  with: number[];
  /** 며칠 동안 늘어난 자리(M8-10e). until = 마지막 날 */
  extra: { tonic?: PetExtra | undefined; meal?: PetExtra | undefined };
  /** 동료 마당 단계(pets.json yard 번호) */
  yard: number;
  /** 등급마다 가진 정수(M8-08f) */
  essence: Record<string, number>;
  /** 일터마다 둔 펫의 번호(M8-08f, core/posts) */
  posts: Record<string, number[]>;
  /** 일터마다 정해 준 것(레시피·음식·물건의 ID) */
  orders: Record<string, string>;
  /** 순찰하던 펫이 알려 준, 특이한 적이 나오는 날과 필드 */
  tip: { day: number; field: string } | null;
  gear: PetGear[];
  nest: PetNest | null;
  /** 마지막으로 장날에 뽐낸 날(없으면 0), 온천에서 들은 이야기의 수(M9-04 ④) */
  showed: number;
  spa: number;
  /** 오늘 들어준 큰 부탁(M9-05 ②, core/petFavor) */
  favor: FavorsState;
  /** 하늘 날기(M9-05 ③, core/petSky) */
  sky: SkyState;
}

/** 갓 온 펫. 저장에 없는 펫의 모습을 셈할 때도 쓴다 */
export const freshPet = (no: number, kind: string, attr: PetAttr, day: number): OwnedPet => ({
  no,
  kind,
  attr,
  exp: 0,
  cap: 0,
  way: null,
  locked: false,
  day,
  up: 0,
  name: null,
  coats: [],
  coat: null,
  bond: 0,
  skills: { known: [], on: [], hearts: {}, goal: null },
  kin: null,
  hp: 1,
  form: 0,
  branch: null,
  deeds: [],
});

export const PET_RANKS = ['common', 'rare', 'epic', 'legend', 'mythic'] as const;

/**
 * 승급한 펫의 모습(M8-10b). 번호 = 승급한 횟수(0은 그대로).
 * 마을 도움은 같은 분야의 그 등급 펫과 같고, 싸움 재주는 종류를 지키며 그 등급만큼 세진다. 판 재주는 제 것에 더해진다.
 */
function makeForms({ pets, promote }: GameData['pets'], base: PetDef): PetDef[] {
  const forms = [base];
  for (const rarity of PET_RANKS.slice(PET_RANKS.indexOf(base.rarity ?? 'common') + 1)) {
    // 초전설로는 승급할 수 없다(LOOP §6.3)
    if (rarity === 'common' || rarity === 'mythic') continue;
    const last = forms.at(-1)!;
    const peers = pets.filter((p) => p.rarity === rarity);
    const peer = peers.find((p) => p.field === base.field);
    const { cooldownMs, ms, power } =
      peers.find((p) => p.trick.kind === base.trick.kind)?.trick ??
      promote.tricks[rarity]?.[base.trick.kind] ??
      last.trick;
    const play = last.play.map(
      (x) => peer?.play.find((y) => y.job === x.job && y.trick === x.trick && y.uses > x.uses) ?? x,
    );
    for (const y of peer?.play ?? [])
      if (!play.some((x) => x.job === y.job && x.trick === y.trick)) play.push(y);
    forms.push({
      ...last,
      rarity,
      trick: { ...base.trick, cooldownMs, ms, power },
      play,
      help: peer?.help ?? last.help,
    });
  }
  return forms;
}

const formCache = new WeakMap<PetDef, readonly PetDef[]>();
/** 그 종류가 승급할 때마다의 모습 */
export function petForms(data: GameData, kind: string): readonly PetDef[] {
  const base = data.petById[kind];
  if (!base) return [];
  const hit = formCache.get(base);
  if (hit) return hit;
  const forms = makeForms(data.pets, base);
  formCache.set(base, forms);
  return forms;
}

/** 한 마리와 그 종류의 정의 */
export interface Pet {
  own: OwnedPet;
  def: PetDef;
}

export const petsOf = (state: GameState, data: GameData): Pet[] =>
  state.pets.owned.flatMap((own) => {
    const def = petForms(data, own.kind)[own.up];
    return def ? [{ own, def }] : [];
  });

export const petOf = (state: GameState, data: GameData, no: number): Pet | null =>
  petsOf(state, data).find((p) => p.own.no === no) ?? null;

export const giftsOf = (state: GameState, kind: string): number => state.pets.gifts[kind] ?? 0;

/** 그 종류를 한 마리라도 데리고 있는지 */
export const hasPet = (state: GameState, kind: string): boolean =>
  state.pets.owned.some((p) => p.kind === kind);

/** 지금은 보냈더라도 한 번이라도 사귄 종류인지(도감) */
export const knewPet = (state: GameState, kind: string): boolean =>
  hasPet(state, kind) || (state.stats[`pets.sent.${kind}`] ?? 0) > 0;

/** 이 속성으로 데려온 적이 있는지. 속성을 안 주면 종류만 본다(전설 장부, M8-06e) */
export const metAttr = (state: GameState, kind: string, attr?: PetAttr): boolean =>
  attr
    ? state.pets.owned.some((p) => p.kind === kind && p.attr === attr) ||
      (state.stats[`pets.sent.${kind}.${attr}`] ?? 0) > 0
    : knewPet(state, kind);

/** 하늘에서 늘 함께하는 펫(새끼 용, M8-06e). 함께하는 자리(`with`)에는 들지 않는다 */
export const soarOf = (state: GameState, data: GameData): (Pet & { soar: Soar }) | null => {
  const def = data.pets.pets.find((p) => p.soar);
  const own = def && state.pets.owned.find((p) => p.kind === def.id);
  return own && def.soar ? { own, def, soar: def.soar } : null;
};
export type Soar = NonNullable<PetDef['soar']>;

// ── 함께하는 자리 (M8-10e) ───────────────────────────────────

/** 내 레벨로 열린 자리 */
export const baseSlots = (state: GameState, data: GameData): number => {
  const level = selfLevel(state, data);
  return data.pets.slots.filter((n) => n <= level).length;
};

/** 오늘 효과가 듣는 자리: 레벨로 열린 것 + 물약과 음식 */
export const petSlots = (state: GameState, data: GameData): number =>
  Object.values(state.pets.extra).reduce(
    (n, x) => n + (x && x.until >= state.clock.day ? x.add : 0),
    baseSlots(state, data),
  );

/** 자리를 며칠 늘린다. 이미 듣는 것이 더 세면 센 쪽을 두고 날만 늘린다 */
export function widen(draft: GameState, by: 'tonic' | 'meal', add: number, days: number): void {
  const { day } = draft.clock;
  const now = draft.pets.extra[by];
  const live = now && now.until >= day ? now : null;
  draft.pets.extra[by] = {
    add: Math.max(add, live?.add ?? 0),
    until: Math.max(day + days - 1, live?.until ?? 0),
  };
}

/** 이 등급의 음식이 늘려 주는 자리(없으면 0) */
export const mealSlots = (data: GameData, tier: number): number =>
  data.pets.extra.meal.add[tier - data.pets.extra.meal.minTier] ?? 0;

export function tonicBlock(state: GameState, data: GameData): RejectReason | null {
  const { item, days } = data.pets.extra.tonic;
  if (state.jobs.active) return 'job-in-progress';
  if ((state.pets.extra.tonic?.until ?? 0) >= state.clock.day + days - 1) return 'already-done';
  return state.inventory.some((l) => l.itemId === item) ? null : 'not-enough-items';
}

/** 하루가 끝났다: 다 된 물약과 음식을 치우고, 자리를 넘친 펫은 뒤에서부터 마당으로 간다 */
export const petSlotStep: SettleStep = {
  order: 2.8,
  name: '펫 자리',
  run(draft, { data, day }) {
    for (const by of ['tonic', 'meal'] as const)
      if ((draft.pets.extra[by]?.until ?? Infinity) <= day) delete draft.pets.extra[by];
    draft.pets.with = draft.pets.with.slice(0, petSlots(draft, data));
    // 자고 나면 다친 펫은 다 낫는다. 쓰러진 펫은 부활약을 먹어야 한다(M9-73)
    for (const p of draft.pets.owned) if (p.hp > 0) p.hp = 1;
  },
};

export function joinBlock(state: GameState, data: GameData, no: number): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (state.pets.with.includes(no) || pet.def.soar) return 'already-done';
  return state.pets.with.length < petSlots(state, data) ? null : 'pets-full';
}

/**
 * 알아서 고르기: 곁에서 걷는 둘은 그대로 두고, 남은 자리를 등급과 레벨이 높은 차례로 채운다.
 * 같은 종류는 함께해도 하나만 도우니 하나씩만 고르고, 일터의 펫은 부르지 않는다.
 */
export function bestTeam(state: GameState, data: GameData): number[] {
  const lead = companions(state, data);
  const busy = Object.values(state.pets.posts).flat();
  const kinds = new Set(lead.map((p) => p.own.kind));
  const rest = petsOf(state, data)
    .filter(
      (p) => p.own.hp > 0 && !p.def.soar && !busy.includes(p.own.no) && !kinds.has(p.own.kind),
    )
    .sort(
      (a, b) =>
        PET_RANKS.indexOf(petGrade(b.def)) - PET_RANKS.indexOf(petGrade(a.def)) ||
        petLevel(data, b) - petLevel(data, a) ||
        a.own.no - b.own.no,
    )
    .filter((p) => !kinds.has(p.own.kind) && kinds.add(p.own.kind));
  return [...lead, ...rest].map((p) => p.own.no).slice(0, petSlots(state, data));
}

/** 새 펫을 얻는다. 자리가 비었고 같은 종류가 없으면 뒤에 붙는다 */
export function addPet(
  draft: GameState,
  data: GameData,
  kind: string,
  more: Partial<Pick<OwnedPet, 'attr' | 'exp' | 'locked'>> = {},
): OwnedPet {
  const { pets } = draft;
  const attr = data.petById[kind]!.attr ?? data.pets.attrs[0]!.id;
  const own = { ...freshPet(pets.nextNo, kind, attr, draft.clock.day), ...more };
  pets.nextNo += 1;
  pets.owned.push(own);
  const twin = pets.owned.some((p) => p.kind === kind && pets.with.includes(p.no));
  if (!twin && !data.petById[kind]!.soar && pets.with.length < petSlots(draft, data))
    pets.with.push(own.no);
  return own;
}

// ── 등급과 레벨 (M8-08e) ─────────────────────────────────────

export const petGrade = (def: PetDef): PetGrade => def.rarity ?? 'common';

/** 지금의 레벨 상한 */
export function petCap(data: GameData, { own, def }: Pet): number {
  const { cap, raise } = data.pets.grades[petGrade(def)];
  return cap + own.cap * raise.step;
}

export const petLevel = (data: GameData, pet: Pet): number =>
  Math.min(petCap(data, pet), levelForXp(data, pet.own.exp));

/** 상한까지 더 얻을 수 있는 경험치 */
export const expLeft = (data: GameData, pet: Pet) =>
  Math.max(0, xpForLevel(data, petCap(data, pet)) - pet.own.exp);

/** 다섯 칸 배열에서 그 레벨의 값. 정해진 레벨 사이는 고르게 잇는다 */
export function atLevel(
  data: GameData,
  def: PetDef,
  level: number,
  list: readonly number[],
): number {
  const { steps } = data.pets.grades[petGrade(def)];
  const i = steps.findIndex((n) => n >= level);
  if (i < 0) return list.at(-1)!;
  if (i === 0) return list[0]!;
  const k = (level - steps[i - 1]!) / (steps[i]! - steps[i - 1]!);
  return list[i - 1]! + (list[i]! - list[i - 1]!) * k;
}

/** 먹이 하나로 얻는 경험치 */
export const foodXp = (data: GameData, value: number) =>
  value <= 0 ? 0 : Math.max(1, Math.round(value / data.pets.xp.food));

/** 경험치를 얻는다. 레벨이 올랐으면 새 레벨 */
export function growPet(draft: GameState, data: GameData, no: number, xp: number): number | null {
  const pet = petOf(draft, data, no)!;
  const before = petLevel(data, pet);
  pet.own.exp += Math.min(xp, expLeft(data, pet));
  const after = petLevel(data, pet);
  return after > before ? after : null;
}

/** 내가 얻은 경험치를 펫도 얻는다: 곁에서 걸으면 그대로, 함께하거나 일터에 있으면 절반, 쉬면 동료 집부터 절반. 곁에서 자란 펫을 돌려준다 */
export function petsGain(draft: GameState, data: GameData, xp: number) {
  const rest = draft.pets.yard > 0 ? Math.floor(xp * data.pets.xp.rest) : 0;
  const busy = [...draft.pets.with, ...Object.values(draft.pets.posts).flat()];
  const beside = draft.pets.with.slice(0, data.pets.company);
  const half = Math.floor(xp * data.pets.xp.rest);
  return petsOf(draft, data).flatMap(({ own, def }) => {
    const near = beside.includes(own.no) || !!def.soar;
    const level = growPet(draft, data, own.no, near ? xp : busy.includes(own.no) ? half : rest);
    return near && level !== null ? [{ petId: own.kind, level }] : [];
  });
}

/** 좋아하는 먹이의 밥값(기준가). 안 좋아하면 0 */
export function foodValue(data: GameData, pet: PetDef, itemId: string): number {
  const item = data.itemById[itemId];
  if (!item || item.deprecated) return 0;
  return pet.likes.items.includes(itemId) || pet.likes.categories.includes(item.category)
    ? item.basePrice
    : 0;
}

export interface PetFood {
  itemId: string;
  qty: number;
  value: number;
}

/** 창고에 있는 좋아하는 먹이(상한 것 빼고), 값싼 것부터 */
export function petFoods(state: GameState, data: GameData, pet: PetDef): PetFood[] {
  const stock = new Map<string, number>();
  for (const l of state.inventory)
    if (!isSpoiled(data, l.itemId, l.age) && foodValue(data, pet, l.itemId) > 0)
      stock.set(l.itemId, (stock.get(l.itemId) ?? 0) + l.qty);
  return [...stock]
    .map(([itemId, qty]) => ({ itemId, qty, value: foodValue(data, pet, itemId) }))
    .sort((a, b) => a.value - b.value || a.itemId.localeCompare(b.itemId));
}

/** 이 먹이를 몇 개까지 먹일 수 있는지(가진 수와 다 자라는 데 필요한 수 중 작은 쪽) */
export function feedLimit(state: GameState, data: GameData, pet: Pet, itemId: string): number {
  const food = petFoods(state, data, pet.def).find((f) => f.itemId === itemId);
  if (!food) return 0;
  return Math.min(food.qty, Math.ceil(expLeft(data, pet) / foodXp(data, food.value)));
}

export function feedBlock(
  state: GameState,
  data: GameData,
  no: number,
  itemId: string,
  qty: number,
): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (expLeft(data, pet) <= 0) return 'pet-grown';
  if (foodValue(data, pet.def, itemId) <= 0) return 'pet-dislikes';
  if (!Number.isInteger(qty) || qty <= 0) return 'invalid-amount';
  if (qty > feedLimit(state, data, pet, itemId)) return 'not-enough-items';
  return null;
}

/** 다음 마당 단계(값에 단골 값이 붙어 있다). 다 넓혔으면 null */
export function nextYard(state: GameState, data: GameData) {
  const next = data.pets.yard[state.pets.yard + 1];
  return next ? { ...next, price: priced(state, data, STAT.priceYard, next.price) } : null;
}

export function yardBlock(state: GameState, data: GameData): RejectReason | null {
  const next = nextYard(state, data);
  if (!next) return 'yard-max';
  if (state.pets.owned.length === 0) return 'unknown-pet';
  if (state.player.money < next.price) return 'not-enough-money';
  return null;
}

// ── 별식 (M8-02c) ────────────────────────────────────────────

/** 이 동료가 자란 방향(없으면 null) */
export function petWay(data: GameData, { way: got }: OwnedPet) {
  const way = got && data.pets.ways.kinds.find((w) => w.id === got.id);
  return way ? { way, rank: got.rank } : null;
}

/** 이 음식을 먹이면 정해지는 방향과 정도. 별식이 못 되면 null */
export function treatWay(data: GameData, itemId: string, tier: number) {
  const { ways } = data.pets;
  const dish = data.dishByItem[itemId];
  if (!dish || tier < ways.minTier) return null;
  return { id: dish.way, rank: Math.min(2, 1 + tier - ways.minTier) };
}

export function treatBlock(
  state: GameState,
  data: GameData,
  no: number,
  meal: { itemId: string; age: number; quality: number },
): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (petLevel(data, pet) < data.pets.ways.minLevel) return 'pet-young';
  const next = treatWay(data, meal.itemId, meal.quality);
  if (!next) return 'plain-meal';
  const now = pet.own.way;
  // 같은 방향이면 더 좋은 음식이어야 달라진다
  if (now?.id === next.id && now.rank >= next.rank) return 'already-done';
  return isSpoiled(data, meal.itemId, meal.age) ? 'spoiled' : null;
}

// ── 만남 ────────────────────────────────────────────────────

/** 이미 사귄 동물과 같은 종류를 오늘 또 만나는지(M8-08f). 하루 한 마리뿐이다 */
function meetsAgain(state: GameState, data: GameData, kind: string): boolean {
  const { day } = state.clock;
  if (state.pets.owned.some((p) => p.kind === kind && p.day === day)) return false;
  return deriveRng(state.meta.seed, 'pet.again', day, 0, kind).chance(data.pets.again);
}

/** 그 탐험지의 갈림길들에서 만나는 동물. 아직 못 사귄 동물이 먼저고, 없으면 사귄 동물을 가끔 또 만난다 */
export function petsToMeet(
  state: GameState,
  data: GameData,
  siteId: string,
  forks: readonly number[],
): PetDef[] {
  const here = forks.flatMap(
    (fork) => data.pets.pets.find((p) => p.meet?.site === siteId && p.meet.fork === fork) ?? [],
  );
  const strangers = here.filter((p) => !hasPet(state, p.id));
  return strangers.length > 0 ? strangers : here.filter((p) => meetsAgain(state, data, p.id));
}

/**
 * 탐험에서 건넬 먹이: 값싼 것부터 고르고, 가방에 넣은 먹을 것과 다른 동료 몫은 뺀다.
 * 챙길 필요 없이 창고에 있으면 알아서 하나씩 들고 간다.
 */
export function pickTreats(
  state: GameState,
  data: GameData,
  petIds: readonly string[],
  packed: readonly string[],
): Record<string, string | null> {
  const taken = new Map<string, number>();
  const take = (id: string) => taken.set(id, (taken.get(id) ?? 0) + 1);
  packed.forEach(take);
  const out: Record<string, string | null> = {};
  for (const id of petIds) {
    const pet = data.petById[id]!;
    const food = petFoods(state, data, pet).find((f) => f.qty > (taken.get(f.itemId) ?? 0));
    if (food) take(food.itemId);
    out[id] = food?.itemId ?? null;
  }
  return out;
}

export const rollAttr = (data: GameData, rng: Rng): PetAttr =>
  data.pets.attrs[rng.int(0, data.pets.attrs.length - 1)]!.id;

/** 먹이를 받았다. 이번에 친해졌으면 true */
export function giveGift(draft: GameState, data: GameData, petId: string): boolean {
  if (hasPet(draft, petId)) {
    // 또 만난 동물은 속성을 저마다 타고난다
    const rng = deriveRng(draft.meta.seed, 'pet.again', draft.clock.day, 1, petId);
    addPet(draft, data, petId, { attr: rollAttr(data, rng) });
    return true;
  }
  const n = giftsOf(draft, petId) + 1;
  draft.pets.gifts[petId] = n;
  if (n < data.petById[petId]!.meet!.gifts) return false;
  addPet(draft, data, petId, { locked: true });
  return true;
}

// ── 싸워 이겨 얻는 펫 (M8-08e) ───────────────────────────────

/** 어느 마을 창고나 배낭, 두고 온 보따리에라도 있는지 */
const holds = (state: GameState, itemId: string): boolean =>
  (state.fields.out?.bag[itemId] ?? 0) > 0 ||
  inBundle(state, itemId) ||
  [state.inventory, ...Object.values(state.depots)].some((lots) =>
    lots.some((l) => l.itemId === itemId),
  );

/**
 * 이 적을 이기면 따라나설 수 있는 펫들과 지금의 확률(아직 때가 아니면 0). 최종 보스는 전설과 초전설 둘이다.
 * 초전설은 제 날씨(ownSky)면 확률이 높고, `misses`에 못 얻은 확률이 %로 쌓인다(M8-06d)
 */
export function petChances(state: GameState, data: GameData, met: string, ownSky = false) {
  // 성난 보스도 본디 보스의 펫을 남긴다(M9-20c)
  const guard = data.fields.fields
    .flatMap((f) => f.doors)
    .find((d) => d.guard?.hunt?.sky?.fury === met)?.guard;
  const foeId = guard?.foe ?? met;
  return data.pets.pets.flatMap((def) => {
    const elite = !!def.from?.foes.includes(foeId);
    const { drop } = data.pets.grades[petGrade(def)];
    if (!drop || (!elite && !def.from?.odd.includes(foeId))) return [];
    // 새끼 용은 한 마리뿐이라, 알이나 용이 있으면 더 나오지 않는다
    if (def.soar && (soarOf(state, data) || holds(state, def.from!.egg!))) return [];
    const missed = state.pets.misses[def.id] ?? 0;
    const grown = def.soar
      ? def.soar.chance + missed / 100
      : drop.sky === undefined
        ? drop.chance + drop.miss * missed
        : (ownSky ? drop.sky : drop.chance) + missed / 100;
    const chance = elite ? Math.min(1, grown) : drop.odd;
    return [{ def, elite, chance: isUnlocked(state, data, drop.unlock) ? chance : 0 }];
  });
}

/** 가장 먼저 만나는 펫의 확률(최종 보스면 전설) */
export const petChance = (state: GameState, data: GameData, foeId: string) =>
  petChances(state, data, foeId)[0] ?? null;

/** 이긴 자리에서 펫이 따라나서는지 하나씩 굴린다. 정예에게서 못 얻으면 다음 확률이 오른다 */
export function rollPets(
  draft: GameState,
  data: GameData,
  foeId: string,
  ownSky = false,
): { def: PetDef; own: OwnedPet | null }[] {
  const { day, hour, minute } = draft.clock;
  const out: { def: PetDef; own: OwnedPet | null }[] = [];
  for (const { def, elite, chance } of petChances(draft, data, foeId, ownSky)) {
    if (chance <= 0) continue;
    const mythic = def.rarity === 'mythic';
    const key = mythic ? 'pet.mythic' : 'pet';
    const rng = deriveRng(draft.meta.seed, key, day, hour * 60 + minute, foeId);
    if (!rng.chance(chance)) {
      if (mythic) draft.pets.misses[def.id] = Math.round(chance * 100);
      else if (elite) draft.pets.misses[def.id] = (draft.pets.misses[def.id] ?? 0) + 1;
      continue;
    }
    if (elite) delete draft.pets.misses[def.id];
    // 전설과 초전설은 알을 남긴다(core/eggs)
    const attr = def.from!.egg ? null : (def.attr ?? rollAttr(data, rng));
    out.push({ def, own: attr && addPet(draft, data, def.id, { attr }) });
  }
  return out;
}

// ── 싸움 재주 ───────────────────────────────────────────────

// ── 자라면 달라지는 모습과 새 힘 (M9-04) ─────────────────────

/** 지금까지 자란 횟수(전설 둘, 초전설 넷까지) */
export const petForm = (data: GameData, pet: Pet): number => {
  const level = petLevel(data, pet);
  return (data.pets.grades[petGrade(pet.def)].grow ?? []).filter((n) => n <= level).length;
};

/** 자랄 때마다 붙는 힘과 그 레벨. 승급해서 전설이 된 펫은 재주 종류를 따른다 */
export function petGrowth(data: GameData, { def }: Pick<Pet, 'def'>) {
  const gifts = def.grow ?? data.pets.grown[def.trick.kind] ?? [];
  return (data.pets.grades[petGrade(def)].grow ?? []).flatMap((level, i) =>
    gifts[i] ? [{ level, gift: gifts[i] }] : [],
  );
}

/** 재주에 붙은 힘. 같은 것은 더한다 */
export type PetGifts = Partial<Record<PetGift['kind'], number>>;
export const petGifts = (data: GameData, pet: Pet, base: PetGifts = {}): PetGifts =>
  petGrowth(data, pet)
    .slice(0, petForm(data, pet))
    .reduce((all, { gift: g }) => ({ ...all, [g.kind]: (all[g.kind] ?? 0) + g.value }), base);

/** 전설부터의 큰 재주(M9-05). 승급해서 전설이 된 펫은 재주 종류를 따른다. 자랄 때마다 세진다 */
export function petBurst(data: GameData, pet: Pet): PetBurst | null {
  if (PET_RANKS.indexOf(petGrade(pet.def)) < PET_RANKS.indexOf('legend')) return null;
  const burst = pet.def.burst ?? data.pets.bursts[pet.def.trick.kind];
  return burst ? { ...burst, power: burst.power * (1 + BURST_GROW * petForm(data, pet)) } : null;
}
const BURST_GROW = 0.15;

/** 그림에 드러나는 모든 것 */
export interface PetLook {
  emoji: string;
  ribbon: PetRibbon | null;
  glow: string | null;
  /** 자란 횟수 */
  form: number;
  /** 등급의 차례(0 일반 ~ 4 초전설) */
  rank: number;
  /** 입은 숨은 빛깔(M9-04 ③) */
  coat: string | null;
  /** 강아지의 네 모습(M9-75) */
  pup?: Pup;
}
export const PUPPY = 'pet.puppy';
export const pupOf = ({ own }: Pick<Pet, 'own'>): Pup =>
  own.form <= 0
    ? 'pup'
    : own.form === 1 || !own.branch
      ? 'friend'
      : own.branch === 'a'
        ? 'guard'
        : 'sled';
export const petLook = (data: GameData, pet: Pet): PetLook => ({
  emoji: pet.def.emoji,
  ribbon: petRibbon(petWay(data, pet.own)),
  glow: petGlow(data, pet),
  form: petForm(data, pet),
  rank: PET_RANKS.indexOf(petGrade(pet.def)),
  coat: data.pets.coats.find((c) => c.id === pet.own.coat)?.color ?? null,
  ...(pet.own.kind === PUPPY && { pup: pupOf(pet) }),
});
/** 그 종류로 부를 때의 이름. 함께 다니는 녀석에게 지어 준 이름이 있으면 그것 */
export const callOf = (state: GameState, data: GameData, kind: string): string =>
  state.pets.with.flatMap(
    (no) => state.pets.owned.find((p) => p.no === no && p.kind === kind) ?? [],
  )[0]?.name ?? data.petById[kind]!.name;
/** 지어 준 이름, 없으면 종류의 이름 */
export const petName = ({ own, def }: Pet): string => own.name ?? def.name;

/** 싸움에 데려간 동료(단계까지 반영한 재주) */
export interface DuelPet extends PetLook {
  id: string;
  sound: string;
  trickName: string;
  kind: PetTrickKind;
  cooldownMs: number;
  ms: number;
  power: number;
  /** 걸음의 빠르기 */
  pace: number;
  gifts: PetGifts;
  /** 기운이 차면 차례로 터뜨리는 큰 재주(M9-05). 비었으면 기운을 모으지 않는다 */
  bursts: PetBurst[];
  /** 초전설이 맨 앞에 서면 늘 켜진 힘 */
  boon?: PetDef['trick']['boon'];
}

/** 지닌 속성. 초전설은 넷 모두, 전설은 마주 보는 속성까지 둘을 지닌다(물과 땅, 바람과 빛) */
export function petAttrs({ pets: { attrs } }: GameData, { own, def }: Pet): PetAttr[] {
  const at = attrs.findIndex((a) => a.id === own.attr);
  if (def.rarity === 'mythic') return attrs.map((_, i) => attrs[(at + i) % attrs.length]!.id);
  if (def.rarity !== 'legend') return [own.attr];
  return [own.attr, attrs[(at + 2) % attrs.length]!.id];
}

/** 레어부터는 속성 빛깔의 빛이 몸을 감싼다 */
export const petGlow = (data: GameData, { own, def }: Pet): string | null =>
  def.rarity ? data.pets.attrs.find((a) => a.id === own.attr)!.color : null;

/** 자란 방향이 겉모습에 드러나는 목도리 */
export interface PetRibbon {
  color: string;
  size: number;
  rank: number;
}
export const petRibbon = (grown: ReturnType<typeof petWay>): PetRibbon | null =>
  grown && { color: grown.way.color, size: grown.way.size, rank: grown.rank };

/** 재주와 장비가 싸움 재주에 보태는 몫(M9-04 ②). 비율은 더한다 */
export interface PetKit {
  power: number;
  ms: number;
  pace: number;
  quick: number;
  gifts: PetGifts;
  /** 새끼 용이 이어 터뜨리는 것 */
  burst?: PetBurst | null;
}
export const NO_KIT: PetKit = { power: 0, ms: 0, pace: 0, quick: 0, gifts: {} };

/** 힘과 재주, 장비를 다 겹쳐도 재주를 쉬는 시간은 이보다 짧아지지 않는다 */
const MIN_REST = 0.45;

/** kit = 재주와 장비, 하늘에서 함께하는 새끼 용이 보태는 몫(core/petSkills) */
export function duelPet(data: GameData, pet: Pet, kit: PetKit = NO_KIT): DuelPet {
  const { def } = pet;
  const grown = petWay(data, pet.own);
  const level = petLevel(data, pet);
  const by = (k: 'power' | 'ms' | 'cooldown') => grown?.way[k][grown.rank - 1] ?? 1;
  const at = (list: readonly number[]) => atLevel(data, def, level, list);
  const { trick } = def;
  const gifts = petGifts(data, pet, kit.gifts);
  const rest = by('cooldown') * (1 - (gifts.quick ?? 0)) * (1 - kit.quick);
  return {
    ...petLook(data, pet),
    id: def.id,
    sound: def.sound,
    trickName: trick.name,
    kind: trick.kind,
    cooldownMs: at(trick.cooldownMs) * Math.max(MIN_REST, rest),
    ms: at(trick.ms) * by('ms') * (1 + kit.ms),
    power: at(trick.power) * by('power') * past(data, pet) * (1 + kit.power),
    pace: data.pets.grades[petGrade(def)].pace * (1 + kit.pace),
    gifts,
    bursts: [petBurst(data, pet), kit.burst].flatMap((b) => b ?? []),
    ...(trick.boon && { boon: trick.boon }),
  };
}

/** 아직 사귀지 않은 동물의 싸움 모습(1레벨) */
export const strangerPet = (data: GameData, def: PetDef): DuelPet =>
  duelPet(data, {
    def,
    own: freshPet(0, def.id, 'light', 0),
  });

/** 곁에서 걷는 펫들(함께하는 펫 가운데 앞의 둘) */
export const companions = (state: GameState, data: GameData): Pet[] =>
  state.pets.with.slice(0, data.pets.company).flatMap((no) => petOf(state, data, no) ?? []);

/** 맨 앞에 세운다. 자리가 차 있으면 맨 뒤가 마당으로 간다 */
export const leadWith = (state: GameState, data: GameData, no: number): number[] =>
  [no, ...state.pets.with.filter((x) => x !== no)].slice(0, petSlots(state, data));

/** 지금 등에 태워 주는 펫: 곁의 둘 가운데 앞선 전설 이상(M9-05 ③) */
export const mountOf = (state: GameState, data: GameData): Pet | null =>
  companions(state, data).find((p) => p.def.ride && p.own.hp > 0) ?? null;

/** 이 펫을 타면 그 숨은 길에 닿는지. 뛰어넘는 펫은 바위 울타리도 넘는다 */
export const canReach = (ride: PetRide, way: RideWay): boolean =>
  ride.pass.includes(way) || (way === 'rock' && ride.feat === 'leap');

/** 싸움에 나서는 첫째 펫(없으면 null) */
export const companion = (state: GameState, data: GameData): Pet | null =>
  companions(state, data)[0] ?? null;

/** 그 종류와 함께하는 중인지 */
export const isWith = (state: GameState, kind: string): boolean =>
  state.pets.owned.some((p) => p.kind === kind && state.pets.with.includes(p.no));

// ── 마을 도움 ───────────────────────────────────────────────

/** 끝 레벨을 넘은 초전설 펫은 넘은 만큼 힘과 도움이 커진다(M8-11a) */
export function past(data: GameData, pet: Pet): number {
  const { cap, raise } = data.pets.grades[petGrade(pet.def)];
  const over = petLevel(data, pet) - cap - raise.step * raise.cost.length;
  return raise.past && over > 0 ? 1 + raise.past.power * (over / raise.step) : 1;
}

/** 배열이 처음 상한에서 끝나는 등급(일반)은 상한을 올린 만큼 도움이 더 커진다 */
export function beyond(data: GameData, pet: Pet): number {
  const { cap, raise } = data.pets.grades[petGrade(pet.def)];
  const over = petLevel(data, pet) - cap;
  if (!raise.help || over <= 0) return past(data, pet);
  return 1 + (raise.help - 1) * (over / (raise.step * raise.cost.length));
}

/** 함께할 때 돕는 정도 */
export function helpRate(data: GameData, pet: Pet): number {
  const { own, def } = pet;
  const grown = petWay(data, own);
  return (
    atLevel(data, def, petLevel(data, pet), def.help.rate) *
    beyond(data, pet) *
    (grown?.way.help[grown.rank - 1] ?? 1)
  );
}

/**
 * 일을 돕는 펫: 함께하는 펫만 돕는다(M8-10e). 같은 종류가 같은 식으로 도우면 가장 잘 돕는 하나만(여럿이 돕는 것은 일터, M8-08f).
 * 승급하면 돕는 방식이 달라지고 비율의 뜻도 달라 서로 견주지 않는다(M8-10b)
 */
function helpers(state: GameState, data: GameData): { pet: Pet; rate: number }[] {
  const best = new Map<string, { pet: Pet; rate: number }>();
  for (const pet of petsOf(state, data)) {
    if (!state.pets.with.includes(pet.own.no) && !pet.def.soar) continue;
    // 쓰러진 펫은 일어날 때까지 돕지 못한다(M9-73)
    if (pet.own.hp <= 0) continue;
    const rate = helpRate(data, pet);
    const key = `${pet.def.id}/${pet.def.help.kind}`;
    if (rate > (best.get(key)?.rate ?? 0)) best.set(key, { pet, rate });
  }
  return [...best.values()];
}

export interface PetHelp {
  petId: string;
  /** 더 가져온 물건 */
  items: { itemId: string; qty: number; quality: number }[];
  /** 더 받은 보수 */
  money: number;
}

/**
 * 판이 끝난 뒤 동료가 보탠 것. (저장 시드·날·시각)으로 정해져 다시 불러와도 같다.
 * `items`는 이번 판에서 얻은 것이고, 그중 하나를 수에 비례해 골라 하나 더 가져온다.
 */
export function roundHelp(
  state: GameState,
  data: GameData,
  jobId: string,
  zoneId: string,
  items: readonly { itemId: string; qty: number }[],
  money: number,
  quality = 0,
): PetHelp[] {
  const out: PetHelp[] = [];
  for (const { pet, rate } of helpers(state, data)) {
    const { def } = pet;
    if (!def.help.jobs.includes(jobId)) continue;
    if (def.help.kind === 'boost') {
      const place = data.recipeById[zoneId]?.facility;
      if (def.help.facilities && place && !def.help.facilities.includes(place)) continue;
      const got = {
        petId: def.id,
        items: more(
          state,
          data,
          jobId,
          def.id,
          items.map((i) => ({ ...i, quality })),
          rate,
          data.pets.grades[petGrade(def)].fine,
        ),
        money: Math.floor(money * rate),
      };
      if (got.items.length > 0 || got.money > 0) out.push(got);
      continue;
    }
    if (def.help.kind === 'pay') {
      const extra = Math.floor(money * rate);
      if (extra > 0) out.push({ petId: def.id, items: [], money: extra });
    } else if (def.help.kind === 'extra') {
      // 귀한 것은 직접 찾은 것뿐이다
      const plain = items.filter((i) => !data.itemById[i.itemId]?.rarity);
      if (plain.length === 0) continue;
      const { day, hour } = state.clock;
      const rng = deriveRng(state.meta.seed, jobId, day, hour, def.id);
      if (!rng.chance(rate)) continue;
      const got = plain[rng.weightedIndex(plain.map((i) => i.qty))]!;
      out.push({
        petId: def.id,
        items: [{ itemId: got.itemId, qty: 1, quality: 0 }],
        money: 0,
      });
    }
  }
  return out;
}

/**
 * 보통 물건의 양 × 비율. 끝수는 확률로 올린다. 귀한 것과 소모품은 직접 얻은 것뿐이다.
 * fine이 있으면 그 품질로 가져온다. 값어치는 같고 수가 준다(M8-06c, 장터가 넘치지 않게)
 */
function more(
  state: GameState,
  data: GameData,
  work: string,
  petId: string,
  items: readonly { itemId: string; qty: number; quality: number }[],
  rate: number,
  fine = 0,
) {
  const { day, hour } = state.clock;
  const rng = deriveRng(state.meta.seed, work, day, hour, petId);
  const worth = (quality: number) => data.market.quality[quality]?.mul ?? 1;
  return items
    .filter(({ itemId }) => {
      const item = data.itemById[itemId];
      return !item?.rarity && item?.category !== 'supply';
    })
    .map((i) => {
      const quality = Math.max(i.quality, fine);
      const extra = (i.qty * rate * worth(i.quality)) / worth(quality);
      return { ...i, quality, qty: Math.floor(extra) + (rng.chance(extra % 1) ? 1 : 0) };
    })
    .filter((i) => i.qty > 0);
}

/** 거둘 때 동료가 더 거두는 것: 양 × 비율, 끝수는 확률로 올린다 */
export function harvestHelp(
  state: GameState,
  data: GameData,
  yields: readonly { itemId: string; qty: number; quality: number }[],
): PetHelp[] {
  const out: PetHelp[] = [];
  for (const { pet, rate } of helpers(state, data)) {
    const { def } = pet;
    const farms =
      def.help.kind === 'harvest' ||
      (def.help.kind === 'boost' && def.help.jobs.includes(data.jobs.farmcare.id));
    if (!farms) continue;
    const { fine } = data.pets.grades[petGrade(def)];
    const items = more(state, data, 'farm.harvest', def.id, yields, rate, fine);
    if (items.length > 0) out.push({ petId: def.id, items, money: 0 });
  }
  return out;
}

/** 까치가 오늘 알려 주는 다른 지역 시세의 물건들 */
export function petNewsItems(state: GameState, data: GameData, regionId: string): string[] {
  // 승급한 까치는 다른 일을 도우면서도 소식을 끝까지 전한다
  const count = Math.floor(
    helpers(state, data).reduce((n, { pet, rate }) => {
      const { help } = data.petById[pet.own.kind]!;
      if (help.kind !== 'news') return n;
      return Math.max(n, pet.own.up > 0 ? help.rate.at(-1)! : rate);
    }, 0),
  );
  if (count <= 0) return [];
  const pool = data.items
    .filter((i) => !i.deprecated && !i.keep && !['supply', 'junk', 'loot'].includes(i.category))
    .map((i) => i.id);
  const rng = deriveRng(state.meta.seed, 'pet.news', state.clock.day, 0, regionId);
  const picked: string[] = [];
  while (picked.length < count && pool.length > 0)
    picked.push(...pool.splice(rng.int(0, pool.length - 1), 1));
  return picked;
}
