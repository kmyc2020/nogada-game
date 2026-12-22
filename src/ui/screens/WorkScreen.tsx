import { seasonOf } from '../../core/calendar';
import { useEffect, useRef, useState } from 'preact/hooks';
import { canDeliver, deliverableQuests } from '../../core/quests';
import type { GameEvent } from '../../core/events';
import {
  carryPayPerBox,
  carryPlanFor,
  type CarryPlan,
  type CarryResult,
} from '../../core/jobs/carry';
import {
  canUseBait,
  fishingPlanFor,
  type FishingPlan,
  type FishingResult,
} from '../../core/jobs/fishing';
import { storageCapacity, storageFree, storageUsed } from '../../core/storage';
import {
  miningPlanFor,
  replayMining,
  type MiningPlan,
  type MiningResult,
} from '../../core/jobs/mining';
import {
  defaultDisplay,
  haggleSlotsAt,
  hagglePlanFor,
  shopExtraCustomers,
  lotKey,
  type HaggleLotKey,
  type HagglePlan,
  type HaggleResult,
} from '../../core/jobs/haggle';
import { isSpoiled, quoteSale } from '../../core/market';
import {
  isQuickUnlocked,
  masteryLevel,
  masteryXp,
  nextMasteryLevel,
  quickExpectation,
  quickLevel,
  recentRounds,
} from '../../core/mastery';
import { isUnlocked, promotionBlock, statValue } from '../../core/progression';
import { STAT } from '../../core/statIds';
import { isJobClosedByWeather, weatherOn } from '../../core/world';
import { hoursLeft } from '../../core/selectors';
import type { GameState } from '../../core/state';
import type { Condition, GameData } from '../../data';
import { carryMinigame } from '../../minigames/carry';
import { fishingMinigame } from '../../minigames/fishing';
import { miningMinigame } from '../../minigames/mining';
import { haggleMinigame, type HaggleSetup } from '../../minigames/haggle';
import { farmcareMinigame } from '../../minigames/farmcare';
import { workshopMinigame } from '../../minigames/workshop';
import { WorkshopCard } from '../components/WorkshopCard';
import {
  replayWorkshop,
  workshopPlanFor,
  type WorkshopPlan,
  type WorkshopResult,
} from '../../core/jobs/workshop';
import {
  farmcarePlanFor,
  replayFarmcare,
  type FarmcarePlan,
  type FarmcareResult,
} from '../../core/jobs/farmcare';
import {
  appendPlayRecord,
  carryPerf,
  fishingPerf,
  hagglePerf,
  makePlayRecord,
  miningPerf,
  farmcarePerf,
  workshopPerf,
  type PlayPerf,
} from '../../store/playLog';
import { hasSeenGuide, markGuideSeen, readSettings, writeSettings } from '../../store/settings';
import type { KeyValueStore } from '../../store/storage';
import { jsonEqual, useGame, useGameContext } from '../../store/useGame';
import { buildInfo } from '../buildInfo';
import { spoilingTomorrow } from '../components/DayReportDialog';
import { FarmCard } from '../components/FarmCard';
import { guidesOnStart, JobGuideDialog } from '../components/JobGuideDialog';
import { MinigamePlayer } from '../components/MinigamePlayer';
import { ForecastLine, SeasonLine, WeatherLine } from '../components/WorldNews';
import { formatMoney } from '../format';
import { hrefOf } from '../router';
import { useOverlays } from '../uiContext';
import { text } from '../text.ko';
import { ScreenFrame } from './Screens';

const t = text.work;
const tt = text.today;
const tf = text.fishing;
const tm = text.mining;
const tc = text.carry;
const th = text.haggle;
const tfc = text.farmcare;
const tws = text.workshop;

/** 지금 하고 있는 판(노가다마다 계획·성과 모양이 다르다) */
type Playing =
  | { kind: 'fishing'; plan: FishingPlan }
  | { kind: 'mining'; plan: MiningPlan }
  | { kind: 'carry'; plan: CarryPlan }
  | { kind: 'haggle'; setup: HaggleSetup }
  | { kind: 'farmcare'; plan: FarmcarePlan }
  | { kind: 'workshop'; plan: WorkshopPlan };

interface RoundSummary {
  items: { label: string; qty: number }[];
  /** 노가다별 판 요약(던진 횟수·곡괭이질 등) */
  details: { label: string; value: string | number; testid?: string }[];
  nothing: string;
  sell: string;
  /** 물건 수 단위: 고기는 마리, 광석은 개 */
  itemText: (label: string, qty: number) => string;
}

interface SiteView {
  id: string;
  name: string;
  unlocked: boolean;
  lockLabel: string;
  /** 자리 설명(짐 일감: 상자 수·품삯) */
  detail?: string;
}

const coarsePointer = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** 열리는 조건을 읽을 수 있는 말로(등급·능력치). 모르는 조건은 '잠김' */
function lockLabel(d: GameData, unlock: Condition): string {
  const parts: string[] = [];
  const walk = (c: Condition) => {
    if ('all' in c) c.all.forEach(walk);
    else if ('grade' in c) {
      const grade = d.gradeById[c.grade];
      if (grade) parts.push(t.zoneLocked(grade.name));
    } else if ('stat' in c) {
      const stat = d.statById[c.stat];
      if (stat) parts.push(t.statLocked(stat.name, c.min, stat.unit ?? ''));
    }
  };
  walk(unlock);
  return parts.length > 0 ? parts.join(t.lockJoin) : t.locked;
}

/** 지금 있는 지역에서 하는 노가다인지(regions.json jobs) */
const jobHere = (s: GameState, d: GameData, jobId: string) =>
  !!d.regionById[s.player.regionId]?.jobs.includes(jobId);

function sitesFor(
  s: GameState,
  d: GameData,
  sites: readonly { id: string; name: string; region: string; unlock: Condition }[],
): SiteView[] {
  return sites
    .filter((z) => z.region === s.player.regionId)
    .map((z) => ({
      id: z.id,
      name: z.name,
      unlocked: isUnlocked(s, d, z.unlock),
      lockLabel: lockLabel(d, z.unlock),
    }));
}

/** 진열로 고를 수 있는 묶음(상하지 않은 것), 지금 장터 값이 비싼 것부터 */
interface SellLot extends HaggleLotKey {
  qty: number;
  label: string;
  price: number;
}

function sellLots(s: GameState, d: GameData): SellLot[] {
  return s.inventory
    .filter((l) => l.qty > 0 && !isSpoiled(d, l.itemId, l.age))
    .map((l) => {
      const item = d.itemById[l.itemId];
      return {
        itemId: l.itemId,
        age: l.age,
        quality: l.quality,
        qty: l.qty,
        label: `${item?.emoji ?? ''} ${item?.name ?? l.itemId}${
          l.quality > 0 ? ` (${d.market.quality[l.quality]?.name ?? ''})` : ''
        }`.trim(),
        price: Math.round(quoteSale(s, d, l.itemId, l.age, 1, undefined, l.quality).firstUnit),
      };
    })
    .sort((a, b) => b.price - a.price || a.age - b.age);
}

/** 고른 진열 중 아직 가진 것만(칸 수까지). 고른 적이 없거나 고른 것이 다 없어졌으면 값나가는 것부터 */
function effectiveDisplay(
  chosen: HaggleLotKey[] | null | undefined,
  lots: readonly HaggleLotKey[],
  slots: number,
  fallback: () => HaggleLotKey[],
): HaggleLotKey[] {
  const have = new Set(lots.map(lotKey));
  if (chosen) {
    const valid = chosen.filter((k) => have.has(lotKey(k))).slice(0, slots);
    if (valid.length > 0 || chosen.length === 0) return valid;
  }
  return fallback();
}

function displayFromSettings(store: KeyValueStore, plan: HagglePlan): HaggleLotKey[] {
  return effectiveDisplay(readSettings(store).haggleDisplay, plan.lots, plan.slots, () =>
    defaultDisplay(plan),
  );
}

/** 오늘 남은 시간으로 아무 노가다도 한 판 할 수 없는지 */
export function noRoundLeft(s: GameState, d: GameData): boolean {
  const shortest = Math.min(...d.jobList.map((j) => j.hours));
  return hoursLeft(s, d) < shortest;
}

/** 일터(첫 화면): 오늘 요약·잠자기, 노가다 고르기(낚시·광맥) → 한 판 → 결과 */
export function WorkScreen() {
  const { game, data, store } = useGameContext();
  const v = useGame((s, d) => {
    const rodId = s.tools.equipped[d.jobs.fishing.toolSlot];
    return {
      hoursLeft: hoursLeft(s, d),
      active: s.jobs.active,
      seasonCatches: seasonOf(d, s.clock.day)
        .catches.filter((c) => c.mul > 1)
        .map((c) => `${d.itemById[c.item]?.emoji ?? ''}${d.itemById[c.item]?.name ?? c.item}`)
        .join('·'),
      rod: rodId ? (d.toolById[rodId]?.name ?? rodId) : null,
      fishingOpen: isUnlocked(s, d, d.jobs.fishing.unlock) && jobHere(s, d, d.jobs.fishing.id),
      miningOpen: isUnlocked(s, d, d.jobs.mining.unlock) && jobHere(s, d, d.jobs.mining.id),
      zones: sitesFor(s, d, d.jobs.fishing.zones),
      layers: sitesFor(s, d, d.jobs.mining.layers).map((z) => {
        const layer = d.layerById[z.id]!;
        const p = d.jobs.mining.params;
        const size = layer.size ?? p.size;
        const strokes =
          (layer.strokes ?? p.strokes) + Math.round(statValue(s, d, STAT.miningExtraStrokes));
        return { ...z, detail: t.layerInfo(size, strokes) };
      }),
      miningGear: {
        lantern: Math.round(statValue(s, d, STAT.miningLantern)),
        helmets: Math.round(statValue(s, d, STAT.miningHelmets)),
        dynamite: s.inventory
          .filter((l) => l.itemId === d.jobs.mining.params.blastItem)
          .reduce((n, l) => n + l.qty, 0),
      },
      haggleOpen: isUnlocked(s, d, d.jobs.haggle.unlock) && jobHere(s, d, d.jobs.haggle.id),
      storageFull: storageFree(s, d) <= 0,
      storageUsed: storageUsed(s, d),
      storageCap: storageCapacity(s, d),
      baits: d.jobs.fishing.baits
        .map((b) => {
          const item = d.itemById[b.item];
          const supply = d.supplyByItem[b.item];
          const owned = s.inventory
            .filter((l) => l.itemId === b.item)
            .reduce((n, l) => n + l.qty, 0);
          return {
            id: b.item,
            label: `${item?.emoji ?? ''} ${item?.name ?? b.item}`.trim(),
            note: item?.note ?? '',
            owned,
            visible: owned > 0 || (!!supply && isUnlocked(s, d, supply.unlock)),
          };
        })
        .filter((b) => b.visible),
      fishingCasts:
        d.jobs.fishing.round.casts +
        Math.max(0, Math.round(statValue(s, d, STAT.fishingExtraCasts))),
      fishingClosed: isJobClosedByWeather(d, s.meta.seed, s.clock.day, d.jobs.fishing.id)
        ? (() => {
            const w = weatherOn(d, s.meta.seed, s.clock.day);
            return `${w.emoji} ${w.name}`;
          })()
        : null,
      // 가게 보기 자리(M3-07)는 가게 주인부터 보이고, 그 가게를 빌려야 열린다
      stalls: sitesFor(
        s,
        d,
        d.jobs.haggle.stalls.filter((st) => !st.shop || isUnlocked(s, d, st.unlock)),
      ).map((z) => {
        const shopId = d.stallById[z.id]?.shop;
        if (!shopId || s.shop.spotId === shopId) return z;
        return { ...z, unlocked: false, lockLabel: t.shopStallLocked };
      }),
      haggleSlots: Math.max(1, Math.floor(statValue(s, d, STAT.haggleSlots))),
      stallSlots: Object.fromEntries(
        d.jobs.haggle.stalls.map((st) => [st.id, haggleSlotsAt(s, d, st.id)]),
      ),
      stallCustomers: Object.fromEntries(
        d.jobs.haggle.stalls.map((st) => {
          const [lo, hi] = d.jobs.haggle.params.customers;
          const extra =
            Math.round(statValue(s, d, STAT.haggleCustomers)) + shopExtraCustomers(d, st.id);
          const a = Math.max(1, lo + extra);
          const b = Math.max(1, hi + extra);
          return [st.id, a === b ? `${a}` : `${a}~${b}`];
        }),
      ),
      sellLots: isUnlocked(s, d, d.jobs.haggle.unlock) ? sellLots(s, d) : [],
      carryOpen: isUnlocked(s, d, d.jobs.carry.unlock) && jobHere(s, d, d.jobs.carry.id),
      capacity: statValue(s, d, STAT.carryCapacity),
      errands: sitesFor(s, d, d.jobs.carry.errands).map((z) => {
        const e = d.errandById[z.id]!;
        const pay = carryPayPerBox(s, d, e.payPerBox);
        const bonus = Math.round(e.boxes * pay * d.jobs.carry.params.fullBonusRatio);
        return { ...z, detail: t.errandInfo(e.boxes, pay, bonus) };
      }),
    };
  }, jsonEqual);
  const fishing = data.jobs.fishing;
  const mining = data.jobs.mining;
  const carry = data.jobs.carry;
  const haggle = data.jobs.haggle;
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [layerId, setLayerId] = useState<string | null>(null);
  const zone = pickSite(v.zones, zoneId);
  const layer = pickSite(v.layers, layerId);
  const [errandId, setErrandId] = useState<string | null>(null);
  const errand = pickSite(v.errands, errandId);
  const [stallId, setStallId] = useState<string | null>(null);
  const [baitChoice, setBaitChoice] = useState<string | null>(
    () => readSettings(store).fishingBait ?? null,
  );
  const bait = v.baits.some((b) => b.id === baitChoice && b.owned > 0) ? baitChoice : null;
  const stall = pickSite(v.stalls, stallId);
  const [displayChoice, setDisplayChoice] = useState<HaggleLotKey[] | null>(
    () => readSettings(store).haggleDisplay ?? null,
  );
  /** 고른 자리의 진열 칸 수(가게 보기는 가게 칸 수) */
  const haggleSlots = (stall && v.stallSlots[stall]) || v.haggleSlots;
  const display = effectiveDisplay(displayChoice, v.sellLots, haggleSlots, () =>
    v.sellLots.slice(0, haggleSlots).map(({ itemId, age, quality }) => ({ itemId, age, quality })),
  );
  const toggleDisplay = (key: HaggleLotKey) => {
    const k = lotKey(key);
    const next = display.some((d) => lotKey(d) === k)
      ? display.filter((d) => lotKey(d) !== k)
      : display.length < haggleSlots
        ? [...display, { itemId: key.itemId, age: key.age, quality: key.quality }]
        : display;
    setDisplayChoice(next);
    writeSettings(store, { haggleDisplay: next });
  };
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 열린 노가다 안내: 처음 시작할 때(start에 자리) 또는 '하는 법'으로 다시 보기(start 없음) */
  const [guide, setGuide] = useState<{ jobId: string; start?: string } | null>(null);

  const showRejection = (events: GameEvent[]) => {
    const rejected = events.find((e) => e.type === 'action/rejected');
    if (rejected) setNotice(text.reject[rejected.reason]);
    return !!rejected;
  };

  /** 숙련 단계가 오르면 알린다 */
  const showLeveled = (events: GameEvent[]) => {
    const leveled = events.find((e) => e.type === 'mastery/leveled');
    if (leveled?.type !== 'mastery/leveled') return;
    const job = data.jobById[leveled.jobId]?.name ?? leveled.jobId;
    setNotice(t.masteryLeveled(job, leveled.name) + (leveled.quick ? t.masteryQuickOpen : ''));
  };

  /** 빠른 작업: 미니게임 없이 최근 판 평균으로 바로 받는다 */
  const quick = (jobId: string, siteId: string | null) => {
    if (!siteId) return;
    setNotice(null);
    const events = game.dispatch({ type: 'job/quick', jobId, zoneId: siteId });
    if (showRejection(events)) return;
    const done = events.find((e) => e.type === 'job/completed');
    if (done?.type !== 'job/completed') return;
    const details: RoundSummary['details'] = [
      { label: t.resultMethod, value: t.resultQuick, testid: 'round-quick' },
    ];
    if (done.money) {
      details.push({ label: t.resultPay, value: formatMoney(done.money), testid: 'round-pay' });
    }
    setSummary({
      nothing: done.money ? t.carryPaid : t.quickNothing,
      sell: '',
      itemText: jobId === fishing.id ? t.resultItem : t.resultItemCount,
      details,
      items: done.items.map(({ itemId, qty }) => {
        const item = data.itemById[itemId];
        return { label: `${item?.emoji ?? ''} ${item?.name ?? itemId}`.trim(), qty };
      }),
    });
  };

  /** 진행 중인 판(state.jobs.active)을 띄운다 */
  const play = () => {
    const state = game.getState();
    const jobId = state.jobs.active?.jobId;
    let next: Playing | null = null;
    if (jobId === fishing.id) {
      // 고른 미끼는 기기 설정에 남겨 두고 판을 띄울 때 읽는다(새로고침 뒤 이어 할 때도 같은 미끼)
      const chosen = readSettings(store).fishingBait ?? null;
      const plan = fishingPlanFor(
        state,
        data,
        chosen && canUseBait(state, data, chosen) ? chosen : null,
      );
      if (plan) next = { kind: 'fishing', plan };
    } else if (jobId === mining.id) {
      const plan = miningPlanFor(state, data);
      if (plan) next = { kind: 'mining', plan };
    } else if (jobId === carry.id) {
      const plan = carryPlanFor(state, data);
      if (plan) next = { kind: 'carry', plan };
    } else if (jobId === data.jobs.workshop.id) {
      const plan = workshopPlanFor(state, data);
      if (plan) next = { kind: 'workshop', plan };
    } else if (jobId === data.jobs.farmcare.id) {
      const plan = farmcarePlanFor(state, data);
      if (plan) next = { kind: 'farmcare', plan };
    } else if (jobId === haggle.id) {
      const plan = hagglePlanFor(state, data);
      if (plan) {
        const items = Object.fromEntries(
          plan.lots.map((l) => {
            const item = data.itemById[l.itemId];
            return [l.itemId, { name: item?.name ?? l.itemId, emoji: item?.emoji ?? '📦' }];
          }),
        );
        next = {
          kind: 'haggle',
          setup: { plan, display: displayFromSettings(store, plan), items },
        };
      }
    }
    if (next) {
      setSummary(null);
      setNotice(null);
      setPlaying(next);
    }
  };

  const start = (jobId: string, siteId: string | null) => {
    if (!siteId) return;
    // 처음 하는 노가다는 시작 전에 안내를 띄운다(M2-15)
    if (guidesOnStart() && !hasSeenGuide(store, jobId)) {
      setGuide({ jobId, start: siteId });
      return;
    }
    begin(jobId, siteId);
  };

  const begin = (jobId: string, siteId: string) => {
    // 흥정은 고른 진열을 남겨 두고 판을 띄울 때 읽는다(새로고침 뒤 이어 할 때도 같은 진열)
    if (jobId === haggle.id) writeSettings(store, { haggleDisplay: display });
    if (jobId === fishing.id) writeSettings(store, { fishingBait: bait });
    if (showRejection(game.dispatch({ type: 'job/start', jobId, zoneId: siteId }))) return;
    play();
  };

  const complete = (
    result:
      FishingResult | MiningResult | CarryResult | HaggleResult | FarmcareResult | WorkshopResult,
    base: Omit<RoundSummary, 'items'>,
    record: { elapsedMs: number; perf: PlayPerf },
  ) => {
    setPlaying(null);
    const before = game.getState();
    const events = game.dispatch({ type: 'job/complete', result });
    if (showRejection(events)) return;
    showLeveled(events);
    const done = events.find((e) => e.type === 'job/completed');
    if (done?.type !== 'job/completed') return;
    appendPlayRecord(
      store,
      makePlayRecord({
        before,
        toolSlot: data.jobById[done.jobId]?.toolSlot,
        jobId: done.jobId,
        siteId: done.zoneId,
        elapsedMs: record.elapsedMs,
        perf: record.perf,
        items: done.items,
        at: Date.now(),
        appVersion: buildInfo.version,
      }),
    );
    setSummary({
      ...base,
      items: (done.sold ?? done.items).map(({ itemId, qty }) => {
        const item = data.itemById[itemId];
        return { label: `${item?.emoji ?? ''} ${item?.name ?? itemId}`.trim(), qty };
      }),
    });
  };

  const finishFishing = (r: FishingResult, { elapsedMs }: { elapsedMs: number }) =>
    complete(
      r,
      {
        nothing: t.resultNothing,
        sell: t.resultSell,
        itemText: t.resultItem,
        details: [
          { label: t.resultCasts, value: r.casts, testid: 'round-casts' },
          {
            label: t.resultFails,
            value:
              r.missed + r.broke + r.escaped === 0
                ? 0
                : t.resultFailDetail(r.missed, r.broke, r.escaped),
          },
        ],
      },
      { elapsedMs, perf: fishingPerf(r) },
    );

  const finishMining =
    (plan: MiningPlan) =>
    (r: MiningResult, { elapsedMs }: { elapsedMs: number }) => {
      const replay = replayMining(plan, r.hits, r.blasts ?? []);
      const blastsUsed = replay.ok ? replay.replay.blastsUsed : 0;
      const saves = replay.ok ? replay.replay.helmetSaves.length : 0;
      const lost = replay.ok ? replay.replay.collected.length - replay.replay.kept.length : 0;
      const used = replay.ok ? replay.replay.strokesUsed : r.hits.length;
      complete(
        r,
        {
          nothing: t.miningNothing,
          sell: t.miningSell,
          itemText: t.resultItemCount,
          details: [
            {
              label: t.resultStrokes,
              value: t.strokesValue(used, plan.strokes),
              testid: 'round-strokes',
            },
            ...(replay.ok && replay.replay.rockfallAt !== null
              ? [{ label: t.resultRockfall, value: t.rockfallLost(lost), testid: 'round-rockfall' }]
              : []),
            ...(blastsUsed > 0
              ? [{ label: t.resultBlasts, value: t.countValue(blastsUsed), testid: 'round-blasts' }]
              : []),
            ...(saves > 0
              ? [{ label: t.resultHelmet, value: t.countValue(saves), testid: 'round-helmet' }]
              : []),
          ],
        },
        { elapsedMs, perf: miningPerf(plan, r) },
      );
    };

  const finishCarry =
    (plan: CarryPlan) =>
    (r: CarryResult, { elapsedMs }: { elapsedMs: number }) => {
      const perf = carryPerf(plan, r);
      complete(
        r,
        {
          nothing: perf.pay > 0 ? t.carryPaid : t.carryNothing,
          sell: '',
          itemText: t.resultItemCount,
          details: [
            {
              label: t.resultDelivered,
              value: t.deliveredValue(r.delivered, plan.boxes),
              testid: 'round-delivered',
            },
            { label: t.resultPay, value: formatMoney(perf.pay), testid: 'round-pay' },
          ],
        },
        { elapsedMs, perf },
      );
    };

  const finishHaggle =
    (setup: HaggleSetup) =>
    (r: HaggleResult, { elapsedMs }: { elapsedMs: number }) => {
      const perf = hagglePerf(setup.plan, r);
      complete(
        r,
        {
          nothing: t.haggleNothing,
          sell: t.hagglePaid,
          itemText: t.resultItemCount,
          details: [
            {
              label: t.resultHaggleMoney,
              value: formatMoney(perf.money),
              testid: 'round-haggle-money',
            },
            {
              label: t.resultCustomers,
              value: t.customersValue(perf.deals, perf.customers),
              testid: 'round-customers',
            },
          ],
        },
        { elapsedMs, perf },
      );
    };

  const finishFarmcare =
    (plan: FarmcarePlan) =>
    (r: FarmcareResult, { elapsedMs }: { elapsedMs: number }) => {
      const replay = replayFarmcare(plan, r);
      const score = replay.ok ? Math.round(replay.replay.care * 100) : 0;
      complete(
        r,
        {
          nothing: t.farmcareDone(score),
          sell: '',
          itemText: t.resultItemCount,
          details: [
            { label: t.resultCare, value: t.careValue(score), testid: 'round-care' },
            {
              label: t.resultHands,
              value: t.strokesValue(r.taps.length, plan.actions),
              testid: 'round-hands',
            },
          ],
        },
        { elapsedMs, perf: farmcarePerf(plan, r) },
      );
    };

  const qualityName = (q: number) => data.market.quality[q]?.name ?? '';
  const finishWorkshop =
    (plan: WorkshopPlan) =>
    (r: WorkshopResult, { elapsedMs }: { elapsedMs: number }) => {
      const replay = replayWorkshop(plan, r);
      const quality = replay.ok ? replay.replay.quality : 0;
      const score = replay.ok ? Math.round(replay.replay.score * 100) : 0;
      complete(
        r,
        {
          nothing: t.workshopDone(qualityName(quality)),
          sell: t.workshopDone(qualityName(quality)),
          itemText: t.resultItemCount,
          details: [
            { label: t.resultQuality, value: qualityName(quality), testid: 'round-quality' },
            { label: t.resultScore, value: t.careValue(score), testid: 'round-score' },
          ],
        },
        { elapsedMs, perf: workshopPerf(plan, r) },
      );
    };

  const free = !v.active && !playing;

  return (
    <ScreenFrame route="work">
      {notice && (
        <p class="notice" role="status" data-testid="work-notice">
          {notice}
        </p>
      )}

      {v.active && !playing && (
        <section class="card stack notice--warn" data-testid="job-pending">
          <p>{t.pending}</p>
          <div class="button-row">
            <button type="button" class="button button--primary" onClick={play}>
              {t.resume}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => showRejection(game.dispatch({ type: 'job/cancel' }))}
            >
              {t.cancel}
            </button>
          </div>
        </section>
      )}

      <TodayCard
        onSlept={() => {
          setSummary(null);
          setNotice(null);
        }}
      />

      {summary && <RoundSummaryCard summary={summary} />}

      {v.fishingOpen && (
        <section class="card stack" data-testid="job-fishing">
          <h2 class="card__title">
            {fishing.emoji} {tf.title}
          </h2>
          <p class="muted">{t.roundInfo(v.fishingCasts, fishing.round.hours)}</p>
          {v.seasonCatches && (
            <p class="muted" data-testid="fishing-season">
              {text.world.seasonCatches(v.seasonCatches)}
            </p>
          )}
          {v.fishingClosed && (
            <p class="notice notice--warn" data-testid="fishing-closed">
              {text.world.closedNotice(v.fishingClosed)}
            </p>
          )}
          <dl class="kv">
            <dt>{t.tool}</dt>
            <dd data-testid="equipped-rod">{v.rod ?? t.noTool}</dd>
          </dl>
          <SitePicker
            legend={t.zone}
            name="fishing-zone"
            sites={v.zones}
            value={zone}
            onChange={setZoneId}
          />
          {v.baits.length > 0 && (
            <fieldset class="choice" data-testid="fishing-bait">
              <legend class="field__label">{t.bait}</legend>
              <label class="choice__item">
                <input
                  type="radio"
                  name="fishing-bait"
                  checked={bait === null}
                  onChange={() => {
                    setBaitChoice(null);
                    writeSettings(store, { fishingBait: null });
                  }}
                  data-testid="bait-none"
                />
                <span class="choice__text">
                  <span>{t.noBait}</span>
                </span>
              </label>
              {v.baits.map((b) => (
                <label key={b.id} class={`choice__item${b.owned > 0 ? '' : ' is-locked'}`}>
                  <input
                    type="radio"
                    name="fishing-bait"
                    checked={bait === b.id}
                    disabled={b.owned <= 0}
                    onChange={() => {
                      setBaitChoice(b.id);
                      writeSettings(store, { fishingBait: b.id });
                    }}
                    data-testid={`bait-${b.id}`}
                  />
                  <span class="choice__text">
                    <span>
                      {b.label} · {t.baitOwned(b.owned)}
                    </span>
                    <span class="choice__detail">{b.note}</span>
                  </span>
                </label>
              ))}
              <p class="muted">{t.baitHelp}</p>
            </fieldset>
          )}
          {v.storageFull && (
            <p class="notice notice--warn" data-testid="fishing-storage-full">
              {t.storageFull(v.storageUsed, v.storageCap)}
            </p>
          )}
          {v.hoursLeft < fishing.round.hours && <p class="muted">{t.noTime}</p>}
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              disabled={
                !free ||
                zone === null ||
                v.hoursLeft < fishing.round.hours ||
                !v.rod ||
                !!v.fishingClosed ||
                v.storageFull
              }
              onClick={() => start(fishing.id, zone)}
              data-testid="fishing-start"
            >
              {t.start(fishing.round.hours)}
            </button>
          </div>
          <MasteryPanel
            jobId={fishing.id}
            siteId={zone}
            hours={fishing.round.hours}
            disabled={
              !free ||
              zone === null ||
              v.hoursLeft < fishing.round.hours ||
              !v.rod ||
              !!v.fishingClosed ||
              v.storageFull
            }
            onQuick={() => quick(fishing.id, zone)}
          />
          <HowTo testId="fishing-guide" onOpen={() => setGuide({ jobId: fishing.id })} />
        </section>
      )}

      {v.miningOpen && (
        <section class="card stack" data-testid="job-mining">
          <h2 class="card__title">
            {mining.emoji} {tm.title}
          </h2>
          <p class="muted">{t.miningRoundInfo(mining.round.hours)}</p>
          {(v.miningGear.lantern > 0 || v.miningGear.helmets > 0 || v.miningGear.dynamite > 0) && (
            <p class="muted" data-testid="mining-gear">
              {t.miningGear(
                v.miningGear.lantern,
                v.miningGear.helmets,
                Math.min(v.miningGear.dynamite, mining.params.maxBlasts),
                v.miningGear.dynamite,
              )}
            </p>
          )}
          <SitePicker
            legend={t.layer}
            name="mining-layer"
            sites={v.layers}
            value={layer}
            onChange={setLayerId}
          />
          {v.storageFull && (
            <p class="notice notice--warn" data-testid="mining-storage-full">
              {t.storageFull(v.storageUsed, v.storageCap)}
            </p>
          )}
          {v.hoursLeft < mining.round.hours && <p class="muted">{t.noTime}</p>}
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              disabled={
                !free || layer === null || v.hoursLeft < mining.round.hours || v.storageFull
              }
              onClick={() => start(mining.id, layer)}
              data-testid="mining-start"
            >
              {t.start(mining.round.hours)}
            </button>
          </div>
          <MasteryPanel
            jobId={mining.id}
            siteId={layer}
            hours={mining.round.hours}
            disabled={!free || layer === null || v.hoursLeft < mining.round.hours || v.storageFull}
            onQuick={() => quick(mining.id, layer)}
          />
          <HowTo testId="mining-guide" onOpen={() => setGuide({ jobId: mining.id })} />
        </section>
      )}

      {v.carryOpen && (
        <section class="card stack" data-testid="job-carry">
          <h2 class="card__title">
            {carry.emoji} {tc.title}
          </h2>
          <p class="muted">{t.carryRoundInfo(carry.round.hours)}</p>
          <p class="muted" data-testid="carry-capacity">
            {t.capacity(v.capacity)}
          </p>
          <SitePicker
            legend={t.errand}
            name="carry-errand"
            sites={v.errands}
            value={errand}
            onChange={setErrandId}
          />
          {v.hoursLeft < carry.round.hours && <p class="muted">{t.noTime}</p>}
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              disabled={!free || errand === null || v.hoursLeft < carry.round.hours}
              onClick={() => start(carry.id, errand)}
              data-testid="carry-start"
            >
              {t.start(carry.round.hours)}
            </button>
          </div>
          <MasteryPanel
            jobId={carry.id}
            siteId={errand}
            hours={carry.round.hours}
            disabled={!free || errand === null || v.hoursLeft < carry.round.hours}
            onQuick={() => quick(carry.id, errand)}
          />
          <HowTo testId="carry-guide" onOpen={() => setGuide({ jobId: carry.id })} />
        </section>
      )}

      {v.haggleOpen && (
        <section class="card stack" data-testid="job-haggle">
          <h2 class="card__title">
            {haggle.emoji} {th.title}
          </h2>
          <p class="muted">{t.haggleRoundInfo(haggle.round.hours)}</p>
          <p class="muted" data-testid="haggle-slots">
            {t.haggleSlots(
              haggleSlots,
              (stall && v.stallCustomers[stall]) || Object.values(v.stallCustomers)[0] || '',
            )}
          </p>
          <SitePicker
            legend={t.stall}
            name="haggle-stall"
            sites={v.stalls}
            value={stall}
            onChange={setStallId}
          />
          <DisplayPicker
            lots={v.sellLots}
            display={display}
            slots={haggleSlots}
            onToggle={toggleDisplay}
          />
          {v.hoursLeft < haggle.round.hours && <p class="muted">{t.noTime}</p>}
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              disabled={
                !free || stall === null || display.length === 0 || v.hoursLeft < haggle.round.hours
              }
              onClick={() => start(haggle.id, stall)}
              data-testid="haggle-start"
            >
              {t.start(haggle.round.hours)}
            </button>
          </div>
          <MasteryPanel jobId={haggle.id} siteId={stall} hours={haggle.round.hours} />
          <HowTo testId="haggle-guide" onOpen={() => setGuide({ jobId: haggle.id })} />
        </section>
      )}

      <WorkshopCard
        busy={!free}
        onStart={(recipeId) => start(data.jobs.workshop.id, recipeId)}
        onGuide={() => setGuide({ jobId: data.jobs.workshop.id })}
      />

      <FarmCard
        busy={!free}
        onCare={(fieldId) => start(data.jobs.farmcare.id, fieldId)}
        onGuide={() => setGuide({ jobId: data.jobs.farmcare.id })}
      />

      {playing?.kind === 'fishing' && (
        <MinigamePlayer
          module={fishingMinigame}
          plan={playing.plan}
          title={tf.title}
          help={coarsePointer() ? tf.helpTouch : tf.helpPointer}
          labels={tf.labels}
          onFinish={finishFishing}
        />
      )}
      {playing?.kind === 'mining' && (
        <MinigamePlayer
          module={miningMinigame}
          plan={playing.plan}
          title={tm.title}
          help={coarsePointer() ? tm.helpTouch : tm.helpPointer}
          labels={tm.labels}
          onFinish={finishMining(playing.plan)}
        />
      )}
      {playing?.kind === 'carry' && (
        <MinigamePlayer
          module={carryMinigame}
          plan={playing.plan}
          title={tc.title}
          help={coarsePointer() ? tc.helpTouch : tc.helpPointer}
          labels={tc.labels}
          onFinish={finishCarry(playing.plan)}
        />
      )}
      {playing?.kind === 'haggle' && (
        <MinigamePlayer
          module={haggleMinigame}
          plan={playing.setup}
          title={th.title}
          help={coarsePointer() ? th.helpTouch : th.helpPointer}
          labels={th.labels}
          onFinish={finishHaggle(playing.setup)}
        />
      )}
      {playing?.kind === 'workshop' && (
        <MinigamePlayer
          module={workshopMinigame}
          plan={playing.plan}
          title={tws.title}
          help={coarsePointer() ? tws.helpTouch : tws.helpPointer}
          labels={{
            ...tws.labels,
            ...Object.fromEntries(data.market.quality.map((q, i) => [`q${i}`, q.name])),
          }}
          onFinish={finishWorkshop(playing.plan)}
        />
      )}
      {playing?.kind === 'farmcare' && (
        <MinigamePlayer
          module={farmcareMinigame}
          plan={playing.plan}
          title={tfc.title}
          help={coarsePointer() ? tfc.helpTouch : tfc.helpPointer}
          labels={tfc.labels}
          onFinish={finishFarmcare(playing.plan)}
        />
      )}
      {guide && (
        <JobGuideDialog
          jobId={guide.jobId}
          emoji={data.jobById[guide.jobId]?.emoji ?? ''}
          onClose={() => {
            if (guide.start !== undefined) markGuideSeen(store, guide.jobId);
            setGuide(null);
          }}
          {...(guide.start !== undefined && {
            onStart: () => {
              const { jobId, start: siteId } = guide;
              markGuideSeen(store, jobId);
              setGuide(null);
              if (siteId !== undefined) begin(jobId, siteId);
            },
          })}
        />
      )}
    </ScreenFrame>
  );
}

/** 기대 수량 표시: 소수 첫째 자리까지 */
const approx = (n: number) => Math.round(n * 10) / 10;

/**
 * 숙련 줄과 빠른 작업(M2-09). 숙련 단계·다음 단계까지 남은 판,
 * 빠른 작업이 있는 노가다면 고른 자리의 기대 보상과 버튼을 보여 준다.
 */
function MasteryPanel(props: {
  jobId: string;
  siteId: string | null;
  hours: number;
  /** 빠른 작업이 없는 노가다(흥정)는 넘기지 않는다 */
  disabled?: boolean;
  onQuick?(): void;
}) {
  const { jobId, siteId } = props;
  const m = useGame((s, d) => {
    const level = masteryLevel(s, d, jobId);
    const levels = d.masteryLevelsByJob[jobId] ?? [];
    const next = nextMasteryLevel(s, d, jobId);
    const xp = masteryXp(s, jobId);
    const quickAt = quickLevel(d, jobId);
    const expect = siteId ? quickExpectation(s, d, jobId, siteId) : null;
    return {
      xp,
      name: level > 0 ? levels[level - 1]!.name : null,
      next: next ? { name: next.name, rounds: next.xp - xp } : null,
      quickAt: quickAt ? { name: quickAt.name, xp: quickAt.xp } : null,
      quickOpen: isQuickUnlocked(s, d, jobId),
      recent: siteId ? recentRounds(s, jobId, siteId).length : 0,
      expect: expect
        ? {
            items: [...expect.items]
              .filter(([, qty]) => qty >= 0.05)
              .map(([itemId, qty]) => {
                const item = d.itemById[itemId];
                return {
                  label: `${item?.emoji ?? ''} ${item?.name ?? itemId}`.trim(),
                  qty: approx(qty),
                };
              }),
            money: Math.floor(expect.money),
          }
        : null,
    };
  }, jsonEqual);
  const { data } = useGameContext();
  const { ratio, minRecent } = data.mastery.quick;
  return (
    <div class="stack mastery" data-testid={`mastery-${jobId}`}>
      <p data-testid="mastery-level">
        <strong>{t.mastery}</strong> {t.masteryValue(m.name ?? t.masteryNone, m.xp)}
        {' · '}
        {m.next ? t.masteryNext(m.next.name, m.next.rounds) : t.masteryMax}
      </p>
      {m.name === null && <p class="muted">{t.masteryHelp}</p>}
      {m.quickAt && !m.quickOpen && (
        <p class="muted" data-testid="quick-locked">
          {t.quickLocked(m.quickAt.name, m.quickAt.xp)}
        </p>
      )}
      {m.quickAt && m.quickOpen && props.onQuick && (
        <>
          {m.expect ? (
            <>
              <p class="muted" data-testid="quick-preview">
                {t.quickPreview(m.recent, Math.round(ratio * 100))}{' '}
                {[
                  ...m.expect.items.map((i) => t.quickExpect(i.label, i.qty)),
                  ...(m.expect.money > 0 ? [t.quickMoney(formatMoney(m.expect.money))] : []),
                ].join(' · ') || t.quickNothing}
              </p>
              <div class="button-row">
                <button
                  type="button"
                  class="button"
                  disabled={!!props.disabled}
                  onClick={props.onQuick}
                  data-testid={`quick-${jobId}`}
                >
                  {t.quick(props.hours)}
                </button>
              </div>
            </>
          ) : (
            <p class="muted" data-testid="quick-need">
              {t.quickNeedRecent(m.recent, minRecent)}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** 흥정 진열 고르기: 가진 묶음마다 체크 상자(칸이 차면 나머지는 잠김) */
function DisplayPicker(props: {
  lots: SellLot[];
  display: HaggleLotKey[];
  slots: number;
  onToggle(key: HaggleLotKey): void;
}) {
  const chosen = new Set(props.display.map(lotKey));
  const full = props.display.length >= props.slots;
  if (props.lots.length === 0) {
    return (
      <p class="muted" data-testid="display-empty">
        {t.displayEmpty}
      </p>
    );
  }
  return (
    <fieldset class="choice" data-testid="haggle-display">
      <legend class="field__label">{t.displayLegend(props.display.length, props.slots)}</legend>
      {props.lots.map((lot) => {
        const k = lotKey(lot);
        const on = chosen.has(k);
        return (
          <label key={k} class={`choice__item${!on && full ? ' is-locked' : ''}`}>
            <input
              type="checkbox"
              checked={on}
              disabled={!on && full}
              onChange={() => props.onToggle(lot)}
              data-testid={`display-${lot.itemId}-${lot.age}`}
            />
            <span class="choice__text">
              <span>
                {t.displayLot(
                  lot.label,
                  lot.qty,
                  lot.age > 0 ? text.market.age(lot.age) : '',
                  lot.price,
                )}
              </span>
            </span>
          </label>
        );
      })}
      {props.display.length === 0 && <p class="muted">{t.displayNeed}</p>}
    </fieldset>
  );
}

/** 고른 자리가 열려 있으면 그것, 아니면 처음 열린 자리 */
function pickSite(sites: SiteView[], chosen: string | null): string | null {
  if (chosen && sites.some((z) => z.id === chosen && z.unlocked)) return chosen;
  return sites.find((z) => z.unlocked)?.id ?? null;
}

function SitePicker(props: {
  legend: string;
  name: string;
  sites: SiteView[];
  value: string | null;
  onChange(id: string): void;
}) {
  return (
    <fieldset class="choice">
      <legend class="field__label">{props.legend}</legend>
      {props.sites.map((z) => (
        <label key={z.id} class={`choice__item${z.unlocked ? '' : ' is-locked'}`}>
          <input
            type="radio"
            name={props.name}
            value={z.id}
            checked={props.value === z.id}
            disabled={!z.unlocked}
            onChange={() => props.onChange(z.id)}
          />
          <span class="choice__text">
            <span>{z.name}</span>
            {z.detail && <span class="choice__detail">{z.detail}</span>}
            {z.detail && !z.unlocked && <span class="choice__detail">{z.lockLabel}</span>}
          </span>
          {!z.detail && !z.unlocked && <span class="muted">{z.lockLabel}</span>}
        </label>
      ))}
    </fieldset>
  );
}

/** 노가다 카드의 '하는 법': 시작 전 안내 창을 다시 연다 */
function HowTo({ testId, onOpen }: { testId: string; onOpen(): void }) {
  return (
    <div class="button-row">
      <button type="button" class="button" onClick={onOpen} data-testid={testId}>
        {t.howTo}
      </button>
    </div>
  );
}

function RoundSummaryCard({ summary }: { summary: RoundSummary }) {
  const ref = useRef<HTMLElement>(null);
  // 판을 시작한 카드는 아래쪽에 있을 수 있다: 결과가 보이도록 끌어올린다
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'start' });
  }, [summary]);
  return (
    <section ref={ref} class="card stack round-summary" data-testid="round-summary" role="status">
      <h2 class="card__title">{t.resultTitle}</h2>
      {summary.items.length === 0 ? (
        <p>{summary.nothing}</p>
      ) : (
        <ul class="plain-list" data-testid="round-items">
          {summary.items.map((item) => (
            <li key={item.label}>{summary.itemText(item.label, item.qty)}</li>
          ))}
        </ul>
      )}
      <dl class="kv">
        {summary.details.map((d) => [
          <dt key={`${d.label}-t`}>{d.label}</dt>,
          <dd key={`${d.label}-d`} data-testid={d.testid}>
            {d.value}
          </dd>,
        ])}
      </dl>
      {summary.items.length > 0 && summary.sell && <p class="muted">{summary.sell}</p>}
    </section>
  );
}

/** 오늘 카드: 남은 시간·오늘 수입과 지출·할 일 힌트·잠자기(남은 시간이 있으면 한 번 더 묻는다) */
function TodayCard({ onSlept }: { onSlept(): void }) {
  const { game, data } = useGameContext();
  const overlays = useOverlays();
  const [confirming, setConfirming] = useState(false);
  const v = useGame((s, d) => {
    const sellable = s.inventory
      .filter((lot) => !isSpoiled(d, lot.itemId, lot.age))
      .reduce((n, lot) => n + lot.qty, 0);
    return {
      day: s.clock.day,
      seed: s.meta.seed,
      hoursLeft: hoursLeft(s, d),
      earned: s.today.earned,
      spent: s.today.spent,
      busy: !!s.jobs.active,
      hasReport: !!s.lastReport,
      sellable,
      spoilSoon: spoilingTomorrow(s, d),
      promotable: promotionBlock(s, d) === null,
      noRound: noRoundLeft(s, d),
      questReady: deliverableQuests(s, d).length,
      questDue: s.quests.active.filter((q) => q.dueDay <= s.clock.day && !canDeliver(s, d, q))
        .length,
    };
  }, jsonEqual);
  const { dayStartHour, dayEndHour } = data.game.calendar;
  const total = dayEndHour - dayStartHour;
  const dayOver = v.noRound;

  const sleep = () => {
    setConfirming(false);
    const events = game.dispatch({ type: 'day/sleep' });
    const settled = events.find((e) => e.type === 'day/settled');
    if (settled?.type !== 'day/settled') return;
    onSlept();
    overlays.openReport(settled.report);
  };

  return (
    <section class={`card stack${dayOver ? ' notice--warn' : ''}`} data-testid="today">
      <h2 class="card__title">{tt.title(v.day)}</h2>
      <div class="progress-line">
        <div class="row">
          <span>{tt.hours}</span>
          <span data-testid="today-hours">{tt.hoursValue(v.hoursLeft, total)}</span>
        </div>
        <progress class="progress" max={total} value={v.hoursLeft} aria-label={tt.hours} />
      </div>
      <SeasonLine data={data} day={v.day} />
      <WeatherLine data={data} seed={v.seed} day={v.day} />
      <ForecastLine data={data} seed={v.seed} day={v.day} />
      <dl class="kv">
        <dt>{tt.earned}</dt>
        <dd data-testid="today-earned">{formatMoney(v.earned)}</dd>
        <dt>{tt.spent}</dt>
        <dd>{formatMoney(v.spent)}</dd>
      </dl>
      {(v.spoilSoon > 0 ||
        v.sellable > 0 ||
        v.promotable ||
        v.questReady > 0 ||
        v.questDue > 0) && (
        <ul class="today__hints" data-testid="today-hints">
          {v.spoilSoon > 0 && (
            <li>
              <a href={hrefOf('market')}>{tt.hintSpoil(v.spoilSoon)}</a>
            </li>
          )}
          {v.spoilSoon === 0 && v.sellable > 0 && (
            <li>
              <a href={hrefOf('market')}>{tt.hintSell(v.sellable)}</a>
            </li>
          )}
          {v.questReady > 0 && (
            <li>
              <a href={hrefOf('town')}>{tt.hintQuestReady(v.questReady)}</a>
            </li>
          )}
          {v.questDue > 0 && (
            <li>
              <a href={hrefOf('town')}>{tt.hintQuestDue(v.questDue)}</a>
            </li>
          )}
          {v.promotable && (
            <li>
              <a href={hrefOf('town')}>{tt.hintPromote}</a>
            </li>
          )}
        </ul>
      )}
      {dayOver ? <p>{tt.dayOver}</p> : <p class="muted">{tt.sleepHelp(dayStartHour)}</p>}
      {confirming ? (
        <div class="stack confirm-box" data-testid="sleep-confirm">
          <p>
            <strong>{tt.sleepConfirm(v.hoursLeft)}</strong>
          </p>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={sleep}
              data-testid="sleep-yes"
            >
              {tt.sleepYes}
            </button>
            <button type="button" class="button" onClick={() => setConfirming(false)}>
              {tt.sleepNo}
            </button>
          </div>
        </div>
      ) : (
        <div class="button-row">
          <button
            type="button"
            class={`button${dayOver ? ' button--primary' : ''}`}
            disabled={v.busy}
            onClick={() => (dayOver ? sleep() : setConfirming(true))}
            data-testid="sleep"
          >
            {tt.sleep}
          </button>
          {v.hasReport && (
            <button
              type="button"
              class="button"
              onClick={() => {
                const report = game.getState().lastReport;
                if (report) overlays.openReport(report);
              }}
              data-testid="last-report"
            >
              {tt.lastReport}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
