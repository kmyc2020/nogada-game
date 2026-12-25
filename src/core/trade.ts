/**
 * 큰장사(M9-30f, IDEAS 15): 큰장 자리 짜기, 이웃 가게에 밑천 대기, 세 고장의 내 상단.
 *
 * 큰장은 장사꾼을 자리에 앉히면 손님 수만큼 밤마다 자릿세가 들어온다. 어울리는 짝은 맞대 봐야 안다.
 * 상단의 짐은 하룻밤에 닿아 맡은 이가 판다. 길에서 도적에게 붙들리면 구하러 갈 때까지 그대로 기다린다(잃지 않는다).
 */
import type { GameData } from '../data';
import type { TradeConfig } from '../data/schema';
import type { RejectReason } from './events';
import { gatesOf, roadOf } from './field';
import { addToInventory } from './inventory';
import { addSalePressure, quoteSale } from './market';
import { heartsOf } from './neighbors';
import { isUnlocked } from './progression';
import { cargoVolume, type CargoLot } from './region';
import { deriveRng } from './rng';
import { banditsOut } from './road';
import type { GameState, Lot, Worker } from './state';
import { earn, type SettleStep } from './time';
import { isBonded, workerLevel } from './workers';
import { finaleDay } from './works';

/** 지점을 맡은 이: 일꾼(일터를 떠나 여기 앉는다)이거나 이웃 */
export type Head = { worker: Worker } | { neighbor: string };
export interface Branch {
  head: Head | null;
  /** 이 지점에서 판 돈 */
  sold: number;
}
export interface Run {
  from: string;
  load: Lot[];
  /** 붙들려 있는 필드 */
  held: string | null;
  /** 한 번 구해 준 짐은 다시 붙들리지 않는다 */
  saved: boolean;
}
export interface TradeState {
  /** 큰장 여덟 자리 */
  stalls: (string | null)[];
  /** 찾은 짝(`떡집+찻집` 꼴의 ID) */
  found: string[];
  /** 받은 별 */
  stars: number;
  /** 이웃 ID → 댄 밑천의 단계 */
  backed: Record<string, number>;
  branches: Record<string, Branch>;
  /** 가는 곳 → 짐 행렬. 한 지점에 한 번에 하나 */
  runs: Record<string, Run>;
}
export const STALLS = 8;
export const NEW_TRADE: TradeState = {
  stalls: Array.from({ length: STALLS }, () => null),
  found: [],
  stars: 0,
  backed: {},
  branches: {},
  runs: {},
};

export interface TradeDayReport {
  /** 큰장 자릿세 */
  rent: number;
  /** 이웃 가게에서 나눈 이익 */
  share: number;
  sold: { to: string; money: number; qty: number }[];
  held: { to: string; field: string }[];
}

// ── 큰장 자리 ──────────────────────────────────────────────

export type Merchant = TradeConfig['grand']['merchants'][number];
export const merchantOf = (data: GameData, id: string | null): Merchant | undefined =>
  data.trade.grand.merchants.find((m) => m.id === id);
export const isGrandOpen = (state: GameState, data: GameData): boolean => {
  const at = finaleDay(state, data);
  return at !== null && state.clock.day >= at;
};
export const pairId = (a: string, b: string): string => [a, b].sort().join('+');

/** 맞닿은 두 자리: 옆자리와 길 건너 마주 보는 자리 */
export function touching(cols: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < STALLS; i++) {
    if (i % cols < cols - 1) out.push([i, i + 1]);
    if (i + cols < STALLS) out.push([i, i + cols]);
  }
  return out;
}

export interface Touch {
  at: [number, number];
  id: string;
  good: boolean;
}
/** 지금 맞닿은 짝과 사이 나쁜 이웃 */
export function touches(data: GameData, stalls: readonly (string | null)[]): Touch[] {
  const { cols, pairs, clashes } = data.trade.grand;
  const has = (list: readonly (readonly string[])[], id: string) =>
    list.some((p) => pairId(p[0]!, p[1]!) === id);
  return touching(cols).flatMap((at): Touch[] => {
    const [a, b] = [stalls[at[0]], stalls[at[1]]];
    if (!a || !b) return [];
    const id = pairId(a, b);
    if (has(pairs, id)) return [{ at, id, good: true }];
    return has(clashes, id) ? [{ at, id, good: false }] : [];
  });
}

/** 하루 손님 수 */
export function guestsOf(data: GameData, stalls: readonly (string | null)[]): number {
  const { pair, clash } = data.trade.grand;
  const base = stalls.reduce((n, id) => n + (merchantOf(data, id)?.draw ?? 0), 0);
  return Math.max(
    0,
    touches(data, stalls).reduce((n, t) => n + (t.good ? pair : -clash), base),
  );
}
export const grandRent = (data: GameData, stalls: readonly (string | null)[]): number =>
  guestsOf(data, stalls) * data.trade.grand.rent;

/** 부를 수 있는 장사꾼: 별이 오르면 더 먼 데서도 온다 */
export const merchantsFor = (state: GameState, data: GameData): Merchant[] =>
  data.trade.grand.merchants.filter((m) => m.star <= state.trade.stars);

// ── 밑천 ───────────────────────────────────────────────────

export const backedStage = (state: GameState, id: string): number => state.trade.backed[id] ?? 0;
export const shopOf = (data: GameData, id: string) =>
  data.trade.backing.find((b) => b.neighbor === id);
export function backBlock(state: GameState, data: GameData, id: string): RejectReason | null {
  const next = data.trade.stages[backedStage(state, id)];
  if (!shopOf(data, id)) return 'unknown-item';
  if (!next) return 'already-done';
  if (heartsOf(state, data, id) < next.hearts) return 'locked';
  return state.player.money < next.money ? 'not-enough-money' : null;
}
/** 밤마다 나누는 이익 */
export const shareOf = (state: GameState, data: GameData): number =>
  Object.values(state.trade.backed).reduce((n, s) => n + (data.trade.stages[s - 1]?.share ?? 0), 0);

// ── 내 상단 ────────────────────────────────────────────────

export const isHouseOpen = (state: GameState, data: GameData): boolean =>
  isUnlocked(state, data, data.trade.house.unlock);

/** 맡은 이가 시세의 몇 배에 파는지 */
export function headPower(state: GameState, data: GameData, head: Head): number {
  const { crew, neighbor } = data.trade.house;
  if ('neighbor' in head)
    return neighbor.base + neighbor.heart * heartsOf(state, data, head.neighbor);
  const { worker } = head;
  const level = data.workers.levels.indexOf(workerLevel(data, worker));
  return crew.base + crew.level * level + (isBonded(data, worker) ? crew.bond : 0);
}

const isHead = (state: GameState, id: string): boolean =>
  Object.values(state.trade.branches).some(
    (b) => b.head && 'neighbor' in b.head && b.head.neighbor === id,
  );
/** 지점을 맡아 줄 이웃: 하트가 넉넉하고 아직 다른 지점을 맡지 않았다 */
export const headNeighbors = (state: GameState, data: GameData) =>
  data.neighbors.people.filter(
    (n) => heartsOf(state, data, n.id) >= data.trade.house.hearts && !isHead(state, n.id),
  );

/** 이미 상단에서 일하는 사람도 쉼터에 다시 찾아오지 않는다 */
export const headWorkers = (state: GameState): Worker[] =>
  Object.values(state.trade.branches).flatMap((b) =>
    b.head && 'worker' in b.head ? [b.head.worker] : [],
  );

/** 여기서 짐을 보낼 수 있는 지점 */
export const runTargets = (state: GameState, data: GameData): string[] =>
  (data.regionById[state.player.regionId]?.travel ?? [])
    .map((r) => r.to)
    .filter((to) => state.trade.branches[to]);

export function sendBlock(
  state: GameState,
  data: GameData,
  to: string,
  cargo: readonly CargoLot[],
): RejectReason | null {
  if (!runTargets(state, data).includes(to)) return 'nothing-here';
  if (!state.trade.branches[to]!.head) return 'no-clerk';
  if (state.trade.runs[to]) return 'already-done';
  if (cargo.length === 0 || cargo.some((c) => !Number.isInteger(c.qty) || c.qty <= 0))
    return 'invalid-amount';
  if (cargo.some((c) => !data.itemById[c.itemId] || data.itemById[c.itemId]!.keep))
    return 'unknown-item';
  return cargoVolume(data, cargo) > data.trade.house.volume ? 'cargo-limit' : null;
}

/** 도적이 나올 만한 길목: 두 마을 사이에서 플레이어가 갈 수 있는 숲 */
export function ambushSpots(state: GameState, data: GameData, from: string, to: string): string[] {
  for (const gate of gatesOf(data, from)) {
    const spots = roadOf(data, gate.id, from).filter((s) => !s.side);
    if (spots.at(-1)?.id !== to) continue;
    return spots
      .slice(1, -1)
      .map((s) => s.id)
      .filter((id) => {
        const f = data.fieldById[id];
        return f?.road && isUnlocked(state, data, f.unlock);
      });
  }
  return [];
}

/** 이 필드에 붙들려 있는 짐 행렬 */
export const heldAt = (state: GameState, field: string): { to: string; run: Run } | null => {
  for (const [to, run] of Object.entries(state.trade.runs))
    if (run.held === field) return { to, run };
  return null;
};
/** 도적이 부르는 몸값 */
export const ransomOf = (data: GameData, run: Run): number =>
  Math.max(
    100,
    Math.round(
      run.load.reduce((n, l) => n + data.itemById[l.itemId]!.basePrice * l.qty, 0) *
        data.trade.house.ransom,
    ),
  );

// ── 밤 정산 ────────────────────────────────────────────────

/** 6(임대료·임금)과 같은 때, 시세가 바뀌기 전에 판다 */
export const tradeStep: SettleStep = {
  order: 6,
  name: '큰장·밑천·상단',
  run(draft, ctx) {
    const { data, day } = ctx;
    const { trade } = draft;
    const rent = isGrandOpen(draft, data) ? grandRent(data, trade.stalls) : 0;
    const share = shareOf(draft, data);
    const report: TradeDayReport = { rent, share, sold: [], held: [] };
    if (rent + share > 0) {
      earn(draft, rent + share);
      draft.stats['income.dividend'] = (draft.stats['income.dividend'] ?? 0) + rent + share;
    }
    for (const [to, run] of Object.entries(trade.runs)) {
      if (run.held) continue;
      const rng = deriveRng(draft.meta.seed, 'trade.run', day, 0, to);
      const spots = ambushSpots(draft, data, run.from, to);
      if (!run.saved && banditsOut(draft, data) && rng.chance(data.trade.house.attack)) {
        const at = rng.pick(spots.filter((id) => !heldAt(draft, id)));
        if (at) {
          run.held = at;
          report.held.push({ to, field: at });
          continue;
        }
      }
      const branch = trade.branches[to]!;
      // 맡은 이가 자리를 비웠으면 짐은 지점 앞에서 하루 더 기다린다
      if (!branch.head) continue;
      const power = headPower(draft, data, branch.head) + (run.saved ? data.trade.house.thanks : 0);
      let money = 0;
      let qty = 0;
      for (const l of run.load) {
        money += Math.floor(
          quoteSale(draft, data, l.itemId, l.age, l.qty, to, l.quality).net * power,
        );
        addSalePressure(draft, data, to, l.itemId, l.qty);
        qty += l.qty;
      }
      earn(draft, money);
      draft.stats['income.market'] = (draft.stats['income.market'] ?? 0) + money;
      branch.sold += money;
      if ('worker' in branch.head) branch.head.worker.days += 1;
      report.sold.push({ to, money, qty });
      delete trade.runs[to];
    }
    if (rent + share > 0 || report.sold.length > 0 || report.held.length > 0)
      ctx.report.trade = report;
  },
};

/** 짐을 창고에서 빼 행렬에 싣는다(초안을 바꾼다) */
export function loadRun(draft: GameState, to: string, cargo: readonly CargoLot[]): void {
  const load: Lot[] = [];
  for (const c of cargo) addToInventory(load, c.itemId, c.qty, c.age, c.quality);
  draft.trade.runs[to] = { from: draft.player.regionId, load, held: null, saved: false };
}
