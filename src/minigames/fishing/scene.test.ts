import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import {
  checkFishingResult,
  makeFishingPlan,
  type FishingPlan,
  type FishingResult,
} from '../../core/jobs/fishing';
import type { MishapWho } from '../../core/jobs/mishap';
import { addPet } from '../../core/pets';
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
  // 판에는 시간 제한이 없다: 봇이 멈추지 않는 한 미끼를 다 쓰면 끝난다(안전장치 10분)
  for (let t = STEP; t < 600_000 && !finished; t += STEP) {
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
      moveDx: 0,
      axis: 0,
    };
    scene.update(STEP, frame, t);
  }
  expect(finished).not.toBeNull();
  return finished!;
}

/**
 * 원하는 거리에서 떼고, 입질 뒤 reactMs 만에 챔질하고, 장력을 안전 구간 가운데에 두는 봇.
 * 판정이 반응 속도에 좌우되지 않는지 보려고 반응 시간을 바꿔 본다.
 */
const skilled =
  (target: number, reactMs = 0): Bot =>
  (v, down) => {
    switch (v.phase) {
      case 'ready':
        return true;
      case 'charging':
        return !((v.gauge as number) >= target);
      case 'bite':
        return (v.now as number) >= (v.biteAt as number) + reactMs;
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
      expect(result.missed).toBe(0);
      // 미끼를 다 쓰고, 던질 때마다 결과가 하나씩 난다(판 끝에서 끊기는 시도가 없다)
      expect(result.casts).toBe(plan.casts.length);
      expect(result.catches.length + result.missed + result.broke + result.escaped).toBe(
        plan.casts.length,
      );
      expect(checkFishingResult(plan, result)).toEqual({ ok: true });
      for (const c of result.catches) expect(Math.abs(c.distance - target)).toBeLessThan(0.05);
    }
  });

  it('가마우지는 놓친 고기를 두 번까지 물어 오고, 그 성과도 검증을 통과한다(M8-08e)', () => {
    const s = createInitialState(data, { seed: 'bot', now: 0 });
    s.pets.with = [addPet(s, data, 'pet.cormorant').no];
    const helped = makeFishingPlan(s, data, 'zone.dock', 1, 8);
    /** 입질은 받지만 감지 않는다: 줄이 느슨해 다 달아난다 */
    const lazy: Bot = (v, down) => v.phase !== 'reeling' && skilled(0.3)(v, down);
    const alone = play(plan, lazy);
    const result = play(helped, lazy);
    expect(alone.catches).toHaveLength(0);
    expect(result.catches).toHaveLength(2);
    expect(result.escaped).toBe(alone.escaped - 2);
    expect(checkFishingResult(helped, result)).toEqual({ ok: true });
  });

  it('같은 계획과 같은 입력이면 같은 성과(결정적)', () => {
    expect(play(plan, skilled(0.5))).toEqual(play(plan, skilled(0.5)));
  });

  it('반응이 느려도(입질 뒤 0.9초) 챔질에 성공한다', () => {
    const result = play(plan, skilled(0.3, 900));
    expect(result.missed).toBe(0);
    expect(result.catches.length).toBeGreaterThanOrEqual(2);
  });

  it('기다리는 중에 일찍 누르면 입질이 늦어질 뿐 미끼를 잃지 않는다', () => {
    let pressedAt: number | null = null;
    let biteBefore = 0;
    let biteAfter = 0;
    const base = skilled(0.3);
    const result = play(plan, (v, down) => {
      if (v.phase === 'waiting' && (v.castIndex as number) === 0 && pressedAt === null) {
        pressedAt = v.now as number;
        biteBefore = v.biteAt as number;
        return true;
      }
      if (v.phase === 'waiting' && pressedAt !== null && biteAfter === 0) {
        biteAfter = v.biteAt as number;
        return false;
      }
      return base(v, down);
    });
    expect(biteAfter - biteBefore).toBeCloseTo(data.jobs.fishing.params.earlyPressDelaySec * 1000);
    expect(result.casts).toBe(plan.casts.length);
    expect(result.missed).toBe(0);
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
      return v.phase === 'ready' || v.phase === 'bite' || v.phase === 'reeling';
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

  it('에픽은 두 번 크게 버틴다. 손을 떼고 버티면 낚고, 계속 감으면 줄이 끊어진다(M8-07a)', () => {
    const always: typeof data = {
      ...data,
      rarity: {
        ...data.rarity,
        epic: { ...data.rarity.epic, base: 1, max: 1 },
      },
    };
    const s = createInitialState(data, { seed: 'epic', now: 0 });
    s.player.gradeId = 'grade.g4';
    s.tools.owned.push('tool.rod.carbon');
    s.tools.equipped['slot.rod'] = 'tool.rod.carbon';
    const rich = makeFishingPlan(s, always, 'zone.breakwater', 1, 8);
    expect(rich.find?.grade).toBe('epic');
    const hunter =
      (minds: boolean): Bot =>
      (v, down) => {
        const { reach } = data.rarity.fishing;
        if (v.phase === 'charging' && v.glow !== null)
          return Math.abs((v.gauge as number) - (v.glow as number)) > reach * 0.5;
        if (v.rush) return !minds;
        return skilled(0.5)(v, down);
      };
    const calm = play(rich, hunter(true));
    expect(calm.catches.filter((c) => c.itemId === rich.find!.itemId)).toHaveLength(1);
    expect(checkFishingResult(rich, calm)).toEqual({ ok: true });
    const greedy = play(rich, hunter(false));
    expect(greedy.catches.some((c) => c.itemId === rich.find!.itemId)).toBe(false);
    expect(greedy.broke).toBeGreaterThan(0);
  });
});

describe('낚시하다 끌려가기(M9-83)', () => {
  const troubled = (who: MishapWho): FishingPlan => ({
    ...plan,
    mishap: { cast: 1, who, seed: 'x', first: false, soft: 0, pet: null },
  });
  /** 물이 검어지면 하던 대로 쥐거나(hold) 놓는다 */
  const bot =
    (hold: boolean, seen: string[] = []): Bot =>
    (v, down) => {
      if (seen.at(-1) !== v.phase) seen.push(v.phase as string);
      return v.phase === 'dark' ? hold : skilled(0.3)(v, down);
    };

  it('놓아주면 그림자가 지나가고 감던 고기를 이어 감는다', () => {
    const seen: string[] = [];
    const p = troubled('small');
    const r = play(p, bot(false, seen));
    expect(r.mishap).toEqual({ end: 'let', at: 1 });
    expect(seen.slice(seen.indexOf('dark')).slice(0, 3)).toEqual(['dark', 'gone', 'reeling']);
    expect(seen.filter((x) => x === 'dark')).toHaveLength(1);
    expect(r.catches.map((c) => c.castIndex)).toContain(1);
    expect(r.casts).toBe(p.casts.length);
    expect(checkFishingResult(p, r)).toEqual({ ok: true });
  });

  it('계속 감으면 끌려가고, 세 번 뒤집히면 판이 거기서 끝난다', () => {
    const p = troubled('master');
    const r = play(p, bot(true));
    expect(r.mishap).toEqual({ end: 'lost', at: 1 });
    expect(r.casts).toBe(2);
    expect(checkFishingResult(p, r)).toEqual({ ok: true });
  });

  it('아는 사이가 된 터줏대감은 쥐든 놓든 다녀가기만 한다', () => {
    for (const hold of [true, false]) {
      const p = troubled('friend');
      const r = play(p, bot(hold));
      expect(r.mishap).toEqual({ end: 'visit', at: 1 });
      expect(r.casts).toBe(p.casts.length);
      expect(checkFishingResult(p, r)).toEqual({ ok: true });
    }
  });
});
