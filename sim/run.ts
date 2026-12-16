/**
 * 경제 시뮬레이션 실행기: 봇이 게임과 같은 코어(reduce)와 같은 데이터로 하루하루를 산다.
 * 미니게임 대신 숙련 프로필의 성과 모델(model.ts)이 성과를 만들고, 코어가 그 성과를 검증·보상한다.
 */
import { isJobClosedByWeather } from '../src/core/world';
import type { GameData } from '../src/data';
import type { Action } from '../src/core/actions';
import { depositRoom, isTermUnlocked } from '../src/core/bank';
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
import { createInitialState, type GameState } from '../src/core/state';
import { expectedFishingValue, fishingResultFor, miningResultFor } from './model';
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
    for (const [itemId, qty] of ema) v += qty * unitValue(itemId, qty);
    return v / site.hours;
  };

  const playRound = (site: Site) => {
    const events = act({ type: 'job/start', jobId: site.jobId, zoneId: site.siteId });
    if (!events.some((e) => e.type === 'job/started')) return false;
    const rng = createRng('sim.round', seed, state.clock.day, state.clock.hour, profile.id);
    let result;
    if (site.jobId === data.jobs.fishing.id) {
      result = fishingResultFor(data, fishingPlanFor(state, data)!, profile, rng);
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
    for (const lot of [...state.inventory]) {
      const item = data.itemById[lot.itemId];
      if (!item || isSpoiled(data, lot.itemId, lot.age)) continue;
      if (item.perish !== undefined) {
        sell(lot.itemId, lot.age, lot.qty);
        continue;
      }
      const pressure = marketCell(state, state.player.regionId, lot.itemId)?.pressure ?? 0;
      const depth = marketDepth(data, lot.itemId, state.clock.day);
      // 한계 단가 비율 exp(−(Q+q−1)/D) ≥ holdRatio 인 최대 q
      const q = Math.floor(-depth * Math.log(holdRatio) - pressure + 1);
      sell(lot.itemId, lot.age, Math.min(lot.qty, Math.max(0, q)));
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

  /** 균형형: 낚싯대 다음 단계를 회수 기간이 짧으면 산다 */
  const tryBuyTools = () => {
    const slot = data.jobs.fishing.toolSlot;
    const fishingRounds = rec.rounds[data.jobs.fishing.id] ?? 0;
    const allRounds = Object.values(rec.rounds).reduce((a, b) => a + b, 0);
    if (allRounds === 0) return;
    const share = fishingRounds / allRounds;
    const zone = sites()
      .filter((s) => s.jobId === data.jobs.fishing.id)
      .sort((a, b) => siteValuePerHour(b) - siteValuePerHour(a))[0];
    if (!zone) return;
    const current = makeFishingPlan(state, data, zone.siteId, state.clock.day, state.clock.hour);
    const before = expectedFishingValue(data, current, profile);
    const candidates = data.tools.filter(
      (t) =>
        t.slot === slot &&
        !state.tools.owned.includes(t.id) &&
        isUnlocked(state, data, t.unlock) &&
        t.price > 0,
    );
    let best: { id: string; price: number; payback: number } | null = null;
    for (const tool of candidates) {
      const trial = structuredClone(state);
      trial.tools.owned.push(tool.id);
      trial.tools.equipped[slot] = tool.id;
      const after = expectedFishingValue(
        data,
        makeFishingPlan(trial, data, zone.siteId, state.clock.day, state.clock.hour),
        profile,
      );
      const roundsPerDay = data.game.calendar.dayEndHour - data.game.calendar.dayStartHour;
      const gainPerDay = (after - before) * roundsPerDay * Math.max(share, 0.25);
      if (gainPerDay <= 0) continue;
      const payback = tool.price / gainPerDay;
      if (payback <= MAX_PAYBACK_DAYS && (!best || payback < best.payback)) {
        best = { id: tool.id, price: tool.price, payback };
      }
    }
    if (!best) return;
    const cash = state.player.money + state.bank.deposit;
    if (cash - best.price < RESERVE) return;
    const need = best.price - state.player.money;
    if (need > 0) act({ type: 'bank/withdraw', amount: need });
    const bought = act({ type: 'tool/buy', toolId: best.id, equip: true });
    if (bought.some((e) => e.type === 'tool/bought')) {
      rec.toolBuys.push({ toolId: best.id, day: state.clock.day });
    }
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
  for (let day = 1; day <= opts.days; day++) {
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
      sellBalanced();
      tryPromote();
      // 승급이 코앞(심사비만 모자람)이면 사지 않는다. 최고 등급이면 계속 투자한다
      const block = promotionBlock(state, data);
      if (block === 'requirements-not-met' || block === 'max-grade') tryBuyTools();
      depositSurplus();
    }
    rec.earnedByDay.push(state.today.earned);
    rec.realSeconds += profile.dayOverheadSec;
    const slept = act({ type: 'day/sleep' }).find((e) => e.type === 'day/settled');
    if (slept?.type === 'day/settled') rec.incomeInterest += slept.report.interest;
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
