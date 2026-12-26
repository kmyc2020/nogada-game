/**
 * 펫 일터 (LOOP §6.3, M8-08f): 데리고 다니지 않는 펫을 일터에 둔다. 밤에 하는 일은 `core/postWork.ts`.
 *
 * - 힘은 일꾼 한 명을 1로 센다. 분야가 맞으면 온 힘, 안 맞으면 `off`만큼 낸다.
 * - 품삯이 없고 어장·광맥의 자원량도 줄지 않는다.
 * - 둘 수 있는 일터 수와 한 곳의 자리 수는 마당 단계가 정한다.
 */
import type { GameData, PetPost } from '../data';
import type { RejectReason } from './events';
import { isUnlocked } from './progression';
import {
  atLevel,
  beyond,
  petGrade,
  petLevel,
  petOf,
  petsOf,
  petWay,
  soarOf,
  type Pet,
} from './pets';
import { isSpoiled } from './market';
import { lotRarity } from './rarity';
import type { GameState, Lot } from './state';
import { apprenticeRecipes } from './workers';

export const postOf = (data: GameData, postId: string): PetPost | undefined =>
  data.pets.posts.find((p) => p.id === postId);

/** 이 펫을 둔 일터(없으면 null) */
export const postAt = (state: GameState, no: number): string | null =>
  Object.keys(state.pets.posts).find((id) => state.pets.posts[id]!.includes(no)) ?? null;

export const postCrew = (state: GameState, data: GameData, postId: string): Pet[] =>
  (state.pets.posts[postId] ?? []).flatMap((no) => petOf(state, data, no) ?? []);

/** 지금 마당에서 둘 수 있는 일터 수와 한 곳의 자리 수 */
export const postRoom = (state: GameState, data: GameData) =>
  data.pets.yard[Math.min(state.pets.yard, data.pets.yard.length - 1)]!.posts;

/** 일터가 열렸는지: 그 지역에 갈 수 있고 조건이 맞아야 한다 */
export function isPostOpen(state: GameState, data: GameData, post: PetPost): boolean {
  const region = data.regionById[post.region];
  return (
    !!region &&
    isUnlocked(state, data, region.unlock) &&
    (!post.unlock || isUnlocked(state, data, post.unlock))
  );
}

/** 그 일터에서 이 펫이 내는 힘(일꾼 한 명 = 1) */
export function petPower(data: GameData, pet: Pet, post: PetPost): number {
  const { own, def } = pet;
  const grown = petWay(data, own);
  return (
    atLevel(data, def, petLevel(data, pet), data.pets.grades[petGrade(def)].work) *
    beyond(data, pet) *
    (grown?.way.help[grown.rank - 1] ?? 1) *
    (def.field === post.field ? 1 : data.pets.off)
  );
}

/** 일터의 힘. 새끼 용은 열린 일터를 모두 함께 돌본다(M8-06e) */
export const postPower = (state: GameState, data: GameData, post: PetPost): number =>
  postCrew(state, data, post.id).reduce(
    (n, pet) => n + petPower(data, pet, post),
    isPostOpen(state, data, post) ? (soarOf(state, data)?.soar.work ?? 0) : 0,
  );

/** 가게 앞의 펫이 부르는 손님: 손님 수에 곱하는 값 */
export function postCustomers(state: GameState, data: GameData): number {
  return data.pets.posts
    .filter((p) => p.kind === 'shop')
    .reduce((n, p) => n + postPower(state, data, p) * p.output, 1);
}

// ── 정해 주기 ───────────────────────────────────────────────

/** 정해 줄 것이 있는 일터인지 */
export const takesOrder = (post: PetPost) =>
  post.kind === 'craft' || post.kind === 'kitchen' || post.kind === 'cart';

/** 정해 줄 수 있는 것: 레시피 ID / 만들어 본 음식 / 팔 물건 */
export function orderChoices(state: GameState, data: GameData, post: PetPost): string[] {
  if (post.kind === 'craft')
    return apprenticeRecipes(state, data, data.workSiteById[post.worksite!]!).map((r) => r.id);
  if (post.kind === 'kitchen')
    return data.cooking.dishes.map((d) => d.item).filter((id) => id in state.kitchen.known);
  if (post.kind !== 'cart') return [];
  const lots =
    state.player.regionId === post.region ? state.inventory : (state.depots[post.region] ?? []);
  const ids = new Set(
    lots.filter((l) => canCart(data, l.itemId) && isPlainLot(data, l)).map((l) => l.itemId),
  );
  // 다 팔려 창고에 없어도 지금 정해 둔 것은 보인다
  const now = state.pets.orders[post.id];
  if (now) ids.add(now);
  return [...ids];
}

/** 펫이 마음대로 써도 되는 묶음: 상하지 않고 귀하지 않은 것. 걸작이나 잔칫상처럼 품질로 귀해진 것도 남겨 둔다 */
export const isPlainLot = (data: GameData, l: Lot): boolean =>
  !isSpoiled(data, l.itemId, l.age) && !lotRarity(data, l.itemId, l.quality);

/** 수레에 실어 팔 수 있는 물건: 귀한 것과 소모품은 몰래 팔지 않는다 */
export function canCart(data: GameData, itemId: string): boolean {
  const item = data.itemById[itemId];
  return !!item && !item.keep && !item.deprecated && !item.rarity && item.category !== 'supply';
}

/** 지금 정해 준 것(더는 못 하는 것이면 null) */
export function orderOf(state: GameState, data: GameData, post: PetPost): string | null {
  const id = state.pets.orders[post.id];
  return id !== undefined && orderChoices(state, data, post).includes(id) ? id : null;
}

export function orderBlock(
  state: GameState,
  data: GameData,
  postId: string,
  order: string | null,
): RejectReason | null {
  const post = postOf(data, postId);
  if (!post || !takesOrder(post)) return 'unknown-worksite';
  if (!isPostOpen(state, data, post)) return 'locked';
  return order === null || orderChoices(state, data, post).includes(order) ? null : 'unknown-item';
}

// ── 두고 빼기 ───────────────────────────────────────────────

/** 일터에서 뺀다(초안을 바꾼다) */
export function unpost(draft: GameState, nos: readonly number[]): void {
  const { posts } = draft.pets;
  for (const [id, crew] of Object.entries(posts)) {
    const left = crew.filter((no) => !nos.includes(no));
    if (left.length === 0) delete posts[id];
    else if (left.length < crew.length) posts[id] = left;
  }
}

/** 이 일터에 자리가 있는지(이 펫이 다른 일터에서 옮겨 오는 것까지 셈한다) */
export function hasSeat(state: GameState, data: GameData, postId: string, no: number): boolean {
  const { sites, each } = postRoom(state, data);
  const others = Object.entries(state.pets.posts)
    .map(([id, crew]) => [id, crew.filter((x) => x !== no).length] as const)
    .filter(([, n]) => n > 0);
  const here = others.find(([id]) => id === postId)?.[1] ?? 0;
  return here < each && (here > 0 || others.length < sites);
}

export function postBlock(
  state: GameState,
  data: GameData,
  no: number,
  postId: string | null,
): RejectReason | null {
  const pet = petOf(state, data, no);
  if (!pet) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (pet.def.soar) return 'already-done';
  if (postId === null) return postAt(state, no) === null ? 'already-done' : null;
  if (pet.own.hp <= 0) return 'pet-down';
  const post = postOf(data, postId);
  if (!post) return 'unknown-worksite';
  if (!isPostOpen(state, data, post)) return 'locked';
  if (postAt(state, no) === postId) return 'already-done';
  return hasSeat(state, data, postId, no) ? null : 'post-full';
}

export function putAtPost(draft: GameState, no: number, postId: string): void {
  unpost(draft, [no]);
  draft.pets.with = draft.pets.with.filter((x) => x !== no);
  (draft.pets.posts[postId] ??= []).push(no);
}

/** 지금 두면 할 일이 있는 일터인지. 정해 준 것이 없거나 점원·밭이 없으면 쉰다 */
export function hasWork(state: GameState, data: GameData, post: PetPost): boolean {
  if (!isPostOpen(state, data, post)) return false;
  if (takesOrder(post)) return orderOf(state, data, post) !== null;
  if (post.kind === 'shop') return state.shop.spotId !== null && state.shop.clerk;
  if (post.kind === 'farm') return state.farm.plantings.length > 0;
  if (post.kind === 'patrol') return Object.keys(state.fields.days).length > 0;
  return true;
}

/**
 * 알아서 배치: 데리고 다니지 않는 펫을 힘센 차례로, 분야가 맞는 일터부터 고르게 채운다.
 * 할 일이 없는 일터에는 보내지 않는다.
 */
export function arrangePosts(state: GameState, data: GameData): Record<string, number[]> {
  const { sites, each } = postRoom(state, data);
  const open = data.pets.posts.filter((p) => hasWork(state, data, p));
  const out: Record<string, number[]> = {};
  const seats = (p: PetPost) => out[p.id]?.length ?? 0;
  const free = (p: PetPost) => seats(p) < each && (seats(p) > 0 || Object.keys(out).length < sites);
  const strength = (pet: Pet) => Math.max(0, ...data.pets.posts.map((p) => petPower(data, pet, p)));
  const pets = petsOf(state, data)
    .filter((p) => !p.def.soar && !state.pets.with.includes(p.own.no))
    .sort((a, b) => strength(b) - strength(a) || a.own.no - b.own.no);
  const place = (pet: Pet, among: PetPost[]) => {
    const at = among.filter(free).sort((a, b) => seats(a) - seats(b))[0];
    if (at) (out[at.id] ??= []).push(pet.own.no);
    return !!at;
  };
  const left = pets.filter(
    (pet) =>
      !place(
        pet,
        open.filter((p) => p.field === pet.def.field),
      ),
  );
  for (const pet of left) place(pet, open);
  return out;
}
