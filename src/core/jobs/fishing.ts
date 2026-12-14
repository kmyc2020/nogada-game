/**
 * 나루 낚시: 판 계획(시드로 미리 정함) · 어종 결정 · 성과 검증 · 보상 (PLAN §4.3 ①)
 *
 * 판 계획은 (시드, 날짜, 시각, 구역)으로 정해지므로 판을 다시 시작해도 같다(리롤 불가).
 * 미니게임은 계획을 플레이해 성과만 돌려주고, 코어는 성과를 계획과 대조해 불가능한 결과를 거부한다.
 * 이 파일은 미니게임과 시뮬레이터도 쓰는 순수 함수만 담는다.
 */
import type { FishingConfig, GameData } from '../../data';
import { computeStats } from '../progression';
import { deriveRng } from '../rng';
import type { GameState } from '../state';
import { STAT } from '../statIds';

export interface FishingCatchOption {
  itemId: string;
  name: string;
  emoji: string;
  power: number;
  weightNear: number;
  weightFar: number;
}

/** 한 번 던질 때의 미리 정한 값 */
export interface FishingCast {
  /** 어종 고르기 [0, 1) */
  catchRoll: number;
  /** 입질 대기 시간 위치 [0, 1) */
  waitRoll: number;
  /** 건드림 시각(입질 대기 시간에 대한 비율, 오름차순) */
  nibbles: number[];
  /** 릴 감기 중 고기가 당기는 무늬용 시드 */
  pullSeed: number;
}

export interface FishingPlan {
  jobId: string;
  zoneId: string;
  /** 한 판의 실제 시간(ms) */
  roundMs: number;
  params: FishingConfig['params'];
  /** 장착한 낚싯대가 반영된 능력치 */
  rod: { tensionMax: number; reelSpeed: number; maxPower: number; hookWindowMs: number };
  /** 안전 장력 구간(절대값). 장력이 rod.tensionMax 이상이면 줄이 끊어진다 */
  safeLow: number;
  safeHigh: number;
  catches: FishingCatchOption[];
  casts: FishingCast[];
}

export interface FishingCatch {
  /** 몇 번째로 던진 것인지(0부터) */
  castIndex: number;
  /** 던진 거리 0(가까이) ~ 1(멀리) */
  distance: number;
  itemId: string;
}

/** 미니게임 성과 */
export interface FishingResult {
  /** 던진 횟수 */
  casts: number;
  catches: FishingCatch[];
  /** 건드림·기다림 중에 너무 일찍 챔질함 */
  spooked: number;
  /** 진짜 입질에 늦음 */
  missed: number;
  /** 줄이 끊어짐 */
  broke: number;
  /** 느슨해서 놓침 */
  escaped: number;
}

export const EMPTY_FISHING_RESULT: FishingResult = {
  casts: 0,
  catches: [],
  spooked: 0,
  missed: 0,
  broke: 0,
  escaped: 0,
};

/** 계획에 넣을 최대 던지기 횟수: 가장 짧은 입질 대기로 판 내내 던져도 모자라지 않게 */
export function maxCastsFor(config: FishingConfig): number {
  const minWait = Math.max(0.5, config.params.biteWaitSec[0]);
  return Math.ceil(config.round.seconds / minWait) + 1;
}

/** 진행 중인 판(state.jobs.active)의 계획. 진행 중인 낚시 판이 없으면 null */
export function fishingPlanFor(state: GameState, data: GameData): FishingPlan | null {
  const active = state.jobs.active;
  const config = data.jobs.fishing;
  if (!active || active.jobId !== config.id) return null;
  return makeFishingPlan(state, data, active.zoneId, active.day, active.hour);
}

export function makeFishingPlan(
  state: GameState,
  data: GameData,
  zoneId: string,
  day: number,
  hour: number,
): FishingPlan {
  const config = data.jobs.fishing;
  const zone = data.zoneById[zoneId];
  if (!zone) throw new Error(`알 수 없는 낚시 구역: ${zoneId}`);
  const stats = computeStats(state, data);
  const stat = (id: string) => stats[id] ?? data.statById[id]?.default ?? 0;
  const rod = {
    tensionMax: stat(STAT.fishingTensionMax),
    reelSpeed: stat(STAT.fishingReelSpeed),
    maxPower: stat(STAT.fishingMaxPower),
    hookWindowMs: stat(STAT.fishingHookWindowMs),
  };
  const rng = deriveRng(state.meta.seed, config.id, day, hour, zoneId);
  const [nibbleMin, nibbleMax] = config.params.nibbleCount;
  const casts: FishingCast[] = [];
  for (let i = 0; i < maxCastsFor(config); i++) {
    const catchRoll = rng.next();
    const waitRoll = rng.next();
    const count = rng.int(nibbleMin, nibbleMax);
    // 건드림은 대기 시간의 15~85% 사이, 서로 겹치지 않게 칸을 나눠 하나씩
    const nibbles: number[] = [];
    for (let k = 0; k < count; k++) {
      const slot = 0.7 / count;
      nibbles.push(0.15 + slot * k + slot * (0.2 + 0.6 * rng.next()));
    }
    casts.push({ catchRoll, waitRoll, nibbles, pullSeed: rng.int(0, 2 ** 31 - 1) });
  }
  return {
    jobId: config.id,
    zoneId,
    roundMs: config.round.seconds * 1000,
    params: config.params,
    rod,
    safeLow: rod.tensionMax * config.params.safeTensionRatio[0],
    safeHigh: rod.tensionMax * config.params.safeTensionRatio[1],
    catches: zone.catches.map((c) => {
      const item = data.itemById[c.item];
      return {
        itemId: c.item,
        name: item?.name ?? c.item,
        emoji: item?.emoji ?? '',
        power: c.power,
        weightNear: c.weightNear,
        weightFar: c.weightFar,
      };
    }),
    casts,
  };
}

/** 던진 거리(0~1)와 미리 정한 값으로 무엇이 무는지 정한다 */
export function catchFor(
  options: readonly FishingCatchOption[],
  distance: number,
  roll: number,
): FishingCatchOption {
  const d = clamp01(distance);
  const weights = options.map((o) => Math.max(0, o.weightNear + (o.weightFar - o.weightNear) * d));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = roll * total;
  for (let i = 0; i < options.length; i++) {
    r -= weights[i]!;
    if (r < 0) return options[i]!;
  }
  // 부동소수점 오차: 마지막 양수 가중치
  for (let i = options.length - 1; i >= 0; i--) if (weights[i]! > 0) return options[i]!;
  return options[0]!;
}

/** 던진 뒤 진짜 입질까지 걸리는 시간(초) */
export function biteWaitSec(plan: FishingPlan, cast: FishingCast, distance: number): number {
  const [min, max] = plan.params.biteWaitSec;
  return min + (max - min) * cast.waitRoll + plan.params.farWaitBonusSec * clamp01(distance);
}

export type FishingResultCheck = { ok: true } | { ok: false; problem: string };

/** 성과가 계획으로 가능한지 확인한다 */
export function checkFishingResult(plan: FishingPlan, result: unknown): FishingResultCheck {
  const bad = (problem: string): FishingResultCheck => ({ ok: false, problem });
  if (typeof result !== 'object' || result === null) return bad('성과가 객체가 아님');
  const r = result as Partial<Record<keyof FishingResult, unknown>>;
  const counts = ['casts', 'spooked', 'missed', 'broke', 'escaped'] as const;
  for (const key of counts) {
    const v = r[key];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0)
      return bad(`${key}가 올바르지 않음`);
  }
  const casts = r.casts as number;
  if (casts > plan.casts.length) return bad('던진 횟수가 계획보다 많음');
  if (!Array.isArray(r.catches)) return bad('catches가 배열이 아님');
  const catches = r.catches as unknown[];
  const failed = (r.spooked as number) + (r.missed as number) + (r.broke as number);
  if (catches.length + failed + (r.escaped as number) > casts)
    return bad('결과 수가 던진 횟수보다 많음');

  let last = -1;
  let minSeconds = 0;
  for (const raw of catches) {
    if (typeof raw !== 'object' || raw === null) return bad('잡은 것이 객체가 아님');
    const c = raw as Partial<Record<keyof FishingCatch, unknown>>;
    const index = c.castIndex;
    const distance = c.distance;
    if (typeof index !== 'number' || !Number.isInteger(index) || index <= last || index >= casts)
      return bad('castIndex가 올바르지 않음');
    if (typeof distance !== 'number' || !(distance >= 0 && distance <= 1))
      return bad('distance가 0~1이 아님');
    const cast = plan.casts[index]!;
    const expected = catchFor(plan.catches, distance, cast.catchRoll);
    if (c.itemId !== expected.itemId) return bad('계획과 다른 어종');
    if (expected.power > plan.rod.maxPower) return bad('낚싯대가 감당할 수 없는 고기');
    minSeconds += biteWaitSec(plan, cast, distance);
    last = index;
  }
  if (minSeconds > plan.roundMs / 1000 + 1e-9) return bad('판 시간 안에 불가능한 수');
  return { ok: true };
}

/** 성과 → 얻는 물건(물건 ID → 개수, 계획의 어종 순서) */
export function fishingRewards(plan: FishingPlan, result: FishingResult): Map<string, number> {
  const out = new Map<string, number>();
  for (const option of plan.catches) {
    const qty = result.catches.filter((c) => c.itemId === option.itemId).length;
    if (qty > 0) out.set(option.itemId, (out.get(option.itemId) ?? 0) + qty);
  }
  return out;
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
}
