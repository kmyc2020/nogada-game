/**
 * 시간 구조 (PLAN §4.2): 행동 기반 하루, 일일 정산, 계절·장날 달력.
 * 게임 시간은 플레이 행동으로만 흐른다(실시간·오프라인 진행 없음).
 */
import type { GameData } from '../data';
import { cheatOn } from './cheats';
import { mealStat } from './cooking';
import type { GameEvent } from './events';
import { freshnessMultiplier } from './market';
import { isMarketDay, seasonOf } from './calendar';
import { deriveRng, type Rng } from './rng';
import { RECORD, STAT } from './statIds';
import { worksStat } from './works';
import { weatherOn } from './world';
import type { DayReport, GameState, Lot } from './state';

// ── 활동 시간 ──────────────────────────────────────────────

/** 오늘 일을 마치는 시각(음식으로 늦춰질 수 있다) */
export const dayEndOf = (state: GameState, data: GameData): number =>
  data.game.calendar.dayEndHour + mealStat(state, data, STAT.extraHours, 0);

/** 남은 활동 시간(분). 시간을 멈추는 치트를 켜면 언제나 하루가 통째로 남는다 */
export const minutesLeftOf = (state: GameState, data: GameData): number =>
  cheatOn(state, 'time')
    ? (dayEndOf(state, data) - data.game.calendar.dayStartHour) * 60
    : Math.max(0, (dayEndOf(state, data) - state.clock.hour) * 60 - state.clock.minute);

/** 남은 활동 시간(한 시간이 안 되는 끝은 뺀다) */
export const hoursLeftOf = (state: GameState, data: GameData): number =>
  Math.floor(minutesLeftOf(state, data) / 60);

/** 활동 시간을 쓸 수 있는지. 모자란 행동은 시작할 수 없다 */
export function canSpendHours(state: GameState, data: GameData, hours: number): boolean {
  return hours >= 0 && hours <= hoursLeftOf(state, data);
}

/** draft의 시각을 앞으로 돌린다. 호출 전에 canSpendHours로 확인한다 */
export function spendHours(draft: GameState, data: GameData, hours: number): void {
  if (!canSpendHours(draft, data, hours)) throw new Error('활동 시간이 모자랍니다');
  if (!cheatOn(draft, 'time')) draft.clock.hour += hours;
}

/** 필드에서 흐르는 시간(분). 하루가 끝나는 때를 넘지 않는다. 실제로 흐른 분을 돌려준다 */
export function spendMinutes(draft: GameState, data: GameData, minutes: number): number {
  if (cheatOn(draft, 'time')) return 0;
  const spent = Math.min(minutes, minutesLeftOf(draft, data));
  const total = draft.clock.hour * 60 + draft.clock.minute + spent;
  draft.clock.hour = Math.floor(total / 60);
  draft.clock.minute = total % 60;
  return spent;
}

// ── 돈 흐름 기록 ───────────────────────────────────────────

export function earn(draft: GameState, amount: number): void {
  const n = Math.floor(amount);
  if (n <= 0) return;
  draft.player.money += n;
  draft.today.earned += n;
  draft.stats[RECORD.earned] = (draft.stats[RECORD.earned] ?? 0) + n;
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

function addLot(lots: Lot[], lot: Lot): void {
  const same = lots.find(
    (m) => m.itemId === lot.itemId && m.age === lot.age && m.quality === lot.quality,
  );
  if (same) same.qty += lot.qty;
  else lots.push(lot);
}

/** 4. 신선도 감소·부패(모든 지역 창고): 경과 일수를 하루 늘리고, 상한 물건은 버린다 */
export const freshnessStep: SettleStep = {
  order: 4,
  name: '신선도',
  run(draft, { data, day, report }) {
    const pace = Math.max(1, Math.floor(worksStat(draft, data, STAT.storageAgePace)));
    const spoiled = new Map<string, number>();
    const { ages = [] } = weatherOn(data, draft.meta, day);
    const heat = new Map(ages.map((a) => [a.category, a.add]));
    const ageAll = (lots: Lot[]): Lot[] => {
      for (const lot of lots) {
        const item = data.itemById[lot.itemId];
        if (!item || item.perish === undefined) continue;
        // 얼음 창고가 있으면 며칠에 한 번만 나이를 먹는다
        if (day % pace !== 0) continue;
        lot.age += 1 + (heat.get(item.category) ?? 0);
        if (freshnessMultiplier(data, lot.itemId, lot.age) === 0) {
          spoiled.set(lot.itemId, (spoiled.get(lot.itemId) ?? 0) + lot.qty);
          lot.qty = 0;
        }
      }
      // 같은 물건·경과 일수·품질 묶음이 생기면 합친다
      const merged: Lot[] = [];
      for (const lot of lots) {
        if (lot.qty > 0) addLot(merged, lot);
      }
      return merged;
    };
    draft.inventory = ageAll(draft.inventory);
    for (const [regionId, lots] of Object.entries(draft.depots)) {
      const left = ageAll(lots);
      if (left.length > 0) draft.depots[regionId] = left;
      else delete draft.depots[regionId];
    }
    const { out } = draft.fields;
    if (out) {
      out.load = ageAll(out.load);
      out.haul = ageAll(out.haul);
    }
    report.spoiled = [...spoiled].map(([itemId, qty]) => ({ itemId, qty }));
  },
};

/** 정산 단계를 번호 순으로 실행하고 다음 날로 넘어간다. 기본 단계 목록은 settlement.ts */
export function settleDay(
  draft: GameState,
  data: GameData,
  steps: readonly SettleStep[],
): GameEvent[] {
  const day = draft.clock.day;
  const report: DayReport = {
    day,
    earned: 0,
    spent: 0,
    spoiled: [],
    interest: 0,
    termsMatured: [],
    questsFailed: [],
    cropsWithered: [],
    loanInterest: 0,
    loanOverdue: false,
    shop: null,
    workers: null,
    pets: null,
    works: null,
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
  draft.today = {
    earned: 0,
    spent: 0,
    jobs: {},
    fame: {},
    nightBoat: false,
    graft: false,
    named: false,
  };
  draft.clock = { day: day + 1, hour: data.game.calendar.dayStartHour, minute: 0 };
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
