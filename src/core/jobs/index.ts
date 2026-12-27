/**
 * 노가다별 규칙을 한곳에서 고른다: 구역(낚시 자리·광맥 층), 판 성과 검증과 보상, 통계 이름.
 * reducer는 이 표만 보고 판을 시작·마감한다(노가다가 늘면 여기에 더한다).
 */
import type { Condition, GameData } from '../../data';
import type { GameState } from '../state';
import {
  baitDef,
  canUseBait,
  checkFishingResult,
  fishingPlanFor,
  fishingResultBait,
  fishingRewards,
  type FishingPlan,
  type FishingResult,
} from './fishing';
import { mishapPurse, mishapStats } from './mishap';
import {
  checkMiningResult,
  miningPlanFor,
  miningRewards,
  replayMining,
  type MiningResult,
} from './mining';
import { carryPay, carryPlanFor, checkCarryResult, type CarryResult } from './carry';
import {
  guestMeetings,
  haggleSales,
  hagglePlanFor,
  isGouge,
  replayHaggle,
  stallBlock,
  type HaggleResult,
} from './haggle';
import { farmcarePlanFor, replayFarmcare, type FarmcareResult } from './farmcare';
import { replayWorkshop, workshopGoods, workshopPlanFor, type WorkshopResult } from './workshop';
import { diveHaul, divePlanFor, replayDive, type DiveResult } from './dive';
import { palUses } from './pal';
import { statValue } from '../progression';
import { isGreat, rollMasterwork } from '../rarity';
import { STAT } from '../statIds';
import { mendBlock, mendTool, repairCost, type RepairCost } from '../repair';
import { craftBlock, facilityBatch, usableLot } from '../workshop';
import type { TripOutcome } from '../explore';
import type { GuestMeeting } from '../guests';
import type { Lot } from '../state';
import { growingPlantings } from '../farm';
import type { RejectReason } from '../events';
import { legendSight, type LegendSight } from '../legends';

export type JobResult =
  | FishingResult
  | MiningResult
  | CarryResult
  | HaggleResult
  | FarmcareResult
  | WorkshopResult
  | DiveResult;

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
  /** 귀한 손님(M8-07d): 더 받은 돈과 일을 온전히 마쳤는지. 빠른 작업 기준으로 남기지 않는다 */
  guest?: { money: number; done: boolean };
  /** 오늘 자라는 작물에 줄 돌봄 점수 0~1(밭 돌보기, M3-03) */
  care?: number;
  /** 얻는 물건의 품질(공방, M3-05). 없으면 0 */
  quality?: number;
  /** 직접 고친 장비(M8-09a): 드는 돈과 잘 들었는지 */
  mend?: { toolId: string; cost: RepairCost; keen: boolean };
  /** 하나가 더 좋은 품질로 나왔으면 그 품질(걸작·보물, M8-07a) */
  masterwork?: number;
  /** 이름을 새겼다(장인 비법 3단, M8-09b) */
  named?: boolean;
  /** 탐험 기록(M5-04)과 결과. 지면 그날 남은 시간을 모두 쓴다 */
  trip?: TripOutcome & { lost: boolean };
  /** 탐험에서 먹이를 준 동물(M5-05) */
  /** 소모품·재료로 꺼낼 묶음 조건(공방은 상한 재료를 쓰지 않는다) */
  consumeFilter?: (lot: Lot) => boolean;
  /** 내 가게에서 만난 까다로운 손님(M9-30a) */
  guests?: GuestMeeting[];
  /** 이 판에서 조건을 맞춘 전설(M8-07f) */
  sight?: LegendSight | null;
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
  /** 노가다마다 시작을 막는 사정(없으면 null) */
  startBlock?(state: GameState, data: GameData, siteId: string): RejectReason | null;
}

const landed = (plan: FishingPlan, items: ReadonlyMap<string, number>) =>
  !!plan.find && items.has(plan.find.itemId);

const fishing: JobRules = {
  sites: (data) => data.jobs.fishing.zones,
  rewards(state, data, result) {
    const bait = fishingResultBait(result);
    if (bait === undefined) return null;
    if (bait !== null && !canUseBait(state, data, bait)) return null;
    const plan = fishingPlanFor(state, data, bait);
    if (!plan || !checkFishingResult(plan, result).ok) return null;
    const { mishap: end } = result as FishingResult;
    // 배가 뒤집히면 이 판에서 낚은 것을 놓친다
    const items = end?.end === 'lost' ? new Map() : fishingRewards(plan, result as FishingResult);
    const { who } = plan.mishap ?? {};
    const big = who && (end?.end === 'won' || end?.end === 'visit') ? who : null;
    if (big) items.set(data.jobs.fishing.mishap.who[big].item, 1);
    const { zoneId, day, hour } = state.jobs.active!;
    // 귀한 고기 미끼는 전설을 낚았을 때만, 가짜 미끼는 줄이 끊어졌을 때만 닳는다(M8-07f, M8-09a)
    const def = bait ? baitDef(data, bait)! : null;
    const spent =
      bait &&
      (def!.keep
        ? isGreat(plan.find?.grade) && landed(plan, items)
        : !def!.lose || (result as FishingResult).broke > 0);
    return {
      items,
      money: big ? mishapPurse(state, data, big) : 0,
      stats: mishapStats(state, end),
      ...(spent && {
        consume: new Map([[bait, 1]]),
        consumeFilter: (lot: Lot) => usableLot(data, lot),
      }),
      sight: legendSight(state, data, plan.jobId, zoneId, day, hour, bait),
    };
  },
  statPrefix: 'caught.',
  producesItems: true,
};

const roundSight = (state: GameState, data: GameData): LegendSight | null => {
  const { jobId, zoneId, day, hour } = state.jobs.active!;
  return legendSight(state, data, jobId, zoneId, day, hour);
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
      consume: new Map(
        [
          [plan.blastItem, used] as const,
          // 안전모가 먼저 막고, 그다음 낙석은 받침대가 막으며 부러진다
          [plan.propItem, Math.max(0, saves - (plan.helmets - plan.props))] as const,
        ].filter(([, n]) => n > 0),
      ),
      ...(saves > 0 ? { stats: { 'mining.helmetSaves': saves } } : {}),
      sight: roundSight(state, data),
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
    const safe = r.delivered === plan.boxes;
    return {
      items: new Map(),
      money: carryPay(plan, r),
      stats: { 'carried.boxes': r.delivered, 'carried.dropped': r.drops.length },
      ...(plan.treasure && {
        guest: safe ? { money: plan.treasure, done: true } : { money: 0, done: false },
      }),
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
    const guest = session.visits.find(
      (v) => v.status === 'sold' && plan.customers[v.customer]!.rareOnly,
    );
    const gouges = session.visits.filter((v) => v.status === 'sold' && isGouge(plan, v)).length;
    const guests = guestMeetings(session);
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
      ...(guests.length > 0 && { guests }),
      ...(guest && { guest: { money: guest.price * guest.qty, done: true } }),
    };
  },
  statPrefix: 'haggled.',
  producesItems: false,
  startBlock: (state, data, siteId) => stallBlock(state, data, siteId),
};

const farmcare: JobRules = {
  sites: (data) => data.jobs.farmcare.fields,
  rewards(state, data, result) {
    const plan = farmcarePlanFor(state, data);
    if (!plan) return null;
    const replay = replayFarmcare(plan, result);
    if (!replay.ok) return null;
    const kinds = replay.replay.kinds;
    const count = (k: string) => kinds.filter((x) => x === k).length;
    return {
      items: new Map(),
      money: 0,
      care: replay.replay.care,
      stats: {
        'farmcare.bugs': count('bug'),
        'farmcare.weeds': count('pull'),
        'farmcare.watered': count('water'),
      },
    };
  },
  statPrefix: 'farmcare.',
  producesItems: false,
  startBlock: (state, data) =>
    growingPlantings(state, data, state.clock.day).length === 0 ? 'nothing-to-tend' : null,
};

const workshop: JobRules = {
  sites: (data) =>
    data.jobs.workshop.recipes
      .filter((r) => !r.deprecated)
      .map((r) => ({ id: r.id, name: r.name, region: r.region, unlock: r.unlock })),
  rewards(state, data, result) {
    const plan = workshopPlanFor(state, data);
    if (!plan) return null;
    const replay = replayWorkshop(plan, result);
    if (!replay.ok) return null;
    const mend = mendTool(data, plan.recipeId);
    if (mend) {
      if (mendBlock(state, data, mend)) return null;
      const { quality } = replay.replay;
      return {
        items: new Map(),
        money: 0,
        mend: {
          toolId: mend.id,
          cost: repairCost(state, data, mend, true)!,
          keen: quality >= data.gear.repair.hand.keenQuality,
        },
      };
    }
    const goods = workshopGoods(state, data, plan, (result as WorkshopResult).extra !== undefined);
    if (goods.batches <= 0) return null;
    // 남김없는 손(명장 시험): 모든 차례를 맞추면 재료 없이 한 묶음 더
    const more =
      replay.replay.score >= 1
        ? Math.round(statValue(state, data, STAT.workshopPerfectExtra)) *
          (goods.output.qty / goods.batches)
        : 0;
    const { day, hour } = state.jobs.active!;
    // 장인의 손(M8-07b): 하루 첫 공방 판은 한 등급 위(걸작 아래까지)
    const first = (state.today.jobs[data.jobs.workshop.id] ?? 0) === 0;
    // 불새와 함께면 늘 한 등급 위다(M8-06d)
    const up =
      (first ? Math.floor(statValue(state, data, STAT.workshopFirstUp)) : 0) +
      palUses(plan, 'temper');
    const quality = Math.min(
      Math.max(replay.replay.quality, data.rarity.workshop.quality.rare - 1),
      replay.replay.quality + up,
    );
    const named = !!plan.naming && replay.replay.score >= 1;
    const masterwork = named
      ? data.rarity.workshop.quality.legend
      : rollMasterwork(state, data, plan.recipeId, quality, [day, hour]);
    return {
      items: new Map([[goods.output.itemId, goods.output.qty + more]]),
      money: 0,
      consume: goods.inputs,
      consumeFilter: (lot) => usableLot(data, lot),
      quality,
      ...(masterwork !== null && { masterwork }),
      ...(named && { named }),
      stats: { 'workshop.batches': goods.batches },
    };
  },
  statPrefix: 'crafted.',
  producesItems: true,
  startBlock: (state, data, siteId) => {
    const mend = mendTool(data, siteId);
    if (!mend) return craftBlock(state, data, siteId);
    const { facility } = data.gear.repair.hand;
    return facilityBatch(state, data, facility) <= 0 ? 'no-facility' : mendBlock(state, data, mend);
  },
};

/** 숲은 판이 아니라 걸어서 나간다(field/*). 나들이의 셈은 reducer가 하고, 여기서는 자리만 알려 준다 */
const explore: JobRules = {
  sites: (data) => data.jobs.explore.sites,
  rewards: () => null,
  statPrefix: 'looted.',
  producesItems: true,
  startBlock: () => 'locked',
};

const dive: JobRules = {
  sites: (data) => data.jobs.dive.sites,
  rewards(state, data, result) {
    const plan = divePlanFor(state, data);
    const end = plan && replayDive(plan, result);
    if (!plan || !end) return null;
    const sight = roundSight(state, data);
    return {
      items: diveHaul(end),
      money: 0,
      stats: { 'dive.dives': plan.dives - end.divesLeft },
      sight: sight && {
        ...sight,
        match: { ...sight.match, how: end.shut ? false : sight.match.how },
      },
    };
  },
  statPrefix: 'gathered.',
  producesItems: true,
};

export function jobRules(data: GameData, jobId: string): JobRules | undefined {
  if (jobId === data.jobs.fishing.id) return fishing;
  if (jobId === data.jobs.mining.id) return mining;
  if (jobId === data.jobs.carry.id) return carry;
  if (jobId === data.jobs.haggle.id) return haggle;
  if (jobId === data.jobs.farmcare.id) return farmcare;
  if (jobId === data.jobs.workshop.id) return workshop;
  if (jobId === data.jobs.explore.id) return explore;
  if (jobId === data.jobs.dive.id) return dive;
  return undefined;
}

export function jobSite(data: GameData, jobId: string, siteId: string): JobSite | undefined {
  // 직접 고치기는 고를 때만 생기는 자리라 목록(sites)에는 없다
  const mend = jobId === data.jobs.workshop.id && mendTool(data, siteId);
  if (mend) {
    const { region } = data.gear.repair.hand;
    return { id: siteId, name: mend.name, region, unlock: data.jobs.workshop.unlock };
  }
  return jobRules(data, jobId)
    ?.sites(data)
    .find((s) => s.id === siteId);
}
