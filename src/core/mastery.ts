/**
 * 숙련도와 빠른 작업 (PLAN §4.3 숙련도, M2-09).
 *   경험치: 직접 끝낸 판 하나에 1(빠른 작업은 0). jobs.mastery[노가다 ID].
 *   단계: mastery.json의 xp를 넘을 때마다 한 단계, 단계 효과는 쌓여서 능력치에 더한다(activeEffects).
 *   빠른 작업: quick 단계부터. 그 자리에서 소모품 없이 직접 한 최근 판(jobs.recent, 자리마다
 *     recentRounds개)의 평균 × ratio를 미니게임 없이 바로 받는다. 희귀품(excludeTags)은 빼고,
 *     소수점은 시드 난수로 올림/내림. 같은 게임 시간이 든다.
 */
import type { Effect, GameData, MasteryLevel } from '../data';
import { deriveRng } from './rng';
import type { GameState, RecentRound } from './state';

export function masteryXp(state: GameState, jobId: string): number {
  return state.jobs.mastery[jobId] ?? 0;
}

/** 오른 단계 수(0 = 아직 없음) */
export function masteryLevel(state: GameState, data: GameData, jobId: string): number {
  const xp = masteryXp(state, jobId);
  return (data.masteryLevelsByJob[jobId] ?? []).filter((l) => xp >= l.xp).length;
}

/** 다음 단계(없으면 null) */
export function nextMasteryLevel(
  state: GameState,
  data: GameData,
  jobId: string,
): MasteryLevel | null {
  return (data.masteryLevelsByJob[jobId] ?? [])[masteryLevel(state, data, jobId)] ?? null;
}

/** 모든 노가다의 오른 숙련 단계 효과 */
export function masteryEffects(state: GameState, data: GameData): Effect[] {
  const out: Effect[] = [];
  for (const [jobId, levels] of Object.entries(data.masteryLevelsByJob)) {
    const xp = masteryXp(state, jobId);
    for (const level of levels) if (xp >= level.xp) out.push(...level.effects);
  }
  return out;
}

export function isQuickUnlocked(state: GameState, data: GameData, jobId: string): boolean {
  const xp = masteryXp(state, jobId);
  return (data.masteryLevelsByJob[jobId] ?? []).some((l) => l.quick && xp >= l.xp);
}

/** 빠른 작업을 여는 단계(없으면 null) */
export function quickLevel(data: GameData, jobId: string): MasteryLevel | null {
  return (data.masteryLevelsByJob[jobId] ?? []).find((l) => l.quick) ?? null;
}

export const recentKey = (jobId: string, zoneId: string) => `${jobId}/${zoneId}`;

export function recentRounds(state: GameState, jobId: string, zoneId: string): RecentRound[] {
  return state.jobs.recent[recentKey(jobId, zoneId)] ?? [];
}

/** 직접 한 판을 최근 기록에 넣는다(오래된 것부터 버림) */
export function recordRecent(
  draft: GameState,
  data: GameData,
  jobId: string,
  zoneId: string,
  round: RecentRound,
): void {
  const key = recentKey(jobId, zoneId);
  const list = [...(draft.jobs.recent[key] ?? []), round];
  draft.jobs.recent[key] = list.slice(-data.mastery.quick.recentRounds);
}

/** 빠른 작업으로 받을 물건의 기대 수량(실수)과 품삯 — 화면 미리 보기용 */
export function quickExpectation(
  state: GameState,
  data: GameData,
  jobId: string,
  zoneId: string,
): { items: Map<string, number>; money: number } | null {
  const rounds = recentRounds(state, jobId, zoneId);
  const { ratio, minRecent, excludeTags } = data.mastery.quick;
  if (rounds.length < minRecent) return null;
  const items = new Map<string, number>();
  for (const round of rounds) {
    for (const [itemId, qty] of Object.entries(round.items)) {
      const item = data.itemById[itemId];
      if (!item || item.deprecated || item.tags.some((t) => excludeTags.includes(t))) continue;
      items.set(itemId, (items.get(itemId) ?? 0) + qty);
    }
  }
  for (const [itemId, total] of items) items.set(itemId, (total / rounds.length) * ratio);
  const money = (rounds.reduce((n, r) => n + r.money, 0) / rounds.length) * ratio;
  return { items, money };
}

/** 빠른 작업 한 판의 보상(정수). 소수점은 (시드·날짜·시각·자리) 난수로 올림 여부를 정한다 */
export function quickReward(
  state: GameState,
  data: GameData,
  jobId: string,
  zoneId: string,
): { items: Map<string, number>; money: number } | null {
  const expected = quickExpectation(state, data, jobId, zoneId);
  if (!expected) return null;
  const rng = deriveRng(
    state.meta.seed,
    'quick',
    state.clock.day,
    state.clock.hour,
    recentKey(jobId, zoneId),
  );
  const items = new Map<string, number>();
  for (const [itemId, avg] of [...expected.items].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const whole = Math.floor(avg);
    const qty = whole + (rng.next() < avg - whole ? 1 : 0);
    if (qty > 0) items.set(itemId, qty);
  }
  return { items, money: Math.floor(expected.money) };
}
