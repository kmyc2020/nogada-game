/**
 * 시간 구조 (PLAN §4.2): 행동 기반 하루, 일일 정산, 계절·장날 달력.
 * 게임 시간은 플레이 행동으로만 흐른다(실시간·오프라인 진행 없음).
 */
import type { GameData } from '../data';
import type { GameEvent } from './events';
import { freshnessMultiplier } from './market';
import { deriveRng, type Rng } from './rng';
import type { DayReport, GameState } from './state';

// ── 달력 ───────────────────────────────────────────────────

/** 0부터 시작하는 계절 순번(해가 바뀌면 다시 0) */
export function seasonIndex(data: GameData, day: number): number {
  const { seasonLength, seasons } = data.game.calendar;
  return Math.floor((day - 1) / seasonLength) % seasons.length;
}

export function seasonOf(data: GameData, day: number) {
  const season = data.game.calendar.seasons[seasonIndex(data, day)];
  if (!season) throw new Error('계절 데이터가 없습니다');
  return season;
}

/** 계절 안에서 몇째 날인지(1부터) */
export function dayInSeason(data: GameData, day: number): number {
  return ((day - 1) % data.game.calendar.seasonLength) + 1;
}

/** 몇 번째 해인지(1부터) */
export function yearOf(data: GameData, day: number): number {
  const { seasonLength, seasons } = data.game.calendar;
  return Math.floor((day - 1) / (seasonLength * seasons.length)) + 1;
}

export function isMarketDay(data: GameData, day: number): boolean {
  const { interval, firstDay } = data.market.marketDay;
  return day >= firstDay && (day - firstDay) % interval === 0;
}

/** 다음 장날까지 남은 일수(오늘이 장날이면 0) */
export function daysUntilMarketDay(data: GameData, day: number): number {
  const { interval, firstDay } = data.market.marketDay;
  if (day <= firstDay) return firstDay - day;
  return (interval - ((day - firstDay) % interval)) % interval;
}

// ── 활동 시간 ──────────────────────────────────────────────

export function hoursLeftOf(state: GameState, data: GameData): number {
  return Math.max(0, data.game.calendar.dayEndHour - state.clock.hour);
}

/** 활동 시간을 쓸 수 있는지. 모자란 행동은 시작할 수 없다 */
export function canSpendHours(state: GameState, data: GameData, hours: number): boolean {
  return hours >= 0 && hours <= hoursLeftOf(state, data);
}

/** draft의 시각을 앞으로 돌린다. 호출 전에 canSpendHours로 확인한다 */
export function spendHours(draft: GameState, data: GameData, hours: number): void {
  if (!canSpendHours(draft, data, hours)) throw new Error('활동 시간이 모자랍니다');
  draft.clock.hour += hours;
}

// ── 돈 흐름 기록 ───────────────────────────────────────────

export function earn(draft: GameState, amount: number): void {
  const n = Math.floor(amount);
  if (n <= 0) return;
  draft.player.money += n;
  draft.today.earned += n;
}

export function spend(draft: GameState, amount: number): void {
  const n = Math.floor(amount);
  if (n <= 0) return;
  draft.player.money -= n;
  draft.today.spent += n;
}

// ── 일일 정산 ──────────────────────────────────────────────

export interface SettleContext {
  data: GameData;
  /** 정산하는 날(끝나는 날) */
  day: number;
  report: DayReport;
  /** 정산 단계별 독립 난수열 */
  rng(purpose: string, key?: string | number): Rng;
}

export interface SettleStep {
  /** PLAN §4.2의 정산 순서 번호 */
  order: number;
  name: string;
  run(draft: GameState, ctx: SettleContext): void;
}

/** 4. 신선도 감소·부패: 경과 일수를 하루 늘리고, 상한 물건은 버린다 */
const ageInventory: SettleStep = {
  order: 4,
  name: '신선도',
  run(draft, { data, report }) {
    const spoiled = new Map<string, number>();
    for (const lot of draft.inventory) {
      const item = data.itemById[lot.itemId];
      if (!item || item.perish === undefined) continue;
      lot.age += 1;
      if (freshnessMultiplier(data, lot.itemId, lot.age) === 0) {
        spoiled.set(lot.itemId, (spoiled.get(lot.itemId) ?? 0) + lot.qty);
        lot.qty = 0;
      }
    }
    draft.inventory = draft.inventory.filter((lot) => lot.qty > 0);
    // 같은 물건·경과 일수·품질 묶음이 생기면 합친다
    const merged: typeof draft.inventory = [];
    for (const lot of draft.inventory) {
      const same = merged.find(
        (m) => m.itemId === lot.itemId && m.age === lot.age && m.quality === lot.quality,
      );
      if (same) same.qty += lot.qty;
      else merged.push(lot);
    }
    draft.inventory = merged;
    report.spoiled = [...spoiled].map(([itemId, qty]) => ({ itemId, qty }));
  },
};

/**
 * 정산 순서 (PLAN §4.2). 번호 순서대로 실행한다.
 * 1 가게 자동 판매(M3) · 2 일꾼 생산(M4) · 3 작물 성장(M3) · 4 신선도 · 5 이자(M1-08)
 * 6 임대료·임금(M3~) · 7 시세 갱신(M1-07) · 8 날씨·소문(M2) · 9 의뢰(M2) · 10 리포트
 */
export const SETTLE_STEPS: readonly SettleStep[] = [ageInventory];

export function settleDay(
  draft: GameState,
  data: GameData,
  steps: readonly SettleStep[] = SETTLE_STEPS,
): GameEvent[] {
  const day = draft.clock.day;
  const report: DayReport = {
    day,
    earned: 0,
    spent: 0,
    spoiled: [],
    interest: 0,
    money: 0,
    deposit: 0,
    next: { day: day + 1, seasonId: '', isMarketDay: false },
  };
  const ctx: SettleContext = {
    data,
    day,
    report,
    rng: (purpose, key = '') => deriveRng(draft.meta.seed, `settle.${purpose}`, day, 0, key),
  };
  const ordered = [...steps].sort((a, b) => a.order - b.order);
  for (const step of ordered) step.run(draft, ctx);

  // 10. 리포트: 하루 누계를 옮기고 다음 날로 넘어간다
  report.earned = draft.today.earned + report.interest;
  report.spent = draft.today.spent;
  draft.today = { earned: 0, spent: 0 };
  draft.clock = { day: day + 1, hour: data.game.calendar.dayStartHour };
  report.money = draft.player.money;
  report.deposit = draft.bank.deposit;
  report.next = {
    day: day + 1,
    seasonId: seasonOf(data, day + 1).id,
    isMarketDay: isMarketDay(data, day + 1),
  };
  draft.lastReport = report;
  return [{ type: 'day/settled', report }];
}
