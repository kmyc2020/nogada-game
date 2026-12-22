/**
 * 탐험 진행 상태 (PLAN §4.9, M5-04): 탐험지마다 어디까지 가 봤는지, 희귀 재료 보장, 우두머리를 쫓아낸 효과.
 * 판 하나의 계획과 검증은 `jobs/explore.ts`.
 */
import type { Effect, ExploreSite, GameData } from '../data';
import { isSpoiled } from './market';
import type { GameState } from './state';

export interface TrailRecord {
  /** 다녀온 횟수 */
  trips: number;
  /** 지름길: 지나 본 갈림길 수(우두머리 앞까지면 갈림길 수와 같다) */
  best: number;
  /** 마지막 갈림길까지 갔는데 희귀 재료를 못 얻은 횟수(얻으면 0) */
  dry: number;
  /** 우두머리를 쫓아낸 횟수 */
  wins: number;
  /** 우두머리에게 진 횟수(이기면 0). 질수록 우두머리도 지쳐서 다음번이 쉬워진다(M6-07) */
  tired: number;
}

export const NEW_TRAIL: TrailRecord = { trips: 0, best: 0, dry: 0, wins: 0, tired: 0 };

export const trailRecord = (state: GameState, siteId: string): TrailRecord =>
  state.explore[siteId] ?? NEW_TRAIL;

/** 우두머리를 쫓아낸 탐험지의 효과 */
export function trailEffects(state: GameState, data: GameData): Effect[] {
  return data.jobs.explore.sites.flatMap((site) =>
    trailRecord(state, site.id).wins > 0 ? site.reward.effects : [],
  );
}

/** 탐험에서 먹으면 차는 체력(못 먹는 물건은 0) */
export const foodHeal = (data: GameData, itemId: string) =>
  data.jobs.explore.foods.find((f) => f.item === itemId)?.heal ?? 0;

export interface FoodStock {
  itemId: string;
  heal: number;
  qty: number;
}

/** 지금 창고에 있는 먹을 것(상한 것 빼고), 체력이 많이 차는 것부터 */
export function foodStock(state: GameState, data: GameData): FoodStock[] {
  return data.jobs.explore.foods
    .map((f) => ({
      itemId: f.item,
      heal: f.heal,
      qty: state.inventory.reduce(
        (n, l) => n + (l.itemId === f.item && !isSpoiled(data, l.itemId, l.age) ? l.qty : 0),
        0,
      ),
    }))
    .filter((f) => f.qty > 0)
    .sort((a, b) => b.heal - a.heal);
}

/** 이번 탐험에서 희귀 재료를 꼭 얻을 수 있는 때까지 남은 횟수(1 = 이번) */
export const tripsToRare = (state: GameState, data: GameData, site: ExploreSite) =>
  Math.max(1, data.jobs.explore.params.rareBy - trailRecord(state, site.id).dry);

/** 우두머리가 지친 정도(0 = 멀쩡함). 체력과 피해가 이 비율만큼 준다 */
export const bossTired = (state: GameState, data: GameData, siteId: string): number => {
  const { tireStep, tireMax } = data.jobs.explore.params;
  return Math.min(tireMax, trailRecord(state, siteId).tired * tireStep);
};

export interface TripOutcome {
  siteId: string;
  /** 지나온 갈림길 수(처음부터 센 것) */
  reached: number;
  /** 마지막 갈림길까지 갔는지 */
  atLast: boolean;
  rare: boolean;
  won: boolean;
  /** 우두머리와 싸워서 졌는지 */
  bossLost: boolean;
}

export function applyTrip(draft: GameState, trip: TripOutcome): void {
  const old = draft.explore[trip.siteId] ?? { ...NEW_TRAIL };
  draft.explore[trip.siteId] = {
    trips: old.trips + 1,
    best: Math.max(old.best, trip.reached),
    dry: trip.rare ? 0 : old.dry + (trip.atLast ? 1 : 0),
    wins: old.wins + (trip.won ? 1 : 0),
    tired: trip.won ? 0 : old.tired + (trip.bossLost ? 1 : 0),
  };
}
