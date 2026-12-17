/**
 * 공방 작업 봇(단위 테스트·시뮬 성과 모델용).
 * depth 차례 앞까지(손질 3가지의 모든 조합) 내다보고 점수 합이 가장 큰 길의 첫 손질을 고른다.
 * 차례마다 mistake 확률로는 아무 손질이나 고른다(덜 생각한 수).
 */
import {
  nextState,
  startState,
  turnScore,
  type WorkshopPlan,
  type WorkshopResult,
  type WorkshopState,
} from '../src/core/jobs/workshop';
import type { Rng } from '../src/core/rng';

function best(
  plan: WorkshopPlan,
  turn: number,
  state: WorkshopState,
  depth: number,
): { sum: number; first: number } {
  if (turn >= plan.bands.length || depth <= 0) return { sum: 0, first: 1 };
  let top = { sum: -1, first: 1 };
  for (let c = 0; c < plan.actions.length; c++) {
    const next = nextState(plan, state, turn, c);
    const sum = turnScore(plan, turn, next.gauge) + best(plan, turn + 1, next, depth - 1).sum;
    if (sum > top.sum + 1e-9) top = { sum, first: c };
  }
  return top;
}

export function playWorkshop(
  plan: WorkshopPlan,
  mistake: number,
  rng: Rng,
  depth = plan.bands.length,
): WorkshopResult {
  const choices: number[] = [];
  let state = startState(plan);
  for (let turn = 0; turn < plan.bands.length; turn++) {
    const c =
      rng.next() < mistake
        ? rng.int(0, plan.actions.length - 1)
        : best(plan, turn, state, depth).first;
    choices.push(c);
    state = nextState(plan, state, turn, c);
  }
  return { choices };
}
