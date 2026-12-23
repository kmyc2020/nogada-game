/** M3-05: 공방 작업 — 판 계획, 차례 진행(이어지는 변화), 재생·품질, 재료 소비와 제품 품질 */
import { describe, expect, it } from 'vitest';
import { playWorkshop } from '../../../sim/workshopBot';
import { getGameData } from '../../data';
import { addPet } from '../pets';
import { reduce } from '../reducer';
import { deriveRng } from '../rng';
import { createInitialState, type GameState } from '../state';
import {
  makeWorkshopPlan,
  nextState,
  qualityOf,
  replayWorkshop,
  turnScore,
  workshopPlanFor,
  type WorkshopPlan,
} from './workshop';

const data = getGameData();
const job = data.jobs.workshop;
const mackerel = data.recipeById['recipe.dried_mackerel']!;
const kimchi = data.recipeById['recipe.kimchi']!;

const fresh = (seed = 'ws'): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g3';
  s.player.money = 100_000;
  return s;
};
const act = (s: GameState, a: Parameters<typeof reduce>[1]) => reduce(s, a, data);
const rejectReason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const planOf = (seed: string, recipe = kimchi): WorkshopPlan =>
  makeWorkshopPlan(fresh(seed), data, recipe, 1, 8);

describe('판 계획과 차례', () => {
  it('같은 시드·날짜·시각·레시피면 같은 판, 차례 수만큼 목표와 저절로 변하는 양', () => {
    const a = planOf('x');
    expect(planOf('x')).toEqual(a);
    expect(a.bands).toHaveLength(job.params.turns);
    expect(a.drifts).toHaveLength(job.params.turns);
    expect(a.start).toBeGreaterThanOrEqual(job.params.start[0]);
    expect(a.start).toBeLessThanOrEqual(job.params.start[1]);
  });

  it('손질은 이번 차례와 다음 차례에 나눠 작용하고, 눈금은 0~최댓값', () => {
    const plan = { ...planOf('y'), drifts: Array(job.params.turns).fill(0) as number[] };
    const fire = plan.actions[2]!;
    const s1 = nextState(plan, { gauge: 50, pending: 0 }, 0, 2);
    expect(s1).toEqual({ gauge: 50 + fire.delta, pending: fire.later });
    const s2 = nextState(plan, s1, 1, 1);
    expect(s2.gauge).toBe(s1.gauge + fire.later + plan.actions[1]!.delta);
    expect(nextState(plan, { gauge: plan.gaugeMax, pending: 50 }, 0, 2).gauge).toBe(plan.gaugeMax);
    expect(nextState(plan, { gauge: 0, pending: -50 }, 0, 0).gauge).toBe(0);
  });

  it('차례 점수: 구간 안 1, 벗어난 만큼 줄어 falloff에서 0', () => {
    const plan = planOf('z');
    const [lo, hi] = plan.bands[0]!;
    expect(turnScore(plan, 0, (lo + hi) / 2)).toBe(1);
    expect(turnScore(plan, 0, hi + plan.falloff / 2)).toBeCloseTo(0.5);
    expect(turnScore(plan, 0, lo - plan.falloff * 2)).toBe(0);
    expect(qualityOf(plan, 0)).toBe(0);
    expect(qualityOf(plan, 1)).toBe(plan.qualityThresholds.length);
  });
});

describe('재생', () => {
  it('모자란 차례는 가운데 손질, 잘못된 번호·너무 많은 차례는 실패', () => {
    const plan = planOf('r');
    const a = replayWorkshop(plan, { choices: [] });
    const b = replayWorkshop(plan, { choices: Array(job.params.turns).fill(1) });
    expect(a.ok && b.ok && a.replay).toEqual(b.ok && b.replay);
    expect(replayWorkshop(plan, { choices: [3] }).ok).toBe(false);
    expect(replayWorkshop(plan, { choices: Array(job.params.turns + 1).fill(0) }).ok).toBe(false);
    expect(replayWorkshop(plan, null).ok).toBe(false);
  });

  it('몇 수 앞을 보는 봇이 한 수만 보는 봇보다 부엌에서 확실히 낫다', () => {
    const mean = (depth: number) => {
      let sum = 0;
      for (let i = 0; i < 40; i++) {
        const plan = planOf(`d${i}`);
        const r = replayWorkshop(plan, playWorkshop(plan, 0, deriveRng('b', 'x', i, 0), depth));
        if (!r.ok) throw new Error(r.reason);
        sum += r.replay.score;
      }
      return sum / 40;
    };
    const deep = mean(job.params.turns);
    expect(deep).toBeGreaterThan(0.9);
    expect(mean(1)).toBeLessThan(deep - 0.2);
  });
});

describe('공방 판', () => {
  const ready = (seed = 'craft', extra = 0) => {
    let s = act(fresh(seed), { type: 'tool/buy', toolId: 'tool.rack.shed', equip: true }).state;
    s = structuredClone(s);
    s.inventory.push({ itemId: 'fish.mackerel', qty: 4 + extra, age: 0, quality: 0 });
    return s;
  };
  const play = (s: GameState, recipeId: string, choose: (p: WorkshopPlan) => number[]) => {
    const started = act(s, { type: 'job/start', jobId: job.id, zoneId: recipeId });
    expect(started.events[0]?.type).toBe('job/started');
    const plan = workshopPlanFor(started.state, data)!;
    return act(started.state, { type: 'job/complete', result: { choices: choose(plan) } });
  };

  it('설비·재료가 없으면 시작할 수 없다', () => {
    expect(
      rejectReason(act(fresh(), { type: 'job/start', jobId: job.id, zoneId: mackerel.id })),
    ).toBe('no-facility');
    const noFish = act(fresh(), { type: 'tool/buy', toolId: 'tool.rack.bamboo', equip: true });
    expect(
      rejectReason(act(noFish.state, { type: 'job/start', jobId: job.id, zoneId: mackerel.id })),
    ).toBe('not-enough-items');
  });

  it('재료를 쓰고 제품을 품질과 함께 받는다(묶음 = 재료가 허락하는 만큼)', () => {
    const done = play(
      ready(),
      mackerel.id,
      (p) => playWorkshop(p, 0, deriveRng('b', 'x', 0, 0)).choices,
    );
    const ev = done.events.find((e) => e.type === 'job/completed');
    expect(ev?.type).toBe('job/completed');
    const s = done.state;
    expect(s.inventory.find((l) => l.itemId === 'fish.mackerel')).toBeUndefined();
    const made = s.inventory.filter((l) => l.itemId === mackerel.output.item);
    expect(made.reduce((n, l) => n + l.qty, 0)).toBe(mackerel.output.qty);
    expect(made[0]!.quality).toBeGreaterThanOrEqual(2);
    expect(s.stats['crafted.' + mackerel.output.item]).toBe(mackerel.output.qty);
  });

  it('펫이 더 만든 것도 결과에 보인다(품질이 있어도, M8-08e)', () => {
    let helped = 0;
    for (let n = 0; n < 12; n++) {
      const s = ready(`bee${n}`, 4);
      s.pets.with = [addPet(s, data, 'pet.bee').no];
      const { state, events } = play(
        s,
        mackerel.id,
        (p) => playWorkshop(p, 0, deriveRng('b', 'x', 0, 0)).choices,
      );
      const done = events.find((e) => e.type === 'job/completed');
      if (done?.type !== 'job/completed') throw new Error('판이 끝나지 않음');
      const stock = state.inventory
        .filter((l) => l.itemId === mackerel.output.item)
        .reduce((sum, l) => sum + l.qty, 0);
      if (done.help) helped++;
      expect(done.quality).toBeGreaterThan(0);
      expect(done.items[0]!.qty).toBe(stock);
    }
    expect(helped).toBeGreaterThan(0);
  });

  it('큰 설비는 재료가 넉넉하면 두 묶음, 상한 재료는 쓰지 않는다', () => {
    const s = ready('two', 4);
    s.inventory.push({ itemId: 'fish.mackerel', qty: 10, age: 99, quality: 0 });
    const done = play(s, mackerel.id, () => []);
    const made = done.state.inventory
      .filter((l) => l.itemId === mackerel.output.item)
      .reduce((n, l) => n + l.qty, 0);
    expect(made).toBe(mackerel.output.qty * 2);
    const left = done.state.inventory.filter((l) => l.itemId === 'fish.mackerel');
    expect(left).toEqual([{ itemId: 'fish.mackerel', qty: 10, age: 99, quality: 0 }]);
  });
});
