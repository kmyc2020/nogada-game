/**
 * 넉살과 값 싸움(M9-82)의 규칙과 넉살의 머리. 손님 하나를 두고 번갈아 당기다가 누가 놓으면 가까운 쪽이 판다.
 * 데려와도 밑지면 손해다: 이기는 길은 남기고 팔거나, 넉살이 밑지고 팔게 떠넘기거나
 */
import { createRng, type Rng } from '../../core/rng';

export type Side = 'me' | 'him';
export type Move = 'cut' | 'gift' | 'stop';
export type Round = 1 | 2;
export const MOVES: readonly Move[] = ['cut', 'gift', 'stop'];
export const PRICE = 100;
/** 좌판까지의 걸음 */
export const REACH = 3;
export const PATIENCE = 9;
/** 단추마다 하는 일은 어느 손님에게나, 밑지는 때에도 똑같다. 손님마다 바꿨더니 셈이 깨졌다 */
export const PULL = {
  cut: { cost: 10, step: 1 },
  gift: { cost: 20, step: 2 },
} as const;
const MY_COST = 55;
const HIS_COSTS = [85, 55, 25] as const;
const FIRST: readonly Side[] = ['me', 'him', 'me'];
/** greed: 밑지고도 더 당긴다 / sly: 내가 밑지는 것을 보고 얼른 놓는다 / lazy: 살짝만 당긴다 */
const MIND: Record<Round, { greed: number; sly: number; lazy: number }> = {
  1: { greed: 0.3, sly: 0.3, lazy: 0.5 },
  2: { greed: 0.3, sly: 0.7, lazy: 0.6 },
};

export interface Deal {
  /** −3 넉살 … +3 나 */
  x: number;
  /** 지금 팔면 남는 돈 */
  mine: number;
  his: number;
  /** 남은 참을성 */
  left: number;
  turn: Side;
  /** 마지막에 당긴 쪽. 한가운데면 이쪽이 판다 */
  last: Side | null;
  log: { who: Side; move: Move; cost: number }[];
  stopped: boolean;
  /** 넉살이 버릇에 한 번 넘어갔다 */
  baited: boolean;
}
export interface PriceGame {
  round: Round;
  deals: Deal[];
  at: number;
  purse: { me: number; him: number };
}

export function startPrice(round: Round, rng: Rng): PriceGame {
  return {
    round,
    at: 0,
    purse: { me: 0, him: 0 },
    deals: FIRST.map((turn) => ({
      x: 0,
      mine: PRICE - MY_COST,
      his: PRICE - rng.pick(HIS_COSTS)!,
      left: PATIENCE,
      turn,
      last: null,
      log: [],
      stopped: false,
      baited: false,
    })),
  };
}
const spent = (d: Deal, who: Side, move: Move) =>
  d.log.reduce((sum, l) => sum + (l.who === who && l.move === move ? l.cost : 0), 0);
/** 지금 부르는 값 */
export const priceOf = (d: Deal, who: Side) => PRICE - spent(d, who, 'cut');
/** 얹은 덤. 10냥에 한 꾸러미 */
export const giftsOf = (d: Deal, who: Side) => spent(d, who, 'gift') / 10;
export const costOf = (d: Deal, who: Side) => priceOf(d, who) - (who === 'me' ? d.mine : d.his);

const clamp = (x: number) => Math.max(-REACH, Math.min(REACH, x));

export function play(d: Deal, move: Move) {
  const who = d.turn;
  if (move === 'stop') {
    d.stopped = true;
    d.log.push({ who, move, cost: 0 });
    return;
  }
  const { cost, step } = PULL[move];
  if (who === 'me') d.mine -= cost;
  else d.his -= cost;
  d.x = clamp(d.x + (who === 'me' ? step : -step));
  d.left--;
  d.last = who;
  d.log.push({ who, move, cost });
  d.turn = who === 'me' ? 'him' : 'me';
}
/** 지금 놓으면 누가 파나 */
export const holder = (d: Pick<Deal, 'x' | 'last'>): Side | null =>
  d.x > 0 ? 'me' : d.x < 0 ? 'him' : d.last;
/** 누가 팔았나. 아직이면 null */
export const sold = (d: Deal): Side | null =>
  d.x >= REACH ? 'me' : d.x <= -REACH ? 'him' : d.stopped || d.left <= 0 ? holder(d) : null;
/**
 * 배우는 손님 하나. 넉살은 정해진 대로 덤만 두 번 얹고 밑진다: 내가 덤 → 깎기 → 놓기를 하면
 * 두 칸·한 칸·떠넘기기를 한 번씩 보게 된다
 */
export function startLesson(): PriceGame {
  const g = startPrice(1, createRng('lesson'));
  g.deals = [{ ...g.deals[0]!, his: 25 }];
  return g;
}
export const LESSON: readonly Move[] = ['gift', 'cut', 'stop'];
/** 팔린 돈을 돈통에 넣고 다음 손님으로 */
export function settle(g: PriceGame): number {
  const d = g.deals[g.at]!;
  const who = sold(d);
  const gain = who === 'me' ? d.mine : who === 'him' ? d.his : 0;
  if (who) g.purse[who] += gain;
  g.at++;
  return gain;
}
export const winner = (g: PriceGame): Side | null =>
  g.at < g.deals.length ? null : g.purse.me > g.purse.him ? 'me' : 'him';

/** 내가 이어서 두 번 깎았고 이 손님에게 아직 안 넘어갔다: 넉살은 부채를 접고 덤을 얹는다 */
export function hooked(d: Deal) {
  const mine = d.log.filter((l) => l.who === 'me').slice(-2);
  return !d.baited && mine.length === 2 && mine.every((l) => l.move === 'cut');
}
/**
 * 넉살은 셈하는 장사꾼이 아니라 욕심쟁이다. 남는 것이 조금이라도 있으면 뺏긴 손님을 되찾아 온다.
 * 그러다 밑지게 되면 그제야 손을 놓고 싶어진다
 */
export function neoksal(d: Deal, round: Round, rng: Rng): Move {
  if (hooked(d)) {
    d.baited = true;
    return 'gift';
  }
  const { greed, sly, lazy } = MIND[round];
  if (d.last === null) return rng.chance(0.6) ? 'gift' : 'cut';
  if (d.his < 0) return rng.chance(greed) && holder(d) === 'me' ? 'gift' : 'stop';
  // 내가 덜 당겨서 아직 제 손님이다
  if (holder(d) === 'him') return 'stop';
  if (d.mine < 0 && rng.chance(sly)) return 'stop';
  return d.x <= 1 && rng.chance(lazy) ? 'cut' : 'gift';
}
/** 둘째 판의 거짓 부채질: 안 밑지는데도 셋에 하나는 빨리 부친다 */
export const bluffs = (d: Deal, round: Round, rng: Rng) =>
  round === 2 && d.his >= 0 && rng.chance(1 / 3);
