/**
 * 좌판 흥정 봇(시뮬 성과 모델). 사람처럼 손님이 고른 물건의 장터 값을 보고 값을 부르고,
 * 반응(조금 비싸다·비싸다·너무 비싸다)에 따라 값을 내리며, 역제안이 마음에 들면 받는다.
 * 숨은 지불 의사는 보지 않는다. 만든 흥정 기록은 게임과 똑같이 코어가 재생·검증한다.
 */
import {
  applyHaggleMove,
  currentVisit,
  startHaggle,
  type HaggleLotKey,
  type HaggleMove,
  type HagglePlan,
  type HaggleResult,
} from '../src/core/jobs/haggle';
import type { Rng } from '../src/core/rng';

export interface HaggleSkill {
  /** 처음 부르는 값(장터 값의 배율) */
  ask: number;
  /** 처음 값의 흔들림(±) */
  askJitter: number;
  /** 반응 한 단계마다 내리는 비율(조금 비싸다 1배, 비싸다 2배, 너무 비싸다 3배) */
  step: number;
  /** 이 배율(장터 값 대비) 이상의 역제안은 받는다 */
  take: number;
  /** 바가지 경고(빨간 눈금)를 지키는지 */
  avoidGouge: boolean;
}

const DROP = { deal: 0, slightly: 1, high: 2, outrageous: 3 } as const;

export function playHaggle(
  plan: HagglePlan,
  display: readonly HaggleLotKey[],
  skill: HaggleSkill,
  rng: Rng,
  /** 처음 부르는 값 배율(지난 판들로 배운 값). 없으면 skill.ask */
  askMul: number = skill.ask,
): HaggleResult {
  const moves: HaggleMove[] = [];
  const start = startHaggle(plan, display);
  if (!start.ok) throw new Error(`흥정 봇 진열 오류: ${start.problem}`);
  const session = start.session;
  let ask = 0;
  let customer = -1;
  const push = (move: HaggleMove) => {
    const step = applyHaggleMove(session, move);
    if (!step.ok) throw new Error(`흥정 봇이 불가능한 수를 둠: ${step.problem}`);
    moves.push(move);
    return step;
  };
  for (let guard = 0; guard < 500; guard++) {
    const v = currentVisit(session);
    if (!v) break;
    const market = v.marketPrice;
    const lo = Math.max(1, Math.floor(market * plan.priceMin));
    const hi = Math.max(lo + 1, Math.ceil(market * plan.priceMax));
    let cap = hi;
    if (skill.avoidGouge) cap = Math.min(cap, Math.ceil(market * plan.gouge.ratio) - 1);
    if (v.customer !== customer) {
      customer = v.customer;
      ask = Math.round(market * (askMul + rng.range(-skill.askJitter, skill.askJitter)));
    }
    ask = Math.min(cap, Math.max(lo, ask));
    // 역제안이 넉넉하면, 또는 손님이 곧 떠날 것 같으면 장터 값 언저리라도 받는다
    if (v.counter !== null && v.counter >= market * skill.take) {
      push({ kind: 'accept' });
      continue;
    }
    if (v.counter !== null && v.patienceLeft <= 1 && v.counter >= market * 0.95) {
      push({ kind: 'accept' });
      continue;
    }
    // 장터 값보다 한참 낮게 불러야 한다면 장터에 파는 편이 낫다
    if (ask < market * 0.9) {
      push({ kind: 'pass' });
      continue;
    }
    const step = push({ kind: 'offer', price: ask });
    if (step.ok && step.reaction && step.reaction !== 'deal') {
      ask = Math.round(ask * (1 - skill.step * DROP[step.reaction]));
    }
  }
  return { display: [...display], moves };
}

/**
 * 지난 판에서 배운다: 첫 값에 바로 팔린 손님이 많으면 다음 판에 더 부르고,
 * 값이 비싸서 떠난 손님이 많으면 덜 부른다(사람이 손님 반응을 보고 감을 잡는 것처럼).
 */
export function nextAskMul(
  askMul: number,
  visits: readonly { status: string; offers: number }[],
  plan: Pick<HagglePlan, 'priceMax'>,
): number {
  const sold = visits.filter((v) => v.status === 'sold');
  const left = visits.filter((v) => v.status === 'left').length;
  const n = sold.length + left;
  if (n === 0) return askMul;
  const firstDeal = sold.filter((v) => v.offers === 0).length;
  let next = askMul;
  if (firstDeal / n > 0.5) next += ASK_LEARN;
  else if (left / n > 0.3) next -= ASK_LEARN;
  return Math.min(plan.priceMax, Math.max(1, next));
}

/** 한 판마다 부르는 값 배율을 바꾸는 폭 */
const ASK_LEARN = 0.05;
