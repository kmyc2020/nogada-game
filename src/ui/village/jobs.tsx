/**
 * 노가다 판의 흐름(시작 → 안내 → 판 → 결과)과 창. 마을 어디서 시작해도 여기 하나로 모인다.
 * 미니게임은 성과만 돌려주고, 보상은 코어가 계산한다.
 */
import { fameTitle } from '../../core/fame';
import { levelProgress } from '../../core/growth';
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useMemo, useRef, useState } from 'preact/hooks';
import type { FoundItem, GameEvent } from '../../core/events';
import { itemUses } from '../../core/links';
import { carryPlanFor, type CarryPlan, type CarryResult } from '../../core/jobs/carry';
import { foodHeal, foodStock } from '../../core/explore';
import { divePlanFor, replayDive, type DivePlan, type DiveResult } from '../../core/jobs/dive';
import { explorePlanFor, type ExplorePlan, type ExploreResult } from '../../core/jobs/explore';
import {
  farmcarePlanFor,
  replayFarmcare,
  type FarmcarePlan,
  type FarmcareResult,
} from '../../core/jobs/farmcare';
import {
  canUseBait,
  fishingPlanFor,
  type FishingPlan,
  type FishingResult,
} from '../../core/jobs/fishing';
import {
  defaultDisplay,
  hagglePlanFor,
  lotKey,
  type HaggleLotKey,
  type HagglePlan,
  type HaggleResult,
} from '../../core/jobs/haggle';
import {
  miningPlanFor,
  replayMining,
  type MiningPlan,
  type MiningResult,
} from '../../core/jobs/mining';
import {
  replayWorkshop,
  workshopPlanFor,
  type WorkshopPlan,
  type WorkshopResult,
} from '../../core/jobs/workshop';
import { pickTreats } from '../../core/pets';
import type { CargoLot } from '../../core/region';
import { hoursLeft, itemCount } from '../../core/selectors';
import type { LegendNews } from '../../core/legends';
import type { DayReport, GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { DiveSetup } from '../../minigames/dive';
import type { ExploreSetup } from '../../minigames/explore';
import type { HaggleSetup } from '../../minigames/haggle';
import {
  appendPlayRecord,
  carryPerf,
  divePerf,
  explorePerf,
  fieldPerf,
  farmcarePerf,
  fishingPerf,
  hagglePerf,
  makePlayRecord,
  miningPerf,
  workshopPerf,
  type PlayPerf,
} from '../../store/playLog';
import {
  hasSeenGuide,
  markGuideSeen,
  readSettings,
  writeSettings,
  type ExplorePack,
} from '../../store/settings';
import type { KeyValueStore } from '../../store/storage';
import { useGame, useGameContext } from '../../store/useGame';
import { buildInfo } from '../buildInfo';
import { Dialog } from '../components/Dialog';
import { guidesOnStart, JobGuideDialog } from '../components/JobGuideDialog';
import { ScenePlayer } from '../chunks';
import { formatMoney } from '../format';
import { close } from '../router';
import { text } from '../text.ko';
import { FieldScreen } from '../field/FieldScreen';
import { meetInfo } from './meet';
import { GradeDots, gradeLook, lotGrade, lotName, Meter, type GradeLook } from './kit';

const t = text.work;
const tv = text.village;
const tf = text.fishing;
const tm = text.mining;
const tc = text.carry;
const th = text.haggle;
const tfc = text.farmcare;
const tws = text.workshop;
const te = text.explore;
const td = text.dive;

/** 지금 하고 있는 판(노가다마다 계획·성과 모양이 다르다) */
type Playing =
  | { kind: 'fishing'; plan: FishingPlan }
  | { kind: 'mining'; plan: MiningPlan }
  | { kind: 'carry'; plan: CarryPlan }
  | { kind: 'haggle'; setup: HaggleSetup }
  | { kind: 'farmcare'; plan: FarmcarePlan }
  | { kind: 'workshop'; plan: WorkshopPlan }
  | { kind: 'explore'; setup: ExploreSetup }
  | { kind: 'dive'; setup: DiveSetup };

interface RoundSummary {
  jobId: string;
  siteId: string;
  quick?: boolean;
  items: { emoji: string; label: string; qty: number; grade: GradeLook | null }[];
  /** 노가다별 판 요약(던진 횟수·곡괭이질 등) */
  details: { label: string; value: string | number; testid?: string }[];
  nothing: string;
  /** 크게 알릴 기쁜 소식(희귀 재료·우두머리) */
  cheers?: string[];
  /** 손에 넣은 귀한 것(M8-07a) */
  finds?: FoundItem[];
  /** 전설의 징조와 새로 적은 실마리(M8-07f) */
  legend?: string[];
  /** 도움말 한 줄 */
  tip?: string;
  /** 이번 판으로 얻은 경험치와 그 뒤의 레벨(M8-07b) */
  growth?: { xp: number; level: number; got: number; need: number; up: boolean } | undefined;
  /** 이번 판으로 오른 숙련 단계 */
  leveled?: string;
}

type SummaryBase = Pick<RoundSummary, 'nothing' | 'details' | 'tip'>;

/** 판을 시작할 때 함께 고르는 것(기기 설정에 남겨 새로고침 뒤에도 같은 것으로 이어 한다) */
export interface RoundChoice {
  bait?: string | null;
  /** 밤낚시로 한다(어부 3단) */
  dark?: boolean;
  display?: HaggleLotKey[];
  pack?: ExplorePack;
}

export interface Jobs {
  /** 판이 벌어졌거나 끝내지 못한 판이 있어 새로 시작할 수 없음 */
  busy: boolean;
  playing: boolean;
  start(jobId: string, siteId: string, choice?: RoundChoice): void;
  quick(jobId: string, siteId: string): void;
  /** 마을 문을 나서 필드로 간다. 못 가면 까닭이 돌아온다 */
  walkOut(fieldId: string, pack?: ExplorePack, cargo?: CargoLot[]): GameEvent[];
  openGuide(jobId: string): void;
  /** 방금 거부된 까닭 등 한 줄 알림 */
  notice: string | null;
  clearNotice(): void;
}

const JobsContext = createContext<Jobs | null>(null);

export function useJobs(): Jobs {
  const v = useContext(JobsContext);
  if (!v) throw new Error('JobsProvider가 없습니다');
  return v;
}

const coarsePointer = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** 고른 진열 중 아직 가진 것만(칸 수까지). 고른 적이 없거나 고른 것이 다 없어졌으면 값나가는 것부터 */
export function effectiveDisplay(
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

/** 먹을 것을 값싼 것 아끼지 말고 많이 차는 것부터, 화약은 있는 만큼 채운다 */
export function autoPack(state: GameState, data: GameData): Pick<ExplorePack, 'foods' | 'bombs'> {
  const { packFood, packBombs, bombItem } = data.jobs.explore.params;
  return {
    foods: foodStock(state, data)
      .flatMap((f) => Array.from({ length: Math.min(f.qty, packFood) }, () => f.itemId))
      .slice(0, packFood),
    bombs: Math.min(packBombs, itemCount(state, bombItem)),
  };
}

/** 챙기려던 것 중 지금 있는 것만. 고른 적이 없으면 알아서 채운다 */
export function fitPack(
  state: GameState,
  data: GameData,
  wanted: ExplorePack | null,
  siteId: string,
): ExplorePack {
  if (!wanted) return { ...autoPack(state, data), start: 0 };
  const { packFood, packBombs, bombItem } = data.jobs.explore.params;
  const left = new Map(foodStock(state, data).map((f) => [f.itemId, f.qty]));
  const foods = wanted.foods
    .filter((id) => {
      const n = left.get(id) ?? 0;
      left.set(id, n - 1);
      return n > 0;
    })
    .slice(0, packFood);
  return {
    foods,
    bombs: Math.max(0, Math.min(wanted.bombs, packBombs, itemCount(state, bombItem))),
    start: Math.max(0, Math.min(wanted.start, state.explore[siteId]?.best ?? 0)),
  };
}

/** 이번 길에서 만날 수 있는 동물과 건넬 먹이(창고에서 하나씩, 가방에 넣은 것은 뺀다) */
function meetInfos(
  state: GameState,
  data: GameData,
  plan: ExplorePlan,
  packed: readonly string[],
): ExploreSetup['meets'] {
  const ids = plan.stages.flat().flatMap((p) => (p.kind === 'meet' ? [p.petId] : []));
  const treats = pickTreats(state, data, ids, packed);
  return Object.fromEntries(ids.map((id) => [id, meetInfo(state, data, id, treats[id] ?? null)]));
}

const itemLooks = (data: GameData) =>
  Object.fromEntries(data.items.map((i) => [i.id, { emoji: i.emoji, name: i.name }]));

function exploreSetup(
  state: GameState,
  data: GameData,
  plan: ExplorePlan,
  wanted: ExplorePack | null,
): ExploreSetup {
  const pack = fitPack(state, data, wanted, plan.siteId);
  return {
    plan,
    combat: data.combat,
    start: pack.start,
    foods: pack.foods.map((itemId) => ({
      itemId,
      emoji: data.itemById[itemId]!.emoji,
      heal: Math.round(foodHeal(data, itemId) * plan.foodMul),
    })),
    bombs: pack.bombs,
    items: itemLooks(data),
    rare: data.trailById[plan.siteId]!.rare,
    meets: meetInfos(state, data, plan, pack.foods),
  };
}

/** 동료가 한 일: 친해짐, 더 가져온 물건, 더 받은 보수 */
function petLines(data: GameData, done: Extract<GameEvent, { type: 'job/completed' }>): string[] {
  const tp = text.village.pets;
  return [
    ...(done.met ?? []).map(({ petId, friend }) => {
      const pet = data.petById[petId]!;
      return `${pet.emoji} ${(friend ? tp.friend : tp.closer)(pet.name)}`;
    }),
    ...(done.help ?? []).map((h) => {
      const pet = data.petById[h.petId]!;
      const got = h.items.map((i) => `${data.itemById[i.itemId]!.name} ${i.qty}개`).join(', ');
      return `${pet.emoji} ${h.money > 0 ? tp.paid(pet.name, formatMoney(h.money)) : tp.brought(pet.name, got)}`;
    }),
  ];
}

/** 이름이 났을 때 알릴 말 */
export function raisedText(data: GameData, e: Extract<GameEvent, { type: 'fame/raised' }>): string {
  const field = data.fameById[e.field]!;
  const trick = field.tricks[e.tier - 1]?.name ?? null;
  return `🎉 ${text.village.plates.raised(fameTitle(data, field, e.tier)!, trick)}`;
}

/** 전설 소식: 징조, 어긋난 것, 새로 적은 실마리(M8-07f) */
export function legendLines(
  data: GameData,
  events: readonly GameEvent[],
  omen: LegendNews | undefined,
): string[] {
  const tl = text.village.legend;
  const def = omen && data.legendById[omen.legendId]!;
  return [
    ...(def ? [`✨ ${def.omen} ${omen.missed === null ? tl.closer : def.miss[omen.missed]!}`] : []),
    ...events.flatMap((e) =>
      e.type === 'legend/clue' ? [`📜 ${tl.learned(data.legendById[e.id]!.clues[e.clue]!)}`] : [],
    ),
  ];
}

type Done = Extract<GameEvent, { type: 'job/completed' }>;

const withoutFirst = ({ items, first }: Done) =>
  items
    .map((i) => ({
      ...i,
      qty: i.qty - (first?.items.find((f) => f.itemId === i.itemId)?.qty ?? 0),
    }))
    .filter((i) => i.qty > 0);

/** 하루 첫 판 덤(M8-02a) */
function firstLine(data: GameData, done: Done): string[] {
  if (!done.first) return [];
  const { items, money } = done.first;
  const got = items.map((i) => `${data.itemById[i.itemId]!.name} ${i.qty}개`);
  if (money > 0) got.push(formatMoney(money));
  return [`☀️ ${t.firstGot(got.join(', '))}`];
}

export function JobsProvider(props: {
  /** 정산 리포트처럼 판 위에 뜬 창이 있다 */
  covered: boolean;
  onReport(report: DayReport): void;
  children: ComponentChildren;
}) {
  const { game, data, store } = useGameContext();
  const active = useGame((s) => s.jobs.active);
  const outside = useGame((s) => s.fields.out !== null);
  const fishing = data.jobs.fishing;
  const mining = data.jobs.mining;
  const carry = data.jobs.carry;
  const haggle = data.jobs.haggle;
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 열린 노가다 안내: 처음 시작할 때(start에 자리) 또는 다시 보기(start 없음) */
  const [guide, setGuide] = useState<{ jobId: string; start?: string } | null>(null);
  const choice = useRef<RoundChoice>({});

  const showRejection = (events: GameEvent[]) => {
    const rejected = events.find((e) => e.type === 'action/rejected');
    if (rejected) setNotice(text.reject[rejected.reason]);
    return !!rejected;
  };

  const growthOf = (events: GameEvent[]): RoundSummary['growth'] => {
    const gained = events.find((e) => e.type === 'self/gained');
    if (gained?.type !== 'self/gained') return undefined;
    return {
      xp: gained.xp,
      ...levelProgress(game.getState(), data),
      up: events.some((e) => e.type === 'self/leveled'),
    };
  };

  /** 명성이 올랐으면 알릴 말(M8-07d) */
  const fameLines = (events: GameEvent[]): string[] => [
    ...events.flatMap((e) => (e.type === 'fame/raised' ? [raisedText(data, e)] : [])),
    ...events.flatMap((e) =>
      e.type === 'fame/gained'
        ? [`🪧 ${text.village.plates.gained(data.fameById[e.field]!.name, e.points)}`]
        : [],
    ),
  ];

  /** 숙련 단계가 올랐으면 알릴 말 */
  const leveledText = (events: GameEvent[]): string | undefined => {
    const leveled = events.find((e) => e.type === 'mastery/leveled');
    if (leveled?.type !== 'mastery/leveled') return undefined;
    const job = data.jobById[leveled.jobId]?.name ?? leveled.jobId;
    return t.masteryLeveled(job, leveled.name) + (leveled.quick ? t.masteryQuickOpen : '');
  };

  /** 빠른 작업: 미니게임 없이 최근 판 평균으로 바로 받는다 */
  const quick = (jobId: string, siteId: string) => {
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
      jobId,
      siteId,
      quick: true,
      nothing: done.money ? t.carryPaid : t.quickNothing,
      details,
      items: done.items.map(({ itemId, qty }) => {
        const item = data.itemById[itemId];
        return {
          emoji: item?.emoji ?? '📦',
          label: item?.name ?? itemId,
          qty,
          grade: lotGrade(data, { itemId }),
        };
      }),
      ...(done.finds && { finds: done.finds }),
      growth: growthOf(events),
      cheers: [...petLines(data, done), ...fameLines(events)],
      legend: legendLines(data, events, done.omen),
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
    } else if (jobId === data.jobs.dive.id) {
      const plan = divePlanFor(state, data);
      if (plan) next = { kind: 'dive', setup: { plan, items: itemLooks(data) } };
    } else if (jobId === data.jobs.explore.id) {
      const plan = explorePlanFor(state, data);
      const wanted = readSettings(store).explorePack ?? null;
      if (plan) next = { kind: 'explore', setup: exploreSetup(state, data, plan, wanted) };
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

  const start = (jobId: string, siteId: string, picked: RoundChoice = {}) => {
    choice.current = picked;
    // 처음 하는 노가다는 시작 전에 안내를 띄운다(M2-15)
    if (guidesOnStart() && !hasSeenGuide(store, jobId)) {
      setGuide({ jobId, start: siteId });
      return;
    }
    begin(jobId, siteId);
  };

  const begin = (jobId: string, siteId: string) => {
    const { display, bait, pack, dark } = choice.current;
    // 고른 진열·미끼는 남겨 두고 판을 띄울 때 읽는다(새로고침 뒤 이어 할 때도 같다)
    if (jobId === haggle.id && display) writeSettings(store, { haggleDisplay: display });
    if (jobId === data.jobs.explore.id && pack) writeSettings(store, { explorePack: pack });
    if (jobId === fishing.id && bait !== undefined) writeSettings(store, { fishingBait: bait });
    if (
      showRejection(
        game.dispatch({ type: 'job/start', jobId, zoneId: siteId, ...(dark && { dark }) }),
      )
    )
      return;
    play();
  };

  const complete = (
    result:
      | FishingResult
      | MiningResult
      | CarryResult
      | HaggleResult
      | FarmcareResult
      | WorkshopResult
      | ExploreResult
      | DiveResult,
    base: SummaryBase,
    record: { elapsedMs: number; perf: PlayPerf },
  ) => {
    setPlaying(null);
    const before = game.getState();
    const events = game.dispatch({ type: 'job/complete', result });
    if (showRejection(events)) return;
    showDone(events, before, base, record);
  };

  /** 셈이 끝난 판을 적어 두고 결과 창을 띄운다 */
  const showDone = (
    events: GameEvent[],
    before: GameState,
    base: SummaryBase,
    record: { elapsedMs: number; perf: PlayPerf },
  ) => {
    const leveled = leveledText(events);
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
        // 하루 첫 판 덤은 솜씨가 아니므로 뺀다
        items: withoutFirst(done),
        at: Date.now(),
        appVersion: buildInfo.version,
      }),
    );
    const cheers = petLines(data, done);
    const site = done.trip && data.trailById[done.trip.siteId];
    if (site && done.trip?.firstWin) cheers.push(`👑 ${site.reward.text}`);
    if (site && done.trip?.rare) {
      const rare = data.itemById[site.rare]!;
      cheers.push(`${rare.emoji} ${te.result.rare(rare.name)}`);
    }
    if (done.guest?.done)
      cheers.push(
        `💎 ${done.jobId === carry.id ? text.village.plates.guestCarry : text.village.plates.guestHaggle}`,
      );
    cheers.push(...firstLine(data, done), ...fameLines(events));
    setSummary({
      ...base,
      ...(cheers.length > 0 && { cheers }),
      legend: legendLines(data, events, done.omen),
      jobId: done.jobId,
      siteId: done.zoneId,
      ...(leveled && { leveled }),
      growth: growthOf(events),
      items: (done.sold ?? done.items).map(({ itemId, qty }) => {
        const item = data.itemById[itemId];
        return {
          emoji: item?.emoji ?? '📦',
          label: item?.name ?? itemId,
          qty,
          grade: lotGrade(data, { itemId }),
        };
      }),
      ...(done.finds && { finds: done.finds }),
    });
  };

  const finishFishing = (r: FishingResult, { elapsedMs }: { elapsedMs: number }) =>
    complete(
      r,
      {
        nothing: t.resultNothing,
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
          details: [
            { label: t.resultQuality, value: qualityName(quality), testid: 'round-quality' },
            { label: t.resultScore, value: t.careValue(score), testid: 'round-score' },
          ],
        },
        { elapsedMs, perf: workshopPerf(plan, r) },
      );
    };

  const finishExplore =
    (setup: ExploreSetup) =>
    (r: ExploreResult, { elapsedMs }: { elapsedMs: number }) =>
      complete(
        r,
        {
          nothing: te.result.nothing,
          details: [
            { label: te.result.outcome, value: te.result[r.outcome], testid: 'round-trip' },
            {
              label: te.result.reached,
              value: te.result.reachedValue(r.path.length),
              testid: 'round-reached',
            },
          ],
          ...(r.outcome === 'lost' && {
            tip:
              r.start + r.path.length === setup.plan.stages.length
                ? te.result.bossTip
                : te.result.lostTip,
          }),
        },
        { elapsedMs, perf: explorePerf(setup.plan, r) },
      );

  const finishDive =
    (plan: DivePlan) =>
    (r: DiveResult, { elapsedMs }: { elapsedMs: number }) => {
      const perf = divePerf(plan, r);
      const lost = perf.dropped + (replayDive(plan, r)?.bag.length ?? 0);
      complete(
        r,
        {
          nothing: td.result.nothing,
          details: [
            {
              label: td.result.deepest,
              value: td.result.deepestValue(perf.deepest),
              testid: 'round-deepest',
            },
            ...(lost > 0
              ? [{ label: td.result.lost, value: t.countValue(lost), testid: 'round-lost' }]
              : []),
          ],
          ...(perf.dropped > 0 && { tip: td.result.lostTip }),
        },
        { elapsedMs, perf },
      );
    };

  const walkOut = (fieldId: string, pack?: ExplorePack, cargo: CargoLot[] = []) => {
    if (pack) writeSettings(store, { explorePack: pack });
    const { foods, bombs } =
      pack ??
      fitPack(
        game.getState(),
        data,
        readSettings(store).explorePack ?? null,
        data.fieldById[fieldId]!.site,
      );
    const events = game.dispatch({ type: 'field/enter', to: fieldId, foods, bombs, cargo });
    if (game.getState().fields.out) {
      setSummary(null);
      setNotice(null);
      close();
    }
    return events;
  };

  /** 필드에서 마을로 돌아왔다 */
  const cameHome = (events: GameEvent[], before: GameState, elapsedMs: number) => {
    const done = events.find((e) => e.type === 'job/completed');
    if (done?.type !== 'job/completed') return;
    const lost = done.trip?.lost ?? false;
    const out = before.fields.out!;
    const outcome = lost ? 'lost' : 'home';
    // 오늘 발을 들인 곳
    const visited = Object.values(before.fields.days).filter(
      (d) => d.day === before.clock.day,
    ).length;
    showDone(
      events,
      before,
      {
        nothing: te.result.nothing,
        details: [
          { label: te.result.outcome, value: te.result[outcome], testid: 'round-trip' },
          { label: text.field.fights, value: out.fights, testid: 'round-fights' },
        ],
        ...(lost && { tip: te.result.lostTip }),
      },
      {
        elapsedMs,
        perf: fieldPerf(
          out,
          { outcome, places: visited, fights: out.fights },
          data.jobs.explore.params.bombItem,
        ),
      },
    );
  };

  const value = useMemo<Jobs>(
    () => ({
      busy: !!active || !!playing || outside,
      playing: !!playing || outside,
      start,
      quick,
      walkOut,
      openGuide: (jobId) => setGuide({ jobId }),
      notice,
      clearNotice: () => setNotice(null),
    }),
    [active, playing, notice, outside],
  );

  return (
    <JobsContext.Provider value={value}>
      {props.children}
      {outside && (
        <FieldScreen covered={props.covered} onHome={cameHome} onReport={props.onReport} />
      )}
      {active && !playing && !guide && (
        <Dialog label={tv.pendingTitle} testId="job-pending" onClose={() => {}}>
          <h2 class="dialog__title">
            {data.jobById[active.jobId]?.emoji} {tv.pendingTitle}
          </h2>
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
        </Dialog>
      )}
      {playing?.kind === 'fishing' && (
        <ScenePlayer
          scene={(s) => s.fishingMinigame}
          plan={playing.plan}
          title={tf.title}
          help={coarsePointer() ? tf.helpTouch : tf.helpPointer}
          labels={tf.labels}
          onFinish={finishFishing}
        />
      )}
      {playing?.kind === 'mining' && (
        <ScenePlayer
          scene={(s) => s.miningMinigame}
          plan={playing.plan}
          title={tm.title}
          help={coarsePointer() ? tm.helpTouch : tm.helpPointer}
          labels={tm.labels}
          onFinish={finishMining(playing.plan)}
        />
      )}
      {playing?.kind === 'carry' && (
        <ScenePlayer
          scene={(s) => s.carryMinigame}
          plan={playing.plan}
          title={tc.title}
          help={coarsePointer() ? tc.helpTouch : tc.helpPointer}
          labels={tc.labels}
          onFinish={finishCarry(playing.plan)}
        />
      )}
      {playing?.kind === 'haggle' && (
        <ScenePlayer
          scene={(s) => s.haggleMinigame}
          plan={playing.setup}
          title={th.title}
          help={coarsePointer() ? th.helpTouch : th.helpPointer}
          labels={th.labels}
          onFinish={finishHaggle(playing.setup)}
        />
      )}
      {playing?.kind === 'workshop' && (
        <ScenePlayer
          scene={(s) => s.workshopMinigame}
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
      {playing?.kind === 'explore' && (
        <ScenePlayer
          scene={(s) => s.exploreMinigame}
          plan={playing.setup}
          title={data.trailById[playing.setup.plan.siteId]!.name}
          help={coarsePointer() ? te.helpTouch : te.helpPointer}
          labels={{ ...text.arena.labels, ...te.labels }}
          onFinish={finishExplore(playing.setup)}
        />
      )}
      {playing?.kind === 'dive' && (
        <ScenePlayer
          scene={(s) => s.diveMinigame}
          plan={playing.setup}
          title={td.title}
          help={coarsePointer() ? td.helpTouch : td.helpPointer}
          labels={td.labels}
          onFinish={finishDive(playing.setup.plan)}
        />
      )}
      {playing?.kind === 'farmcare' && (
        <ScenePlayer
          scene={(s) => s.farmcareMinigame}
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
      {summary && !playing && !guide && !outside && (
        <SummaryDialog
          summary={summary}
          onAgain={() => {
            const { jobId, siteId, quick: wasQuick } = summary;
            setSummary(null);
            if (wasQuick) quick(jobId, siteId);
            // 탐험은 준비물을 다시 챙기게 창으로 돌아간다
            else if (jobId !== data.jobs.explore.id) start(jobId, siteId, choice.current);
          }}
          onClose={() => setSummary(null)}
        />
      )}
    </JobsContext.Provider>
  );
}

/** 귀한 것을 얻었을 때: 빛나는 카드와 쓰임새 */
function FindCard({ find }: { find: FoundItem }) {
  const { data } = useGameContext();
  const tr = text.village.rarity;
  const look = gradeLook(data, find.grade);
  const lot = { itemId: find.itemId, quality: find.quality ?? 0 };
  const uses = itemUses(data, find.itemId);
  return (
    <div class="find-card" style={{ '--grade': look.color }} data-testid="round-find">
      <span class="find-card__emoji" aria-hidden="true">
        {data.itemById[find.itemId]!.emoji}
      </span>
      <strong>{tr.got(look.name, lotName(data, lot))}</strong>
      <GradeDots grade={look} />
      {uses.length > 0 && (
        <span class="find-card__uses">
          {uses.map((u) => tr.use[u.kind](u.names.join('·'))).join(' · ')}
        </span>
      )}
    </div>
  );
}

/** 판 결과: 얻은 것을 그림으로 늘어놓는다 */
function SummaryDialog(props: { summary: RoundSummary; onAgain(): void; onClose(): void }) {
  const { summary } = props;
  const { data, game } = useGameContext();
  const enough = useGame(
    (s, d) => hoursLeft(s, d) >= (d.jobById[summary.jobId]?.hours ?? Infinity),
  );
  const pay = summary.details.find(
    (d) => d.testid === 'round-pay' || d.testid === 'round-haggle-money',
  );
  return (
    <Dialog label={t.resultTitle} testId="round-summary" onClose={props.onClose}>
      <h2 class="dialog__title">
        {data.jobById[summary.jobId]?.emoji} {t.resultTitle}
      </h2>
      {pay && (
        <p class="loot__pay" data-testid={pay.testid}>
          💰 {pay.value}
        </p>
      )}
      {summary.finds?.map((f, i) => (
        <FindCard key={i} find={f} />
      ))}
      {summary.items.length > 0 ? (
        <ul class="loot" data-testid="round-items">
          {summary.items.map((item, i) => (
            <li
              key={item.label}
              class={`loot__item${item.grade ? ' has-grade' : ''}`}
              style={{
                animationDelay: `${i * 90}ms`,
                ...(item.grade && { '--grade': item.grade.color }),
              }}
            >
              {item.grade && <GradeDots grade={item.grade} />}
              <span class="loot__emoji" aria-hidden="true">
                {item.emoji}
              </span>
              <span>{item.label}</span>
              <strong>×{item.qty}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p class="loot__none">{summary.nothing}</p>
      )}
      {summary.cheers?.map((line) => (
        <p key={line} class="notice notice--celebrate" data-testid="round-cheer">
          {line}
        </p>
      ))}
      {summary.legend?.map((line) => (
        <p key={line} class="notice notice--legend" data-testid="round-legend">
          {line}
        </p>
      ))}
      {summary.tip && <p class="notice">💡 {summary.tip}</p>}
      {summary.leveled && (
        <p class="notice notice--celebrate" data-testid="round-leveled">
          🌟 {summary.leveled}
        </p>
      )}
      {summary.growth && (
        <div class={`growth${summary.growth.up ? ' is-up' : ''}`} data-testid="round-growth">
          <strong>{text.village.mirror.chip(summary.growth.level)}</strong>
          <Meter
            value={summary.growth.got}
            max={summary.growth.need}
            label={text.village.mirror.xp}
            tone="good"
          />
          <span>{text.village.mirror.gained(summary.growth.xp)}</span>
          {summary.growth.up && (
            <p data-testid="round-level-up">
              ⭐ {text.village.mirror.up(summary.growth.level, game.getState().self.auto)}
            </p>
          )}
        </div>
      )}
      <ul class="chips">
        {summary.details
          .filter((d) => d !== pay)
          .map((d) => (
            <li key={d.label} class="chip">
              {d.label} <strong data-testid={d.testid}>{d.value}</strong>
            </li>
          ))}
      </ul>
      <div class="button-row button-row--big">
        <button
          type="button"
          class="button button--primary"
          onClick={props.onClose}
          data-testid="round-close"
          data-autofocus
        >
          {tv.done}
        </button>
        <button
          type="button"
          class="button"
          disabled={!enough}
          onClick={props.onAgain}
          data-testid="round-again"
        >
          {summary.jobId === data.jobs.explore.id ? tv.trail.again : tv.again}
        </button>
      </div>
    </Dialog>
  );
}
