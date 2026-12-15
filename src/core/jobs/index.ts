/**
 * 노가다별 규칙을 한곳에서 고른다: 구역(낚시 자리·광맥 층), 판 성과 검증과 보상, 통계 이름.
 * reducer는 이 표만 보고 판을 시작·마감한다(노가다가 늘면 여기에 더한다).
 */
import type { Condition, GameData } from '../../data';
import type { GameState } from '../state';
import { checkFishingResult, fishingPlanFor, fishingRewards, type FishingResult } from './fishing';
import { checkMiningResult, miningPlanFor, miningRewards, type MiningResult } from './mining';

export type JobResult = FishingResult | MiningResult;

export interface JobSite {
  id: string;
  name: string;
  region: string;
  unlock: Condition;
}

export interface JobRules {
  /** 이 노가다를 할 수 있는 곳(낚시 자리·광맥 층) */
  sites(data: GameData): readonly JobSite[];
  /** 진행 중인 판의 성과 → 얻는 물건. 계획과 맞지 않는 성과면 null */
  rewards(state: GameState, data: GameData, result: unknown): Map<string, number> | null;
  /** 얻은 물건 통계 접두어(예: caught.fish.goby) */
  statPrefix: string;
}

const fishing: JobRules = {
  sites: (data) => data.jobs.fishing.zones,
  rewards(state, data, result) {
    const plan = fishingPlanFor(state, data);
    if (!plan || !checkFishingResult(plan, result).ok) return null;
    return fishingRewards(plan, result as FishingResult);
  },
  statPrefix: 'caught.',
};

const mining: JobRules = {
  sites: (data) => data.jobs.mining.layers,
  rewards(state, data, result) {
    const plan = miningPlanFor(state, data);
    if (!plan || !checkMiningResult(plan, result).ok) return null;
    return miningRewards(plan, result as MiningResult);
  },
  statPrefix: 'mined.',
};

export function jobRules(data: GameData, jobId: string): JobRules | undefined {
  if (jobId === data.jobs.fishing.id) return fishing;
  if (jobId === data.jobs.mining.id) return mining;
  return undefined;
}

export function jobSite(data: GameData, jobId: string, siteId: string): JobSite | undefined {
  return jobRules(data, jobId)
    ?.sites(data)
    .find((s) => s.id === siteId);
}
