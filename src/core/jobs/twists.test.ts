/** 오늘의 일이 바꾸는 판(M8-01): 고기 떼·물 새는 굴·이삿짐·버섯 길 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { NO_HAPPENING } from '../happenings';
import { recentRounds } from '../mastery';
import { reduce } from '../reducer';
import { createInitialState, type GameState } from '../state';
import {
  carryPay,
  checkCarryResult,
  isCrushed,
  makeCarryPlan,
  neatLoad,
  stackOf,
  topHeavy,
} from './carry';
import { makeExplorePlan } from './explore';
import { biteFor, checkFishingResult, makeFishingPlan } from './fishing';
import { checkMiningResult, isFlooded, makeMiningPlan, replayMining } from './mining';

const data = getGameData();
const on = (id: string | null, seed = 'twist'): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.clock.day = 9;
  s.player.gradeId = 'grade.g3';
  s.happening = { ...NO_HAPPENING, id: id && `happening.${id}` };
  return s;
};

describe('고기 떼', () => {
  const plan = makeFishingPlan(on('school'), data, 'zone.dock', 9, 8);

  it('던질 때마다 그림자가 보이고, 그 자리에 던지면 그 고기가 문다', () => {
    for (const cast of plan.casts) {
      expect(cast.shadows!.length).toBeGreaterThan(0);
      for (const s of cast.shadows!) {
        expect(s.distance).toBeGreaterThanOrEqual(0);
        expect(s.distance).toBeLessThanOrEqual(1);
        expect(biteFor(plan, cast, s.distance).itemId).toBe(s.itemId);
      }
    }
  });

  it('그림자에 맞지 않는 고기를 냈다고 하면 거부한다', () => {
    const cast = plan.casts[0]!;
    const shadow = cast.shadows![0]!;
    const other = plan.catches.find((c) => c.itemId !== shadow.itemId)!;
    const result = (itemId: string) => ({
      casts: plan.casts.length,
      catches: [{ castIndex: 0, distance: shadow.distance, itemId }],
      missed: plan.casts.length - 1,
      broke: 0,
      escaped: 0,
    });
    expect(checkFishingResult(plan, result(shadow.itemId)).ok).toBe(true);
    expect(checkFishingResult(plan, result(other.itemId)).ok).toBe(false);
  });

  it('보통 날에는 그림자가 없고, 나머지 판은 그대로다', () => {
    const calm = makeFishingPlan(on(null), data, 'zone.dock', 9, 8);
    expect(calm.casts.every((c) => c.shadows === undefined)).toBe(true);
    expect(calm.casts.map((c) => c.catchRoll)).toEqual(plan.casts.map((c) => c.catchRoll));
  });
});

describe('물 새는 굴', () => {
  const state = on('leak');
  const plan = makeMiningPlan(state, data, 'mine.backhill', 9, 8);
  const calm = makeMiningPlan(on(null), data, 'mine.backhill', 9, 8);

  it('아래쪽 광석이 늘고, 칠수록 아래 줄부터 잠긴다', () => {
    const ores = (p: typeof plan) => p.cells.filter((c) => c.ore).length;
    expect(ores(plan)).toBeGreaterThan(ores(calm));
    const bottom = plan.size * plan.size - 1;
    expect(isFlooded(plan, bottom, 0)).toBe(false);
    expect(isFlooded(plan, bottom, plan.floodEvery!)).toBe(true);
    expect(isFlooded(plan, 0, plan.strokes)).toBe(false);
    expect(isFlooded(calm, bottom, calm.strokes)).toBe(false);
  });

  it('잠긴 칸을 쳤다는 성과는 거부한다', () => {
    const { size } = plan;
    // 위쪽의 안전한 칸을 쳐 물이 차게 한 뒤 맨 아래 칸을 친다
    const safe = plan.cells.flatMap((c, i) =>
      i < size * 2 && !c.cracked && !c.ore ? Array(c.hard ? 2 : 1).fill(i) : [],
    ) as number[];
    const hits: number[] = [];
    for (const i of safe) {
      const r = replayMining(plan, [...hits, i], []);
      if (r.ok && hits.length < plan.floodEvery!) hits.push(i);
    }
    expect(hits).toHaveLength(plan.floodEvery!);
    const bottom = plan.cells.findIndex((c, i) => i >= size * (size - 1) && !c.cracked);
    expect(checkMiningResult(plan, { hits }).ok).toBe(true);
    expect(checkMiningResult(plan, { hits: [...hits, bottom] }).ok).toBe(false);
  });
});

describe('급한 이삿짐', () => {
  const plan = makeCarryPlan(on('moving'), data, 'errand.rice_sacks', 9, 8);
  const pay = (load: number[]) => carryPay(plan, { delivered: plan.boxes, drops: [], load });

  it('실을 것보다 많은 짐 가운데서 고른다', () => {
    expect(plan.pile!.length).toBeGreaterThan(plan.boxes);
    const load = neatLoad(plan);
    expect(load).toHaveLength(plan.boxes);
    expect(checkCarryResult(plan, { delivered: plan.boxes, drops: [], load }).ok).toBe(true);
  });

  it('잘 쌓으면 깨지는 것이 없고 흔들림이 적으며, 거꾸로 쌓으면 손해다', () => {
    for (let hour = 6; hour < 18; hour++) {
      const p = makeCarryPlan(on('moving', `m${hour}`), data, 'errand.rice_sacks', 9, hour);
      const load = neatLoad(p);
      const good = stackOf(p, load);
      const bad = stackOf(p, [...load].reverse());
      expect(good.some((_, i) => isCrushed(good, i))).toBe(false);
      expect(topHeavy(good, good.length)).toBeLessThanOrEqual(topHeavy(bad, bad.length));
    }
    const load = neatLoad(plan);
    expect(pay(load)).toBeGreaterThanOrEqual(pay([...load].reverse()));
  });

  it('같은 짐을 두 번 싣거나 없는 짐을 싣지 못한다', () => {
    const load = neatLoad(plan);
    const check = (l: number[]) =>
      checkCarryResult(plan, { delivered: plan.boxes, drops: [], load: l }).ok;
    expect(check([load[0]!, ...load.slice(0, -1)])).toBe(false);
    expect(check([99, ...load.slice(1)])).toBe(false);
    expect(check(load.slice(1))).toBe(false);
  });

  it('보통 날에는 고를 짐이 없고, 싣는 순서를 내면 거부한다', () => {
    const calm = makeCarryPlan(on(null), data, 'errand.rice_sacks', 9, 8);
    expect(calm.pile).toBeUndefined();
    const load = Array.from({ length: calm.boxes }, (_, i) => i);
    expect(checkCarryResult(calm, { delivered: calm.boxes, drops: [], load }).ok).toBe(false);
  });

  it('오늘만의 판은 빠른 작업의 최근 성과에 들어가지 않고, 한 판이면 오늘의 일이 끝난다', () => {
    const play = (id: string | null) => {
      const s = on(id);
      const open = reduce(
        s,
        { type: 'job/start', jobId: 'job.carry', zoneId: 'errand.rice_sacks' },
        data,
      ).state;
      const { day, hour } = open.jobs.active!;
      const p = makeCarryPlan(open, data, 'errand.rice_sacks', day, hour);
      const result = {
        delivered: p.boxes,
        drops: [],
        ...(p.pile ? { load: neatLoad(p) } : {}),
      };
      return reduce(open, { type: 'job/complete', result }, data).state;
    };
    const twisted = play('moving');
    expect(recentRounds(twisted, 'job.carry', 'errand.rice_sacks')).toHaveLength(0);
    expect(twisted.happening.done).toEqual([0]);
    expect(recentRounds(play(null), 'job.carry', 'errand.rice_sacks')).toHaveLength(1);
    expect(twisted.player.money).toBeGreaterThan(play(null).player.money);
  });
});

describe('비 갠 뒤 버섯 길', () => {
  const trail = (id: string | null, hour: number) => {
    const s = on(id, `t${hour}`);
    s.tools.owned.push('tool.weapon.sword1');
    s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
    return makeExplorePlan(s, data, 'trail.backhill', 9, hour)!;
  };

  it('뒷산 첫 갈림길에 버섯 길이 생기고, 길은 셋을 넘지 않는다', () => {
    for (let hour = 6; hour < 18; hour++) {
      const plan = trail('mushroom', hour);
      const room = plan.stages[0]!.find((p) => p.id === 'room.mushroom');
      expect(room?.kind).toBe('gather');
      if (room?.kind === 'gather')
        expect(room.nodes.every((n) => n.itemId === 'herb.rain_mushroom')).toBe(true);
      expect(plan.stages.every((s) => s.length <= 3)).toBe(true);
      const calm = trail(null, hour);
      expect(calm.stages[0]!.some((p) => p.id === 'room.mushroom')).toBe(false);
      expect(calm.stages.slice(1)).toEqual(plan.stages.slice(1));
    }
  });
});
