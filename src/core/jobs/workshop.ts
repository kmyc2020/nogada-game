/**
 * 공방 작업 (PLAN §4.3 ⑥, M3-05): 시간 제한 없는 턴제 공정 맞추기.
 *
 * 설비마다 눈금 하나(건조대: 마름, 부엌: 불기운)가 있고, 차례마다 목표 구간이 정해져 있다.
 * 차례마다 손질 3가지 중 하나를 고르면 눈금이 그만큼 움직이고, 이어서 그 차례의 '저절로 변하는 양'
 * (판마다 시드로 정해져 시작부터 모두 보인다)이 더해진다. 그 차례의 눈금이 구간 안이면 1점,
 * 벗어나면 falloff만큼 멀어질수록 0점까지 줄어든다. 평균 점수가 품질을 정한다.
 *
 * 성과는 차례마다 고른 손질 번호뿐이고, 코어가 계획 위에서 다시 해 보고(재생) 점수·품질을 낸다.
 * 끝까지 고르지 않고 끝낸 차례는 가운데 손질(1번)로 친다.
 */
import type { GameData, RecipeDef } from '../../data';
import { deriveRng } from '../rng';
import type { GameState } from '../state';
import { craftBatches, craftInputs, craftOutput } from '../workshop';

export interface WorkshopAction {
  name: string;
  emoji: string;
  /** 이번 차례 눈금 변화 */
  delta: number;
  /** 다음 차례에 이어지는 눈금 변화(장작은 다음 차례에 더 타오른다) */
  later: number;
}

/** 공정 상태: 지금 눈금과 다음 차례에 이어질 변화 */
export interface WorkshopState {
  gauge: number;
  pending: number;
}

export interface WorkshopPlan {
  jobId: string;
  recipeId: string;
  facility: string;
  gauge: string;
  gaugeMax: number;
  start: number;
  /** 차례마다 저절로 변하는 양 */
  drifts: number[];
  /** 차례마다 목표 구간 [아래, 위] */
  bands: [number, number][];
  falloff: number;
  actions: WorkshopAction[];
  qualityThresholds: number[];
  /** 판을 시작할 때 만들 수 있는 묶음 수(표시용 — 보상은 끝낼 때 다시 센다) */
  batches: number;
}

/** 미니게임 성과: 차례마다 고른 손질 번호(0~2) */
export interface WorkshopResult {
  choices: number[];
}

/** 손질 번호를 정하지 않은 차례에 쓰는 손질(가운데) */
export const DEFAULT_CHOICE = 1;

export function workshopPlanFor(state: GameState, data: GameData): WorkshopPlan | null {
  const active = state.jobs.active;
  if (!active || active.jobId !== data.jobs.workshop.id) return null;
  const recipe = data.recipeById[active.zoneId];
  if (!recipe) return null;
  return makeWorkshopPlan(state, data, recipe, active.day, active.hour);
}

export function makeWorkshopPlan(
  state: GameState,
  data: GameData,
  recipe: RecipeDef,
  day: number,
  hour: number,
): WorkshopPlan {
  const config = data.jobs.workshop;
  const p = config.params;
  const facility = config.facilities.find((f) => f.slot === recipe.facility);
  if (!facility) throw new Error(`공방 설비가 아닙니다: ${recipe.facility}`);
  const rng = deriveRng(state.meta.seed, config.id, day, hour, recipe.id);
  const start = rng.int(p.start[0], p.start[1]);
  const drifts = facility.bands.map(() => rng.int(facility.drift[0], facility.drift[1]));
  return {
    jobId: config.id,
    recipeId: recipe.id,
    facility: facility.slot,
    gauge: facility.gauge,
    gaugeMax: p.gaugeMax,
    start,
    drifts,
    bands: facility.bands.map((b) => [b - p.bandHalf, b + p.bandHalf]),
    falloff: p.falloff,
    actions: facility.actions.map((a) => ({ ...a })),
    qualityThresholds: [...p.qualityThresholds],
    batches: craftBatches(state, data, recipe),
  };
}

export function startState(plan: WorkshopPlan): WorkshopState {
  return { gauge: plan.start, pending: 0 };
}

/**
 * 한 차례: 지난 손질에서 이어진 변화 + 이번 손질 + 저절로 변하는 양을 더한 눈금(0 ~ 최댓값),
 * 그리고 다음 차례로 이어질 변화.
 */
export function nextState(
  plan: WorkshopPlan,
  state: WorkshopState,
  turn: number,
  choice: number,
): WorkshopState {
  const action = plan.actions[choice];
  const raw = state.gauge + state.pending + (action?.delta ?? 0) + (plan.drifts[turn] ?? 0);
  return {
    gauge: Math.max(0, Math.min(plan.gaugeMax, raw)),
    pending: action?.later ?? 0,
  };
}

/** 한 차례 점수: 구간 안이면 1, 벗어난 거리만큼 falloff까지 줄어 0 */
export function turnScore(plan: WorkshopPlan, turn: number, gauge: number): number {
  const [lo, hi] = plan.bands[turn]!;
  const off = gauge < lo ? lo - gauge : gauge > hi ? gauge - hi : 0;
  return Math.max(0, 1 - off / plan.falloff);
}

export function qualityOf(plan: WorkshopPlan, score: number): number {
  let q = 0;
  plan.qualityThresholds.forEach((t, i) => {
    if (score >= t) q = i + 1;
  });
  return q;
}

export interface WorkshopReplay {
  /** 차례마다 손질 뒤 눈금 */
  gauges: number[];
  scores: number[];
  /** 평균 점수 0~1(소수 둘째 자리) */
  score: number;
  quality: number;
}

/** 고른 손질을 계획 위에서 다시 해 본다(모자란 차례는 가운데 손질). 모양이 틀리면 실패 */
export function replayWorkshop(
  plan: WorkshopPlan,
  result: unknown,
): { ok: true; replay: WorkshopReplay } | { ok: false; reason: string } {
  if (typeof result !== 'object' || result === null) return { ok: false, reason: 'shape' };
  const choices = (result as { choices?: unknown }).choices;
  if (!Array.isArray(choices)) return { ok: false, reason: 'shape' };
  const turns = plan.bands.length;
  if (choices.length > turns) return { ok: false, reason: 'too-many' };
  if (choices.some((c) => !Number.isInteger(c) || c < 0 || c >= plan.actions.length))
    return { ok: false, reason: 'choice' };
  const gauges: number[] = [];
  const scores: number[] = [];
  let state = startState(plan);
  for (let turn = 0; turn < turns; turn++) {
    state = nextState(plan, state, turn, (choices[turn] as number | undefined) ?? DEFAULT_CHOICE);
    gauges.push(state.gauge);
    scores.push(turnScore(plan, turn, state.gauge));
  }
  const score = Math.round((scores.reduce((a, b) => a + b, 0) / turns) * 100) / 100;
  return { ok: true, replay: { gauges, scores, score, quality: qualityOf(plan, score) } };
}

/** 끝낸 판의 재료·제품(끝낼 때의 재고로 묶음 수를 다시 센다) */
export function workshopGoods(
  state: GameState,
  data: GameData,
  plan: WorkshopPlan,
): { batches: number; inputs: Map<string, number>; output: { itemId: string; qty: number } } {
  const recipe = data.recipeById[plan.recipeId]!;
  const batches = craftBatches(state, data, recipe);
  return {
    batches,
    inputs: craftInputs(recipe, batches),
    output: craftOutput(recipe, batches),
  };
}
