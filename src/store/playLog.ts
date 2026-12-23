/**
 * 플레이 기록: 판마다 걸린 시간과 성과를 이 기기에만 남긴다(PLAN M1-17).
 * 시뮬레이터 성과 모델(sim/profiles.json)을 실제 플레이에 맞춰 보정하는 데 쓴다.
 * 저장과 별개이며 내보내기 파일에 들어가지 않는다. 서버로 보내지 않는다.
 */
import {
  startDive,
  stepDive,
  type DiveMove,
  type DivePlan,
  type DiveResult,
} from '../core/jobs/dive';
import { carryPay, type CarryPlan, type CarryResult } from '../core/jobs/carry';
import type { ExplorePlan, ExploreResult } from '../core/jobs/explore';
import type { FishingResult } from '../core/jobs/fishing';
import { replayHaggle, type HagglePlan, type HaggleResult } from '../core/jobs/haggle';
import { replayMining, type MiningPlan, type MiningResult } from '../core/jobs/mining';
import { replayFarmcare, type FarmcarePlan, type FarmcareResult } from '../core/jobs/farmcare';
import { replayWorkshop, type WorkshopPlan, type WorkshopResult } from '../core/jobs/workshop';
import type { Outing } from '../core/field';
import type { GameState } from '../core/state';
import { KEY_PREFIX, type KeyValueStore } from './storage';

export const PLAY_LOG_KEY = `${KEY_PREFIX}playlog`;
/** 기록 개수 상한(오래된 것부터 지운다) */
export const PLAY_LOG_LIMIT = 500;
export const PLAY_LOG_VERSION = 1;

export interface FishingPerf {
  kind: 'fishing';
  casts: number;
  caught: number;
  missed: number;
  broke: number;
  escaped: number;
  /** 잡은 고기마다 던진 거리(0~1, 소수 둘째 자리) */
  distances: number[];
}

export interface MiningPerf {
  kind: 'mining';
  strokes: number;
  strokesUsed: number;
  /** 판에 묻힌 광석 칸 수 */
  oreCells: number;
  collected: number;
  kept: number;
  rockfall: boolean;
  /** 쓴 화약·안전모가 막은 낙석(M2-03, 없으면 0) */
  blastsUsed?: number;
  helmetSaves?: number;
}

export interface CarryPerf {
  kind: 'carry';
  boxes: number;
  delivered: number;
  pay: number;
}

export interface HagglePerf {
  kind: 'haggle';
  customers: number;
  /** 판 손님·떠난 손님·보낸 손님 수 */
  deals: number;
  walkouts: number;
  passed: number;
  /** 부르기 횟수 */
  offers: number;
  money: number;
  /** 판 물건의 장터 값 합(손님이 왔을 때 값, 반올림) */
  marketValue: number;
  /** 판 값 합 ÷ 판 손님의 숨은 지불 의사 합(흥정 솜씨, 0~1) */
  wtpShare: number;
}

export interface DivePerf {
  kind: 'dive';
  /** 움직인 횟수와 물 위로 가져온 수 */
  moves: number;
  kept: number;
  /** 숨이 다해 놓친 수 */
  dropped: number;
  /** 가장 깊이 들어간 줄 */
  deepest: number;
}

export interface FarmcarePerf {
  kind: 'farmcare';
  actions: number;
  /** 쓴 손 수 */
  used: number;
  /** 돌봄 점수 0~1 */
  care: number;
}

export interface WorkshopPerf {
  kind: 'workshop';
  recipeId: string;
  turns: number;
  /** 공정 점수 0~1과 품질 단계 */
  score: number;
  quality: number;
}

export interface ExplorePerf {
  kind: 'explore';
  outcome: ExploreResult['outcome'];
  /** 출발한 갈림길과 지나온 곳 수 */
  start: number;
  places: number;
  /** 이긴 싸움 수 */
  fights: number;
  foods: number;
  bombs: number;
}

export type PlayPerf =
  | FishingPerf
  | MiningPerf
  | CarryPerf
  | HagglePerf
  | FarmcarePerf
  | WorkshopPerf
  | ExplorePerf
  | DivePerf;

export interface PlayRecord {
  v: number;
  /** 실제 시각(ms) */
  at: number;
  appVersion: string;
  jobId: string;
  siteId: string;
  day: number;
  hour: number;
  gradeId: string;
  /** 장착 도구(낚싯대 등). 도구가 없는 노가다는 null */
  toolId: string | null;
  /** 판이 흐른 시간(ms, 일시정지 제외) */
  elapsedMs: number;
  /** 디버그 기능을 쓴 저장에서 한 판인지 */
  debug: boolean;
  perf: PlayPerf;
  items: { itemId: string; qty: number }[];
}

export function fishingPerf(r: FishingResult): FishingPerf {
  return {
    kind: 'fishing',
    casts: r.casts,
    caught: r.catches.length,
    missed: r.missed,
    broke: r.broke,
    escaped: r.escaped,
    distances: r.catches.map((c) => Math.round(c.distance * 100) / 100),
  };
}

export function miningPerf(plan: MiningPlan, r: MiningResult): MiningPerf {
  const oreCells = plan.cells.filter((c) => c.ore !== null).length;
  const replay = replayMining(plan, r.hits, r.blasts ?? []);
  if (!replay.ok) {
    return {
      kind: 'mining',
      strokes: plan.strokes,
      strokesUsed: r.hits.length,
      oreCells,
      collected: 0,
      kept: 0,
      rockfall: false,
    };
  }
  const { strokesUsed, collected, kept, rockfallAt, blastsUsed, helmetSaves } = replay.replay;
  return {
    kind: 'mining',
    strokes: plan.strokes,
    strokesUsed,
    oreCells,
    collected: collected.length,
    kept: kept.length,
    rockfall: rockfallAt !== null,
    blastsUsed,
    helmetSaves: helmetSaves.length,
  };
}

export function explorePerf(plan: ExplorePlan, r: ExploreResult): ExplorePerf {
  const count = (bomb: boolean) =>
    r.used.reduce((n, u) => n + ((u.itemId === plan.bombItem) === bomb ? u.qty : 0), 0);
  return {
    kind: 'explore',
    outcome: r.outcome,
    start: r.start,
    places: r.path.length,
    fights: r.path.filter((choice, i) => {
      const { kind } = plan.stages[r.start + i]![choice]!;
      return (kind === 'fight' || kind === 'boss') && r.done[i]!.length > 0;
    }).length,
    foods: count(false),
    bombs: count(true),
  };
}

/** 필드 나들이(M8-08a) */
export function fieldPerf(
  out: Pick<Outing, 'used'>,
  done: { outcome: 'home' | 'lost'; places: number; fights: number },
  bombItem: string,
): ExplorePerf {
  const { [bombItem]: bombs = 0, ...foods } = out.used;
  const eaten = Object.values(foods).reduce((n, qty) => n + qty, 0);
  return { kind: 'explore', start: 0, ...done, foods: eaten, bombs };
}

export function divePerf(plan: DivePlan, r: DiveResult): DivePerf {
  let s = startDive(plan);
  let dropped = 0;
  let deepest = 0;
  for (const m of r.moves) {
    const step = stepDive(plan, s, m as DiveMove);
    if (!step) break;
    s = step.state;
    dropped += step.dropped?.length ?? 0;
    deepest = Math.max(deepest, s.row);
  }
  return { kind: 'dive', moves: r.moves.length, kept: s.kept.length, dropped, deepest };
}

export function carryPerf(plan: CarryPlan, r: CarryResult): CarryPerf {
  return {
    kind: 'carry',
    boxes: plan.boxes,
    delivered: r.delivered,
    pay: carryPay(plan, r),
  };
}

export function hagglePerf(plan: HagglePlan, r: HaggleResult): HagglePerf {
  const replay = replayHaggle(plan, r);
  const visits = replay.ok ? replay.session.visits : [];
  const sold = visits.filter((v) => v.status === 'sold');
  const paid = sold.reduce((n, v) => n + v.price * v.qty, 0);
  const wtp = sold.reduce((n, v) => n + v.wtp * v.qty, 0);
  return {
    kind: 'haggle',
    customers: plan.customers.length,
    deals: sold.length,
    walkouts: visits.filter((v) => v.status === 'left').length,
    passed: visits.filter((v) => v.status === 'passed').length,
    offers: r.moves.filter((m) => m.kind === 'offer').length,
    money: replay.ok ? replay.session.money : 0,
    marketValue: Math.round(sold.reduce((n, v) => n + v.marketPrice * v.qty, 0)),
    wtpShare: wtp > 0 ? Math.round((paid / wtp) * 1000) / 1000 : 0,
  };
}

export function farmcarePerf(plan: FarmcarePlan, r: FarmcareResult): FarmcarePerf {
  const replay = replayFarmcare(plan, r);
  return {
    kind: 'farmcare',
    actions: plan.actions,
    used: r.taps.length,
    care: replay.ok ? replay.replay.care : 0,
  };
}

export function workshopPerf(plan: WorkshopPlan, r: WorkshopResult): WorkshopPerf {
  const replay = replayWorkshop(plan, r);
  return {
    kind: 'workshop',
    recipeId: plan.recipeId,
    turns: plan.bands.length,
    score: replay.ok ? replay.replay.score : 0,
    quality: replay.ok ? replay.replay.quality : 0,
  };
}

/**
 * 판을 시작하기 직전 상태(before)로 기록 한 줄을 만든다.
 * 판이 끝나면 시각이 지나므로 날짜·시각·등급은 시작 때 것을 쓴다.
 */
export function makePlayRecord(input: {
  before: GameState;
  toolSlot: string | undefined;
  jobId: string;
  siteId: string;
  elapsedMs: number;
  perf: PlayPerf;
  items: { itemId: string; qty: number }[];
  at: number;
  appVersion: string;
}): PlayRecord {
  const { before } = input;
  return {
    v: PLAY_LOG_VERSION,
    at: input.at,
    appVersion: input.appVersion,
    jobId: input.jobId,
    siteId: input.siteId,
    day: before.clock.day,
    hour: before.clock.hour,
    gradeId: before.player.gradeId,
    toolId: input.toolSlot ? (before.tools.equipped[input.toolSlot] ?? null) : null,
    elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
    debug: before.meta.debugUsed,
    perf: input.perf,
    items: input.items.map(({ itemId, qty }) => ({ itemId, qty })),
  };
}

function isRecord(x: unknown): x is PlayRecord {
  if (typeof x !== 'object' || x === null) return false;
  const r = x as Partial<PlayRecord>;
  return (
    typeof r.jobId === 'string' &&
    typeof r.elapsedMs === 'number' &&
    typeof r.perf === 'object' &&
    r.perf !== null
  );
}

/** 저장된 기록을 읽는다. 깨진 항목은 건너뛴다 */
export function readPlayLog(store: KeyValueStore): PlayRecord[] {
  try {
    const raw = JSON.parse(store.getItem(PLAY_LOG_KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter(isRecord) : [];
  } catch {
    return [];
  }
}

/** 한 줄 덧붙인다. 상한을 넘으면 오래된 것부터 버린다. 저장 실패는 무시한다(게임 진행에 영향 없음) */
export function appendPlayRecord(store: KeyValueStore, record: PlayRecord): number {
  const log = [...readPlayLog(store), record].slice(-PLAY_LOG_LIMIT);
  try {
    store.setItem(PLAY_LOG_KEY, JSON.stringify(log));
  } catch {
    // 용량 초과 등: 기록은 부가 기능이라 조용히 넘어간다
  }
  return log.length;
}

export function clearPlayLog(store: KeyValueStore): void {
  try {
    store.removeItem(PLAY_LOG_KEY);
  } catch {
    // 무시
  }
}

/** 내보내기 파일 내용(JSON) */
export function playLogJson(records: readonly PlayRecord[], appVersion: string): string {
  return JSON.stringify(
    { kind: 'nogada-game/playlog', version: PLAY_LOG_VERSION, appVersion, records },
    null,
    1,
  );
}
