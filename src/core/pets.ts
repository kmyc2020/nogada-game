/**
 * 동료 (PLAN §4.9, M5-05): 산길에서 만나 먹이를 주면 친해지고, 먹이로 자란다.
 *
 * - 만나는 곳은 정해져 있고(확률 아님), 몇 번 더 주면 되는지 늘 보인다.
 * - 날마다 챙길 의무가 없다. 굶거나 떠나지 않으므로 정산에서 하는 일이 없다.
 * - 데리고 다니는 동료 하나가 싸움에서 재주를 부리고 마을 일을 온 힘으로 돕는다. 나머지는 동료 마당만큼 돕는다.
 */
import type { GameData, PetDef, PetTrickKind } from '../data';
import type { RejectReason } from './events';
import { isSpoiled } from './market';
import { priced } from './progression';
import { STAT } from './statIds';
import { deriveRng } from './rng';
import type { GameState } from './state';

/** 펫의 속성(LOOP §6.3). 저마다 보스의 성질 하나를 이긴다 */
export type PetAttr = PetDef['attr'];

/** 내 펫 한 마리(M8-08e). 같은 종류가 여럿 있을 수 있어 번호로 가리킨다 */
export interface OwnedPet {
  no: number;
  /** pets.json의 종류 */
  kind: string;
  attr: PetAttr;
  /** 먹은 밥값의 합 */
  exp: number;
  /** 정수로 레벨 상한을 올린 횟수(M8-08f) */
  cap: number;
  /** 별식으로 정해진 자라는 방향(M8-02c). rank 1 = 귀한 음식, 2 = 그보다 좋은 음식 */
  way: { id: string; rank: number } | null;
  /** 실수로 보내지 않게 잠갔는지(M8-08f) */
  locked: boolean;
  /** 얻은 날 */
  day: number;
}

export interface PetsState {
  owned: OwnedPet[];
  nextNo: number;
  /** 숲에서 만난 동물이 먹이를 받은 횟수(친해지기까지) */
  gifts: Record<string, number>;
  /** 데리고 다니는 펫의 번호 */
  with: number[];
  /** 동료 마당 단계(pets.json yard 번호) */
  yard: number;
}

/** 한 마리와 그 종류의 정의 */
export interface Pet {
  own: OwnedPet;
  def: PetDef;
}

export const petsOf = (state: GameState, data: GameData): Pet[] =>
  state.pets.owned.flatMap((own) => {
    const def = data.petById[own.kind];
    return def ? [{ own, def }] : [];
  });

export const petOf = (state: GameState, data: GameData, no: number): Pet | null =>
  petsOf(state, data).find((p) => p.own.no === no) ?? null;

export const giftsOf = (state: GameState, kind: string): number => state.pets.gifts[kind] ?? 0;

/** 그 종류를 한 마리라도 데리고 있는지 */
export const hasPet = (state: GameState, kind: string): boolean =>
  state.pets.owned.some((p) => p.kind === kind);

/** 새 펫을 얻는다. 처음이면 데리고 다닌다 */
export function addPet(
  draft: GameState,
  data: GameData,
  kind: string,
  more: Partial<Pick<OwnedPet, 'attr' | 'exp' | 'locked'>> = {},
): OwnedPet {
  const { pets } = draft;
  const own: OwnedPet = {
    no: pets.nextNo,
    kind,
    attr: data.petById[kind]!.attr,
    exp: 0,
    cap: 0,
    way: null,
    locked: false,
    day: draft.clock.day,
    ...more,
  };
  pets.nextNo += 1;
  pets.owned.push(own);
  if (pets.with.length === 0) pets.with = [own.no];
  return own;
}

export const maxPetLevel = (data: GameData) => data.pets.grow.length + 1;

/** 단계(1부터) */
export const petLevel = (data: GameData, own: OwnedPet) => levelAt(data, own.exp);
const levelAt = (data: GameData, exp: number) => 1 + data.pets.grow.filter((g) => exp >= g).length;

/** 다 자라기까지 더 먹일 밥값 */
export const expLeft = (data: GameData, own: OwnedPet) =>
  Math.max(0, data.pets.grow.at(-1)! - own.exp);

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
  return Math.min(food.qty, Math.ceil(expLeft(data, pet.own) / food.value));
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
  if (expLeft(data, pet.own) <= 0) return 'pet-grown';
  if (foodValue(data, pet.def, itemId) <= 0) return 'pet-dislikes';
  if (!Number.isInteger(qty) || qty <= 0) return 'invalid-amount';
  if (qty > feedLimit(state, data, pet, itemId)) return 'not-enough-items';
  return null;
}

/** 먹인 만큼 자란다. 단계가 올랐으면 새 단계를 돌려준다 */
export function growPet(draft: GameState, data: GameData, no: number, value: number) {
  const old = draft.pets.owned.find((p) => p.no === no)!;
  const before = levelAt(data, old.exp);
  old.exp = Math.min(data.pets.grow.at(-1)!, old.exp + value);
  const level = levelAt(data, old.exp);
  return level > before ? level : null;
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
  if (petLevel(data, pet.own) < data.pets.ways.minLevel) return 'pet-young';
  const next = treatWay(data, meal.itemId, meal.quality);
  if (!next) return 'plain-meal';
  const now = pet.own.way;
  // 같은 방향이면 더 좋은 음식이어야 달라진다
  if (now?.id === next.id && now.rank >= next.rank) return 'already-done';
  return isSpoiled(data, meal.itemId, meal.age) ? 'spoiled' : null;
}

// ── 만남 ────────────────────────────────────────────────────

/** 그 탐험지의 갈림길에서 만나는 동료(이미 친해졌으면 나오지 않는다) */
export const petToMeet = (state: GameState, data: GameData, siteId: string, fork: number) =>
  data.pets.pets.find(
    (p) => p.meet.site === siteId && p.meet.fork === fork && !hasPet(state, p.id),
  ) ?? null;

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

/** 먹이를 받았다. 이번에 친해졌으면 true */
export function giveGift(draft: GameState, data: GameData, petId: string): boolean {
  const n = giftsOf(draft, petId) + 1;
  draft.pets.gifts[petId] = n;
  if (n < data.petById[petId]!.meet.gifts || hasPet(draft, petId)) return false;
  addPet(draft, data, petId, { locked: true });
  return true;
}

// ── 싸움 재주 ───────────────────────────────────────────────

/** 싸움에 데려간 동료(단계까지 반영한 재주) */
export interface DuelPet {
  id: string;
  emoji: string;
  sound: string;
  trickName: string;
  kind: PetTrickKind;
  cooldownMs: number;
  ms: number;
  power: number;
  ribbon: PetRibbon | null;
}

/** 자란 방향이 겉모습에 드러나는 목도리 */
export interface PetRibbon {
  color: string;
  size: number;
  rank: number;
}
export const petRibbon = (grown: ReturnType<typeof petWay>): PetRibbon | null =>
  grown && { color: grown.way.color, size: grown.way.size, rank: grown.rank };

export function duelPet(
  pet: PetDef,
  level: number,
  grown: ReturnType<typeof petWay> = null,
): DuelPet {
  const i = Math.max(1, level) - 1;
  const by = (k: 'power' | 'ms' | 'cooldown') => grown?.way[k][grown.rank - 1] ?? 1;
  const { trick } = pet;
  return {
    id: pet.id,
    emoji: pet.emoji,
    sound: pet.sound,
    trickName: trick.name,
    kind: trick.kind,
    cooldownMs: trick.cooldownMs[i]! * by('cooldown'),
    ms: trick.ms[i]! * by('ms'),
    power: trick.power[i]! * by('power'),
    ribbon: petRibbon(grown),
  };
}

/** 데리고 다니는 펫들 */
export const companions = (state: GameState, data: GameData): Pet[] =>
  state.pets.with.flatMap((no) => petOf(state, data, no) ?? []);

/** 싸움에 나서는 첫째 펫(없으면 null) */
export const companion = (state: GameState, data: GameData): Pet | null =>
  companions(state, data)[0] ?? null;

/** 그 종류를 데리고 다니는 중인지 */
export const isWith = (state: GameState, kind: string): boolean =>
  state.pets.owned.some((p) => p.kind === kind && state.pets.with.includes(p.no));

// ── 마을 도움 ───────────────────────────────────────────────

/** 지금 돕는 정도(단계 값 × 데리고 다니면 1, 아니면 마당만큼) */
export function helpRate(state: GameState, data: GameData, { own, def }: Pet): number {
  const share = state.pets.with.includes(own.no)
    ? 1
    : (data.pets.yard[state.pets.yard]?.share ?? 0);
  const grown = petWay(data, own);
  return def.help.rate[petLevel(data, own) - 1]! * share * (grown?.way.help[grown.rank - 1] ?? 1);
}

/** 일을 돕는 펫: 같은 종류가 여럿이면 가장 잘 돕는 하나만(여럿이 돕는 것은 일터가 생긴 뒤, M8-08f) */
function helpers(state: GameState, data: GameData): { pet: Pet; rate: number }[] {
  const best = new Map<string, { pet: Pet; rate: number }>();
  for (const pet of petsOf(state, data)) {
    const rate = helpRate(state, data, pet);
    if (rate > (best.get(pet.def.id)?.rate ?? 0)) best.set(pet.def.id, { pet, rate });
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
  items: readonly { itemId: string; qty: number }[],
  money: number,
): PetHelp[] {
  const out: PetHelp[] = [];
  for (const { pet, rate } of helpers(state, data)) {
    const { def } = pet;
    if (!def.help.jobs.includes(jobId)) continue;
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

/** 거둘 때 동료가 더 거두는 것: 양 × 비율, 끝수는 확률로 올린다 */
export function harvestHelp(
  state: GameState,
  data: GameData,
  yields: readonly { itemId: string; qty: number; quality: number }[],
): PetHelp[] {
  const out: PetHelp[] = [];
  for (const { pet, rate } of helpers(state, data)) {
    const { def } = pet;
    if (def.help.kind !== 'harvest') continue;
    const { day, hour } = state.clock;
    const rng = deriveRng(state.meta.seed, 'farm.harvest', day, hour, def.id);
    const items = yields
      .filter((y) => !data.itemById[y.itemId]?.rarity)
      .map((y) => {
        const more = y.qty * rate;
        return { ...y, qty: Math.floor(more) + (rng.chance(more % 1) ? 1 : 0) };
      })
      .filter((y) => y.qty > 0);
    if (items.length > 0) out.push({ petId: def.id, items, money: 0 });
  }
  return out;
}

/** 까치가 오늘 알려 주는 다른 지역 시세의 물건들 */
export function petNewsItems(state: GameState, data: GameData, regionId: string): string[] {
  const count = Math.floor(
    helpers(state, data).reduce(
      (n, { pet, rate }) => n + (pet.def.help.kind === 'news' ? rate : 0),
      0,
    ),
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
