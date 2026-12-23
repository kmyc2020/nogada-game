/**
 * 봇의 투자 판단용 추정: 지금 상태(도구·등급·숙련)로 노가다 한 판이 내는 기준가 가치.
 * 시드를 바꿔 가며 몇 판을 성과 모델로 굴려 평균한다(낚시는 기대값 공식). 결과는 결정적이다.
 */
import type { GameData } from '../src/data';
import { NO_HAPPENING } from '../src/core/happenings';
import { jobRules } from '../src/core/jobs';
import { carryPay, makeCarryPlan } from '../src/core/jobs/carry';
import { makeFishingPlan } from '../src/core/jobs/fishing';
import { makeMiningPlan, miningRewards } from '../src/core/jobs/mining';
import { masteryLevel } from '../src/core/mastery';
import { isUnlocked } from '../src/core/progression';
import { createRng } from '../src/core/rng';
import type { GameState } from '../src/core/state';
import { diveHaul, makeDivePlan, replayDive } from '../src/core/jobs/dive';
import { playCarry } from './carryBot';
import { playDive } from './diveBot';
import { expectedFishingValue, miningResultFor } from './model';
import type { Profile } from './schema';

const HOUR = 8;

/** 한 판의 평균 기준가 가치(냥). bait는 낚시 미끼(없으면 null) */
export function roundValue(
  data: GameData,
  state: GameState,
  profile: Profile,
  jobId: string,
  siteId: string,
  samples: number,
  bait: string | null = null,
): number {
  let sum = 0;
  for (let k = 0; k < samples; k++) {
    // 1일차(조용한 날: 맑음·사건 없음)로 두어 날씨가 추정을 흔들지 않게 한다
    // 얼려 두면 능력치를 한 번만 셈한다(progression.computeStats)
    const s = Object.freeze({
      ...state,
      meta: { ...state.meta, seed: `sim.est.${k}` },
      clock: { ...state.clock, day: 1 },
      // 오늘의 일은 하루뿐이라 오래 쓸 도구의 값을 재는 데 넣지 않는다
      happening: NO_HAPPENING,
    });
    const rng = createRng('sim.est', k, siteId, profile.id);
    if (jobId === data.jobs.fishing.id) {
      sum += expectedFishingValue(data, makeFishingPlan(s, data, siteId, 1, HOUR, bait), profile);
    } else if (jobId === data.jobs.mining.id) {
      const plan = makeMiningPlan(s, data, siteId, 1, HOUR);
      for (const [itemId, qty] of miningRewards(plan, miningResultFor(plan, profile, rng)))
        sum += qty * (data.itemById[itemId]?.basePrice ?? 0);
    } else if (jobId === data.jobs.dive.id) {
      const plan = makeDivePlan(s, data, siteId, 1, HOUR);
      const end = replayDive(plan, playDive(plan, data, profile.dive, rng))!;
      for (const [itemId, qty] of diveHaul(end)) sum += qty * data.itemById[itemId]!.basePrice;
    } else if (jobId === data.jobs.carry.id) {
      const plan = makeCarryPlan(s, data, siteId, 1, HOUR);
      sum += carryPay(plan, playCarry(plan, profile.carry, rng));
    }
  }
  return sum / samples;
}

/** 이 노가다에서 지금 열린 자리 중 시간당 가치가 가장 큰 자리 */
export function bestSite(
  data: GameData,
  state: GameState,
  profile: Profile,
  jobId: string,
  samples: number,
): { siteId: string; perHour: number } | null {
  const job = data.jobById[jobId];
  if (!job || !isUnlocked(state, data, job.unlock)) return null;
  let best: { siteId: string; perHour: number } | null = null;
  for (const site of jobRules(data, jobId)?.sites(data) ?? []) {
    if (site.region !== state.player.regionId || !isUnlocked(state, data, site.unlock)) continue;
    const perHour = roundValue(data, state, profile, jobId, site.id, samples) / job.hours;
    if (!best || perHour > best.perHour) best = { siteId: site.id, perHour };
  }
  return best;
}

/** 상태에서 도구를 사서 장착한 모습(시험용 사본) */
export function withTool(state: GameState, slotId: string, toolId: string): GameState {
  const trial = structuredClone(state);
  trial.tools.owned.push(toolId);
  trial.tools.equipped[slotId] = toolId;
  return trial;
}

/** 상태에 물건을 더한 모습(화약 시험용 사본) */
export function withItem(state: GameState, itemId: string, qty: number): GameState {
  const trial = structuredClone(state);
  trial.inventory = trial.inventory.filter((l) => l.itemId !== itemId);
  trial.inventory.push({ itemId, qty, age: 0, quality: 0 });
  return trial;
}

/** 추정 결과를 (등급·장착 도구·숙련 단계·열쇠) 기준으로 기억한다(숙련 경험치는 판마다 바뀌므로 단계만) */
// 추정은 실행 시드와 무관하므로(시드 'sim.est.k'로 굴림) 같은 데이터·숙련 프로필이면 실행 사이에 나눠 쓴다
const shared = new WeakMap<GameData, Map<string, unknown>>();

export function estimateCache(data: GameData, profile: Profile) {
  let cache = shared.get(data);
  if (!cache) shared.set(data, (cache = new Map()));
  const store = cache;
  return <T>(state: GameState, key: string, compute: () => T): T => {
    const sig = [
      profile.id,
      state.player.regionId,
      state.player.gradeId,
      Object.entries(state.tools.equipped)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([slot, tool]) => `${slot}=${tool}`)
        .join(','),
      Object.keys(data.masteryLevelsByJob)
        .map((jobId) => masteryLevel(state, data, jobId))
        .join(','),
      key,
    ].join('|');
    if (!store.has(sig)) store.set(sig, compute());
    return store.get(sig) as T;
  };
}
