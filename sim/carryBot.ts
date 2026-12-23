/**
 * 짐 나르기 받치기 봇(단위 테스트·시뮬 성과 모델용).
 * 사람처럼: 반응이 늦고(reactionMs 전의 모습을 보고), 손 빠르기에 한계가 있고(maxSpeed rad/s),
 * 조금씩 빗나간다(aimNoise). 짐이 기운 쪽으로 받침을 옮긴다.
 */
import {
  initialCarryBody,
  neatLoad,
  stepCarry,
  type CarryBody,
  type CarryPlan,
  type CarryResult,
} from '../src/core/jobs/carry';
import type { Rng } from '../src/core/rng';

export interface CarryBotSkill {
  /** 반응 지연(ms) */
  reactionMs: number;
  /** 받침을 옮기는 최대 속도(rad/s) */
  maxSpeed: number;
  /** 기울기 속도를 내다보는 정도(초) */
  lookahead: number;
  /** 기운 만큼보다 더 받치는 정도(0이면 기운 자리 바로 밑) */
  overshoot: number;
  /** 목표 받침 위치의 흔들림(rad, 표준편차 비슷한 크기) */
  aimNoise: number;
}

const STEP_MS = 1000 / 60;

export function playCarry(plan: CarryPlan, skill: CarryBotSkill, rng: Rng): CarryResult {
  // 이삿짐 날에는 비싼 짐을 무거운 것부터 싣는다
  const load = plan.pile ? neatLoad(plan) : undefined;
  let body: CarryBody = initialCarryBody(plan, load);
  const history: CarryBody[] = [];
  const delaySteps = Math.round(skill.reactionMs / STEP_MS);
  let noise = 0;
  while (body.t < plan.walkMs) {
    history.push(body);
    const seen = history[Math.max(0, history.length - 1 - delaySteps)]!;
    if (history.length % 20 === 0) noise = (rng.next() * 2 - 1) * skill.aimNoise;
    const target =
      seen.lean + (seen.lean - seen.support) * skill.overshoot + seen.vel * skill.lookahead + noise;
    const maxStep = (skill.maxSpeed * STEP_MS) / 1000;
    const delta = Math.max(-maxStep, Math.min(maxStep, target - body.support));
    body = stepCarry(plan, body, STEP_MS, delta);
  }
  return { delivered: body.boxes, drops: body.drops, ...(load ? { load } : {}) };
}
