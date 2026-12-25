/**
 * 내가 여는 잔치 (M9-40g, IDEAS 29다): 음식 셋과 놀이 하나, 꾸밈 하나를 차리면 그것이 마음에 든 이웃이 온다.
 * 재료와 돈이 들고 돈은 생기지 않는다. 시간은 쓰지 않고, 안 열어도 잃는 것이 없다.
 */
import type { GameData } from '../data';
import { FEAST, type FeastDecor, type FeastPlay } from '../data/feast';
import type { RejectReason } from './events';
import { isSpoiled } from './market';
import { isNeighborMet, neighborRecord } from './neighbors';
import type { GameState } from './state';

export interface FeastPlan {
  /** 서로 다른 음식 셋(물건 ID) */
  foods: readonly string[];
  play: FeastPlay;
  decor: FeastDecor;
}
export const FEAST_FOODS = 3;

/** 상에 올릴 수 있는 것이면 그 갈래 */
export const foodGroup = (data: GameData, itemId: string) =>
  FEAST.groups.find((g) => g.items.includes(itemId)) ??
  FEAST.groups.find((g) => g.cats.includes(data.itemById[itemId]?.category ?? ''));

const freshQty = (state: GameState, data: GameData, itemId: string) =>
  state.inventory
    .filter((l) => l.itemId === itemId && !isSpoiled(data, itemId, l.age))
    .reduce((n, l) => n + l.qty, 0);

/** 가방에서 상에 올릴 만큼 있는 것, 값싼 것부터 */
export const feastFoods = (state: GameState, data: GameData): string[] =>
  [...new Set(state.inventory.map((l) => l.itemId))]
    .filter((id) => foodGroup(data, id) && freshQty(state, data, id) >= FEAST.qty)
    .sort((a, b) => data.itemById[a]!.basePrice - data.itemById[b]!.basePrice);

/** 다시 열 수 있을 때까지 남은 날 */
export const feastWait = (state: GameState): number =>
  state.feast.last === 0 ? 0 : Math.max(0, state.feast.last + FEAST.every - state.clock.day);

/** 부를 수 있는 이웃: 만난 적 있으면 섬에서도 배를 타고 온다 */
export const feastFriends = (state: GameState, data: GameData) =>
  data.neighbors.people.filter((n) => isNeighborMet(state, data, n));

export const feastPrice = ({ play, decor }: Omit<FeastPlan, 'foods'>): number =>
  FEAST.plays.find((p) => p.id === play)!.price + FEAST.decors.find((d) => d.id === decor)!.price;

/** 그 이웃이 무엇이 마음에 들었는지 */
export function feastLikes(data: GameData, id: string, { foods, play, decor }: FeastPlan) {
  const like = FEAST.likes[id]!;
  const food = foods.filter((f) => like.foods.includes(foodGroup(data, f)?.id ?? ''));
  return {
    food,
    play: like.play === play,
    decor: like.decor === decor,
    score: food.length + (like.play === play ? 2 : 0) + (like.decor === decor ? 1 : 0),
  };
}

/** 이 차림에 찾아올 이웃. 마음에 든 만큼 먼저 온다. 아무도 안 오는 일은 없다 */
export function feastGuests(state: GameState, data: GameData, plan: FeastPlan): string[] {
  const list = feastFriends(state, data)
    .map(({ id }) => ({
      id,
      score: feastLikes(data, id, plan).score,
      bond: neighborRecord(state, id).bond,
    }))
    .sort((a, b) => b.score - a.score || b.bond - a.bond);
  return list.filter((g, i) => g.score >= FEAST.need || i < FEAST.least).map((g) => g.id);
}

export function feastBlock(
  state: GameState,
  data: GameData,
  plan: FeastPlan | null,
): RejectReason | null {
  if (state.player.regionId !== data.fete.region) return 'nothing-here';
  if (feastFriends(state, data).length < FEAST.least) return 'locked';
  if (feastWait(state) > 0) return 'already-done';
  if (state.jobs.active) return 'job-in-progress';
  if (!plan) return null;
  const { foods } = plan;
  if (new Set(foods).size !== FEAST_FOODS || foods.length !== FEAST_FOODS)
    return 'not-enough-items';
  if (foods.some((f) => !foodGroup(data, f) || freshQty(state, data, f) < FEAST.qty))
    return 'not-enough-items';
  return state.player.money < feastPrice(plan) ? 'not-enough-money' : null;
}
