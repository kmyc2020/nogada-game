/**
 * 경제 시뮬레이션 실행기: 봇이 게임과 같은 코어(reduce)와 같은 데이터로 하루하루를 산다.
 * 미니게임 대신 숙련 프로필의 성과 모델(model.ts)이 성과를 만들고, 코어가 그 성과를 검증·보상한다.
 */
import { isJobClosedByWeather } from '../src/core/world';
import type { GameData } from '../src/data';
import type { Action } from '../src/core/actions';
import { depositRoom, isTermUnlocked } from '../src/core/bank';
import { canDeliver, deliverableQty, openOffers } from '../src/core/quests';
import type { GameEvent } from '../src/core/events';
import { fishingPlanFor, fishingRewards, makeFishingPlan } from '../src/core/jobs/fishing';
import { makeMiningPlan, miningPlanFor, miningRewards } from '../src/core/jobs/mining';
import { carryPay, carryPlanFor, makeCarryPlan } from '../src/core/jobs/carry';
import { playCarry } from './carryBot';
import { jobRules } from '../src/core/jobs';
import { isMarketDay } from '../src/core/calendar';
import { isSpoiled, marketCell, marketDepth, referencePrice } from '../src/core/market';
import { isUnlocked, nextGrade, promotionBlock } from '../src/core/progression';
import { reduce } from '../src/core/reducer';
import { createRng } from '../src/core/rng';
import { hoursLeft, netWorth } from '../src/core/selectors';
import { storageCapacity, storageFree, storageUsed } from '../src/core/storage';
import { STAT } from '../src/core/statIds';
import { createInitialState, type GameState } from '../src/core/state';
import { expectedFishingValue, fishingResultFor, miningResultFor } from './model';
import { bestSite, estimateCache, roundValue, withItem, withTool } from './estimate';
import type { BotId, Profile } from './schema';

/** 물건을 만드는 노가다가 아니라 파는 노가다(좌판 흥정). 봇의 흥정 판매는 M2-11에서 넣는다 */
function isSellingJob(data: GameData, jobId: string): boolean {
  return jobId === data.jobs.haggle.id;
}

export interface RunOptions {
  bot: BotId;
  profile: Profile;
  seed: string;
  days: number;
}

export interface RunRecord {
  bot: BotId;
  profile: string;
  seed: string;
  /** 등급 ID → 처음 오른 날(시작 등급은 1) */
  gradeDays: Record<string, number>;
  /** 날마다(정산 전) 번 돈 */
  earnedByDay: number[];
  /** 날마다 정산 뒤 순자산 */
  netWorthByDay: number[];
  incomeMarket: number;
  /** 노가다 품삯으로 바로 받은 돈(짐 나르기 등) */
  incomeWage: number;
  incomeInterest: number;
  /** 의뢰 보수와 완료·실패 건수(M2-08) */
  incomeQuests: number;
  /** 미끼·화약에 쓴 돈 */
  spentSupplies: number;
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
}

const RESERVE = 300;
/** 균형형이 도구를 사는 회수 기간 한도(일) */
const MAX_PAYBACK_DAYS = 6;
/** 균형형이 썩지 않는 물건을 나눠 팔 때, 남은 값이 이 비율 밑이면 다음 날로 미룬다 */
const HOLD_RATIO = 0.75;
const HOLD_RATIO_MARKET_DAY = 0.6;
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
  const rec: RunRecord = {
    bot,
    profile: profile.id,
    seed,
    gradeDays: { [state.player.gradeId]: 1 },
    earnedByDay: [],
    netWorthByDay: [],
    incomeMarket: 0,
    incomeWage: 0,
    incomeInterest: 0,
    incomeQuests: 0,
    spentSupplies: 0,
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

  const act = (action: Action): GameEvent[] => {
    const r = reduce(state, action, data);
    state = r.state;
    for (const e of r.events) {
      if (e.type === 'action/rejected') {
        const key = `${action.type}:${e.reason}`;
        rec.rejections[key] = (rec.rejections[key] ?? 0) + 1;
      }
      if (e.type === 'grade/promoted') {
        rec.gradeDays[e.gradeId] = state.clock.day;
        rec.realSecondsToGrade[e.gradeId] = rec.realSeconds;
      }
    }
    checkInvariants(state, data, action, rec.invariantViolations);
    return r.events;
  };

  const sites = (): Site[] =>
    data.jobList
      .filter((job) => !isSellingJob(data, job.id))
      .filter((job) => !isJobClosedByWeather(data, state.meta.seed, state.clock.day, job.id))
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
    const depth = marketDepth(data, itemId, state.clock.day);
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
        return (carryPay(plan, { delivered: plan.boxes, drops: [] }) * 0.9) / site.hours;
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
    return v / site.hours;
  };

  const estimate = estimateCache(data, profile);
  /** 소모품을 사서 쓸 만한지: 한 판 기대 가치 증가 − 값 (투자형 봇만) */
  const buySupply = (itemId: string, qty: number) => {
    const price = data.supplyByItem[itemId]?.price ?? 0;
    if (qty <= 0 || state.player.money - price * qty < RESERVE) return false;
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
    if (bot === 'labor') return null;
    let best: { item: string; gain: number } | null = null;
    for (const b of data.jobs.fishing.baits) {
      const supply = data.supplyByItem[b.item];
      if (!supply || !isUnlocked(state, data, supply.unlock)) continue;
      const gain = estimate(state, `bait:${zoneId}:${b.item}`, () => {
        const plain = roundValue(data, state, profile, data.jobs.fishing.id, zoneId, 8);
        const baited = roundValue(data, state, profile, data.jobs.fishing.id, zoneId, 8, b.item);
        return baited - plain - supply.price;
      });
      if (gain > 0 && (!best || gain > best.gain)) best = { item: b.item, gain };
    }
    if (!best) return null;
    if (owned(best.item) === 0 && !buySupply(best.item, 1)) return null;
    return best.item;
  };
  /** 광맥 판 전에 화약을 채울지(값보다 더 캐면) */
  const stockDynamite = (layerId: string) => {
    if (bot === 'labor') return;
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

  const playRound = (site: Site) => {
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
    const got = new Map(done.items.map((i) => [i.itemId, i.qty]));
    if (done.money) {
      got.set(MONEY_KEY, done.money);
      rec.incomeWage += done.money;
    }
    for (const [itemId, qty] of got) {
      const unit = itemId === MONEY_KEY ? 1 : (data.itemById[itemId]?.basePrice ?? 0);
      rec.roundValue[site.jobId] = (rec.roundValue[site.jobId] ?? 0) + qty * unit;
    }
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

  const sell = (itemId: string, age: number, qty: number) => {
    if (qty <= 0) return;
    for (const e of act({ type: 'market/sell', itemId, age, qty })) {
      if (e.type === 'market/sold') rec.incomeMarket += e.revenue;
    }
  };

  const sellAll = () => {
    for (const lot of [...state.inventory]) {
      if (!isSpoiled(data, lot.itemId, lot.age)) sell(lot.itemId, lot.age, lot.qty);
    }
  };

  /** 균형형: 상하는 물건은 다 팔고, 썩지 않는 물건은 값이 많이 떨어지기 전까지만 판다 */
  const sellBalanced = () => {
    const holdRatio = isMarketDayToday() ? HOLD_RATIO_MARKET_DAY : HOLD_RATIO;
    // 맡은 의뢰에 쓸 몫은 남긴다(새것부터 남기도록 새 묶음부터 본다)
    const reserve: Record<string, number> = {};
    for (const quest of state.quests.active)
      reserve[quest.itemId] = (reserve[quest.itemId] ?? 0) + quest.qty;
    const lots = [...state.inventory].sort((a, b) => a.age - b.age);
    for (const lot of lots) {
      const item = data.itemById[lot.itemId];
      if (!item || isSpoiled(data, lot.itemId, lot.age)) continue;
      const keep = Math.min(lot.qty, reserve[lot.itemId] ?? 0);
      if (keep > 0) reserve[lot.itemId]! -= keep;
      const qty = lot.qty - keep;
      if (qty <= 0) continue;
      if (item.perish !== undefined) {
        sell(lot.itemId, lot.age, qty);
        continue;
      }
      const pressure = marketCell(state, state.player.regionId, lot.itemId)?.pressure ?? 0;
      const depth = marketDepth(data, lot.itemId, state.clock.day);
      // 한계 단가 비율 exp(−(Q+q−1)/D) ≥ holdRatio 인 최대 q
      const q = Math.floor(-depth * Math.log(holdRatio) - pressure + 1);
      sell(lot.itemId, lot.age, Math.min(qty, Math.max(0, q)));
    }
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
      if (tool.price <= 0 || state.tools.owned.includes(tool.id)) continue;
      if (!isUnlocked(state, data, tool.unlock)) continue;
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
      if (payback <= MAX_PAYBACK_DAYS && (!best || payback < best.payback)) {
        best = { id: tool.id, price: tool.price, payback };
      }
    }
    if (best) buyTool(best.id, best.price);
  };
  const buyTool = (toolId: string, price: number) => {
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
    if (storageUsed(state, data) < storageCapacity(state, data) * 0.7) return;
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
  const acceptQuests = () => {
    const can = producible();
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
      const expected = perRound * roundsPerDay * QUEST_ROUND_SHARE * offer.days;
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

  for (let day = 1; day <= opts.days; day++) {
    if (bot !== 'labor') acceptQuests();
    // 하루 일과: 시간이 남는 동안 가장 나아 보이는 자리에서 한 판
    while (hoursLeft(state, data) >= minHours) {
      const options = sites().filter((s) => s.hours <= hoursLeft(state, data));
      if (options.length === 0) break;
      options.sort((a, b) => siteValuePerHour(b) - siteValuePerHour(a));
      if (!playRound(options[0]!)) break;
    }
    if (bot === 'labor') {
      sellAll();
      tryPromote();
    } else {
      deliverQuests();
      sellBalanced();
      tryPromote();
      // 승급이 코앞(심사비만 모자람)이면 사지 않는다. 최고 등급이면 계속 투자한다
      const block = promotionBlock(state, data);
      if (block === 'requirements-not-met' || block === 'max-grade') {
        tryBuyTools();
        tryBuyStorage();
      }
      depositSurplus();
    }
    rec.earnedByDay.push(state.today.earned);
    rec.realSeconds += profile.dayOverheadSec;
    const slept = act({ type: 'day/sleep' }).find((e) => e.type === 'day/settled');
    if (slept?.type === 'day/settled') {
      rec.incomeInterest += slept.report.interest;
      rec.questsFailed += slept.report.questsFailed.length;
    }
    rec.netWorthByDay.push(netWorth(state, data));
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
  for (const lot of state.inventory) {
    if (!Number.isInteger(lot.qty) || lot.qty <= 0) bad(`재고 ${lot.itemId} ${lot.qty}`);
    if (!nonNegInt(lot.age)) bad(`재고 경과 ${lot.itemId} ${lot.age}`);
  }
  for (const cells of Object.values(state.market)) {
    for (const [itemId, cell] of Object.entries(cells)) {
      if (!Number.isFinite(cell.x) || !Number.isFinite(cell.pressure) || cell.pressure < 0)
        bad(`시세 ${itemId}`);
    }
  }
  const { dayStartHour, dayEndHour } = data.game.calendar;
  if (state.clock.hour < dayStartHour || state.clock.hour > dayEndHour)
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
    if (isSellingJob(data, job.id) || !isUnlocked(base, data, job.unlock)) continue;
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
        for (const [itemId, qty] of items) value += qty * (data.itemById[itemId]?.basePrice ?? 0);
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
    const grade = 'grade' in tool.unlock ? String(tool.unlock.grade) : state.player.gradeId;
    state.player.gradeId = grade;
    const gradeOrder = data.gradeById[grade]?.order ?? 1;
    const zones = data.jobs.fishing.zones.filter((z) => {
      const g = 'grade' in z.unlock ? (data.gradeById[String(z.unlock.grade)]?.order ?? 1) : 1;
      return g <= gradeOrder;
    });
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
