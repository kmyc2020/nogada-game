/**
 * 치트(M9-32, 사용자 요청): 바쁠 때 빨리 밀어 보는 스위치.
 *   켜고 끄는 것은 저장의 flags에 남는다. 언제든 끌 수 있고, 끄면 규칙이 그대로 돌아온다.
 *   배율은 game.json `cheats`. 쓰면 meta.debugUsed가 켜져 플레이 기록에서 가려낸다.
 */
import type { Effect, GameData } from '../data';
import type { GameState } from './state';
import { RECORD, STAT } from './statIds';

export const CHEATS = ['earn', 'learn', 'strong', 'open', 'time', 'walk'] as const;
export type Cheat = (typeof CHEATS)[number];

export const cheatFlag = (id: Cheat): string => `cheat.${id}`;
export const cheatOn = (state: GameState, id: Cheat): boolean => !!state.flags[cheatFlag(id)];

export function cheatEffects(state: GameState, data: GameData): Effect[] {
  const { attackMul, hpMul, walkMul } = data.game.cheats;
  const out: Effect[] = [];
  if (cheatOn(state, 'strong'))
    out.push({ stat: STAT.combatAttack, mul: attackMul }, { stat: STAT.combatHp, mul: hpMul });
  if (cheatOn(state, 'walk')) out.push({ stat: STAT.walkSpeed, mul: walkMul });
  return out;
}

/** 이번 행동으로 번 돈을 불린다. 돈 주기로 받은 것은 불리지 않는다 */
export function boostEarned(
  before: GameState,
  draft: GameState,
  data: GameData,
  action: string,
): void {
  if (!cheatOn(before, 'earn') || action.startsWith('debug/')) return;
  const got = (draft.stats[RECORD.earned] ?? 0) - (before.stats[RECORD.earned] ?? 0);
  if (got <= 0) return;
  const more = Math.floor(got * (data.game.cheats.earnMul - 1));
  draft.player.money += more;
  draft.stats[RECORD.earned] = (draft.stats[RECORD.earned] ?? 0) + more;
  // 자고 난 뒤의 '오늘'은 새날이라 밤사이 번 돈을 넣지 않는다
  if (draft.clock.day === before.clock.day) draft.today.earned += more;
}
