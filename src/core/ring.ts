/**
 * 펫 겨루기 터(M9-06): 고수 열둘을 한 명씩 꺾어 올라간다. 처음 이기면 앞장선 펫이 그 고수의 재주를 배운다.
 * 겨루기의 규칙은 petRing.ts(판과 함께 받는다). 여기서는 누구와 겨룰 수 있는지와 얻는 것만 정한다.
 */
import type { GameData } from '../data';
import type { RingMaster } from '../data/schema';
import type { RejectReason } from './events';
import type { GameState } from './state';
import { canSpendHours } from './time';

export interface RingState {
  /** 겨룬 횟수. 판의 씨앗이 된다 */
  bouts: number;
  /** 하고 있는 상대와 데리고 나온 셋. 하다 나가도 같은 판을 처음부터 다시 한다 */
  at: { who: string; team: number[] } | null;
  /** 지난번에 데리고 나온 셋. 다음에도 먼저 골라 둔다 */
  team: number[];
  wins: Record<string, number>;
  losses: Record<string, number>;
}
export const NEW_RING: RingState = { bouts: 0, at: null, team: [], wins: {}, losses: {} };

export const ringMaster = (data: GameData, id: string): RingMaster | undefined =>
  data.ring.masters.find((m) => m.id === id);

export const nextMaster = (state: GameState, data: GameData): RingMaster | null =>
  data.ring.masters.find((m) => !state.ring.wins[m.id]) ?? null;

/** 고수에게 배우는 재주인데 아직 그 고수를 못 이겼는지 */
export const isSecretArt = (state: GameState, data: GameData, skill: string): boolean =>
  data.ring.masters.some((m) => m.skill === skill && !state.ring.wins[m.id]);

/** 진 만큼 들은 버릇. 이긴 고수의 버릇은 다 안다 */
export function ringTips(state: GameState, data: GameData, master: RingMaster): string[] {
  const { wins, losses } = state.ring;
  if (wins[master.id]) return [...master.tips];
  return master.tips.filter((_, i) => (losses[master.id] ?? 0) >= data.ring.tipAfter[i]!);
}

export function ringBlock(
  state: GameState,
  data: GameData,
  who: string,
  team: readonly number[],
): RejectReason | null {
  const master = ringMaster(data, who);
  if (!master) return 'unknown-item';
  if (!state.ring.wins[who] && nextMaster(state, data) !== master) return 'locked';
  if (state.jobs.active) return 'job-in-progress';
  if (state.ring.at) return 'already-done';
  if (
    team.length !== data.ring.team ||
    new Set(team).size !== team.length ||
    team.some((no) => !state.pets.owned.some((p) => p.no === no))
  )
    return 'unknown-pet';
  if (state.pets.owned.some((p) => p.hp <= 0 && team.includes(p.no))) return 'pet-down';
  return canSpendHours(state, data, data.ring.hours) ? null : 'not-enough-time';
}
