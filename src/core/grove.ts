/**
 * 뒤뜰: 과수원·목장·벌치기(M9-30e, IDEAS 13). 밭 창의 한 탭.
 * 열매·젖·꿀은 마지막으로 거둔 날부터의 날짜만으로 정해진다(정산이 상태를 바꾸지 않는다).
 * 돌보지 않아도 죽거나 줄지 않는다. cap번까지만 쌓일 뿐이다.
 */
import type { GameData } from '../data';
import type { GroveConfig } from '../data/schema';
import { seasonOf } from './calendar';
import { isUnlocked } from './progression';
import { deriveRng } from './rng';
import type { GameState } from './state';

export interface Branch {
  kind: string;
  /** 마지막으로 거둔(또는 다 자란) 날. 이튿날부터 열린다 */
  since: number;
}
export interface Tree extends Branch {
  /** 다 자란 날 */
  grown: number;
  graft: Branch | null;
}
export interface Animal {
  id: number;
  kind: string;
  name: string;
  love: number;
  since: number;
  /** 하트가 가득한 뒤로 거둔 번수 */
  made: number;
  /** 쓰다듬은 날과 먹인 날 */
  stroked: number;
  fed: number;
  /** 좋아하는 것을 알아냈다 */
  known: boolean;
}
export interface Hive {
  flower: string;
  since: number;
}
export interface GroveState {
  trees: (Tree | null)[];
  animals: Animal[];
  nextId: number;
  hives: Hive[];
}
export const NEW_GROVE: GroveState = { trees: [], animals: [], nextId: 1, hives: [] };

export type TreeDef = GroveConfig['trees'][number];
export type AnimalDef = GroveConfig['animals'][number];
export type FlowerDef = GroveConfig['flowers'][number];

export const isGroveOpen = (state: GameState, data: GameData): boolean =>
  isUnlocked(state, data, data.grove.unlock);

export const treeDef = (data: GameData, id: string): TreeDef | undefined =>
  data.grove.trees.find((t) => t.id === id);
export const animalDef = (data: GameData, id: string): AnimalDef | undefined =>
  data.grove.animals.find((t) => t.id === id);
export const flowerDef = (data: GameData, id: string): FlowerDef | undefined =>
  data.grove.flowers.find((t) => t.id === id);

/** since 다음 날부터 오늘까지 몇 번 찼는지. at = 마지막으로 찬 날(거둔 뒤 여기서부터 다시 센다) */
export function batches(
  since: number,
  day: number,
  every: number,
  cap: number,
  on: (day: number) => boolean = () => true,
): { n: number; at: number } {
  let n = 0;
  let days = 0;
  let at = since;
  for (let d = since + 1; d <= day; d++) {
    if (!on(d)) continue;
    if (++days % every) continue;
    at = d;
    // 다 찬 뒤의 날은 넘쳐서 사라진다
    if (++n === cap) return { n, at: day };
  }
  return { n, at };
}

export const isGrown = (tree: Tree | null | undefined, day: number): boolean =>
  !!tree && day >= tree.grown;
export const grownTrees = (state: GameState): Tree[] =>
  state.grove.trees.filter((t): t is Tree => isGrown(t, state.clock.day));

/** 그 꽃이 그날 피어 있는지 */
export function blooms(state: GameState, data: GameData, flower: FlowerDef, day: number): boolean {
  if (flower.season) return seasonOf(data, day).id === flower.season;
  return state.grove.trees.some((t) => isGrown(t, day));
}
const orchardBees = (state: GameState, data: GameData): number =>
  state.grove.hives.filter((h) => !flowerDef(data, h.flower)?.season).length;

export const FULL_HEARTS = 5;
export const heartsOf = (data: GameData, a: Animal): number =>
  Math.min(FULL_HEARTS, Math.floor(a.love / data.grove.love.perHeart));
export const maxLove = (data: GameData): number => FULL_HEARTS * data.grove.love.perHeart;

/** 저마다 좋아하는 작물. 먹여 봐야 안다 */
export function likes(state: GameState, data: GameData, a: Animal): string {
  const crops = data.farm.crops.filter((c) => !c.deprecated);
  return deriveRng(state.meta.seed, 'grove.likes', a.id, 0).pick(crops)!.item;
}
/** 버릇 글의 번호. 나란히 데려온 짐승끼리는 겹치지 않는다 */
export const quirkOf = (state: GameState, a: Animal, count: number): number =>
  (deriveRng(state.meta.seed, 'grove.quirk', 0, 0).int(0, count - 1) + a.id) % count;

export interface Goods {
  itemId: string;
  qty: number;
  quality: number;
}
export interface Ready {
  goods: Goods[];
  at: number;
  n: number;
}

export function fruitOn(state: GameState, data: GameData, branch: Branch): Ready {
  const def = treeDef(data, branch.kind)!;
  const { n, at } = batches(
    branch.since,
    state.clock.day,
    1,
    data.grove.cap,
    (d) => seasonOf(data, d).id === def.season,
  );
  const qty = n * (def.qty + orchardBees(state, data) * data.grove.beeFruit);
  return { n, at, goods: n ? [{ itemId: def.item, qty, quality: 0 }] : [] };
}

export function giftOf(state: GameState, data: GameData, a: Animal): Ready {
  const def = animalDef(data, a.kind)!;
  const { love, cap } = data.grove;
  const { n, at } = batches(a.since, state.clock.day, def.every, cap);
  if (n === 0) return { n, at, goods: [] };
  const hearts = heartsOf(data, a);
  const full = hearts === FULL_HEARTS;
  const quality = love.quality.filter((h) => hearts >= h).length;
  const goods = [{ itemId: def.item, qty: n * (def.qty + (full ? 1 : 0)), quality }];
  const treasure =
    def.treasure && full
      ? Math.floor((a.made + n) / love.treasureEvery) - Math.floor(a.made / love.treasureEvery)
      : 0;
  if (treasure > 0) goods.push({ itemId: def.treasure!, qty: treasure, quality: 0 });
  return { n, at, goods };
}

export function honeyIn(state: GameState, data: GameData, hive: Hive): Ready {
  const def = flowerDef(data, hive.flower)!;
  const { honeyEvery, honeyQty, cap } = data.grove;
  const { n, at } = batches(hive.since, state.clock.day, honeyEvery, cap, (d) =>
    blooms(state, data, def, d),
  );
  return { n, at, goods: n ? [{ itemId: def.item, qty: n * honeyQty, quality: 0 }] : [] };
}

export const branchesOf = (tree: Tree): Branch[] => [tree, ...(tree.graft ? [tree.graft] : [])];

/** 지금 거둘 수 있는 모든 것. 같은 물건은 합친다 */
export function groveGoods(state: GameState, data: GameData): Goods[] {
  const { trees, animals, hives } = state.grove;
  const all = [
    ...trees.flatMap((t) => (t ? branchesOf(t).map((b) => fruitOn(state, data, b)) : [])),
    ...animals.map((a) => giftOf(state, data, a)),
    ...hives.map((h) => honeyIn(state, data, h)),
  ].flatMap((r) => r.goods);
  const out: Goods[] = [];
  for (const g of all) {
    const same = out.find((x) => x.itemId === g.itemId && x.quality === g.quality);
    if (same) same.qty += g.qty;
    else out.push({ ...g });
  }
  return out;
}

/** 이 나무에 붙일 수 있는 가지: 뒤뜰에 다 자란 다른 나무 */
export const scionsFor = (state: GameState, data: GameData, spot: number): TreeDef[] => {
  const tree = state.grove.trees[spot];
  if (!tree || tree.graft || !isGrown(tree, state.clock.day)) return [];
  const have = new Set(grownTrees(state).map((t) => t.kind));
  return data.grove.trees.filter((t) => t.id !== tree.kind && have.has(t.id));
};
