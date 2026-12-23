/**
 * 평판 (PLAN §4.4 평판, M2-09).
 *   범위·단계는 reputation.json. 지금 단계의 효과만 능력치에 더한다(activeEffects).
 *   오르는 길: 의뢰 납품. 내리는 길: 의뢰 실패·포기, 좌판 흥정 바가지.
 */
import type { GameData, ReputationTier } from '../data';
import type { GameState } from './state';

/** 평판 값이 속한 단계(min 이하인 단계 중 가장 높은 것) */
export function reputationTierOf(data: GameData, value: number): ReputationTier {
  const tiers = data.reputation.tiers;
  let tier = tiers[0]!;
  for (const t of tiers) if (value >= t.min) tier = t;
  return tier;
}

export function reputationTier(state: GameState, data: GameData): ReputationTier {
  return reputationTierOf(data, state.player.reputation);
}

/** 다음 단계(없으면 null) */
export function nextReputationTier(state: GameState, data: GameData): ReputationTier | null {
  return data.reputation.tiers.find((t) => t.min > state.player.reputation) ?? null;
}

/** 평판을 바꾸고 범위 안으로 자른다. 바뀐 뒤 값을 돌려준다 */
export function changeReputation(draft: GameState, data: GameData, delta: number): number {
  const { min, max } = data.reputation;
  draft.player.reputation = Math.min(max, Math.max(min, draft.player.reputation + delta));
  return draft.player.reputation;
}

/** 귀한 손님이 올 확률(M8-07d): 평판이 0이면 앞의 값, 가장 높으면 뒤의 값 */
export function guestChance(
  state: GameState,
  data: GameData,
  [low, high]: readonly [number, number],
): number {
  const share = Math.max(0, state.player.reputation) / data.reputation.max;
  return low + (high - low) * share;
}
