/**
 * 노가다별 규칙을 한곳에서 고른다: 구역(낚시 자리·광맥 층), 판 성과 검증과 보상, 통계 이름.
 * reducer는 이 표만 보고 판을 시작·마감한다(노가다가 늘면 여기에 더한다).
 */
import type { Condition, GameData } from '../../data';
import type { GameState } from '../state';
import {
  canUseBait,
  checkFishingResult,
  fishingPlanFor,
  fishingResultBait,
  fishingRewards,
  type FishingResult,
} from './fishing';
import {
  checkMiningResult,
  miningPlanFor,
  miningRewards,
  replayMining,
  type MiningResult,
} from './mining';
import { carryPay, carryPlanFor, checkCarryResult, type CarryResult } from './carry';
import { haggleSales, hagglePlanFor, isGouge, replayHaggle, type HaggleResult } from './haggle';

export type JobResult = FishingResult | MiningResult | CarryResult | HaggleResult;

/** 판 하나의 보상: 얻는 물건과 바로 받는 돈(짐 나르기 보수 등) */
export interface JobReward {
  items: Map<string, number>;
  money: number;
  /** 더할 누적 통계(나른 상자 수 등) */
  stats?: Record<string, number>;
  /** 이 판에서 쓴 소모품(재고에서 뺀다) */
  consume?: Map<string, number>;
  /** 이 판에서 손님에게 판 묶음(재고에서 빼고 판매 압력을 더한다. 받은 돈은 money에 들어 있다) */
  sell?: { itemId: string; age: number; quality: number; qty: number }[];
  /** 평판 변화(좌판 흥정 바가지, M2-09) */
  reputation?: number;
}

export interface JobSite {
  id: string;
  name: string;
  region: string;
  unlock: Condition;
}

export interface JobRules {
  /** 이 노가다를 할 수 있는 곳(낚시 자리·광맥 층) */
  sites(data: GameData): readonly JobSite[];
  /** 진행 중인 판의 성과 → 보상. 계획과 맞지 않는 성과면 null */
  rewards(state: GameState, data: GameData, result: unknown): JobReward | null;
  /** 얻은 물건 통계 접두어(예: caught.fish.goby) */
  statPrefix: string;
  /** 판에서 물건이 나오는지(창고가 차 있으면 시작할 수 없다) */
  producesItems: boolean;
}

const fishing: JobRules = {
  sites: (data) => data.jobs.fishing.zones,
  rewards(state, data, result) {
    const bait = fishingResultBait(result);
    if (bait === undefined) return null;
    if (bait !== null && !canUseBait(state, data, bait)) return null;
    const plan = fishingPlanFor(state, data, bait);
    if (!plan || !checkFishingResult(plan, result).ok) return null;
    return {
      items: fishingRewards(plan, result as FishingResult),
      money: 0,
      ...(bait ? { consume: new Map([[bait, 1]]) } : {}),
    };
  },
  statPrefix: 'caught.',
  producesItems: true,
};

const mining: JobRules = {
  sites: (data) => data.jobs.mining.layers,
  rewards(state, data, result) {
    const plan = miningPlanFor(state, data);
    if (!plan || !checkMiningResult(plan, result).ok) return null;
    const r = result as MiningResult;
    const replay = replayMining(plan, r.hits, r.blasts ?? []);
    const used = replay.ok ? replay.replay.blastsUsed : 0;
    const saves = replay.ok ? replay.replay.helmetSaves.length : 0;
    return {
      items: miningRewards(plan, r),
      money: 0,
      ...(used > 0 ? { consume: new Map([[plan.blastItem, used]]) } : {}),
      ...(saves > 0 ? { stats: { 'mining.helmetSaves': saves } } : {}),
    };
  },
  statPrefix: 'mined.',
  producesItems: true,
};

const carry: JobRules = {
  sites: (data) => data.jobs.carry.errands,
  rewards(state, data, result) {
    const plan = carryPlanFor(state, data);
    if (!plan || !checkCarryResult(plan, result).ok) return null;
    const r = result as CarryResult;
    return {
      items: new Map(),
      money: carryPay(plan, r),
      stats: { 'carried.boxes': r.delivered, 'carried.dropped': r.drops.length },
    };
  },
  statPrefix: 'carried.',
  producesItems: false,
};

const haggle: JobRules = {
  sites: (data) => data.jobs.haggle.stalls,
  rewards(state, data, result) {
    const plan = hagglePlanFor(state, data);
    if (!plan) return null;
    const replay = replayHaggle(plan, result);
    if (!replay.ok) return null;
    const { session } = replay;
    const sales = haggleSales(session);
    const count = (status: string) => session.visits.filter((v) => v.status === status).length;
    const gouges = session.visits.filter((v) => v.status === 'sold' && isGouge(plan, v)).length;
    return {
      items: new Map(),
      money: session.money,
      sell: sales.map(({ itemId, age, quality, qty }) => ({ itemId, age, quality, qty })),
      stats: {
        'haggle.customers': session.visits.length,
        'haggle.deals': count('sold'),
        'haggle.walkouts': count('left'),
        ...(gouges > 0 ? { 'haggle.gouges': gouges } : {}),
      },
      ...(gouges > 0 ? { reputation: gouges * plan.gouge.reputation } : {}),
    };
  },
  statPrefix: 'haggled.',
  producesItems: false,
};

export function jobRules(data: GameData, jobId: string): JobRules | undefined {
  if (jobId === data.jobs.fishing.id) return fishing;
  if (jobId === data.jobs.mining.id) return mining;
  if (jobId === data.jobs.carry.id) return carry;
  if (jobId === data.jobs.haggle.id) return haggle;
  return undefined;
}

export function jobSite(data: GameData, jobId: string, siteId: string): JobSite | undefined {
  return jobRules(data, jobId)
    ?.sites(data)
    .find((s) => s.id === siteId);
}
