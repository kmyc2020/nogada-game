import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import {
  checkFishingResult,
  makeFishingPlan,
  type FishingPlan,
  type FishingResult,
} from '../../core/jobs/fishing';
import { createInitialState } from '../../core/state';
import type { InputEvent, InputFrame } from '../engine/types';
import { castGauge, createFishingScene } from './index';

const data = getGameData();
const STEP = 1000 / 60;

type Bot = (view: Record<string, unknown>, down: boolean) => boolean;

/** 장면을 고정 간격으로 끝까지 돌린다. bot은 매 간격 '누르고 있을지'를 정한다 */
function play(plan: FishingPlan, bot: Bot): FishingResult {
  let finished: FishingResult | null = null;
  const scene = createFishingScene(plan, { finish: (r) => (finished = r), labels: {} });
  let down = false;
  let downAt = 0;
  for (let t = STEP; t < plan.roundMs + 2000 && !finished; t += STEP) {
    const want = bot(scene.inspect!(), down);
    const events: InputEvent[] = [];
    if (want && !down) {
      events.push({ type: 'press', t: t - STEP / 2, x: 180, y: 320 });
      downAt = t;
    } else if (!want && down) {
      events.push({
        type: 'release',
        t: t - STEP / 2,
        x: 180,
        y: 320,
        heldMs: t - downAt,
        cancelled: false,
      });
    }
    down = want;
    const frame: InputFrame = {
      events,
      isDown: down,
      heldMs: down ? t - downAt : 0,
      x: 180,
      y: 320,
      dragDx: 0,
      axis: 0,
    };
    scene.update(STEP, frame, t);
  }
  expect(finished).not.toBeNull();
  return finished!;
}

/** 원하는 거리에서 떼고, 입질에 바로 챔질하고, 장력을 안전 구간 가운데에 두는 봇 */
const skilled =
  (target: number): Bot =>
  (v, down) => {
    switch (v.phase) {
      case 'ready':
        return true;
      case 'charging':
        return !((v.gauge as number) >= target);
      case 'bite':
        return true;
      case 'reeling': {
        const mid = (plan.safeLow + plan.safeHigh) / 2;
        const tension = v.tension as number;
        return down ? tension < mid + 8 : tension < mid - 8;
      }
      default:
        return false;
    }
  };

const plan = makeFishingPlan(
  createInitialState(data, { seed: 'bot', now: 0 }),
  data,
  'zone.dock',
  1,
  8,
);

describe('낚시 장면', () => {
  it('힘 게이지는 0에서 올라 1을 찍고 내려온다', () => {
    const cycle = 1.4;
    expect(castGauge(0, cycle)).toBe(0);
    expect(castGauge(350, cycle)).toBeCloseTo(0.5);
    expect(castGauge(700, cycle)).toBeCloseTo(1);
    expect(castGauge(1050, cycle)).toBeCloseTo(0.5);
    expect(castGauge(1400, cycle)).toBeCloseTo(0);
  });

  it('잘하는 봇은 여러 마리를 낚고, 그 성과는 코어 검증을 통과한다', () => {
    for (const target of [0.1, 0.5, 0.9]) {
      const result = play(plan, skilled(target));
      expect(result.catches.length).toBeGreaterThanOrEqual(2);
      expect(result.spooked + result.missed).toBe(0);
      expect(checkFishingResult(plan, result)).toEqual({ ok: true });
      for (const c of result.catches) expect(Math.abs(c.distance - target)).toBeLessThan(0.05);
    }
  });

  it('같은 계획과 같은 입력이면 같은 성과(결정적)', () => {
    expect(play(plan, skilled(0.5))).toEqual(play(plan, skilled(0.5)));
  });

  it('기다리는 중에 누르면 고기가 달아난다(건드림·조급함)', () => {
    let pressedEarly = false;
    const result = play(plan, (v) => {
      if (v.phase === 'ready') return true;
      if (v.phase === 'charging') return (v.gauge as number) < 0.3;
      if (v.phase === 'waiting' && !pressedEarly && (v.now as number) > 3000) {
        pressedEarly = true;
        return true;
      }
      return false;
    });
    expect(result.spooked).toBeGreaterThanOrEqual(1);
    expect(checkFishingResult(plan, result).ok).toBe(true);
  });

  it('입질에 반응하지 않으면 놓치고, 계속 누르고만 있으면 줄이 끊어진다', () => {
    const lazy = play(
      plan,
      (v) => v.phase === 'ready' || (v.phase === 'charging' && (v.gauge as number) < 0.3),
    );
    expect(lazy.missed).toBeGreaterThanOrEqual(1);
    expect(lazy.catches).toEqual([]);

    const greedy = play(plan, (v) => {
      if (v.phase === 'charging') return (v.gauge as number) < 0.3;
      return v.phase !== 'waiting' && v.phase !== 'flying';
    });
    expect(greedy.broke).toBeGreaterThanOrEqual(1);
    expect(greedy.catches).toEqual([]);
  });

  it('챔질 후 손을 떼고 있으면 줄이 느슨해 달아난다', () => {
    const result = play(plan, (v) => {
      if (v.phase === 'ready') return true;
      if (v.phase === 'charging') return (v.gauge as number) < 0.3;
      return v.phase === 'bite';
    });
    expect(result.escaped).toBeGreaterThanOrEqual(1);
  });

  it('낚싯대가 감당할 수 없는 고기는 걸어도 줄이 끊어지고 성과에 들어가지 않는다', () => {
    const weak = { ...plan, rod: { ...plan.rod, maxPower: 0 } };
    const result = play(weak, skilled(0.5));
    expect(result.catches).toEqual([]);
    expect(result.broke).toBeGreaterThanOrEqual(1);
    expect(checkFishingResult(weak, result).ok).toBe(true);
  });
});
