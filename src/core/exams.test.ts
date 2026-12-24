/** 명장 시험: 언제 볼 수 있는지, 붙으면 어떤 재주가 정말로 듣는지 (M9-20d) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { makeExam } from './examPlay';
import { makeCarryPlan } from './jobs/carry';
import { makeDivePlan } from './jobs/dive';
import { makeFarmcarePlan } from './jobs/farmcare';
import { fishingRewards, landAt, makeFishingPlan, type FishingResult } from './jobs/fishing';
import { makeMiningPlan } from './jobs/mining';
import { makeHagglePlan } from './jobs/haggle';
import { reduce } from './reducer';
import { addToInventory } from './inventory';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { exams, hours } = data.exams;
const base = (): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'exam', now: 0 }));
  s.player.gradeId = 'grade.g5';
  return s;
};
const run = (s: GameState, action: Action) => reduce(s, action, data);
const why = (s: GameState, action: Action) =>
  run(s, action).events.find((e) => e.type === 'action/rejected');
const passed = (id: string) => {
  const s = base();
  s.exams.passed = [id];
  return s;
};
const enter = { type: 'exam/enter', id: 'exam.kitchen' } as const;
const cooked = () => {
  const s = base();
  s.stats['cooked.meals'] = 15;
  return s;
};

describe('시험 보기', () => {
  it('그 일을 충분히 해 봐야 보고, 두 시간이 든다', () => {
    expect(why(base(), enter)).toMatchObject({ reason: 'locked' });
    const s = cooked();
    const far = { ...s, player: { ...s.player, regionId: 'region.angaegol' } };
    expect(why(far, enter)).toMatchObject({ reason: 'nothing-here' });
    const r = run(s, enter).state;
    expect(r.clock.hour).toBe(s.clock.hour + hours);
    expect(r.exams).toMatchObject({ at: enter.id, tries: 1 });
    expect(why(r, enter)).toMatchObject({ reason: 'already-done' });
    expect(why(s, { ...enter, id: 'exam.none' })).toMatchObject({ reason: 'nothing-here' });
  });

  it('떨어지면 다시 보고, 붙으면 재주가 남는다', () => {
    let s = run(run(cooked(), enter).state, { type: 'exam/finish', passed: false }).state;
    expect(s.exams).toMatchObject({ at: null, passed: [] });
    s = run(run(s, enter).state, { type: 'exam/finish', passed: true }).state;
    expect(s.exams).toMatchObject({ at: null, passed: [enter.id], tries: 2 });
    expect(why(s, enter)).toMatchObject({ reason: 'already-done' });
    expect(why(s, { type: 'exam/finish', passed: true })).toMatchObject({ reason: 'nothing-here' });
  });

  it('낚시: 바람이 세도 큰 그림자에는 늘 닿는다', () => {
    const exam = exams.find((e) => e.test.kind === 'fishing')!;
    for (let i = 0; i < 300; i++) {
      const at = makeExam(data, exam, `far${i}`);
      if (at.kind !== 'fishing') throw new Error('낚시가 아님');
      for (const cast of at.plan.casts) {
        const { distance, reach } = cast.shadows![0]!;
        expect(landAt(cast, 1)).toBeGreaterThan(distance - reach);
        expect(landAt(cast, 0)).toBeLessThan(distance + reach);
      }
    }
  });

  it('같은 씨앗이면 같은 판이다', () => {
    for (const exam of exams)
      expect(makeExam(data, exam, 'one')).toEqual(makeExam(data, exam, 'one'));
  });
});

describe('배운 재주', () => {
  it('쌍낚시: 처음 낚은 고기만 두 마리가 된다', () => {
    const zone = data.jobs.fishing.zones[0]!.id;
    const fish = makeFishingPlan(base(), data, zone, 1, 0).catches.map((o) => o.itemId);
    const result = {
      catches: [{ itemId: fish[0] }, { itemId: fish[1] }],
    } as unknown as FishingResult;
    const got = (s: GameState) => {
      const m = fishingRewards(makeFishingPlan(s, data, zone, 1, 0), result);
      return [m.get(fish[0]!), m.get(fish[1]!)];
    };
    expect(got(base())).toEqual([1, 1]);
    expect(got(passed('exam.fishing'))).toEqual([2, 1]);
  });

  it('돌빛 보기: 값진 칸 하나를 비춘다', () => {
    const layer = data.jobs.mining.layers[0]!.id;
    expect(makeMiningPlan(base(), data, layer, 1, 0).gleam).toBeUndefined();
    expect(makeMiningPlan(passed('exam.mining'), data, layer, 1, 0).gleam).toHaveLength(1);
    // 귀한 원석이 묻힌 판에서는 늘 그것을 비춘다
    let finds = 0;
    for (let day = 1; day < 400; day++) {
      const plan = makeMiningPlan(passed('exam.mining'), data, layer, day, 0);
      if (!plan.find) continue;
      finds++;
      expect(plan.find.cells).toContain(plan.gleam![0]);
    }
    expect(finds).toBeGreaterThan(0);
  });

  it('겹지게와 덤 물질: 하나씩 는다', () => {
    const errand = data.jobs.carry.errands[0]!.id;
    const boxes = (s: GameState) => makeCarryPlan(s, data, errand, 1, 0).boxes;
    expect(boxes(passed('exam.carry'))).toBe(boxes(base()) + 1);
    const site = data.jobs.dive.sites[0]!.id;
    const dives = (s: GameState) => makeDivePlan(s, data, site, 1, 0).dives;
    expect(dives(passed('exam.dive'))).toBe(dives(base()) + 1);
  });

  it('속마음 묻기와 약손', () => {
    const stall = data.jobs.haggle.stalls[0]!.id;
    const asks = (s: GameState) => {
      const st = structuredClone(s);
      addToInventory(st.inventory, 'fish.mackerel', 20);
      return JSON.stringify(makeHagglePlan(st, data, stall, 1, 0));
    };
    expect(asks(passed('exam.haggle'))).not.toBe(asks(base()));
    const taps = (s: GameState) =>
      makeFarmcarePlan(s, data, data.jobs.farmcare.fields[0]!.id, 1, 0).bigWeedTaps;
    expect(taps(base())).toBeGreaterThan(1);
    expect(taps(passed('exam.farmcare'))).toBe(1);
  });

  it('넉넉한 손: 하루 첫 음식만 두 그릇이다', () => {
    const s = passed('exam.kitchen');
    s.stats['money.earned'] = 5000;
    s.kitchen.known['meal.grilled_fish'] = 2;
    addToInventory(s.inventory, 'fish.goby', 12);
    const pot = ['fish.goby', 'fish.goby', 'fish.goby'].map((itemId) => ({
      itemId,
      age: 0,
      quality: 0,
    }));
    const cook = (from: GameState) => {
      const r = run(from, { type: 'cook/make', picks: pot, result: null });
      const e = r.events.find((x) => x.type === 'cook/made');
      return { state: r.state, bowls: e?.type === 'cook/made' ? e.bowls : r.events };
    };
    const one = cook(s);
    expect(one.bowls).toBe(2);
    expect(cook(one.state).bowls).toBe(1);
    expect(cook({ ...s, exams: base().exams }).bowls).toBe(1);
  });
});
