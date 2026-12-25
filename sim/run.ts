/**
 * 경제 시뮬레이션 실행기: 봇이 게임과 같은 코어(reduce)와 같은 데이터로 하루하루를 산다.
 * 미니게임 대신 숙련 프로필의 성과 모델(model.ts)이 성과를 만들고, 코어가 그 성과를 검증·보상한다.
 */
import {
  eventPriceMultiplier,
  isJobClosedByWeather,
  rumorsOn,
  sourceReliability,
} from '../src/core/world';
import type { CropDef, GameData, LegendDef, SelfStat, ToolDef } from '../src/data';
import { makeBlock } from '../src/core/gear';
import {
  isLegendKnown,
  isLegendTime,
  legendChance,
  legendsToday,
  rodNeeded,
} from '../src/core/legends';
import type { Action } from '../src/core/actions';
import { depositRoom, isTermUnlocked } from '../src/core/bank';
import { borrowRoom, isLoanUnlocked, loanOwed } from '../src/core/loan';
import { canDeliver, deliverableQty, openOffers } from '../src/core/quests';
import type { GameEvent } from '../src/core/events';
import { divePlanFor } from '../src/core/jobs/dive';
import {
  fishingPlanFor,
  fishingRewards,
  makeFishingPlan,
  nightBoatWaits,
} from '../src/core/jobs/fishing';
import { makeMiningPlan, miningPlanFor, miningRewards } from '../src/core/jobs/mining';
import { carryPay, carryPlanFor, makeCarryPlan, neatLoad } from '../src/core/jobs/carry';
import {
  currentFavor,
  favorBlock,
  isFavorHeard,
  neighborsHere,
  showable,
  untoldHeart,
} from '../src/core/neighbors';
import { shelfable, shelfLuck, shelfRoom } from '../src/core/shelf';
import {
  cookableLots,
  dishFor,
  eatBlock,
  FULL_MATCH,
  planCook,
  secretKnown,
  secretSkill,
  dishOf,
  makeFirePlan,
  picksValue,
  tierFor,
  type Ingredient,
} from '../src/core/cooking';
import { secretPicks } from '../src/core/combos';
import { cookTier } from '../src/core/fame';
import { gemOf, gemsIn, pairOf, socketsOf } from '../src/core/gems';
import { petLevel, treatWay, petsOf } from '../src/core/pets';
import { playFire } from '../src/core/testing/cookBot';
import { affairBlock, affairHere } from '../src/core/affairs';
import { bottleAt, pictureOf, riddleOf } from '../src/core/notes';
import { nightBlock, nightStalls } from '../src/core/night';
import { barterDeals, happeningHere, happeningParts, isTwisted } from '../src/core/happenings';
import { playCarry } from './carryBot';
import { playDive } from './diveBot';
import { jobRules } from '../src/core/jobs';
import { isMarketDay } from '../src/core/calendar';
import {
  canMix,
  careToday,
  freePlots,
  isCropInSeason,
  isFarmUnlocked,
  farmPlots,
  pairFor,
  ripePlantings,
  sowCost,
  witherDay,
} from '../src/core/farm';
import { farmcarePlanFor } from '../src/core/jobs/farmcare';
import { workshopPlanFor } from '../src/core/jobs/workshop';
import { craftBlock, craftOutput, facilityBatch } from '../src/core/workshop';
import { playWorkshop } from './workshopBot';
import { expectedSlotSales, isShopUnlocked, shopReferenceUnit } from '../src/core/shop';
import { playFarmcare } from './farmcareBot';
import { cargoCapacity, planTrip, type CargoLot } from '../src/core/region';
import { crewAt, isWorkersUnlocked, maxWorkers } from '../src/core/workers';
import { finaleDay, boostedSite } from '../src/core/works';
import { firstRoundRate } from '../src/core/variety';
import { createBuilder, newWorksRecord, type WorksRecord } from './worksBot';
import { createAdventurer, newAdventureRecord, type AdventureRecord } from './adventure';
import { hireGain, planLeg } from './tradeBot';
import {
  displayPrice,
  isBuyable,
  isSpoiled,
  marketCell,
  qualityMultiplier,
  marketDepth,
  quoteBuy,
  quoteSale,
  referencePrice,
} from '../src/core/market';
import {
  defaultDisplay,
  hagglePlanFor,
  haggleSales,
  replayHaggle,
  type HagglePlan,
} from '../src/core/jobs/haggle';
import { isQuickUnlocked, quickExpectation } from '../src/core/mastery';
import { nextAskMul, playHaggle } from './haggleBot';
import {
  conditionProgress,
  currentGrade,
  isUnlocked,
  nextGrade,
  promotionBlock,
  statValue,
} from '../src/core/progression';
import { pointsLeft, selfLevel } from '../src/core/growth';
import { lotRarity } from '../src/core/rarity';
import { reduce } from '../src/core/reducer';
import { createRng } from '../src/core/rng';
import { hoursLeft, netWorth } from '../src/core/selectors';
import { dayEndOf } from '../src/core/time';
import { canStore, storageCapacity, storageFree, storageUsed } from '../src/core/storage';
import { RECORD, STAT } from '../src/core/statIds';
import { createInitialState, type GameState } from '../src/core/state';
import { expectedFishingValue, fishingResultFor, miningResultFor } from './model';
import { bestSite, estimateCache, roundValue, withItem, withTool } from './estimate';
import type { BotId, Profile } from './schema';

/** 물건을 만드는 노가다가 아니라 파는 노가다(좌판 흥정). 흥정은 매매형·무작위형만 한다 */
function isSellingJob(data: GameData, jobId: string): boolean {
  return jobId === data.jobs.haggle.id;
}

/**
 * 일반 노가다 고르기에서 빼는 노가다: 밭 돌보기(tendFarm이 한다), 공방(재료가 드는 가공 — 봇은 M3-10에서),
 * 탐험(실력으로 하는 판이라 따로 `exploreBot`이 잰다).
 */
function isCareJob(data: GameData, jobId: string): boolean {
  const { farmcare, workshop, explore } = data.jobs;
  return [farmcare.id, workshop.id, explore.id].includes(jobId);
}

/** 봇마다 점수를 찍는 차례(돌아가며). 여기 없으면 다섯을 고르게 찍는다 */
const SPEND: Partial<Record<BotId, readonly SelfStat[]>> = {
  explorer: ['might', 'body', 'might', 'body', 'nimble'],
  trader: ['eye', 'eye', 'craft'],
};

export interface RunOptions {
  bot: BotId;
  profile: Profile;
  seed: string;
  days: number;
  /** 이 날 아침에 현금·예금·정기예금·재고·맡은 의뢰를 모두 잃는다(파산 복구 측정, 도구·등급은 남김) */
  bankruptOnDay?: number;
  /** 스탯 점수를 찍는 차례(M8-07b). 없으면 봇마다 정한 대로 */
  spend?: readonly SelfStat[];
  /** 시작 상태를 바꾼다(뒤 등급부터 시작하는 점검용) */
  prepare?: (state: GameState) => void;
  /** 날마다 정산 뒤 상태를 본다(밸런스 조사용) */
  onDay?: (state: GameState) => void;
}

export interface RunRecord {
  bot: BotId;
  profile: string;
  seed: string;
  /** 등급 ID → 처음 오른 날(시작 등급은 1) */
  gradeDays: Record<string, number>;
  /** 등급(rare·epic) → 판에서 처음 그 등급을 얻은 날(M8-07a) */
  firstFinds: Record<string, number>;
  /** 전설을 노려 한 판 수와 만난 수(M8-07f) */
  legendRounds: number;
  legends: number;
  /** 레어 이상을 장터에 팔아 받은 돈 */
  incomeGraded: number;
  /** 날마다(정산 전) 번 돈 */
  earnedByDay: number[];
  /** 날마다 정산 뒤 내 레벨(M8-07b) */
  levelByDay: number[];
  /** 날마다 정산 뒤 순자산 */
  netWorthByDay: number[];
  incomeMarket: number;
  /** 노가다 품삯으로 바로 받은 돈(짐 나르기 등) */
  incomeWage: number;
  /** 해낸 오늘의 일 조각 수(M8-01) */
  happenings: number;
  /** 이웃의 부탁을 들어준 날들 */
  favors: number[];
  /** 들은 이웃 하트 이야기 수(M8-07e) */
  hearts: number;
  /** 먹은 음식 수(M8-02b) */
  meals: number;
  incomeInterest: number;
  /** 의뢰 보수와 완료·실패 건수(M2-08) */
  incomeQuests: number;
  /** 미끼·화약에 쓴 돈 */
  spentSupplies: number;
  /** 좌판 흥정으로 받은 돈과, 같은 물건을 장터에 팔았을 때보다 더 받은 몫(M2-11) */
  incomeHaggle: number;
  hagglePremium: number;
  /** 매매형: 소문을 보고 사들인 데 쓴 돈과 그 물건을 판 돈(헛소문으로 보통 재고로 돌린 몫은 그때 시세) */
  tradeBought: number;
  tradeSold: number;
  /** 밭(M3-02): 심는 데 쓴 돈(씨앗·밭세)과 거둔 칸 수 */
  farmSpent: number;
  farmHarvests: number;
  farmCareRounds: number;
  /** 공방(M3-05): 판 수와 만든 가공품의 기준가 합(품질 반영) */
  craftRounds: number;
  craftValue: number;
  /** 가게(M3-06): 연 날 수, 판매 수입, 임대료·일당 */
  shopDays: number;
  incomeShop: number;
  shopUpkeep: number;
  /** 대출(M3-08, 차입형): 빌린 돈 합계와 낸 이자 */
  borrowed: number;
  loanInterest: number;
  /** 보따리 장사(M4-08): 왕복 횟수, 다른 지역에서 판 돈, 짐을 여기서 팔았을 때보다 더 번 몫(산 값·운임 뺌) */
  trips: number;
  incomeAway: number;
  tradeProfit: number;
  /** 교역에 쓴 돈(산 값 + 운임) */
  tradeSpent: number;
  /** 일꾼(M4-08): 고용 수, 고용비·일당, 만든 물건의 기준가 합 */
  hired: number;
  workerCost: number;
  workerValue: number;
  /** 탐험(M5-08): 쓴 돈, 전리품, 우두머리 도전 횟수 */
  adventure: AdventureRecord;
  works: WorksRecord;
  /** 큰장이 완공된 날(M6-07)과 그때까지의 실제 플레이 시간(초) */
  endingDay?: number;
  endingSeconds?: number;
  /** 날마다 제 손으로 번 것의 기준가(PLAN §5.5 노동 소득): 노가다 산출물·품삯, 거둔 작물, 직접 만든 제품, 전리품 */
  laborByDay: number[];
  /** 등급에 오른 때까지 번 돈(그 뒤 소득의 비중을 잴 때 뺀다) */
  incomeAtGrade: Record<string, number>;
  /** 빠른 작업 판 수(무작위형) */
  quickRounds: number;
  questsDone: number;
  questsFailed: number;
  /** 노가다 ID → 판 수 */
  rounds: Record<string, number>;
  /** 노가다 ID → 판 산출의 기준가 합 */
  roundValue: Record<string, number>;
  /** 실제 플레이 시간 추정(초): 전체, 등급별 도달 시점 */
  realSeconds: number;
  realSecondsToGrade: Record<string, number>;
  toolBuys: { toolId: string; day: number }[];
  /** 거부된 행동(봇 판단 오류 진단용) */
  rejections: Record<string, number>;
  invariantViolations: string[];
  /** 파산 뒤 하루 수입이 기준을 처음 넘은 날까지 일수(파산한 날 = 1일째, 못 넘으면 Infinity, 파산 없으면 생략) */
  recoveryDays?: number;
}

/** 지금까지 번 돈: 판매·품삯·의뢰·이자·흥정·가게(교역은 산 값과 운임을 뺀 뒤) */
export const totalIncome = (r: RunRecord): number =>
  r.incomeMarket +
  r.incomeWage +
  r.incomeInterest +
  r.incomeQuests +
  r.incomeHaggle +
  r.incomeShop -
  r.tradeSpent;

const RESERVE = 300;
/** 파산 복구 기준 하루 수입(냥) — PLAN §5.6 '3일 안에 하루 수입 1천 냥 회복' */
export const RECOVERY_INCOME = 1000;
/** 파산 복구를 재는 날(G2에 오른 뒤, 도구를 몇 개 산 무렵) */
export const RECOVERY_BANKRUPT_DAY = 10;
/** 파산 뒤 지켜보는 일수 */
export const RECOVERY_WATCH_DAYS = 6;
/** 균형형이 도구를 사는 회수 기간 한도(일) */
const MAX_PAYBACK_DAYS = 6;
/** 공방 설비는 G3 뒤 오래 쓰는 투자라 회수 기간을 더 길게 본다(작물·물고기 공급을 기다려야 하므로) */
const FACILITY_PAYBACK_DAYS = 12;
/** 균형형이 썩지 않는 물건을 나눠 팔 때, 남은 값이 이 비율 밑이면 다음 날로 미룬다 */
const HOLD_RATIO = 0.75;
const HOLD_RATIO_MARKET_DAY = 0.6;
/** 오늘의 일로 바뀐 낚시·광맥 판이 보통 판보다 얼마나 나을지에 대한 봇의 기대 */
const TWIST_HOPE = 1.4;
/** 판 산출 기록에서 바로 받은 돈(품삯)을 나타내는 가짜 물건 ID — 1개 = 1냥 */
const MONEY_KEY = '$money';

interface Site {
  jobId: string;
  siteId: string;
  hours: number;
}

export function runOne(data: GameData, opts: RunOptions): RunRecord {
  const { bot, profile, seed } = opts;
  let state: GameState = createInitialState(data, { seed, now: 0 });
  opts.prepare?.(state);
  const rec: RunRecord = {
    bot,
    profile: profile.id,
    seed,
    gradeDays: { [state.player.gradeId]: 1 },
    firstFinds: {},
    legendRounds: 0,
    legends: 0,
    incomeGraded: 0,
    earnedByDay: [],
    levelByDay: [],
    netWorthByDay: [],
    incomeMarket: 0,
    incomeWage: 0,
    happenings: 0,
    favors: [],
    hearts: 0,
    meals: 0,
    incomeInterest: 0,
    incomeQuests: 0,
    spentSupplies: 0,
    incomeHaggle: 0,
    hagglePremium: 0,
    tradeBought: 0,
    tradeSold: 0,
    farmSpent: 0,
    farmHarvests: 0,
    farmCareRounds: 0,
    craftRounds: 0,
    craftValue: 0,
    shopDays: 0,
    incomeShop: 0,
    shopUpkeep: 0,
    borrowed: 0,
    loanInterest: 0,
    trips: 0,
    incomeAway: 0,
    tradeProfit: 0,
    tradeSpent: 0,
    hired: 0,
    workerCost: 0,
    workerValue: 0,
    adventure: newAdventureRecord(),
    works: newWorksRecord(),
    laborByDay: [],
    incomeAtGrade: { [state.player.gradeId]: 0 },
    quickRounds: 0,
    questsDone: 0,
    questsFailed: 0,
    rounds: {},
    roundValue: {},
    realSeconds: 0,
    realSecondsToGrade: { [state.player.gradeId]: 0 },
    toolBuys: [],
    rejections: {},
    invariantViolations: [],
  };
  /** 자리별 판당 물건 수 추정(지수 평균) */
  const yieldEma = new Map<string, Map<string, number>>();
  /** 물건별 하루에 얻는 수량(지수 평균) — 공방 설비 회수 기간 판단용 */
  const gotToday = new Map<string, number>();
  const dailyYield = new Map<string, number>();
  const noteGot = (itemId: string, qty: number) =>
    gotToday.set(itemId, (gotToday.get(itemId) ?? 0) + qty);
  const closeDayYield = () => {
    const keys = new Set([...dailyYield.keys(), ...gotToday.keys()]);
    for (const k of keys) {
      const prev = dailyYield.get(k);
      const now = gotToday.get(k) ?? 0;
      dailyYield.set(k, prev === undefined ? now : prev * 0.7 + now * 0.3);
    }
    gotToday.clear();
  };

  const spendOrder = opts.spend ?? SPEND[bot] ?? data.level.stats.map((s) => s.id);
  let spentPoints = 0;
  /** 오늘 주운 돈(쪽지): 저마다 한 번뿐이라 하루 벌이로 치지 않는다 */
  let luck = 0;
  const act = (action: Action): GameEvent[] => {
    const r = reduce(state, action, data);
    state = r.state;
    for (const e of r.events) {
      if (e.type === 'action/rejected') {
        const key = `${action.type}:${e.reason}`;
        rec.rejections[key] = (rec.rejections[key] ?? 0) + 1;
      }
      if (e.type === 'note/found') luck += e.money;
      if (e.type === 'market/sold' && lotRarity(data, e.itemId, e.quality)) {
        rec.incomeGraded += e.revenue;
      }
      if (e.type === 'grade/promoted') {
        rec.gradeDays[e.gradeId] = state.clock.day;
        rec.incomeAtGrade[e.gradeId] = totalIncome(rec);
        rec.realSecondsToGrade[e.gradeId] = rec.realSeconds;
      }
    }
    checkInvariants(state, data, action, rec.invariantViolations);
    // 레벨이 오르면 바로 찍는다(판이 끝난 뒤에만 오르므로 늘 찍을 수 있다)
    if (r.events.some((e) => e.type === 'self/leveled')) {
      for (let left = pointsLeft(state, data); left > 0; left--) {
        const stat = spendOrder[spentPoints++ % spendOrder.length]!;
        state = reduce(state, { type: 'self/spend', stat, qty: 1 }, data).state;
      }
    }
    return r.events;
  };

  const sites = (): Site[] =>
    data.jobList
      .filter((job) => !isSellingJob(data, job.id) && !isCareJob(data, job.id))
      .filter((job) => !isJobClosedByWeather(data, state.meta, state.clock.day, job.id))
      .filter((job) => isUnlocked(state, data, job.unlock))
      .filter((job) => !job.toolSlot || state.tools.equipped[job.toolSlot])
      // 창고가 차면 물건이 나오는 노가다는 시작할 수 없다(코어가 거부)
      .filter((job) => !jobRules(data, job.id)?.producesItems || storageFree(state, data) > 0)
      .flatMap((job) =>
        (jobRules(data, job.id)?.sites(data) ?? [])
          .filter((s) => s.region === state.player.regionId && isUnlocked(state, data, s.unlock))
          .map((s) => ({ jobId: job.id, siteId: s.id, hours: job.hours })),
      );

  const heldQty = (itemId: string) =>
    state.inventory.filter((l) => l.itemId === itemId).reduce((n, l) => n + l.qty, 0);

  /** 지금 팔면 1개에 받을 만한 값. 노동형은 기준가만 본다 */
  const unitValue = (itemId: string, extra: number) => {
    if (itemId === MONEY_KEY) return 1;
    if (bot === 'labor') return data.itemById[itemId]?.basePrice ?? 0;
    const region = state.player.regionId;
    const pressure = marketCell(state, region, itemId)?.pressure ?? 0;
    const depth = marketDepth(state, data, itemId);
    return (
      referencePrice(state, data, region, itemId) *
      Math.exp(-(pressure + heldQty(itemId) + extra / 2) / depth) *
      (1 - data.market.fee)
    );
  };

  /** 맡은 의뢰에 모자란 수량과 그 보수 단가(가장 비싼 의뢰 기준) */
  const questShortfall = (itemId: string): { qty: number; unit: number } => {
    const quests = state.quests.active.filter((q) => q.itemId === itemId);
    if (quests.length === 0) return { qty: 0, unit: 0 };
    const need = quests.reduce((n, q) => n + q.qty, 0) - deliverableQty(state, data, itemId);
    return { qty: Math.max(0, need), unit: Math.max(...quests.map((q) => q.reward / q.qty)) };
  };
  const siteValuePerHour = (site: Site): number => {
    const ema = yieldEma.get(site.siteId);
    if (!ema) {
      // 품삯 일은 보수가 미리 보이므로 해 보지 않고도 어림한다(다 나른다고 보고 조금 깎는다)
      if (site.jobId === data.jobs.carry.id) {
        const plan = makeCarryPlan(state, data, site.siteId, state.clock.day, state.clock.hour);
        const load = plan.pile ? { load: neatLoad(plan) } : {};
        const pay = carryPay(plan, { delivered: plan.boxes, drops: [], ...load }) * 0.9;
        return (pay * (1 + firstRoundRate(state, data, site.jobId))) / site.hours;
      }
      return Infinity; // 안 해 본 자리는 먼저 해 본다
    }
    let v = 0;
    for (const [itemId, qty] of ema) {
      // 맡은 의뢰에 아직 모자란 몫은 의뢰 보수 단가로 친다(의뢰를 채우러 그 자리로 간다)
      const need = questShortfall(itemId);
      const forQuest = Math.min(qty, need.qty);
      v += forQuest * need.unit + (qty - forQuest) * unitValue(itemId, qty - forQuest);
    }
    // 오늘 고기 떼·물 새는 굴이 있는 자리는 보통 날보다 낫다고 본다(M8-01)
    const hope = isTwisted(state, data, site.siteId) ? TWIST_HOPE : 1;
    // 하루 첫 판에는 덤이 붙는다(M8-02a)
    return (v / site.hours) * hope * (1 + firstRoundRate(state, data, site.jobId));
  };

  const estimate = estimateCache(data, profile);
  /** 도구·소모품에 투자하는 봇(저축형은 도구를 사지 않는다) */
  const invests = ['balanced', 'trader', 'leverage', 'explorer'].includes(bot);
  /** 차입형(M3-10): 균형형과 같지만 현금이 모자라면 대출로 도구·설비를 앞당겨 사고, 남는 돈으로 먼저 갚는다 */
  const borrows = bot === 'leverage';
  /** 차입형은 회수 기간이 두 배인 투자까지 한다(빚을 내서라도 공격적으로) */
  const paybackMul = borrows ? 2 : 1;
  const borrowFor = (need: number) => {
    if (!borrows || need <= 0 || !isLoanUnlocked(state, data)) return;
    const amount = Math.max(data.bank.loan.minAmount, Math.ceil(need));
    if (amount > borrowRoom(state, data)) return;
    if (act({ type: 'bank/borrow', amount }).some((e) => e.type === 'bank/borrowed'))
      rec.borrowed += amount;
  };
  const repayLoan = () => {
    const owed = loanOwed(state.bank.loan);
    if (owed <= 0) return;
    const amount = Math.min(owed, state.player.money + state.bank.deposit - RESERVE);
    if (amount <= 0) return;
    const need = amount - state.player.money;
    if (need > 0) act({ type: 'bank/withdraw', amount: need });
    act({ type: 'bank/repay', amount });
  };
  /** 소모품을 사서 쓸 만한지: 한 판 기대 가치 증가 − 값 (투자형 봇만) */
  const buySupply = (itemId: string, qty: number) => {
    const price = data.supplyByItem[itemId]?.price ?? 0;
    if (qty <= 0 || state.player.money - price * qty < RESERVE) return false;
    // 산 뒤에도 창고에 한 칸은 남아야 판을 시작할 수 있다
    if (!canStore(state, data, itemId, qty + 1)) return false;
    for (const e of act({ type: 'supply/buy', itemId, qty })) {
      if (e.type === 'supply/bought') {
        rec.spentSupplies += price * qty;
        return true;
      }
    }
    return false;
  };
  const owned = (itemId: string) => heldQty(itemId);
  /** 낚시 자리에서 쓸 미끼(값어치가 값보다 크면). 없으면 null */
  const chooseBait = (zoneId: string): string | null => {
    if (!invests) return null;
    // 전설을 노리는 판에는 그 미끼를 쓴다(M8-07f)
    const wanted = hunting && 'bait' in hunting.how ? hunting.how.bait : null;
    if (wanted) return owned(wanted) > 0 ? wanted : null;
    let best: { item: string; gain: number } | null = null;
    for (const b of data.jobs.fishing.baits) {
      const supply = data.supplyByItem[b.item];
      if (!supply || !isUnlocked(state, data, supply.unlock)) continue;
      // 재료로 만드는 미끼는 재료가 있을 때만
      if (!owned(b.item) && supply.made?.inputs.some((i) => owned(i.item) < i.qty)) continue;
      const gain = estimate(state, `bait:${zoneId}:${b.item}`, () => {
        const plain = roundValue(data, state, profile, data.jobs.fishing.id, zoneId, 8);
        const baited = roundValue(data, state, profile, data.jobs.fishing.id, zoneId, 8, b.item);
        // 가짜 미끼는 줄이 끊어질 때만 잃어 여러 판 쓴다
        return baited - plain - supply.price * (b.lose ? 0.25 : 1);
      });
      if (gain > 0 && (!best || gain > best.gain)) best = { item: b.item, gain };
    }
    if (!best) return null;
    if (owned(best.item) === 0 && !buySupply(best.item, 1)) return null;
    return best.item;
  };
  /** 광맥 판 전에 화약을 채울지(값보다 더 캐면) */
  const stockDynamite = (layerId: string) => {
    if (!invests) return;
    const p = data.jobs.mining.params;
    const supply = data.supplyByItem[p.blastItem];
    if (!supply || !isUnlocked(state, data, supply.unlock)) return;
    const gain = estimate(state, `blast:${layerId}`, () => {
      const without = roundValue(
        data,
        withItem(state, p.blastItem, 0),
        profile,
        data.jobs.mining.id,
        layerId,
        8,
      );
      const withBlasts = roundValue(
        data,
        withItem(state, p.blastItem, p.maxBlasts),
        profile,
        data.jobs.mining.id,
        layerId,
        8,
      );
      return withBlasts - without - supply.price * p.maxBlasts;
    });
    if (gain > 0) buySupply(p.blastItem, p.maxBlasts - owned(p.blastItem));
  };

  /** 오늘 노가다로 거둔 것의 기준가 */
  let labor = 0;
  /** 직접 한 날(노가다별). 가게를 연 뒤(G3) 같은 날 되풀이하는 판은 빠른 작업으로 넘긴다 */
  const playedOn = new Map<string, number>();
  const QUICK_FROM = 1;
  const QUICK_SECONDS = 6;
  const quickRound = (site: Site): boolean => {
    const { order } = currentGrade(state, data);
    if (!invests || order < QUICK_FROM || playedOn.get(site.jobId) !== state.clock.day)
      return false;
    if (!isQuickUnlocked(state, data, site.jobId)) return false;
    if (!quickExpectation(state, data, site.jobId, site.siteId)) return false;
    const done = act({ type: 'job/quick', jobId: site.jobId, zoneId: site.siteId }).find(
      (e) => e.type === 'job/completed',
    );
    if (done?.type !== 'job/completed') return false;
    rec.quickRounds += 1;
    rec.realSeconds += QUICK_SECONDS;
    labor += done.money ?? 0;
    for (const i of done.items) labor += i.qty * (data.itemById[i.itemId]?.basePrice ?? 0);
    // 자리의 실력(직접 한 판의 성과)에는 넣지 않는다
    for (const i of done.items) noteGot(i.itemId, i.qty);
    rec.incomeWage += done.money ?? 0;
    return true;
  };

  const playRound = (site: Site) => {
    const night = nightBoatWaits(state, data, site.jobId);
    if (bot !== 'random' && !night && !hunting && quickRound(site)) return true;
    const bait = site.jobId === data.jobs.fishing.id ? chooseBait(site.siteId) : null;
    if (site.jobId === data.jobs.mining.id) stockDynamite(site.siteId);
    const events = act({ type: 'job/start', jobId: site.jobId, zoneId: site.siteId });
    if (!events.some((e) => e.type === 'job/started')) return false;
    const rng = createRng('sim.round', seed, state.clock.day, state.clock.hour, profile.id);
    let result;
    if (site.jobId === data.jobs.fishing.id) {
      const plan = fishingPlanFor(state, data, bait && owned(bait) > 0 ? bait : null)!;
      result = {
        ...fishingResultFor(data, plan, profile, rng),
        ...(plan.bait ? { bait: plan.bait } : {}),
      };
    } else if (site.jobId === data.jobs.carry.id) {
      result = playCarry(carryPlanFor(state, data)!, profile.carry, rng);
    } else if (site.jobId === data.jobs.dive.id) {
      result = playDive(divePlanFor(state, data)!, data, profile.dive, rng);
    } else {
      result = miningResultFor(miningPlanFor(state, data)!, profile, rng);
    }
    const done = act({ type: 'job/complete', result }).find((e) => e.type === 'job/completed');
    if (done?.type !== 'job/completed') {
      act({ type: 'job/cancel' });
      return false;
    }
    rec.rounds[site.jobId] = (rec.rounds[site.jobId] ?? 0) + 1;
    rec.realSeconds += profile.secondsPerRound[site.jobId] ?? 60;
    playedOn.set(site.jobId, state.clock.day);
    const got = new Map(done.items.map((i) => [i.itemId, i.qty]));
    if (done.money) {
      got.set(MONEY_KEY, done.money);
      rec.incomeWage += done.money;
    }
    for (const [itemId, qty] of got) {
      if (itemId !== MONEY_KEY) noteGot(itemId, qty);
      const unit = itemId === MONEY_KEY ? 1 : (data.itemById[itemId]?.basePrice ?? 0);
      labor += qty * unit;
      rec.roundValue[site.jobId] = (rec.roundValue[site.jobId] ?? 0) + qty * unit;
    }
    // 오늘만 바뀐 판은 보통 날의 어림에 섞지 않는다
    if (isTwisted(state, data, site.siteId)) return true;
    // 첫 판 덤은 빼고 자리의 보통 성과만 어림에 넣는다
    for (const { itemId, qty } of done.first?.items ?? []) got.set(itemId, got.get(itemId)! - qty);
    if (done.first?.money) got.set(MONEY_KEY, got.get(MONEY_KEY)! - done.first.money);
    const ema = yieldEma.get(site.siteId) ?? new Map<string, number>();
    const keys = new Set([...ema.keys(), ...got.keys()]);
    for (const k of keys) {
      const prev = ema.get(k);
      const now = got.get(k) ?? 0;
      ema.set(k, prev === undefined ? now : prev * 0.7 + now * 0.3);
    }
    yieldEma.set(site.siteId, ema);
    return true;
  };

  /** 전설의 준비물(반짝이 미끼·이끼 거름)을 만드는 데 모자란 전리품: 산길에서 주워 온다(M8-07f) */
  const legendLoot = (): string[] =>
    !invests
      ? []
      : data.legends.legends
          .filter((l) => isLegendKnown(state, l) && !state.stats[`legends.${l.id}`])
          .flatMap((l) =>
            'bait' in l.how ? [l.how.bait] : 'moss' in l.how ? [data.farm.moss.item] : [],
          )
          .filter((id) => owned(id) === 0)
          .flatMap((id) => data.supplyByItem[id]?.made?.inputs ?? [])
          .filter((i) => data.itemById[i.item]!.category === 'loot' && owned(i.item) < i.qty)
          .map((i) => i.item);
  const builder = createBuilder({
    data,
    get: () => state,
    act,
    rec: rec.works,
    enabled: invests,
    craft: (id) => playCraft(id),
    canCraft: (id) => craftBlock(state, data, id) === null,
  });
  const adventurer = createAdventurer({
    loot: () => [...builder.loot(), ...legendLoot()],
    obtain: (item, qty) => builder.obtain(item, qty),
    data,
    get: () => state,
    act,
    rec: rec.adventure,
    profileId: profile.id,
    seed,
    always: bot === 'explorer',
    worked: () => rec.roundValue,
    enabled: invests,
    addSeconds: (sec) => (rec.realSeconds += sec),
    onRewards: (items) => items.forEach((i) => noteGot(i.itemId, i.qty)),
  });

  const sell = (itemId: string, age: number, qty: number, quality = 0) => {
    if (qty <= 0 || data.itemById[itemId]?.keep) return;
    for (const e of act({ type: 'market/sell', itemId, age, quality, qty })) {
      if (e.type === 'market/sold') rec.incomeMarket += e.revenue;
    }
  };

  /** 대장간이 있는 마을에서는 팔기 전에 빈 보석 자리를 가진 보석으로 채운다(M8-09b). 센 것부터, 짝이 되면 짝부터 */
  const setGems = () => {
    if (!data.gear.smiths.some((s) => s.region === state.player.regionId)) return;
    for (const id of Object.values(state.tools.equipped)) {
      const tool = data.toolById[id]!;
      for (let at = gemsIn(state, id).length; at < socketsOf(state, data, tool); at++) {
        const worth = (gem: string) =>
          gemOf(data, gem)!.power + (pairOf(data, [...gemsIn(state, id), gem]) ? 1 : 0);
        const gem = state.inventory
          .map((l) => l.itemId)
          .filter((x) => gemOf(data, x))
          .sort((a, b) => worth(b) - worth(a))[0];
        if (!gem) return;
        act({ type: 'gear/gem', toolId: id, at, itemId: gem });
      }
    }
  };

  const sellAll = () => {
    for (const lot of [...state.inventory]) {
      if (!isSpoiled(data, lot.itemId, lot.age)) sell(lot.itemId, lot.age, lot.qty, lot.quality);
    }
  };

  /** 아직 못 만난 전설의 미끼(은실 갈치·반짝이 미끼)(M8-07f) */
  const legendBaits = (): string[] =>
    !invests
      ? []
      : data.legends.legends.flatMap((l) =>
          'bait' in l.how && isLegendKnown(state, l) && !state.stats[`legends.${l.id}`]
            ? [l.how.bait]
            : [],
        );
  /** 팔지 않고 남길 것: 미끼 하나, 만들어 쓰는 미끼면 하룻저녁 쓸 만큼과 그 재료 */
  const LEGEND_EVENING = 3;
  const legendStock = (): Map<string, number> => {
    const stock = new Map<string, number>();
    for (const bait of legendBaits()) {
      const inputs = data.supplyByItem[bait]?.made?.inputs ?? [];
      stock.set(bait, inputs.length > 0 ? LEGEND_EVENING : 1);
      for (const i of inputs) stock.set(i.item, i.qty * Math.max(0, LEGEND_EVENING - owned(bait)));
    }
    return stock;
  };
  /** 저녁마다 전설의 미끼를 만들어 둔다. 장터에서 파는 재료는 산다 */
  const prepareLegends = () => {
    for (const bait of legendBaits()) {
      const made = data.supplyByItem[bait]?.made;
      if (!made) continue;
      while (owned(bait) < LEGEND_EVENING) {
        for (const i of made.inputs)
          if (data.itemById[i.item]!.category !== 'loot') builder.obtain(i.item, i.qty);
        if (made.inputs.some((i) => owned(i.item) < i.qty) || !obtainSupply(bait, 1)) break;
      }
    }
  };

  /** 균형형: 상하는 물건은 다 팔고, 썩지 않는 물건은 값이 많이 떨어지기 전까지만 판다 */
  const sellBalanced = () => {
    const holdRatio = isMarketDayToday() ? HOLD_RATIO_MARKET_DAY : HOLD_RATIO;
    // 맡은 의뢰에 쓸 몫은 남긴다(새것부터 남기도록 새 묶음부터 본다)
    const reserve: Record<string, number> = {};
    for (const quest of state.quests.active)
      reserve[quest.itemId] = (reserve[quest.itemId] ?? 0) + quest.qty;
    for (const [itemId, h] of held) reserve[itemId] = (reserve[itemId] ?? 0) + h.qty;
    for (const [itemId, qty] of shelfKeep) reserve[itemId] = (reserve[itemId] ?? 0) + qty;
    for (const [itemId, qty] of legendStock()) reserve[itemId] = (reserve[itemId] ?? 0) + qty;
    const lots = [...state.inventory].sort((a, b) => a.age - b.age);
    for (const lot of lots) {
      const item = data.itemById[lot.itemId];
      if (!item || isSpoiled(data, lot.itemId, lot.age)) continue;
      const keep = Math.min(lot.qty, reserve[lot.itemId] ?? 0);
      if (keep > 0) reserve[lot.itemId]! -= keep;
      // 탐험 준비물과 장비 재료는 넘치는 몫만 판다
      const spare =
        heldQty(lot.itemId) - Math.max(adventurer.keeps(lot.itemId), builder.keeps(lot.itemId));
      const qty = Math.min(lot.qty - keep, spare);
      if (qty <= 0) continue;
      if (item.perish !== undefined) {
        sell(lot.itemId, lot.age, qty, lot.quality);
        continue;
      }
      const pressure = marketCell(state, state.player.regionId, lot.itemId)?.pressure ?? 0;
      const depth = marketDepth(state, data, lot.itemId);
      // 한계 단가 비율 exp(−(Q+q−1)/D) ≥ holdRatio 인 최대 q
      const q = Math.floor(-depth * Math.log(holdRatio) - pressure + 1);
      sell(lot.itemId, lot.age, Math.min(qty, Math.max(0, q)), lot.quality);
    }
  };

  /**
   * 밭(M3-02): 아침에 익은 것을 거두고, 빈 칸에 오늘 시세로 하루 이익이 가장 큰 제철 작물을 심는다.
   * 돌봄(M3-03) 없이 기본 수확만 본다. 이익 = 기대 수확 × 시세 × 0.8(팔 때 값이 떨어짐) − 씨앗·밭세
   */
  /** 무지개 참외(M8-07f): 거름 준 네 칸이 익었으면 시들기 전까지 비 갠 이튿날을 기다린다 */
  const melon = data.legends.legends.find((l) => l.plots)!;
  const waitsForSky = (ripe: ReturnType<typeof ripePlantings>): boolean =>
    invests &&
    isLegendKnown(state, melon) &&
    !isLegendTime(state, data, melon, state.clock.day) &&
    ripe.filter((p) => p.moss).length >= melon.plots! &&
    ripe.every((p) => witherDay(data, p) > state.clock.day + 1);
  const tendFarm = () => {
    if (!isFarmUnlocked(state, data) || state.jobs.active) return;
    const ripe = ripePlantings(state, data);
    if (ripe.length > 0 && !waitsForSky(ripe) && hoursLeft(state, data) >= data.farm.harvestHours) {
      const done = act({ type: 'farm/harvest' }).find((e) => e.type === 'farm/harvested');
      if (done?.type === 'farm/harvested') {
        rec.farmHarvests += done.plots;
        for (const item of done.items) {
          noteGot(item.itemId, item.qty);
          labor += item.qty * (data.itemById[item.itemId]?.basePrice ?? 0);
        }
      }
    }
    sowFarm();
    careFarm();
  };

  const sowFarm = () => {
    const free = freePlots(state, data);
    if (free <= 0 || hoursLeft(state, data) < data.farm.sowHours) return;
    let best: { cropId: string; perDay: number } | null = null;
    for (const crop of data.farm.crops) {
      if (crop.deprecated || !isCropInSeason(data, crop, state.clock.day)) continue;
      // 가진 설비로 가공할 수 있으면 가공해서 받을 값도 본다
      const unit = Math.max(
        displayPrice(state, data, state.player.regionId, crop.item),
        craftUnitValue(crop.item, (slot) => facilityBatch(state, data, slot)) * 0.9,
      );
      const value = ((crop.yield[0] + crop.yield[1]) / 2) * unit * 0.8;
      const perDay = (value - sowCost(state, data, crop, 1)) / crop.growthDays;
      if (perDay > 0 && (!best || perDay > best.perDay)) best = { cropId: crop.id, perDay };
    }
    if (!best) return;
    const crop = data.cropById[best.cropId]!;
    // 남는 돈은 예금에 있으므로 씨앗값만큼 꺼낸다
    const cash = state.player.money + state.bank.deposit;
    const afford = Math.floor((cash - RESERVE) / sowCost(state, data, crop, 1));
    const plots = Math.min(free, afford);
    if (plots <= 0) return;
    const need = sowCost(state, data, crop, plots) - state.player.money;
    if (need > 0) act({ type: 'bank/withdraw', amount: need });
    // 참외 이야기를 다 들었으면 이끼 거름을 준다
    const moss = data.farm.moss.item;
    if (invests && isLegendKnown(state, melon) && plots >= melon.plots!)
      obtainSupply(moss, plots - owned(moss));
    const fed = owned(moss) >= plots && plots >= melon.plots!;
    const mate = data.farm.crops.find(
      (c) =>
        !fed &&
        plots >= 2 &&
        canMix(state, data) &&
        pairFor(data, crop.id, c.id) &&
        isMateWorth(crop, c),
    );
    const sown = act({
      type: 'farm/sow',
      cropId: crop.id,
      plots,
      ...(mate && { mate: mate.id }),
      ...(fed && { moss: true }),
    }).find((e) => e.type === 'farm/sown');
    if (sown?.type === 'farm/sown') rec.farmSpent += sown.cost;
  };

  /** 짝 작물이 제철이고 값이 비슷하면 섞어 심는다(M8-07f) */
  const isMateWorth = (crop: CropDef, mate: CropDef): boolean => {
    if (mate.id === crop.id || mate.deprecated || !isCropInSeason(data, mate, state.clock.day))
      return false;
    const perDay = (c: CropDef) =>
      (((c.yield[0] + c.yield[1]) / 2) * data.itemById[c.item]!.basePrice) / c.growthDays;
    return perDay(mate) >= perDay(crop) * 0.7;
  };

  /** 자라는 작물이 있고 오늘 아직 돌보지 않았으면 밭 돌보기 한 판 */
  const careFarm = () => {
    const care = data.jobs.farmcare;
    const field = care.fields.find((f) => f.region === state.player.regionId);
    if (!field || !isUnlocked(state, data, care.unlock)) return;
    if (careToday(state, data, state.clock.day) !== 0) return;
    if (hoursLeft(state, data) < care.round.hours + 1) return;
    act({ type: 'job/start', jobId: care.id, zoneId: field.id });
    const plan = farmcarePlanFor(state, data);
    if (!plan) return;
    const rng = createRng('sim.farmcare', seed, state.clock.day, profile.id);
    const done = act({
      type: 'job/complete',
      result: playFarmcare(plan, profile.farmcare.mistake, rng),
    }).find((e) => e.type === 'job/completed');
    if (done?.type === 'job/completed' && done.care) rec.farmCareRounds += 1;
  };

  const isMarketDayToday = () => isMarketDay(data, state.clock.day);

  const tryPromote = () => {
    const block = promotionBlock(state, data);
    if (block === 'not-enough-money') {
      const fee = nextGrade(state, data)?.fee ?? 0;
      const need = fee - state.player.money;
      if (need > 0 && state.bank.deposit >= need) act({ type: 'bank/withdraw', amount: need });
    }
    if (promotionBlock(state, data) === null) act({ type: 'grade/promote' });
  };

  /**
   * 균형형: 노가다 도구(낚싯대·곡괭이·등불·안전모·짐 도구·신발)를 회수 기간이 짧으면 산다.
   * 그 노가다의 가장 좋은 자리에서 시간당 가치가 얼마나 느는지 × 하루에 그 노가다를 하는 시간.
   * 하루 판 중 그 노가다 비중이 작아도, 도구를 사면 다른 노가다만큼 나아지면 1/4은 한다고 본다.
   */
  const SAMPLES = 10;
  const tryBuyTools = () => {
    const allRounds = Object.values(rec.rounds).reduce((a, b) => a + b, 0);
    if (allRounds === 0) return;
    const { dayStartHour, dayEndHour } = data.game.calendar;
    const hoursPerDay = dayEndHour - dayStartHour;
    const jobIds = [data.jobs.fishing.id, data.jobs.mining.id, data.jobs.carry.id];
    const current = new Map(
      jobIds.map((jobId) => [
        jobId,
        estimate(state, `best:${jobId}`, () => bestSite(data, state, profile, jobId, SAMPLES)),
      ]),
    );
    const topNow = Math.max(0, ...[...current.values()].map((b) => b?.perHour ?? 0));
    let best: { id: string; price: number; payback: number } | null = null;
    for (const tool of data.tools) {
      const slot = data.slotById[tool.slot];
      if (!slot?.job || !jobIds.includes(slot.job)) continue;
      if (!canGet(tool)) continue;
      const before = current.get(slot.job);
      if (!before) continue;
      const after = estimate(state, `tool:${tool.id}`, () =>
        bestSite(data, withTool(state, tool.slot, tool.id), profile, slot.job!, SAMPLES),
      );
      if (!after) continue;
      const share = (rec.rounds[slot.job] ?? 0) / allRounds;
      const useShare = after.perHour >= topNow * 0.9 ? Math.max(share, 0.25) : share;
      const gainPerDay = (after.perHour - before.perHour) * hoursPerDay * useShare;
      if (gainPerDay <= 0) continue;
      const payback = tool.price / gainPerDay;
      if (payback <= MAX_PAYBACK_DAYS * paybackMul && (!best || payback < best.payback)) {
        best = { id: tool.id, price: tool.price, payback };
      }
    }
    if (best) buyTool(best.id, best.price);
  };
  /** 지금 살(만들) 수 있는 도구: 열렸고, 재료로 만드는 것이면 그 마을에 재료를 들고 있다 */
  const canGet = (tool: ToolDef) =>
    tool.price > 0 &&
    !state.tools.owned.includes(tool.id) &&
    isUnlocked(state, data, tool.unlock) &&
    makeBlock(state, data, tool) === null;
  const buyTool = (toolId: string, price: number) => {
    borrowFor(price + RESERVE - state.player.money - state.bank.deposit);
    const cash = state.player.money + state.bank.deposit;
    if (cash - price < RESERVE) return false;
    const need = price - state.player.money;
    if (need > 0) act({ type: 'bank/withdraw', amount: need });
    const bought = act({ type: 'tool/buy', toolId, equip: true });
    if (!bought.some((e) => e.type === 'tool/bought')) return false;
    rec.toolBuys.push({ toolId, day: state.clock.day });
    return true;
  };
  /** 창고가 70% 넘게 차 있으면 다음 창고 도구를 산다 */
  const tryBuyStorage = () => {
    // 저녁에 팔고 나면 비어 보여도, 일꾼이 창고가 차서 멈췄으면 모자란 것이다
    const jammed = state.lastReport?.workers?.sites.some((s) => s.stopped === 'storage') ?? false;
    if (!jammed && storageUsed(state, data) < storageCapacity(state, data) * 0.7) return;
    // 창고 용량을 늘리는 도구 중 아직 없는 가장 싼 것
    const next = data.tools
      .filter(
        (t) =>
          t.effects.some((e) => e.stat === STAT.storageCapacity) &&
          t.price > 0 &&
          !state.tools.owned.includes(t.id) &&
          isUnlocked(state, data, t.unlock),
      )
      .sort((a, b) => a.price - b.price)[0];
    if (next) buyTool(next.id, next.price);
  };

  const depositSurplus = () => {
    const amount = Math.min(state.player.money - RESERVE, depositRoom(state, data));
    if (amount > 0) act({ type: 'bank/deposit', amount });
    // 정기예금: 자유예금의 절반을 가장 긴 상품으로 묶는다(이자 비중의 위쪽 끝을 재려고)
    const term = data.bank.term;
    const longest = term.products[term.products.length - 1];
    if (!longest || !isTermUnlocked(state, data)) return;
    if (state.bank.terms.length >= term.maxAccounts) return;
    const lock = Math.floor(state.bank.deposit / 2);
    if (lock < term.minAmount * 2) return;
    act({ type: 'bank/withdraw', amount: lock });
    act({ type: 'bank/term-open', productId: longest.id, amount: lock });
  };

  const minHours = Math.min(...data.jobList.map((j) => j.hours));
  /** 지금 열린 낚시 자리·광맥 층에서 나오는 물건 */
  const producible = (): Set<string> => {
    const out = new Set<string>();
    for (const zone of data.jobs.fishing.zones)
      if (isUnlocked(state, data, zone.unlock)) zone.catches.forEach((c) => out.add(c.item));
    for (const layer of data.jobs.mining.layers)
      if (isUnlocked(state, data, layer.unlock)) layer.ores.forEach((o) => out.add(o.item));
    return out;
  };
  // 의뢰(균형형): 만들 수 있는 물건의 의뢰를 맡고, 팔기 전에 납품할 수 있는 것부터 납품한다
  // 봇은 판을 고를 때 의뢰를 보지 않으므로, 지금까지의 산출(EMA)로 기한 안에 모을 수 있어 보이는 것만 맡는다
  const QUEST_ROUND_SHARE = 0.4;
  /** 다음 등급 심사가 평판을 보는데 아직 넉넉하지 않으면: 의뢰는 확실한 것만, 가게 값은 알맞게(M4-07) */
  const REPUTATION_MARGIN = 5;
  const needsReputation = (): boolean =>
    conditionProgress(state, data, nextGrade(state, data)?.requires).some(
      (l) => l.kind === 'reputation' && l.current < l.target + REPUTATION_MARGIN,
    );
  const onlyBossLeft = (): boolean => {
    const lacking = conditionProgress(state, data, nextGrade(state, data)?.requires).filter(
      (l) => !l.met,
    );
    return lacking.length > 0 && lacking.every((l) => l.kind === 'boss');
  };
  /** 마을에 생긴 오늘의 일(M8-01): 시간이 안 들므로 다 한다. 물물교환은 값어치가 늘 때만 */
  const doHappening = () => {
    const def = happeningHere(state, data);
    if (!def) return;
    const deals = def.play.kind === 'barter' ? barterDeals(state, data, def.play) : [];
    for (let part = 0; part < happeningParts(def); part++) {
      const deal = deals[part];
      if (deal) {
        const { give } = deal;
        const have = state.inventory
          .filter((l) => l.itemId === give.itemId && !isSpoiled(data, l.itemId, l.age))
          .reduce((n, l) => n + l.qty, 0);
        if (have < give.qty) continue;
        const cost = give.qty * unitValue(give.itemId, 0);
        if (deal.get.qty * unitValue(deal.get.itemId, 0) <= cost) continue;
      }
      for (const e of act({ type: 'happening/do', part })) {
        if (e.type !== 'happening/done') continue;
        rec.happenings += 1;
        for (const i of e.items) noteGot(i.itemId, i.qty);
      }
    }
  };

  /** 이어지는 사건(M9-30h): 하루에 볼 수 있는 데까지, 할 수 있는 첫째 것을 고른다 */
  const doAffair = () => {
    for (let k = 0; k < 6; k++) {
      const here = affairHere(state, data);
      if (!here) return;
      const pick = here.step.picks.findIndex((p) => !affairBlock(state, data, here.def, p));
      if (pick < 0) return;
      for (const e of act({ type: 'affair/pick', step: state.affair.step, pick }))
        if (e.type === 'affair/ended') for (const i of e.items) noteGot(i.itemId, i.qty);
    }
  };

  /** 떠내려온 쪽지(M9-30i): 마을 것은 가서 파고, 숲의 그림은 도로 띄워 보낸다 */
  const doNote = () => {
    if (bottleAt(state, data)) act({ type: 'note/take' });
    const { id, held } = state.note;
    if (!id || !held) return;
    const riddle = riddleOf(data, id);
    const pic = pictureOf(data, id);
    const place = data.mapByRegion[riddle?.region ?? '']?.places.find((p) =>
      riddle?.places?.includes(p.id),
    );
    const [x, y] = pic?.at ?? riddle?.box ?? [place!.art.x, place!.art.y];
    if ((pic?.where ?? riddle!.region) !== state.player.regionId) {
      if (pic) act({ type: 'note/drop' });
      return;
    }
    for (const e of act({ type: 'note/dig', x, y }))
      if (e.type === 'note/found') for (const i of e.items) noteGot(i.itemId, i.qty);
  };

  /** 도깨비 야시장(M9-30i): 말투로 성미를 읽어 통 큰 이에게만 조르고, 남는 거래만 한다 */
  const doNight = () => {
    if (nightBlock(state, data) !== null) return;
    act({ type: 'night/enter' });
    const worth = (id: string, qty: number) => data.itemById[id]!.basePrice * qty;
    const deals = nightStalls(state, data).flatMap(({ temper, want, give }, stall) =>
      worth(give.itemId, give.qty) > worth(want.itemId, want.qty)
        ? [{ stall, asked: temper === 'big' }]
        : [],
    );
    for (const e of act({ type: 'night/finish', deals, won: null }))
      if (e.type === 'night/finished')
        for (const { give } of e.deals) noteGot(give.itemId, give.qty);
  };

  /** 이웃의 부탁(M8-01): 듣고, 마침 가진 것으로 되면 건넨다. 부탁 때문에 일을 바꾸지는 않는다 */
  const doFavors = () => {
    for (const def of neighborsHere(state, data)) {
      while (untoldHeart(state, data, def) !== null) {
        const told = act({ type: 'neighbor/listen', id: def.id });
        if (!told.some((e) => e.type === 'neighbor/told')) break;
        rec.hearts += 1;
      }
      for (const { itemId, quality } of showable(state, data, def))
        act({ type: 'neighbor/show', id: def.id, itemId, quality });
      const favor = currentFavor(state, def);
      if (!favor) continue;
      if (!isFavorHeard(state, def)) act({ type: 'neighbor/hear', id: def.id });
      if (favorBlock(state, data, favor) !== null) continue;
      if (act({ type: 'neighbor/help', id: def.id }).some((e) => e.type === 'neighbor/helped'))
        rec.favors.push(state.clock.day);
    }
  };

  /** 집 전시대(M8-07e): 저녁에 팔기 전 운이 가장 많이 붙는 귀한 것을 올린다 */
  const fillShelf = () => {
    for (const lot of shelfable(state, data)) {
      const luck = shelfLuck(data, lot.itemId, lot.quality);
      if (state.shelf.length >= shelfRoom(state, data)) {
        const lucks = state.shelf.map((x) => shelfLuck(data, x.itemId, x.quality));
        const worst = Math.min(...lucks);
        if (lucks.length === 0 || worst >= luck) return;
        act({ type: 'shelf/take', index: lucks.indexOf(worst) });
      }
      const { itemId, age, quality } = lot;
      act({ type: 'shelf/put', itemId, age, quality });
    }
  };

  /**
   * 요리(M8-02b): 저녁에 팔기 전 재료 셋을 골라 내일 먹을 것을 하나 끓여 둔다.
   * 그날 번 돈의 일부만큼만 재료를 쓰고, 그 안에서 제일 좋은 등급을 고른다. 아침에 먹는다
   */
  const COOK_SHARE = 0.12;
  /** 동료 별식 하나에 쓰는 몫(그날 번 돈 가운데) */
  const TREAT_SHARE = 0.35;
  /** 불을 볼 때 늦게 알아차리는 틱과 그때의 점수 어림, 한 번 하는 데 드는 실제 시간 */
  const COOK_DELAY = 30;
  const COOK_SCORE = 0.85;
  const COOK_SECONDS = 25;
  const eatMeal = () => {
    // 좋은 것부터, 두 그릇 상을 배웠으면 다른 음식을 하나 더 먹는다
    const ready = state.inventory
      .filter((l) => dishOf(data, l.itemId) && !isSpoiled(data, l.itemId, l.age))
      .sort((a, b) => b.quality - a.quality);
    for (const meal of ready)
      if (eatBlock(state, data, meal.itemId) === null)
        if (act({ type: 'meal/eat', ...meal }).some((e) => e.type === 'meal/eaten')) rec.meals += 1;
  };
  /** 창고의 재료 셋으로 되는 요리를 하나씩 본다(재료값이 limit을 넘는 것은 뺀다) */
  const eachPot = (limit: number, see: (picks: Ingredient[], value: number) => void) => {
    const units = cookableLots(state, data)
      .flatMap((l) =>
        Array.from({ length: Math.min(3, l.qty) }, () => ({
          itemId: l.itemId,
          age: l.age,
          quality: l.quality,
        })),
      )
      .map((p) => ({ p, value: picksValue(data, [p]) }))
      .sort((a, b) => a.value - b.value);
    for (let i = 0; i + 2 < units.length; i++)
      for (let j = i + 1; j + 1 < units.length; j++)
        for (let k = j + 1; k < units.length; k++) {
          const value = units[i]!.value + units[j]!.value + units[k]!.value;
          if (value > limit) break;
          see([units[i]!.p, units[j]!.p, units[k]!.p], value);
        }
  };
  const dishOfPicks = (picks: Ingredient[]) =>
    dishFor(
      data,
      picks.map((p) => p.itemId),
    );
  const cook = (picks: Ingredient[]) => {
    // 우연히 비법 재료가 맞으면 비법 음식의 불을 본다
    const { item } = planCook(
      state,
      data,
      picks.map((p) => p.itemId),
    );
    const plan = makeFirePlan(state, data, item);
    rec.realSeconds += COOK_SECONDS;
    return act({ type: 'cook/make', picks, result: playFire(plan, COOK_DELAY) }).find(
      (e) => e.type === 'cook/made',
    );
  };
  /** 하루 벌이 어림(팔기 전 저녁이라 어제 번 돈도 본다) */
  const dayIncome = () => Math.max(state.today.earned, state.lastReport?.earned ?? 0);
  const cookMeal = () => {
    // 두 그릇 상을 배웠으면 서로 다른 음식 둘을 해 둔다(M8-10a)
    const ready = state.inventory.filter((l) => dishOf(data, l.itemId)).map((l) => l.itemId);
    if (ready.length >= (cookTier(state, data) >= 2 ? 2 : 1)) return;
    const limit = Math.max(dayIncome() * COOK_SHARE, data.cooking.tiers[1]!.min);
    let best: { picks: Ingredient[]; tier: number; value: number } | null = null;
    // 재료를 아는 비법은 가진 것으로 되면 끓인다(M8-10a)
    for (const secret of data.cooking.secrets) {
      if (
        ready.includes(secret.item) ||
        secretKnown(state, data, secret) !== FULL_MATCH ||
        !secretSkill(state, data, secret)
      )
        continue;
      const picks = secretPicks(state, data, secret);
      if (picks && picksValue(data, picks) <= limit)
        best = { picks, tier: secret.tier + 0.5, value: picksValue(data, picks) };
    }
    eachPot(limit, (picks, value) => {
      if (ready.length > 0 && ready.includes(dishOfPicks(picks).item)) return;
      const tier = tierFor(data, value, COOK_SCORE);
      if (!best || tier > best.tier || (tier === best.tier && value < best.value))
        best = { picks, tier, value };
    });
    if (best) cook((best as { picks: Ingredient[] }).picks);
  };
  /** 별식(M8-02c): 탐험형은 자란 동료마다 가장 좋은 음식을 하나씩 해 먹인다. 재료값은 동료에게 쓴 돈 */
  const cookTreat = () => {
    const pal = petsOf(state, data).find(
      (p) => petLevel(data, p) >= data.pets.ways.minLevel && (p.own.way?.rank ?? 0) < 2,
    );
    if (!pal) return;
    let best: { picks: Ingredient[]; value: number } | null = null;
    eachPot(dayIncome() * TREAT_SHARE, (picks, value) => {
      if (treatWay(data, dishOfPicks(picks).item, tierFor(data, value, COOK_SCORE))?.rank !== 2)
        return;
      if (!best || value < best.value) best = { picks, value };
    });
    if (!best) return;
    const { picks, value } = best as { picks: Ingredient[]; value: number };
    const made = cook(picks);
    if (made?.type !== 'cook/made') return;
    act({ type: 'pet/treat', pet: pal.own.no, itemId: made.itemId, age: 0, quality: made.tier });
    rec.adventure.spent += value;
  };

  const acceptQuests = () => {
    const can = producible();
    const share = needsReputation() ? QUEST_ROUND_SHARE / 4 : QUEST_ROUND_SHARE;
    const { dayStartHour, dayEndHour } = data.game.calendar;
    const roundsPerDay = (dayEndHour - dayStartHour) / minHours;
    for (const offer of openOffers(state, data)) {
      if (state.quests.active.length >= data.quests.maxActive) break;
      if (!can.has(offer.itemId)) continue;
      const have = state.inventory
        .filter((l) => l.itemId === offer.itemId && !isSpoiled(data, l.itemId, l.age))
        .reduce((n, l) => n + l.qty, 0);
      const reserved = state.quests.active
        .filter((q) => q.itemId === offer.itemId)
        .reduce((n, q) => n + q.qty, 0);
      const perRound = Math.max(0, ...[...yieldEma.values()].map((m) => m.get(offer.itemId) ?? 0));
      // 장사·탐험에 시간을 쓰면 노가다가 줄므로 요즘 실제로 하루에 얻는 수까지만 믿는다.
      // 맡은 의뢰가 없으면 하루 세 판까지는 그 의뢰에 쓸 수 있다고 본다(짐만 나르다 의뢰를 영영 안 맡지 않게)
      const perDay = Math.min(
        perRound * roundsPerDay * share,
        Math.max(
          perRound * (state.quests.active.length === 0 ? 3 : 1),
          (dailyYield.get(offer.itemId) ?? 0) + perRound * 0.5,
        ),
      );
      const expected = perDay * offer.days;
      if (have - reserved + expected >= offer.qty) act({ type: 'quest/accept', key: offer.key });
    }
  };
  const deliverQuests = () => {
    for (const quest of [...state.quests.active]) {
      if (!canDeliver(state, data, quest)) continue;
      const done = act({ type: 'quest/deliver', questId: quest.id }).find(
        (e) => e.type === 'quest/delivered',
      );
      if (done?.type === 'quest/delivered') {
        rec.incomeQuests += done.reward;
        rec.questsDone += 1;
      }
    }
  };

  // ── 공방(M3-10): 가공해서 더 받을 값이 노가다 한 판보다 크면 만든다. 설비는 회수 기간으로 산다 ──
  /** 만든 가공품의 품질 배율(지수 평균). 처음에는 상품(×1.3)으로 본다 */
  const craftQuality = { mul: 1.3 };
  const questItems = () => new Set(state.quests.active.map((q) => q.itemId));
  /** 지금 재고로 한 판 만들면 시간당 더 받는 값(재료를 그대로 팔 때 대비). 없으면 null */
  const craftOption = (): { recipeId: string; perHour: number } | null => {
    const config = data.jobs.workshop;
    if (!invests || !isUnlocked(state, data, config.unlock)) return null;
    if (hoursLeft(state, data) < config.round.hours) return null;
    const reserved = questItems();
    let best: { recipeId: string; perHour: number } | null = null;
    for (const recipe of config.recipes) {
      if (recipe.deprecated || !isUnlocked(state, data, recipe.unlock)) continue;
      if (craftBlock(state, data, recipe.id) !== null) continue;
      if (recipe.region !== state.player.regionId) continue;
      if (recipe.inputs.some((i) => reserved.has(i.item))) continue;
      const batches = Math.min(
        facilityBatch(state, data, recipe.facility),
        ...recipe.inputs.map((i) => Math.floor(heldQty(i.item) / i.qty)),
      );
      if (batches <= 0) continue;
      const out = craftOutput(recipe, batches);
      const outValue = unitValue(out.itemId, out.qty) * out.qty * craftQuality.mul;
      const inValue = recipe.inputs.reduce(
        (n, i) => n + unitValue(i.item, -i.qty * batches) * i.qty * batches,
        0,
      );
      const perHour = (outValue - inValue) / config.round.hours;
      if (perHour > 0 && (!best || perHour > best.perHour)) best = { recipeId: recipe.id, perHour };
    }
    return best;
  };
  const playCraft = (recipeId: string): boolean => {
    const config = data.jobs.workshop;
    if (storageFree(state, data) <= 0) return false;
    const events = act({ type: 'job/start', jobId: config.id, zoneId: recipeId });
    if (!events.some((e) => e.type === 'job/started')) return false;
    const plan = workshopPlanFor(state, data)!;
    const rng = createRng('sim.workshop', seed, state.clock.day, state.clock.hour, profile.id);
    const done = act({
      type: 'job/complete',
      result: playWorkshop(plan, profile.workshop.mistake, rng, 2),
    }).find((e) => e.type === 'job/completed');
    if (done?.type !== 'job/completed') {
      act({ type: 'job/cancel' });
      return false;
    }
    const mul = qualityMultiplier(data, done.quality ?? 0);
    craftQuality.mul = craftQuality.mul * 0.7 + mul * 0.3;
    rec.craftRounds += 1;
    rec.rounds[config.id] = (rec.rounds[config.id] ?? 0) + 1;
    rec.realSeconds += profile.secondsPerRound[config.id] ?? 60;
    const made = done.items.reduce(
      (n, i) => n + i.qty * (data.itemById[i.itemId]?.basePrice ?? 0) * mul,
      0,
    );
    rec.craftValue += made;
    labor += made;
    return true;
  };
  const basePrice = (id: string) => data.itemById[id]?.basePrice ?? 0;
  /**
   * 다음 등급이 '가공품 팔기'를 요구하고 그것만 뒤처졌으면, 이득이 작아도 재료를 사서 하루 한 판 만든다
   * (사람도 승급 창에서 모자란 조건을 보고 그렇게 한다)
   */
  const craftForGrade = (): boolean => {
    if (!invests || !isUnlocked(state, data, data.jobs.workshop.unlock)) return false;
    const next = nextGrade(state, data)?.requires;
    const parts = next && 'all' in next ? next.all : [];
    const part = (id: string) => parts.find((c) => 'record' in c && c.record === id);
    const crafts = part(RECORD.craftsSold);
    const earned = part(RECORD.earned);
    const stat = (id: string) => state.stats[id] ?? 0;
    const made = state.inventory
      .filter((l) => data.itemById[l.itemId]!.category === 'craft')
      .reduce((n, l) => n + l.qty, 0);
    const forGrade =
      !!crafts &&
      'record' in crafts &&
      stat(RECORD.craftsSold) + made < crafts.min &&
      !(earned && 'record' in earned && stat(RECORD.earned) < earned.min * 0.6);
    // 마을 사업에 낼 먹을거리도 마찬가지로 만든다(M7-01)
    const forProject = !forGrade && builder.craftNeed() > 0;
    if (!forGrade && !forProject) return false;
    const reserved = questItems();
    const rows = data.jobs.workshop.recipes
      .filter((r) => !r.deprecated && r.region === state.player.regionId)
      .filter((r) => data.itemById[r.output.item]!.category === 'craft')
      .filter(
        (r) => isUnlocked(state, data, r.unlock) && facilityBatch(state, data, r.facility) > 0,
      )
      .filter((r) => !r.inputs.some((i) => reserved.has(i.item)))
      .map((r) => {
        const batches = facilityBatch(state, data, r.facility);
        const cost = r.inputs.reduce((n, i) => {
          const short = i.qty * batches - heldQty(i.item);
          if (short <= 0) return n;
          return isBuyable(state, data, i.item)
            ? n + quoteBuy(state, data, i.item, short).cost
            : Infinity;
        }, 0);
        return { r, batches, cost: cost / (r.output.qty * batches) };
      })
      .sort((a, b) => a.cost - b.cost);
    const top = rows[0];
    if (!top || !Number.isFinite(top.cost)) return false;
    for (const i of top.r.inputs) builder.obtain(i.item, i.qty * top.batches);
    const ok = playCraft(top.r.id);
    // 팔려 나가기 전에 바로 낸다
    if (ok && forProject) builder.deliver();
    return ok;
  };
  /** 재료 한 개를 가공해서 받을 값(기준가·품질 추정, 다른 재료값을 뺀 몫). batchOf(설비 칸) > 0인 레시피만 */
  const craftUnitValue = (itemId: string, batchOf: (slot: string) => number): number => {
    let best = 0;
    for (const recipe of data.jobs.workshop.recipes) {
      if (recipe.deprecated || batchOf(recipe.facility) <= 0) continue;
      const input = recipe.inputs.find((i) => i.item === itemId);
      if (!input) continue;
      const others = recipe.inputs.reduce(
        (n, i) => (i.item === itemId ? n : n + i.qty * basePrice(i.item)),
        0,
      );
      const out = recipe.output.qty * basePrice(recipe.output.item) * craftQuality.mul;
      best = Math.max(best, (out - others) / input.qty);
    }
    return best;
  };
  /** 이 물건을 하루에 얻을 수 있는 양: 지금까지 얻은 양, 작물이면 밭을 모두 그 작물로 심었을 때 */
  const potentialSupply = (itemId: string): number => {
    let supply = dailyYield.get(itemId) ?? 0;
    for (const crop of data.farm.crops) {
      if (crop.item !== itemId || crop.deprecated) continue;
      if (!isCropInSeason(data, crop, state.clock.day) || !isFarmUnlocked(state, data)) continue;
      const perDay =
        (farmPlots(state, data) * (crop.yield[0] + crop.yield[1])) / 2 / crop.growthDays;
      supply = Math.max(supply, perDay);
    }
    return supply;
  };
  /** 하루에 공방에 쓸 판 수 상한(재료 대기·다른 일과 나눔) */
  const CRAFT_ROUNDS_PER_DAY = 2;
  /** 설비 도구: 하루에 얻는 재료로 더 만들 수 있는 묶음 × 묶음당 부가가치(기준가)로 회수 기간을 본다 */
  const tryBuyFacility = () => {
    const config = data.jobs.workshop;
    if (!isUnlocked(state, data, config.unlock)) return;
    let best: { id: string; price: number; payback: number } | null = null;
    for (const facility of config.facilities) {
      for (const tool of data.tools) {
        if (tool.slot !== facility.slot || !canGet(tool)) continue;
        const b0 = facilityBatch(state, data, facility.slot);
        const b1 = facilityBatch(withTool(state, tool.slot, tool.id), data, facility.slot);
        if (b1 <= b0) continue;
        let gainPerDay = 0;
        for (const recipe of config.recipes) {
          if (recipe.deprecated || recipe.facility !== facility.slot) continue;
          if (recipe.region !== state.player.regionId) continue;
          const batchGain =
            recipe.output.qty * basePrice(recipe.output.item) * craftQuality.mul -
            recipe.inputs.reduce((n, i) => n + i.qty * basePrice(i.item), 0);
          const supply = Math.min(...recipe.inputs.map((i) => potentialSupply(i.item) / i.qty));
          const made = (b: number) => Math.min(b * CRAFT_ROUNDS_PER_DAY, supply);
          gainPerDay = Math.max(gainPerDay, (made(b1) - made(b0)) * batchGain);
        }
        if (gainPerDay <= 0) continue;
        const payback = tool.price / gainPerDay;
        if (payback <= FACILITY_PAYBACK_DAYS * paybackMul && (!best || payback < best.payback))
          best = { id: tool.id, price: tool.price, payback };
      }
    }
    if (best) buyTool(best.id, best.price);
  };

  // ── 가게(M3-10): 썩지 않는 물건을 이익이 가장 큰 값에 진열하고, 기대 이익이 임대료·일당보다 크면 연다 ──
  const SHOP_RATIOS = Array.from({ length: 31 }, (_, i) => 1 + i * 0.05);
  /** 사흘 넘게 기대 이익이 비용보다 작으면 닫는다 */
  const SHOP_CLOSE_DAYS = 3;
  let shopLossDays = 0;
  /** 평판 1을 사는 셈 치는 값(냥/일) */
  const REPUTATION_WORTH = 400;
  /** 진열 칸 후보(물건·품질별): 하루 기대 이익이 큰 순 */
  const shopPlan = (spotId: string) => {
    const spot = data.spotById[spotId]!;
    const reserved = questItems();
    const maxRatio = needsReputation() ? data.shop.reputation.fairRatio * 0.98 : Infinity;
    const groups = new Map<string, { itemId: string; quality: number; age: number; qty: number }>();
    for (const lot of state.inventory) {
      const item = data.itemById[lot.itemId];
      if (!item || item.perish !== undefined || reserved.has(lot.itemId)) continue;
      if (held.has(lot.itemId)) continue;
      const key = `${lot.itemId}:${lot.quality}`;
      const g = groups.get(key);
      if (g) g.qty += lot.qty;
      else
        groups.set(key, { itemId: lot.itemId, quality: lot.quality, age: lot.age, qty: lot.qty });
    }
    const rows: {
      itemId: string;
      quality: number;
      price: number;
      profit: number;
      sales: number;
    }[] = [];
    for (const g of groups.values()) {
      const unit = shopReferenceUnit(state, data, spot.region, g.itemId, g.quality, g.age);
      const market = unit * (1 - data.market.fee);
      let top = { price: 0, profit: 0, sales: 0 };
      for (const k of SHOP_RATIOS) {
        if (k > maxRatio) break;
        const price = Math.round(unit * k);
        const sales = Math.min(g.qty, expectedSlotSales(state, data, spot, unit, price));
        const profit = (price - market) * sales;
        if (profit > top.profit) top = { price, profit, sales };
      }
      if (top.profit > 0) rows.push({ itemId: g.itemId, quality: g.quality, ...top });
    }
    rows.sort((a, b) => b.profit - a.profit);
    return { spot, rows: rows.slice(0, spot.slots) };
  };
  /** 가게에 내놓은 물건(팔지 않고 남길 수량) */
  const shelfKeep = new Map<string, number>();
  const tendShop = () => {
    shelfKeep.clear();
    if (!invests || !isShopUnlocked(state, data)) return;
    const spots = data.shop.spots
      .filter((sp) => sp.region === state.player.regionId)
      .sort((a, b) => a.rent - b.rent);
    const spotId = state.shop.spotId ?? spots[0]?.id;
    if (!spotId) return;
    const { spot, rows } = shopPlan(spotId);
    // 평판이 필요하면 알맞은 값으로 조금 손해를 보면서도 연다(적정 값으로 판 날마다 평판이 오른다)
    const profit =
      rows.reduce((n, r) => n + r.profit, 0) + (needsReputation() ? REPUTATION_WORTH : 0);
    const upkeep = spot.rent + data.shop.clerk.wage;
    if (!state.shop.spotId) {
      // 처음 열 때는 기대 이익이 비용보다 넉넉해야 한다
      if (profit < upkeep * 1.3) return;
      const short = spot.rent - state.player.money;
      if (short > state.bank.deposit) return;
      if (short > 0) act({ type: 'bank/withdraw', amount: short });
      act({ type: 'shop/rent', spotId: spot.id });
      act({ type: 'shop/hire' });
      shopLossDays = 0;
    } else {
      shopLossDays = profit < upkeep ? shopLossDays + 1 : 0;
      if (shopLossDays > SHOP_CLOSE_DAYS) {
        act({ type: 'shop/close' });
        return;
      }
    }
    for (let i = 0; i < spot.slots; i++) {
      const row = rows[i];
      if (!row) {
        if (state.shop.slots[i]) act({ type: 'shop/clear-slot', slot: i });
        continue;
      }
      act({
        type: 'shop/set-slot',
        slot: i,
        itemId: row.itemId,
        quality: row.quality,
        price: row.price,
      });
      shelfKeep.set(row.itemId, (shelfKeep.get(row.itemId) ?? 0) + Math.ceil(row.sales * 1.5));
    }
  };

  // ── 보따리 장사(M4-08): 하루에 왕복 한 번. 왕복 이익이 그 시간 노가다보다 크면 떠난다 ──
  const home = state.player.regionId;
  /** 물건을 사는 데 쓸 수 있는 돈의 비율(한 번에 다 걸지 않는다) */
  const TRADE_BUDGET = 0.5;
  const wealth = () => state.player.money + state.bank.deposit;
  const tradeKeep = () =>
    new Set([...questItems(), ...shelfKeep.keys(), ...held.keys(), ...legendStock().keys()]);
  const legTo = (from: string, to: string, capacity: number, keep: ReadonlySet<string>) => {
    const route = data.regionById[from]!.travel.find((r) => r.to === to)!;
    const farePerVolume = route.farePerVolume * statValue(state, data, STAT.travelFareMul);
    return planLeg(state, data, {
      from,
      to,
      capacity,
      farePerVolume,
      budget: Math.max(0, (wealth() - RESERVE) * TRADE_BUDGET),
      keep,
    });
  };
  // ── 섬 물질(M7-01): 섬에 간 김에 하고, 딴 것은 집 장터에서 판다 ──
  const { dive } = data.jobs;
  const diveSite = (region: string) =>
    invests && isUnlocked(state, data, dive.unlock)
      ? dive.sites.find((s) => s.region === region && isUnlocked(state, data, s.unlock))
      : undefined;
  /** 딴 것을 집 장터에 판다고 볼 때 물질 한 판의 값(이미 가진 만큼 값이 떨어지는 것까지) */
  const diveValue = (siteId: string, already = 0): number => {
    const ema = yieldEma.get(siteId);
    const fee = 1 - data.market.fee;
    if (!ema)
      return (
        estimate(state, `dive:${siteId}`, () =>
          roundValue(data, state, profile, dive.id, siteId, SAMPLES),
        ) *
        fee *
        0.7
      );
    const { priceMultipliers } = data.regionById[home]!;
    let v = 0;
    for (const [itemId, qty] of ema) {
      const mul = priceMultipliers[data.itemById[itemId]?.category ?? ''] ?? 1;
      const pressure =
        (marketCell(state, home, itemId)?.pressure ?? 0) +
        qty * already +
        (state.player.regionId === home ? 0 : heldQty(itemId));
      const depth = marketDepth(state, data, itemId);
      const price = (data.itemById[itemId]?.basePrice ?? 0) * mul * fee;
      v += qty * price * Math.exp(-(pressure + qty / 2) / depth);
    }
    return v;
  };
  /** 섬에 있는 동안, 돌아갈 시간을 남기고 집의 노가다보다 나은 만큼 물질한다 */
  const diveWhileAway = (back: number, homePerHour: number) => {
    const site = diveSite(state.player.regionId);
    if (!site) return;
    while (
      hoursLeft(state, data) - back >= dive.round.hours &&
      storageFree(state, data) > 0 &&
      diveValue(site.id) > homePerHour * dive.round.hours
    )
      if (!playRound({ jobId: dive.id, siteId: site.id, hours: dive.round.hours })) return;
  };
  let diveSince: number | null = null;
  /** 물질 도구: 한 판에 더 버는 돈 × 하루에 물질한 판 수로 회수 기간을 본다 */
  const tryBuyDiveTool = () => {
    const site = dive.sites.find((s) => isUnlocked(state, data, s.unlock));
    if (!invests || !site || !isUnlocked(state, data, dive.unlock)) return;
    diveSince ??= state.clock.day;
    // 처음에는 하루 한 판은 한다고 본다
    const days = state.clock.day - diveSince;
    const perDay = days < 5 ? 1 : (rec.rounds[dive.id] ?? 0) / days;
    const value = (s: GameState, key: string) =>
      estimate(s, key, () => roundValue(data, s, profile, dive.id, site.id, SAMPLES));
    const now = value(state, 'dive:now');
    let best: { id: string; price: number; payback: number } | null = null;
    for (const tool of data.tools) {
      if (tool.slot !== dive.toolSlot || !canGet(tool)) continue;
      const gain = (value(withTool(state, tool.slot, tool.id), `dive:${tool.id}`) - now) * perDay;
      const payback = gain > 0 ? tool.price / gain : Infinity;
      if (payback <= FACILITY_PAYBACK_DAYS * paybackMul && (!best || payback < best.payback))
        best = { id: tool.id, price: tool.price, payback };
    }
    if (best) buyTool(best.id, best.price);
  };
  /** 열린 다른 지역 중 왕복 이익(기본 운임까지 뺌)이 가장 큰 곳. 섬이면 남는 시간의 물질까지 */
  const bestTrip = (): { to: string; profit: number; hours: number } | null => {
    if (state.player.regionId !== home) return null;
    let best: { to: string; profit: number; hours: number } | null = null;
    for (const route of data.regionById[home]!.travel) {
      const region = data.regionById[route.to];
      if (!region || region.deprecated || !isUnlocked(state, data, region.unlock)) continue;
      const empty = planTrip(state, data, route.to)!;
      const capacity = cargoCapacity(state, data);
      const go = legTo(home, route.to, capacity, tradeKeep());
      const back = legTo(route.to, home, capacity, new Set());
      let profit = go.profit + back.profit - empty.fare * 2;
      let hours = empty.hours * 2;
      const reef = diveSite(route.to);
      const dives = reef ? Math.floor((hoursLeft(state, data) - hours) / dive.round.hours) : 0;
      for (let k = 0; reef && k < dives; k++) profit += diveValue(reef.id, k);
      hours += dives * dive.round.hours;
      if (!best || profit > best.profit) best = { to: route.to, profit, hours };
    }
    return best;
  };
  /** 집으로 실어 갈 수 있는 부피(집 창고에 남은 자리까지) */
  const homeRoom = () =>
    Math.max(0, Math.floor(Math.min(cargoCapacity(state, data), storageFree(state, data, home))));
  /** 짐을 사서 싣고 떠난다. 떠나지 못하면 false */
  const go = (to: string, keep: ReadonlySet<string>, extra: readonly CargoLot[] = []): boolean => {
    const from = state.player.regionId;
    const free = Math.floor(storageFree(state, data));
    const extraVolume = extra.reduce(
      (n, l) => n + l.qty * (data.itemById[l.itemId]?.volume ?? 1),
      0,
    );
    const leg = legTo(
      from,
      to,
      Math.min(cargoCapacity(state, data), storageFree(state, data, to)) - extraVolume,
      new Set([...keep, ...extra.map((l) => l.itemId)]),
    );
    const cargo: CargoLot[] = leg.own.map((l) => ({ ...l }));
    const need = Math.ceil(leg.buyCost * 1.02) + planTrip(state, data, to, [])!.fare * 6 + 100;
    if (need > state.player.money && state.bank.deposit > 0)
      act({
        type: 'bank/withdraw',
        amount: Math.min(state.bank.deposit, need - state.player.money),
      });
    let room = free;
    for (const [itemId, want] of leg.buy) {
      const qty = Math.min(want, Math.floor(room / (data.itemById[itemId]?.volume ?? 1)));
      if (qty <= 0 || quoteBuy(state, data, itemId, qty).cost > state.player.money) continue;
      for (const e of act({ type: 'market/buy', itemId, qty })) {
        if (e.type !== 'market/bought') continue;
        room -= qty * (data.itemById[itemId]?.volume ?? 1);
        rec.tradeSpent += e.cost;
        rec.tradeProfit -= e.cost;
        const same = cargo.find((c) => c.itemId === itemId && c.age === 0 && c.quality === 0);
        if (same) same.qty += qty;
        else cargo.push({ itemId, qty, age: 0, quality: 0 });
      }
    }
    // 가진 물건을 실어 가면, 여기서 팔았을 때 받을 돈만큼은 교역으로 번 돈이 아니다
    for (const l of leg.own)
      rec.tradeProfit -= quoteSale(state, data, l.itemId, l.age, l.qty, from, l.quality).net;
    const loaded = [...cargo, ...extra.map((l) => ({ ...l }))];
    const fare = planTrip(state, data, to, loaded)!.fare;
    if (!act({ type: 'travel/go', to, cargo: loaded }).some((e) => e.type === 'travel/arrived'))
      return false;
    rec.tradeSpent += fare;
    rec.tradeProfit -= fare;
    // 실어 온 짐을 판다(값을 크게 떨어뜨리지 않게 짐 고르기에서 이미 수량을 맞췄다)
    for (const c of cargo) {
      const before = rec.incomeMarket;
      sell(c.itemId, c.age, c.qty, c.quality);
      rec.tradeProfit += rec.incomeMarket - before;
      if (to !== home) rec.incomeAway += rec.incomeMarket - before;
    }
    return true;
  };
  /** 다른 지역 창고에 쌓인 것(광부가 캔 광석) 중 집으로 실어 갈 몫을 뺀 나머지를 그곳 장터에 판다 */
  const sellSurplusAway = (at: string) => {
    const carry = legTo(at, home, cargoCapacity(state, data), new Set()).own;
    for (const lot of [...state.inventory]) {
      const take = carry.find(
        (c) => c.itemId === lot.itemId && c.age === lot.age && c.quality === lot.quality,
      );
      const before = rec.incomeMarket;
      const keep = Math.max(
        take?.qty ?? 0,
        builder.keeps(lot.itemId),
        adventurer.keeps(lot.itemId),
      );
      sell(lot.itemId, lot.age, lot.qty - keep, lot.quality);
      rec.incomeAway += rec.incomeMarket - before;
    }
  };
  /** 사업 재료와 남은 전리품을 챙겨 집으로 */
  const goHome = () => {
    const works = builder.cargo(homeRoom());
    const volume = (l: CargoLot) => l.qty * (data.itemById[l.itemId]!.volume ?? 1);
    const room = Math.max(0, homeRoom() - works.reduce((n, l) => n + volume(l), 0));
    const taken = new Set(works.map((l) => l.itemId));
    const loot = adventurer.lootCargo(room).filter((l) => !taken.has(l.itemId));
    // 다 못 실으면 덜어 내고라도 집에 간다
    return (
      go(home, new Set(), [...works, ...loot]) || go(home, new Set(), works) || go(home, new Set())
    );
  };
  const tradeTrip = () => {
    if (!invests || state.player.regionId !== home) return;
    const trip = bestTrip();
    if (!trip || hoursLeft(state, data) < trip.hours) return;
    const quest = adventurer.wantsAway(trip.to) || builder.wantsAway(trip.to);
    const perHour = Math.max(0, ...sites().map(siteValuePerHour).filter(Number.isFinite));
    if (!quest && trip.profit <= perHour * trip.hours) return;
    const loot = adventurer.lootCargo(Math.floor(cargoCapacity(state, data) / 3));
    if (!go(trip.to, tradeKeep(), loot)) return;
    hireAt();
    builder.gather();
    adventurer.smith();
    sellSurplusAway(trip.to);
    const back = planTrip(state, data, home)!.hours;
    diveWhileAway(back, perHour);
    adventurer.explore(back);
    // 지면 그날이 끝나 그곳에서 자고 이튿날 돌아온다
    if (!goHome()) return;
    rec.trips += 1;
  };
  // ── 전설 찾기(M8-07f) ──────────────────────────────
  /** 지금 판에서 노리는 전설 */
  let hunting: LegendDef | null = null;
  const regionOf = (def: LegendDef) =>
    (jobRules(data, def.job)?.sites(data) ?? []).find((s) => s.id === def.site);
  /** 오늘 만나러 갈 전설: 아직 못 만난 것, 또는 만날 때 버는 돈이 보통 판보다 나은 것 */
  const legendGoals = (): LegendDef[] => {
    if (!invests) return [];
    const perHour = Math.max(0, ...sites().map(siteValuePerHour).filter(Number.isFinite));
    return legendsToday(state, data).filter((def) => {
      const site = regionOf(def);
      if (!site || !isUnlocked(state, data, site.unlock)) return false;
      if (!isUnlocked(state, data, data.regionById[site.region]!.unlock)) return false;
      if (!state.stats[`legends.${def.id}`]) return true;
      const worth = legendChance(state, data, def) * data.itemById[def.item]!.basePrice * 0.8;
      return worth > perHour * data.jobById[def.job]!.hours;
    });
  };
  /** 만들어 파는 소모품: 드는 것이 없으면 사냥꾼에게서 받아 온 것을 쓴다 */
  const obtainSupply = (itemId: string, qty: number): boolean => {
    if (qty <= 0) return true;
    const def = data.supplyByItem[itemId];
    if (!def || !isUnlocked(state, data, def.unlock)) return false;
    const price = def.price * qty;
    if (state.player.money - price < RESERVE && state.bank.deposit > 0)
      act({ type: 'bank/withdraw', amount: Math.min(state.bank.deposit, price + RESERVE) });
    return buySupply(itemId, qty);
  };
  /** 준비물을 갖춘다. 못 갖추면 그날은 넘긴다 */
  const readyFor = (def: LegendDef): boolean => {
    if (!('bait' in def.how)) return true;
    const { bait } = def.how;
    return owned(bait) > 0 || obtainSupply(bait, 1);
  };
  /** 전설 하나를 노려 거푸 한다. 만났거나 시간이 다하면 끝 */
  const huntHere = (def: LegendDef, keepHours: number): boolean => {
    const { hours } = data.jobById[def.job]!;
    const met = () => state.stats[`legends.${def.id}`] ?? 0;
    const before = met();
    let played = false;
    while (
      met() === before &&
      hoursLeft(state, data) - keepHours >= hours &&
      state.clock.hour >= (def.when.fromHour ?? 0) &&
      storageFree(state, data) > 0 &&
      readyFor(def)
    ) {
      hunting = def;
      const ok = playRound({ jobId: def.job, siteId: def.site!, hours });
      hunting = null;
      if (!ok) break;
      played = true;
      rec.legendRounds += 1;
    }
    return played;
  };
  /** 다른 지역의 전설: 갈치처럼 가진 미끼만 들고 다녀온다 */
  const legendTrip = () => {
    if (state.player.regionId !== home) return;
    for (const def of legendGoals()) {
      const { region } = regionOf(def)!;
      if (region === home || !readyFor(def)) continue;
      const trip = planTrip(state, data, region);
      if (!trip || hoursLeft(state, data) < trip.hours * 2 + data.jobById[def.job]!.hours) continue;
      const pack = 'bait' in def.how ? def.how.bait : null;
      const lot = state.inventory.find((l) => l.itemId === pack);
      if (!go(region, tradeKeep(), lot ? [{ ...lot, qty: 1 }] : [])) continue;
      huntHere(def, planTrip(state, data, home)!.hours);
      sellSurplusAway(region);
      if (goHome()) rec.trips += 1;
      return;
    }
  };
  /** 이 마을의 전설: 때가 되면 다른 판보다 먼저 */
  const legendHere = (): boolean =>
    legendGoals().some(
      (def) => regionOf(def)!.region === state.player.regionId && huntHere(def, 0),
    );

  /** 운송 수단: 왕복 이익이 느는 몫과 줄어드는 시간의 값으로 회수 기간을 본다(이틀에 한 번 다닌다고 본다) */
  const tryBuyVehicle = () => {
    const now = bestTrip();
    if (!now || state.player.regionId !== home) return;
    const perHour = Math.max(0, ...sites().map(siteValuePerHour).filter(Number.isFinite));
    let best: { id: string; price: number; payback: number } | null = null;
    for (const tool of data.tools) {
      if (!tool.effects.some((e) => e.stat === STAT.cargoCapacity) || !canGet(tool)) continue;
      const real = state;
      state = withTool(state, tool.slot, tool.id);
      const next = bestTrip();
      state = real;
      if (!next) continue;
      const net = (t: { profit: number; hours: number }) =>
        Math.max(0, t.profit - perHour * t.hours);
      const gain = (net(next) - net(now)) / 2;
      if (gain <= 0) continue;
      const payback = tool.price / gain;
      if (payback <= FACILITY_PAYBACK_DAYS * paybackMul && (!best || payback < best.payback))
        best = { id: tool.id, price: tool.price, payback };
    }
    if (best) buyTool(best.id, best.price);
  };

  // ── 일꾼(M4-08): 지금 있는 지역의 일터에, 한 명 더 두는 이득으로 고용비를 열흘 안에 되찾으면 고용한다 ──
  const HIRE_PAYBACK_DAYS = 10;
  const hireAt = () => {
    if (!invests || !isWorkersUnlocked(state, data)) return;
    while (state.workers.crew.length < maxWorkers(state, data)) {
      let best: { id: string; fee: number; payback: number } | null = null;
      for (const site of data.workers.sites) {
        if (site.deprecated || site.region !== state.player.regionId) continue;
        if (site.unlock && !isUnlocked(state, data, site.unlock)) continue;
        const gain = hireGain(
          data,
          boostedSite(state, data, site),
          crewAt(state, site.id).length,
          state.clock.day,
          home,
        );
        const payback = gain > 0 ? site.hireFee / gain : Infinity;
        if (payback <= HIRE_PAYBACK_DAYS * paybackMul && (!best || payback < best.payback))
          best = { id: site.id, fee: site.hireFee, payback };
      }
      if (!best || wealth() - best.fee < RESERVE + 1000) return;
      const short = best.fee - state.player.money;
      if (short > 0) act({ type: 'bank/withdraw', amount: short });
      if (!act({ type: 'worker/hire', siteId: best.id }).some((e) => e.type === 'worker/hired'))
        return;
      rec.hired += 1;
      rec.workerCost += best.fee;
    }
  };

  // ── 매매형(M2-11): 소문을 보고 썩지 않는 물건을 사 두었다가 사건 때 팔고, 좌판 흥정으로 판다 ──
  /** 소문을 보고 사들인 물건: 물건 ID → 수량·쓴 돈·소문의 사건 날 */
  const held = new Map<string, { qty: number; cost: number; eventDay: number }>();
  /** 소문을 믿는 최소 출처 신뢰도 */
  const TRUST = 0.6;
  /** 기대 판매값에 대한 안전 여유(나눠 팔 때 값이 떨어지는 몫) */
  const TRADE_MARGIN = 1;
  const speculate = () => {
    const day = state.clock.day;
    const region = state.player.regionId;
    for (const rumor of rumorsOn(data, state.meta.seed, day)) {
      const trust = sourceReliability(data, rumor.sourceId);
      if (trust < TRUST || rumor.day <= day) continue;
      for (const p of rumor.def.prices) {
        if (p.mul <= 1) continue;
        const items =
          'item' in p
            ? [p.item]
            : data.items.filter((i) => i.category === p.category).map((i) => i.id);
        for (const itemId of items) {
          const item = data.itemById[itemId];
          if (!item || item.perish !== undefined || held.has(itemId)) continue;
          if (!isBuyable(state, data, itemId)) continue;
          // 사건 날 받을 만한 값의 기대값(헛소문이면 값이 그대로)보다 한계 단가가 싼 만큼만 산다
          const expected =
            referencePrice(state, data, region, itemId) * (trust * p.mul + (1 - trust));
          const room = Math.floor(storageFree(state, data) / Math.max(1, item.volume ?? 1));
          let qty = 0;
          while (qty < room) {
            const q = quoteBuy(state, data, itemId, qty + 1);
            if (q.lastUnit > expected * (1 - data.market.fee) * TRADE_MARGIN) break;
            if (q.cost > state.player.money + state.bank.deposit - RESERVE) break;
            qty += 1;
          }
          if (qty <= 0) continue;
          const cost = quoteBuy(state, data, itemId, qty).cost;
          if (cost > state.player.money)
            act({ type: 'bank/withdraw', amount: cost - state.player.money });
          for (const e of act({ type: 'market/buy', itemId, qty })) {
            if (e.type === 'market/bought') {
              held.set(itemId, { qty, cost: e.cost, eventDay: rumor.day });
              rec.tradeBought += e.cost;
            }
          }
        }
      }
    }
  };
  /**
   * 사 둔 물건: 사건으로 값이 오른 날 산 값 이상인 만큼 판다.
   * 사건 날이 지났는데 값이 오르지 않았으면(헛소문) 따로 두지 않고 보통 재고로 돌려 나눠 판다.
   */
  const sellHeld = () => {
    for (const [itemId, h] of [...held]) {
      const boosted = eventPriceMultiplier(data, state.meta.seed, state.clock.day, itemId) > 1;
      if (!boosted) {
        if (state.clock.day >= h.eventDay) {
          // 손익 집계: 보통 재고로 돌리는 몫은 그때 장터에 판다면 받을 값으로 친다
          rec.tradeSold += quoteSale(state, data, itemId, 0, Math.min(h.qty, heldQty(itemId))).net;
          held.delete(itemId);
        }
        continue;
      }
      const unitCost = h.cost / h.qty;
      let want = 0;
      while (want < h.qty) {
        const q = quoteSale(state, data, itemId, 0, want + 1);
        if (q.lastUnit * (1 - data.market.fee) < unitCost) break;
        want += 1;
      }
      let sold = 0;
      for (const lot of state.inventory.filter((l) => l.itemId === itemId)) {
        const n = Math.min(lot.qty, want - sold);
        if (n <= 0) break;
        for (const e of act({ type: 'market/sell', itemId, age: lot.age, qty: n })) {
          if (e.type === 'market/sold') {
            rec.incomeMarket += e.revenue;
            rec.tradeSold += e.revenue;
            sold += n;
          }
        }
      }
      const left = h.qty - sold;
      if (left <= 0) held.delete(itemId);
      else if (sold > 0) held.set(itemId, { ...h, qty: left, cost: h.cost * (left / h.qty) });
    }
  };

  /** 흥정 웃돈(장터에 팔았을 때보다 더 받은 돈)의 지수 평균. 처음에는 한 번 해 본다 */
  const haggleEma = { premium: Infinity };
  /** 지난 판들로 배운 처음 부르는 값 배율 */
  let haggleAsk = profile.haggle.ask;
  /** 마지막으로 흥정한 날. 웃돈이 작아 보여도 이만큼 지나면 다시 해 본다(감을 다시 잡는다) */
  let lastHaggleDay = -Infinity;
  const HAGGLE_RETRY_DAYS = 3;
  /** 흥정으로 판 묶음을 같은 때 장터에 팔았다면 받았을 돈 */
  const haggleMarketValue = (plan: HagglePlan, result: unknown): number => {
    const replay = replayHaggle(plan, result);
    if (!replay.ok) return 0;
    return haggleSales(replay.session).reduce(
      (n, sale) => n + quoteSale(state, data, sale.itemId, sale.age, sale.qty).net,
      0,
    );
  };
  /** 흥정 판 하나: 장터 값 × 수량이 큰 묶음부터 늘어놓는다(맡은 의뢰·사 둔 물건은 빼고) */
  const playHaggleRound = (stallId: string): boolean => {
    const job = data.jobs.haggle;
    const events = act({ type: 'job/start', jobId: job.id, zoneId: stallId });
    if (!events.some((e) => e.type === 'job/started')) return false;
    const plan = hagglePlanFor(state, data)!;
    const keep = new Set([...held.keys(), ...state.quests.active.map((q) => q.itemId)]);
    // 사업·장비 재료도 남긴다
    const display = defaultDisplay(plan).filter(
      (l) => !keep.has(l.itemId) && !builder.keeps(l.itemId) && !adventurer.keeps(l.itemId),
    );
    if (display.length === 0) {
      act({ type: 'job/cancel' });
      return false;
    }
    const rng = createRng('sim.haggle', seed, state.clock.day, state.clock.hour, profile.id);
    // 등급에 평판이 모자라면 바가지로 치는 값 아래로 부른다
    const ask = needsReputation() ? Math.min(haggleAsk, plan.gouge.ratio * 0.96) : haggleAsk;
    const result = playHaggle(plan, display, profile.haggle, rng, ask);
    const marketValue = haggleMarketValue(plan, result);
    const replay = replayHaggle(plan, result);
    if (replay.ok) haggleAsk = nextAskMul(haggleAsk, replay.session.visits, plan);
    const done = act({ type: 'job/complete', result }).find((e) => e.type === 'job/completed');
    if (done?.type !== 'job/completed') {
      act({ type: 'job/cancel' });
      return false;
    }
    const money = done.money ?? 0;
    const premium = money - marketValue;
    rec.rounds[job.id] = (rec.rounds[job.id] ?? 0) + 1;
    rec.realSeconds += profile.secondsPerRound[job.id] ?? 60;
    rec.incomeHaggle += money;
    lastHaggleDay = state.clock.day;
    rec.hagglePremium += premium;
    haggleEma.premium = Number.isFinite(haggleEma.premium)
      ? haggleEma.premium * 0.7 + premium * 0.3
      : premium;
    return true;
  };
  /** 흥정할 자리: 팔 물건이 넉넉하고, 흥정 웃돈(시간당)이 노가다 한 판의 0.8배 이상이면 */
  const haggleStall = (): string | null => {
    const job = data.jobs.haggle;
    if (bot !== 'trader' || !isUnlocked(state, data, job.unlock)) return null;
    if (hoursLeft(state, data) < job.round.hours) return null;
    const stall = job.stalls.find(
      (s) => !s.shop && s.region === state.player.regionId && isUnlocked(state, data, s.unlock),
    );
    if (!stall) return null;
    const goods = state.inventory
      .filter((l) => !isSpoiled(data, l.itemId, l.age) && !held.has(l.itemId))
      .reduce((n, l) => n + l.qty * (data.itemById[l.itemId]?.basePrice ?? 0), 0);
    if (goods < 300) return null;
    const bestJob = Math.max(0, ...sites().map(siteValuePerHour).filter(Number.isFinite));
    if (state.clock.day - lastHaggleDay >= HAGGLE_RETRY_DAYS) return stall.id;
    return haggleEma.premium / job.round.hours >= bestJob * 0.8 ? stall.id : null;
  };

  // ── 저축형(M2-11): 도구를 사지 않고 남는 돈을 모두 예금, 다음 심사비만 자유예금에 두고 정기예금으로 묶는다 ──
  const depositAll = () => {
    const amount = Math.min(state.player.money - RESERVE, depositRoom(state, data));
    if (amount > 0) act({ type: 'bank/deposit', amount });
    const term = data.bank.term;
    const longest = term.products[term.products.length - 1];
    if (!longest || !isTermUnlocked(state, data)) return;
    if (state.bank.terms.length >= term.maxAccounts) return;
    const keep = nextGrade(state, data)?.fee ?? 0;
    const lock = state.bank.deposit - keep;
    if (lock < term.minAmount) return;
    act({ type: 'bank/withdraw', amount: lock });
    act({ type: 'bank/term-open', productId: longest.id, amount: lock });
  };

  // ── 무작위형(M2-11): 하루 동안 아무 행동이나 골라 한다. 거부는 괜찮고, 불변식만 지키는지 본다 ──
  const RANDOM_ACTIONS_PER_DAY = 40;
  /** 행동 목록 순서대로의 가중치(나머지는 1): 판, 빠른 작업, 흥정, 팔기 … 승급 */
  const RANDOM_WEIGHTS = [8, 3, 3, 6, 1, 1, 1, 1, 2, 1, 1, 1, 2, 2, 3, 1];
  const randomDay = () => {
    const rng = createRng('sim.random', seed, state.clock.day, profile.id);
    const pickLot = () => rng.pick(state.inventory);
    const allSites = (): Site[] =>
      data.jobList
        .filter((job) => !isSellingJob(data, job.id) && !isCareJob(data, job.id))
        .flatMap((job) =>
          (jobRules(data, job.id)?.sites(data) ?? []).map((s) => ({
            jobId: job.id,
            siteId: s.id,
            hours: job.hours,
          })),
        );
    const moves: (() => void)[] = [
      // 노가다 한 판(열린 자리 중 아무거나, 가끔은 안 열린 자리를 시도)
      () => {
        const list = rng.chance(0.9) ? sites() : allSites();
        const site = rng.pick(list);
        if (site) playRound(site);
      },
      () => {
        const site = rng.pick(sites());
        if (!site) return;
        if (isQuickUnlocked(state, data, site.jobId) && rng.chance(0.8)) {
          if (!quickExpectation(state, data, site.jobId, site.siteId)) return;
        }
        const done = act({ type: 'job/quick', jobId: site.jobId, zoneId: site.siteId }).find(
          (e) => e.type === 'job/completed',
        );
        if (done) rec.quickRounds += 1;
      },
      () => {
        const stall = data.jobs.haggle.stalls.find(
          (s) => !s.shop && s.region === state.player.regionId,
        );
        if (stall) playHaggleRound(stall.id);
      },
      () => {
        const lot = pickLot();
        if (lot) sell(lot.itemId, lot.age, rng.int(1, lot.qty + 1));
      },
      () => {
        const item = rng.pick(data.items);
        if (item) act({ type: 'market/buy', itemId: item.id, qty: rng.int(1, 5) });
      },
      () => {
        // 시뮬 봇은 탐험을 떠나지 않으므로 탐험 준비물과 장비는 사지 않는다
        const supply = rng.pick(data.supplies.filter((s) => s.job !== data.jobs.explore.id));
        if (supply) buySupply(supply.item, rng.int(1, 3));
      },
      () => {
        const tool = rng.pick(data.tools.filter((t) => !data.slotById[t.slot]?.gear));
        if (tool) act({ type: 'tool/buy', toolId: tool.id, equip: rng.chance(0.5) });
      },
      () => {
        const id = rng.pick(state.tools.owned);
        if (id) act({ type: 'tool/equip', toolId: id });
      },
      () => act({ type: 'bank/deposit', amount: rng.int(0, Math.max(0, state.player.money)) }),
      () => act({ type: 'bank/withdraw', amount: rng.int(0, Math.max(0, state.bank.deposit)) }),
      () => {
        const product = rng.pick(data.bank.term.products);
        const amount = rng.int(0, Math.max(0, state.player.money));
        if (product) act({ type: 'bank/term-open', productId: product.id, amount });
      },
      () => {
        const term = rng.pick(state.bank.terms);
        if (term) act({ type: 'bank/term-cancel', termId: term.id });
      },
      () => {
        const offer = rng.pick(openOffers(state, data));
        if (offer) act({ type: 'quest/accept', key: offer.key });
      },
      () => {
        const quest = rng.pick(state.quests.active);
        if (!quest) return;
        if (rng.chance(0.7)) {
          const done = act({ type: 'quest/deliver', questId: quest.id }).find(
            (e) => e.type === 'quest/delivered',
          );
          if (done?.type === 'quest/delivered') {
            rec.incomeQuests += done.reward;
            rec.questsDone += 1;
          }
        } else act({ type: 'quest/abandon', questId: quest.id });
      },
      () => act({ type: 'grade/promote' }),
      // 판을 시작했다가 그만둔다(새로고침으로 끊긴 판)
      () => {
        const site = rng.pick(sites());
        if (!site) return;
        act({ type: 'job/start', jobId: site.jobId, zoneId: site.siteId });
        act({ type: 'job/cancel' });
      },
      // 길 떠나기: 가진 물건 몇 묶음을 아무 수량이나 싣는다(M4-08)
      () => {
        const to = rng.pick(data.regions);
        if (!to) return;
        const cargo = state.inventory
          .filter(() => rng.chance(0.4))
          .map((l) => ({ ...l, qty: rng.int(1, l.qty) }));
        if (act({ type: 'travel/go', to: to.id, cargo }).some((e) => e.type === 'travel/arrived'))
          rec.trips += 1;
      },
      () => {
        const site = rng.pick(data.workers.sites);
        if (!site) return;
        if (act({ type: 'worker/hire', siteId: site.id }).some((e) => e.type === 'worker/hired'))
          rec.hired += 1;
        const recipe = rng.pick(data.jobs.workshop.recipes);
        if (site.kind === 'craft' && recipe)
          act({ type: 'worker/recipe', siteId: site.id, recipeId: recipe.id });
      },
      () => {
        const worker = rng.pick(state.workers.crew);
        if (worker && rng.chance(0.3)) act({ type: 'worker/fire', workerId: worker.id });
      },
      // 아무거나 셋을 끓여 먹는다
      () => {
        const picks = [0, 1, 2].flatMap(() => {
          const l = pickLot();
          return l ? [{ itemId: l.itemId, age: l.age, quality: l.quality }] : [];
        });
        act({ type: 'cook/make', picks, result: { presses: [rng.int(0, 50), rng.int(60, 700)] } });
        const meal = state.inventory.find((l) => dishOf(data, l.itemId));
        if (meal) act({ type: 'meal/eat', ...meal });
      },
    ];
    // 노가다·팔기·승급을 자주 골라야 뒤 등급의 기능(흥정·빠른 작업·정기예금)까지 닿는다
    const weights = moves.map((_, i) => RANDOM_WEIGHTS[i] ?? 1);
    for (let k = 0; k < RANDOM_ACTIONS_PER_DAY; k++) {
      if (hoursLeft(state, data) < minHours && rng.chance(0.5)) break;
      moves[rng.weightedIndex(weights)]!();
    }
    // 무작위로 고른 행동이 판을 연 채로 남기지 않는다
    if (state.jobs.active) act({ type: 'job/cancel' });
  };

  for (let day = 1; day <= opts.days; day++) {
    if (day === opts.bankruptOnDay) {
      const broke = structuredClone(state);
      broke.player.money = 0;
      broke.bank.deposit = 0;
      broke.bank.terms = [];
      broke.inventory = [];
      broke.quests.active = [];
      state = broke;
      held.clear();
    }
    if (bot === 'random') {
      randomDay();
    } else {
      if (invests && state.player.regionId !== home) goHome();
      doHappening();
      doAffair();
      doNote();
      doFavors();
      if (invests) eatMeal();
      acceptQuests();
      if (invests) tendFarm();
      let craftedToday = 0;
      if (bot === 'trader') speculate();
      if (craftForGrade()) craftedToday += 1;
      // 등급에 우두머리만 남았으면 장사보다 먼저 도전한다
      if (onlyBossLeft()) adventurer.explore();
      legendTrip();
      tradeTrip();
      // 하루 일과: 시간이 남는 동안 가장 나아 보이는 자리에서 한 판(매매형은 하루 끝 무렵 흥정)
      const { hours: tripHours } = data.jobs.explore.round;
      while (hoursLeft(state, data) >= minHours) {
        if (legendHere()) continue;
        if (hoursLeft(state, data) < tripHours + 2 && adventurer.explore()) continue;
        if (hoursLeft(state, data) <= data.jobs.haggle.round.hours * 2) {
          const stall = haggleStall();
          if (stall && playHaggleRound(stall)) continue;
        }
        const options = sites().filter((s) => s.hours <= hoursLeft(state, data));
        if (options.length === 0) break;
        options.sort((a, b) => siteValuePerHour(b) - siteValuePerHour(a));
        if (craftedToday < CRAFT_ROUNDS_PER_DAY) {
          const craft = craftOption();
          if (
            craft &&
            craft.perHour >= siteValuePerHour(options[0]!) &&
            playCraft(craft.recipeId)
          ) {
            craftedToday += 1;
            continue;
          }
        }
        if (!playRound(options[0]!)) break;
      }
      // 노을의 밤배(M8-07e): 해가 진 뒤 한 판 더
      if (nightBoatWaits(state, data, data.jobs.fishing.id)) {
        const spots = sites().filter((s) => s.jobId === data.jobs.fishing.id);
        spots.sort((a, b) => siteValuePerHour(b) - siteValuePerHour(a));
        if (spots[0]) playRound(spots[0]);
      }
      doFavors();
      if (bot === 'labor') {
        deliverQuests();
        sellAll();
        tryPromote();
      } else {
        deliverQuests();
        fillShelf();
        if (invests && isUnlocked(state, data, data.cooking.unlock)) {
          if (bot === 'explorer') cookTreat();
          cookMeal();
          cookMeal();
        }
        prepareLegends();
        builder.evening();
        if (bot === 'trader') sellHeld();
        tendShop();
        if (invests) setGems();
        sellBalanced();
        adventurer.smith();
        adventurer.tendPets();
        tryPromote();
        // 승급이 코앞(심사비만 모자람)이면 사지 않는다. 최고 등급이면 계속 투자한다
        const block = promotionBlock(state, data);
        if (invests && (block === 'requirements-not-met' || block === 'max-grade')) {
          tryBuyTools();
          tryBuyFacility();
          tryBuyStorage();
          tryBuyVehicle();
          tryBuyDiveTool();
          // 전설을 노리는데 낚싯대가 못 버티면 넉넉할 때 마련한다(M8-07f)
          for (const def of data.legends.legends) {
            const rod = isLegendKnown(state, def) ? rodNeeded(state, data, def) : null;
            const cash = state.player.money + state.bank.deposit;
            if (rod && isUnlocked(state, data, rod.unlock) && cash > rod.price * 3)
              buyTool(rod.id, rod.price);
          }
          hireAt();
        }
        if (borrows) repayLoan();
        if (bot === 'saver') depositAll();
        else depositSurplus();
      }
    }
    closeDayYield();
    rec.earnedByDay.push(state.today.earned - luck);
    luck = 0;
    adventurer.save(state.today.earned - state.today.spent);
    rec.realSeconds += profile.dayOverheadSec;
    doNight();
    const slept = act({ type: 'day/sleep' }).find((e) => e.type === 'day/settled');
    if (slept?.type === 'day/settled') {
      rec.incomeInterest += slept.report.interest;
      rec.questsFailed += slept.report.questsFailed.length;
      rec.loanInterest += slept.report.loanInterest;
      const crew = slept.report.workers;
      if (crew) {
        rec.workerCost += crew.wage;
        for (const line of crew.sites)
          for (const m of line.made)
            rec.workerValue += m.qty * (data.itemById[m.itemId]?.basePrice ?? 0);
      }
      rec.works.dividend += slept.report.works?.dividend ?? 0;
      rec.works.upkeep += slept.report.works?.upkeep ?? 0;
      const shop = slept.report.shop;
      if (shop) {
        rec.shopDays += 1;
        rec.incomeShop += shop.revenue;
        rec.shopUpkeep += shop.rent + shop.wage;
      }
    }
    rec.netWorthByDay.push(netWorth(state, data));
    rec.legends = data.legends.legends.reduce(
      (n, l) => n + (state.stats[`legends.${l.id}`] ?? 0),
      0,
    );
    rec.levelByDay.push(selfLevel(state, data));
    rec.laborByDay.push(labor);
    for (const grade of ['rare', 'epic', 'legend']) {
      if (state.stats[`finds.${grade}`]) rec.firstFinds[grade] ??= rec.laborByDay.length;
    }
    labor = 0;
    const ending = finaleDay(state, data);
    if (ending !== null && rec.endingDay === undefined) {
      rec.endingDay = ending;
      rec.endingSeconds = rec.realSeconds;
    }
    opts.onDay?.(state);
  }
  if (opts.bankruptOnDay !== undefined) {
    const after = rec.earnedByDay.slice(opts.bankruptOnDay - 1);
    const k = after.findIndex((e) => e >= RECOVERY_INCOME);
    rec.recoveryDays = k >= 0 ? k + 1 : Infinity;
  }
  return rec;
}

function checkInvariants(state: GameState, data: GameData, action: Action, out: string[]) {
  const bad = (what: string) => {
    if (out.length < 20) out.push(`${state.clock.day}일 ${action.type}: ${what}`);
  };
  const nonNegInt = (v: number) => Number.isInteger(v) && v >= 0;
  if (!nonNegInt(state.player.money)) bad(`현금 ${state.player.money}`);
  if (!nonNegInt(state.bank.deposit)) bad(`예금 ${state.bank.deposit}`);
  for (const lot of [...state.inventory, ...Object.values(state.depots).flat()]) {
    if (!Number.isInteger(lot.qty) || lot.qty <= 0) bad(`재고 ${lot.itemId} ${lot.qty}`);
    if (!nonNegInt(lot.age)) bad(`재고 경과 ${lot.itemId} ${lot.age}`);
  }
  for (const cells of Object.values(state.market)) {
    for (const [itemId, cell] of Object.entries(cells)) {
      // 판매 압력은 사들이면(M2-06) 음수가 될 수 있다 — 유한하기만 하면 된다
      if (!Number.isFinite(cell.x) || !Number.isFinite(cell.pressure)) bad(`시세 ${itemId}`);
    }
  }
  // 먹은 음식에 따라 하루가 길어진다(약밥)
  if (
    state.clock.hour < data.game.calendar.dayStartHour ||
    state.clock.hour > dayEndOf(state, data)
  )
    bad(`시각 ${state.clock.hour}`);
  if (!Number.isFinite(netWorth(state, data))) bad('순자산 NaN');
}

/**
 * 노가다·자리별 시간당 산출 가치(기준가 합 ÷ 게임 시간) — 봇 행동·시세와 무관한 순수 비교.
 * grade 등급에서 열리는 자리마다, 시작 도구로 rounds판을 해 본다.
 */
export function jobHourly(
  data: GameData,
  profile: Profile,
  gradeId: string,
  rounds: number,
): { jobId: string; siteId: string; valuePerHour: number }[] {
  const base = createInitialState(data, { seed: 'sim.hourly', now: 0 });
  base.player.gradeId = gradeId;
  const out: { jobId: string; siteId: string; valuePerHour: number }[] = [];
  for (const job of data.jobList) {
    if (isSellingJob(data, job.id) || isCareJob(data, job.id)) continue;
    if (!isUnlocked(base, data, job.unlock)) continue;
    for (const site of jobRules(data, job.id)?.sites(data) ?? []) {
      if (!isUnlocked(base, data, site.unlock)) continue;
      let value = 0;
      for (let k = 0; k < rounds; k++) {
        const state = { ...base, meta: { ...base.meta, seed: `sim.hourly.${k}` } };
        const rng = createRng('sim.hourly', k, site.id, profile.id);
        let items: Map<string, number>;
        if (job.id === data.jobs.carry.id) {
          const plan = makeCarryPlan(state, data, site.id, 1, data.game.calendar.dayStartHour);
          value += carryPay(plan, playCarry(plan, profile.carry, rng));
          continue;
        } else if (job.id === data.jobs.fishing.id) {
          const plan = makeFishingPlan(state, data, site.id, 1, data.game.calendar.dayStartHour);
          items = fishingRewards(plan, fishingResultFor(data, plan, profile, rng));
        } else {
          const plan = makeMiningPlan(state, data, site.id, 1, data.game.calendar.dayStartHour);
          items = miningRewards(plan, miningResultFor(plan, profile, rng));
        }
        // 가끔 나오는 귀한 것은 표본에 따라 크게 흔들려서 평소에 버는 돈끼리 견준다(몫은 따로 잰다)
        for (const [itemId, qty] of items)
          if (!data.itemById[itemId]?.rarity)
            value += qty * (data.itemById[itemId]?.basePrice ?? 0);
      }
      out.push({ jobId: job.id, siteId: site.id, valuePerHour: value / rounds / job.hours });
    }
  }
  return out;
}

/** 낚싯대 단계별: 기본 낚싯대 대비 판당 기대 산출 증가와 회수 기간(하루 내내 낚시한다고 볼 때) */
export function rodPaybacks(data: GameData, profile: Profile) {
  const slot = data.jobs.fishing.toolSlot;
  const rows: {
    profile: string;
    toolId: string;
    name: string;
    price: number;
    zone: string;
    gain: number;
    payback: number;
  }[] = [];
  const roundsPerDay = data.game.calendar.dayEndHour - data.game.calendar.dayStartHour;
  for (const tool of data.tools.filter((t) => t.slot === slot && t.price > 0)) {
    const state = createInitialState(data, { seed: 'sim.payback', now: 0 });
    // 등급만으로 열리지 않는 낚싯대(먼바다)는 우두머리·마을 사업까지 마친 뒤로 본다
    const late = !('grade' in tool.unlock);
    const last = [...data.grades].sort((a, b) => b.order - a.order)[0]!.id;
    state.player.gradeId = late ? last : String((tool.unlock as { grade: string }).grade);
    if (late) {
      for (const site of data.jobs.explore.sites)
        state.explore[site.id] = { trips: 1, best: 1, dry: 0, wins: 1, tired: 0 };
      for (const p of data.works.projects.filter((x) => !x.sky))
        state.works.projects[p.id] = { paid: p.money, items: {}, startedDay: 1 - p.days };
    }
    const zones = data.jobs.fishing.zones.filter((z) => isUnlocked(state, data, z.unlock));
    let best = { zone: '', gain: -Infinity };
    for (const zone of zones) {
      let gain = 0;
      const n = 20;
      for (let k = 0; k < n; k++) {
        const s = { ...state, meta: { ...state.meta, seed: `sim.payback.${k}` } };
        const before = expectedFishingValue(data, makeFishingPlan(s, data, zone.id, 1, 8), profile);
        const trial = structuredClone(s);
        trial.tools.owned.push(tool.id);
        trial.tools.equipped[slot] = tool.id;
        const after = expectedFishingValue(
          data,
          makeFishingPlan(trial, data, zone.id, 1, 8),
          profile,
        );
        gain += (after - before) / n;
      }
      if (gain > best.gain) best = { zone: zone.name, gain };
    }
    rows.push({
      profile: profile.id,
      toolId: tool.id,
      name: tool.name,
      price: tool.price,
      zone: best.zone,
      gain: best.gain,
      payback: best.gain > 0 ? tool.price / (best.gain * roundsPerDay) : Infinity,
    });
  }
  return rows;
}
