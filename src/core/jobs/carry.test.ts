import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { reduce } from '../reducer';
import { createRng } from '../rng';
import { createInitialState, type GameState } from '../state';
import { playCarry } from '../../../sim/carryBot';
import {
  carryPay,
  carryPlanFor,
  checkCarryResult,
  initialCarryBody,
  makeCarryPlan,
  stepCarry,
  type CarryPlan,
  type CarryResult,
} from './carry';

const data = getGameData();
const CARRY = data.jobs.carry.id;
const STEP = 1000 / 60;
/** 하루 첫 판 덤은 variety.test.ts에서 따로 본다 */
const fresh = (seed = 'carry') => {
  const s = createInitialState(data, { seed, now: 0 });
  s.today.jobs[CARRY] = 1;
  return s;
};
const SLOW = { reactionMs: 500, maxSpeed: 1, lookahead: 0.2, aimNoise: 0.12, overshoot: 0.5 };
const NORMAL = { reactionMs: 350, maxSpeed: 1.5, lookahead: 0.3, aimNoise: 0.08, overshoot: 0.8 };

function deliveredRate(errandId: string, skill: typeof SLOW | null, state?: GameState): number {
  let delivered = 0;
  let boxes = 0;
  for (let i = 0; i < 40; i++) {
    const s = state ?? fresh(`r${i}`);
    const plan = makeCarryPlan(s, data, errandId, 1 + i, 8);
    boxes += plan.boxes;
    if (skill) delivered += playCarry(plan, skill, createRng('bot', i)).delivered;
    else {
      let b = initialCarryBody(plan);
      while (b.t < plan.walkMs) b = stepCarry(plan, b, STEP, 0);
      delivered += b.boxes;
    }
  }
  return delivered / boxes;
}

describe('짐 나르기 판 계획', () => {
  it('같은 (시드, 날, 시각, 일감)이면 같은 판', () => {
    const a = makeCarryPlan(fresh(), data, 'errand.rice_sacks', 3, 10);
    const b = makeCarryPlan(fresh(), data, 'errand.rice_sacks', 3, 10);
    expect(a).toEqual(b);
    expect(makeCarryPlan(fresh(), data, 'errand.rice_sacks', 3, 11)).not.toEqual(a);
  });

  it('턱·비탈은 데이터 구간 안, 턱은 서로 2.5초 넘게 떨어져 있다', () => {
    const errand = data.errandById['errand.firewood']!;
    for (let i = 0; i < 30; i++) {
      const plan = makeCarryPlan(fresh(`b${i}`), data, errand.id, 1, 8);
      expect(plan.boxes).toBe(errand.boxes);
      expect(plan.bumps.length).toBeLessThanOrEqual(errand.bumps[1]);
      expect(plan.slopes.length).toBeGreaterThanOrEqual(errand.slopes[0]);
      expect(plan.slopes.length).toBeLessThanOrEqual(errand.slopes[1]);
      for (let k = 1; k < plan.bumps.length; k++)
        expect(plan.bumps[k]!.atMs - plan.bumps[k - 1]!.atMs).toBeGreaterThan(2500);
      for (const b of plan.bumps) {
        expect(b.atMs).toBeGreaterThan(plan.physics.warnMs);
        expect(b.atMs).toBeLessThan(plan.walkMs);
      }
      for (const sl of plan.slopes) expect(sl.toMs).toBeLessThanOrEqual(plan.walkMs);
    }
  });

  it('지게·짚신은 흔들림과 턱 충격을 줄인다', () => {
    const s = fresh();
    s.tools.owned.push('tool.carrier.jige', 'tool.shoes.straw');
    s.tools.equipped['slot.carrier'] = 'tool.carrier.jige';
    s.tools.equipped['slot.shoes'] = 'tool.shoes.straw';
    const base = makeCarryPlan(fresh(), data, 'errand.rice_sacks', 1, 8).physics;
    const geared = makeCarryPlan(s, data, 'errand.rice_sacks', 1, 8).physics;
    expect(geared.gravity).toBeLessThan(base.gravity);
    expect(geared.bumpImpulse).toBeLessThan(base.bumpImpulse);
  });
});

describe('균형 물리', () => {
  it('받치지 않으면 상자가 하나씩 떨어진다(판은 끝까지 걷는다)', () => {
    const plan = makeCarryPlan(fresh(), data, 'errand.rice_sacks', 1, 8);
    let b = initialCarryBody(plan);
    let steps = 0;
    while (b.t < plan.walkMs) {
      const before = b.boxes;
      b = stepCarry(plan, b, STEP, 0);
      expect(before - b.boxes).toBeLessThanOrEqual(1);
      steps++;
    }
    expect(b.t).toBe(plan.walkMs);
    expect(steps).toBe(Math.ceil(plan.walkMs / STEP));
    expect(b.boxes).toBeLessThan(plan.boxes);
    expect(b.drops).toHaveLength(plan.boxes - b.boxes);
    // 다 걸었으면 더 바뀌지 않는다
    expect(stepCarry(plan, b, STEP, 0.3)).toBe(b);
  });

  it('상자가 떨어지면 추스르는 동안은 더 떨어지지 않는다', () => {
    const plan = makeCarryPlan(fresh(), data, 'errand.rice_sacks', 1, 8);
    let b = initialCarryBody(plan);
    while (b.drops.length === 0) b = stepCarry(plan, b, STEP, 0);
    const dropAt = b.drops[0]!;
    while (b.t < dropAt + plan.physics.recoverMs) b = stepCarry(plan, b, STEP, 0);
    expect(b.drops).toHaveLength(1);
  });

  it('받침을 옮기면 기울기 차이가 그만큼 준다', () => {
    const plan = makeCarryPlan(fresh(), data, 'errand.rice_sacks', 1, 8);
    const b = { ...initialCarryBody(plan), lean: 0.3 };
    const moved = stepCarry(plan, b, STEP, 0.3);
    const still = stepCarry(plan, b, STEP, 0);
    expect(Math.abs(moved.lean - moved.support)).toBeLessThan(Math.abs(still.lean - still.support));
  });

  it('난이도: 반응이 느린 사람(0.5초)도 가벼운 짐은 거의 다, 보통 실력은 쌀가마를 거의 다 나른다', () => {
    expect(deliveredRate('errand.fish_crates', null)).toBeLessThan(0.2);
    expect(deliveredRate('errand.fish_crates', SLOW)).toBeGreaterThanOrEqual(0.95);
    expect(deliveredRate('errand.rice_sacks', SLOW)).toBeGreaterThanOrEqual(0.8);
    expect(deliveredRate('errand.rice_sacks', NORMAL)).toBeGreaterThanOrEqual(0.95);
  });

  it('지게를 지면 장작 짐이 쉬워진다', () => {
    const s = fresh('gear');
    s.tools.owned.push('tool.carrier.jige');
    s.tools.equipped['slot.carrier'] = 'tool.carrier.jige';
    const without = deliveredRate('errand.firewood', SLOW, fresh('gear'));
    expect(deliveredRate('errand.firewood', SLOW, s)).toBeGreaterThan(without);
  });
});

describe('성과 검증과 보수', () => {
  const plan: CarryPlan = makeCarryPlan(fresh(), data, 'errand.rice_sacks', 1, 8);
  it('올바른 성과만 받는다', () => {
    const ok: CarryResult[] = [
      { delivered: 5, drops: [] },
      { delivered: 3, drops: [1000, 2000] },
      { delivered: 0, drops: [1, 2, 3, 4, 5] },
    ];
    for (const r of ok) expect(checkCarryResult(plan, r)).toEqual({ ok: true });
    const bad: unknown[] = [
      null,
      { delivered: 6, drops: [] },
      { delivered: -1, drops: [] },
      { delivered: 1.5, drops: [] },
      { delivered: 4, drops: [] },
      { delivered: 4, drops: [plan.walkMs + 1] },
      { delivered: 4, drops: ['x'] },
      { delivered: 5 },
    ];
    for (const r of bad) expect(checkCarryResult(plan, r).ok).toBe(false);
  });

  it('보수 = 배달한 상자 × 상자당 보수, 하나도 안 떨어뜨리면 덤', () => {
    const per = plan.payPerBox;
    expect(carryPay(plan, { delivered: 3, drops: [1, 2] })).toBe(3 * per);
    expect(carryPay(plan, { delivered: 5, drops: [] })).toBe(
      5 * per + Math.round(5 * per * plan.fullBonusRatio),
    );
    expect(carryPay(plan, { delivered: 0, drops: [1, 2, 3, 4, 5] })).toBe(0);
  });

  it('job/complete: 보수를 돈으로 바로 받고, 시간·통계를 남긴다', () => {
    let s = reduce(
      fresh(),
      { type: 'job/start', jobId: CARRY, zoneId: 'errand.rice_sacks' },
      data,
    ).state;
    const p = carryPlanFor(s, data)!;
    expect(p.errandId).toBe('errand.rice_sacks');
    const money0 = s.player.money;
    const result: CarryResult = { delivered: 4, drops: [5000] };
    const { state, events } = reduce(s, { type: 'job/complete', result }, data);
    s = state;
    const pay = carryPay(p, result);
    expect(s.player.money).toBe(money0 + pay);
    expect(s.today.earned).toBe(pay);
    expect(s.inventory).toEqual([]);
    expect(s.stats['carried.boxes']).toBe(4);
    expect(s.stats['carried.dropped']).toBe(1);
    expect(s.stats[`earned.${CARRY}`]).toBe(pay);
    expect(s.stats[`rounds.${CARRY}`]).toBe(1);
    expect(s.clock.hour).toBe(data.game.calendar.dayStartHour + 1);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'job/completed', jobId: CARRY, money: pay, items: [] }),
    );
  });

  it('질 수 있는 짐보다 많은 일감(장작 7상자)은 지게 없이 시작할 수 없다', () => {
    const r = reduce(fresh(), { type: 'job/start', jobId: CARRY, zoneId: 'errand.firewood' }, data);
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'locked' });
    const s = fresh();
    s.tools.owned.push('tool.carrier.jige');
    s.tools.equipped['slot.carrier'] = 'tool.carrier.jige';
    const ok = reduce(s, { type: 'job/start', jobId: CARRY, zoneId: 'errand.firewood' }, data);
    expect(ok.events[0]).toMatchObject({ type: 'job/started' });
  });
});
