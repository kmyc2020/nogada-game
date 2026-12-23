import { describe, expect, it } from 'vitest';
import { getGameData, type GameData } from '../../data';
import { loadGameData } from '../../data/load';
import { rawGameData } from '../../data/raw';
import type { Action } from '../actions';
import { reduce } from '../reducer';
import { createInitialState, type GameState } from '../state';
import {
  biteFor,
  biteWaitSec,
  catchFor,
  checkFishingResult,
  EMPTY_FISHING_RESULT,
  fishingPlanFor,
  makeFishingPlan,
  type FishingPlan,
  type FishingResult,
} from './fishing';

const data = getGameData();
const DOCK = 'zone.dock';
const BREAKWATER = 'zone.breakwater';
const FISHING = 'job.fishing';
/** 하루 첫 판 덤은 variety.test.ts에서, 귀한 고기는 rarity.test.ts에서 따로 본다 */
const fresh = (d = data, seed = 'fish') => {
  const s = createInitialState(d, { seed, now: 0 });
  s.today.jobs[FISHING] = 1;
  return s;
};

function run(state: GameState, action: Action, d: GameData = data) {
  return reduce(state, action, d);
}

function started(state = fresh(), zoneId = DOCK) {
  const r = run(state, { type: 'job/start', jobId: FISHING, zoneId });
  expect(r.events[0]?.type).toBe('job/started');
  return r.state;
}

/** 계획대로 가능한 성과: 앞에서부터 거리 d로 던져 n마리 낚은 것으로 */
function caught(plan: FishingPlan, n: number, d = 0.5): FishingResult {
  const catches = Array.from({ length: n }, (_, castIndex) => ({
    castIndex,
    distance: d,
    itemId: biteFor(plan, plan.casts[castIndex]!, d).itemId,
  }));
  return { ...EMPTY_FISHING_RESULT, casts: n, catches };
}

describe('낚시 판 계획', () => {
  it('같은 시드·날짜·시각·구역이면 같고, 시각이 다르면 다르다', () => {
    const s = fresh();
    const a = makeFishingPlan(s, data, DOCK, 1, 8);
    expect(makeFishingPlan(s, data, DOCK, 1, 8)).toEqual(a);
    expect(makeFishingPlan(s, data, DOCK, 1, 9).casts).not.toEqual(a.casts);
    // 한 판 = 미끼 수만큼 던지기
    expect(a.casts).toHaveLength(data.jobs.fishing.round.casts);
  });

  it('건드림 횟수는 데이터 구간 안이고 시각은 오름차순으로 대기 시간 안에 있다', () => {
    const plan = makeFishingPlan(fresh(), data, DOCK, 3, 10);
    const [min, max] = data.jobs.fishing.params.nibbleCount;
    for (const cast of plan.casts) {
      expect(cast.nibbles.length).toBeGreaterThanOrEqual(min);
      expect(cast.nibbles.length).toBeLessThanOrEqual(max);
      const sorted = [...cast.nibbles].sort((x, y) => x - y);
      expect(cast.nibbles).toEqual(sorted);
      for (const t of cast.nibbles) expect(t > 0.1 && t < 0.9).toBe(true);
    }
  });

  it('장착한 낚싯대 효과가 계획에 반영된다(장력 한계·감당하는 힘)', () => {
    const s = fresh();
    const bamboo = makeFishingPlan(s, data, DOCK, 1, 8);
    s.tools.owned.push('tool.rod.fiberglass');
    s.tools.equipped['slot.rod'] = 'tool.rod.fiberglass';
    const glass = makeFishingPlan(s, data, DOCK, 1, 8);
    expect(glass.rod.tensionMax).toBeCloseTo(bamboo.rod.tensionMax * 1.2);
    expect(glass.rod.maxPower).toBe(bamboo.rod.maxPower + 1);
    expect(glass.safeHigh).toBeCloseTo(
      glass.rod.tensionMax * data.jobs.fishing.params.safeTensionRatio[1],
    );
    // 낚싯대가 바뀌어도 미리 정한 값(어종·대기)은 같다
    expect(glass.casts).toEqual(bamboo.casts);
  });

  it('멀리 던질수록 큰 고기 가중치가 커지고 대기 시간이 길어진다', () => {
    const plan = makeFishingPlan(fresh(), data, DOCK, 1, 8);
    const share = (d: number, itemId: string) => {
      let n = 0;
      for (let i = 0; i < 1000; i++) if (catchFor(plan.catches, d, i / 1000).itemId === itemId) n++;
      return n / 1000;
    };
    expect(share(1, 'fish.black_rockfish')).toBeGreaterThan(share(0, 'fish.black_rockfish'));
    expect(share(0, 'fish.goby')).toBeGreaterThan(share(1, 'fish.goby'));
    const cast = plan.casts[0]!;
    expect(biteWaitSec(plan, cast, 1) - biteWaitSec(plan, cast, 0)).toBeCloseTo(
      data.jobs.fishing.params.farWaitBonusSec,
    );
  });
});

describe('낚시 성과 검증', () => {
  const plan = makeFishingPlan(fresh(), data, DOCK, 1, 8);

  it('계획대로 가능한 성과는 통과한다', () => {
    expect(checkFishingResult(plan, EMPTY_FISHING_RESULT)).toEqual({ ok: true });
    expect(checkFishingResult(plan, caught(plan, 3)).ok).toBe(true);
  });

  it.each<[string, (r: FishingResult) => unknown]>([
    ['객체가 아님', () => 'x'],
    ['음수 횟수', (r) => ({ ...r, missed: -1 })],
    ['정수가 아닌 횟수', (r) => ({ ...r, casts: 1.5 })],
    ['계획보다 많이 던짐', (r) => ({ ...r, casts: plan.casts.length + 1 })],
    ['결과 수가 던진 횟수보다 많음', (r) => ({ ...r, broke: 5 })],
    ['다른 어종', (r) => ({ ...r, catches: [{ ...r.catches[0]!, itemId: 'fish.red_seabream' }] })],
    ['거리 범위 밖', (r) => ({ ...r, catches: [{ ...r.catches[0]!, distance: 1.5 }] })],
    ['같은 던지기를 두 번', (r) => ({ ...r, catches: [r.catches[0]!, r.catches[0]!] })],
    ['던진 횟수 밖의 castIndex', (r) => ({ ...r, casts: 0 })],
  ])('불가능한 성과는 거부한다: %s', (_name, mutate) => {
    const base = caught(plan, 1);
    expect(checkFishingResult(plan, mutate(base)).ok).toBe(false);
  });

  it('시간 제한이 없으니 미끼를 다 써서 모두 낚아도 통과한다', () => {
    const catches = plan.casts
      .map((c, castIndex) => ({
        castIndex,
        distance: 0,
        itemId: catchFor(plan.catches, 0, c.catchRoll),
      }))
      .filter((c) => c.itemId.power <= plan.rod.maxPower)
      .map((c) => ({ ...c, itemId: c.itemId.itemId }));
    const all: FishingResult = { ...EMPTY_FISHING_RESULT, casts: plan.casts.length, catches };
    expect(checkFishingResult(plan, all)).toEqual({ ok: true });
  });

  it('낚싯대가 감당할 수 없는 고기는 거부한다', () => {
    // 첫 던지기를 멀리 던지면 우럭(힘 4)이 무는 값으로 바꾼다: 대나무 낚싯대(힘 3)로는 못 낚는다
    const roll = Array.from({ length: 1000 }, (_, i) => i / 1000).find(
      (r) => catchFor(plan.catches, 1, r).itemId === 'fish.black_rockfish',
    )!;
    const index = 0;
    const casts = plan.casts.map((c, i) => (i === index ? { ...c, catchRoll: roll } : c));
    const plan2 = { ...plan, casts };
    const result: FishingResult = {
      ...EMPTY_FISHING_RESULT,
      casts: index + 1,
      catches: [{ castIndex: index, distance: 1, itemId: 'fish.black_rockfish' }],
    };
    expect(checkFishingResult(plan2, result)).toMatchObject({ ok: false });
    expect(checkFishingResult({ ...plan2, rod: { ...plan.rod, maxPower: 4 } }, result).ok).toBe(
      true,
    );
  });
});

describe('낚시 판 액션', () => {
  it('시작 → 끝내기: 물건이 들어오고 1시간이 지나고 통계가 쌓인다', () => {
    const s1 = started();
    expect(s1.jobs.active).toEqual({ jobId: FISHING, zoneId: DOCK, day: 1, hour: 8 });
    expect(s1.clock.hour).toBe(8);
    const plan = fishingPlanFor(s1, data)!;
    const result = caught(plan, 3);
    const r = run(s1, { type: 'job/complete', result });
    const done = r.events.find((e) => e.type === 'job/completed');
    expect(done).toMatchObject({ jobId: FISHING, zoneId: DOCK, hours: 1 });
    const total = r.state.inventory.reduce((n, lot) => n + lot.qty, 0);
    expect(total).toBe(3);
    expect(r.state.inventory.every((l) => l.age === 0 && l.quality === 0)).toBe(true);
    expect(r.state.clock.hour).toBe(9);
    expect(r.state.jobs.active).toBeNull();
    expect(r.state.stats[`rounds.${FISHING}`]).toBe(1);
    const caughtStats = Object.entries(r.state.stats)
      .filter(([k]) => k.startsWith('caught.'))
      .reduce((n, [, v]) => n + v, 0);
    expect(caughtStats).toBe(3);
    // 낚시는 돈을 직접 주지 않는다(장터에서 판다)
    expect(r.state.player.money).toBe(s1.player.money);
  });

  it('빈손으로 끝내도 시간은 쓴다', () => {
    const r = run(started(), { type: 'job/complete', result: EMPTY_FISHING_RESULT });
    expect(r.state.clock.hour).toBe(9);
    expect(r.state.inventory).toEqual([]);
    expect(r.events[0]).toMatchObject({ type: 'job/completed', items: [] });
  });

  it('불가능한 성과는 거부하고 판은 그대로 남는다', () => {
    const s1 = started();
    const bad = {
      ...EMPTY_FISHING_RESULT,
      casts: 1,
      catches: [{ castIndex: 0, distance: 0, itemId: 'fish.red_seabream' }],
    };
    const r = run(s1, { type: 'job/complete', result: bad });
    expect(r.state).toBe(s1);
    expect(r.events[0]).toMatchObject({ reason: 'invalid-result' });
  });

  it('취소하면 시간을 쓰지 않고, 다시 시작하면 같은 판 계획이 나온다', () => {
    const s1 = started();
    const plan1 = fishingPlanFor(s1, data);
    const s2 = run(s1, { type: 'job/cancel' }).state;
    expect(s2.jobs.active).toBeNull();
    expect(s2.clock.hour).toBe(8);
    const plan2 = fishingPlanFor(started(s2), data);
    expect(plan2).toEqual(plan1);
  });

  it.each<[string, (s: GameState) => GameState, Action, string]>([
    [
      '없는 노가다',
      (s) => s,
      { type: 'job/start', jobId: 'job.nope', zoneId: DOCK },
      'unknown-job',
    ],
    [
      '없는 구역',
      (s) => s,
      { type: 'job/start', jobId: FISHING, zoneId: 'zone.nope' },
      'unknown-zone',
    ],
    [
      '잠긴 구역(G2)',
      (s) => s,
      { type: 'job/start', jobId: FISHING, zoneId: BREAKWATER },
      'locked',
    ],
    [
      '다른 지역',
      (s) => ({ ...s, player: { ...s.player, regionId: 'region.elsewhere' } }),
      { type: 'job/start', jobId: FISHING, zoneId: DOCK },
      'locked',
    ],
    [
      '낚싯대 없음',
      (s) => ({ ...s, tools: { owned: [], equipped: {} } }),
      { type: 'job/start', jobId: FISHING, zoneId: DOCK },
      'no-tool',
    ],
    [
      '시간 부족',
      (s) => ({ ...s, clock: { ...s.clock, hour: data.game.calendar.dayEndHour } }),
      { type: 'job/start', jobId: FISHING, zoneId: DOCK },
      'not-enough-time',
    ],
    [
      '이미 진행 중',
      (s) => started(s),
      { type: 'job/start', jobId: FISHING, zoneId: DOCK },
      'job-in-progress',
    ],
    [
      '판 없이 끝내기',
      (s) => s,
      { type: 'job/complete', result: EMPTY_FISHING_RESULT },
      'no-active-job',
    ],
    ['판 없이 취소', (s) => s, { type: 'job/cancel' }, 'no-active-job'],
    ['판 도중 잠자기', (s) => started(s), { type: 'day/sleep' }, 'job-in-progress'],
    [
      '판 도중 도구 바꾸기',
      (s) => started(s),
      { type: 'tool/equip', toolId: 'tool.rod.bamboo' },
      'job-in-progress',
    ],
  ])('거부: %s', (_name, prepare, action, reason) => {
    const s = prepare(fresh());
    const r = run(s, action);
    expect(r.state).toBe(s);
    expect(r.events).toEqual([{ type: 'action/rejected', action: action.type, reason }]);
  });

  it('G2가 되면 방파제 끝에서 낚을 수 있다', () => {
    const s = fresh();
    s.player.gradeId = 'grade.g2';
    expect(started(s, BREAKWATER).jobs.active?.zoneId).toBe(BREAKWATER);
  });

  it('데이터에 어종을 추가하면 코드 수정 없이 계획·검증·보상에 반영된다', () => {
    const raw = structuredClone(rawGameData) as typeof rawGameData & {
      items: { id: string }[];
      jobs: { fishing: { zones: { id: string; catches: unknown[] }[] } };
    };
    raw.items.push({
      id: 'fish.flounder',
      name: '가자미',
      emoji: '🐟',
      category: 'fish',
      basePrice: 55,
      perish: 'fresh',
      volume: 1,
      tags: ['sea'],
    } as { id: string });
    const dock = raw.jobs.fishing.zones.find((z) => z.id === DOCK)!;
    dock.catches.splice(0, dock.catches.length, {
      item: 'fish.flounder',
      weightNear: 1,
      weightFar: 1,
      power: 1,
    });
    const d2 = loadGameData(raw);
    const s1 = run(
      fresh(d2, 'x'),
      {
        type: 'job/start',
        jobId: FISHING,
        zoneId: DOCK,
      },
      d2,
    ).state;
    const plan = fishingPlanFor(s1, d2)!;
    expect(plan.catches.filter((c) => c.weightNear > 0).map((c) => c.name)).toEqual(['가자미']);
    const r = run(s1, { type: 'job/complete', result: caught(plan, 2) }, d2);
    expect(r.state.inventory).toEqual([{ itemId: 'fish.flounder', qty: 2, age: 0, quality: 0 }]);
  });
});
