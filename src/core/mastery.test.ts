/** M2-09: 숙련도·빠른 작업·평판 단계·바가지 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { addToInventory } from './inventory';
import { catchFor, fishingPlanFor, type FishingResult } from './jobs/fishing';
import {
  applyHaggleMove,
  currentVisit,
  hagglePlanFor,
  isGouge,
  startHaggle,
  type HaggleMove,
} from './jobs/haggle';
import {
  isQuickUnlocked,
  masteryLevel,
  quickExpectation,
  quickReward,
  recentRounds,
} from './mastery';
import { statValue } from './progression';
import { questBoard } from './quests';
import { reduce } from './reducer';
import { reputationTier, reputationTierOf } from './reputation';
import { createInitialState, type GameState } from './state';
import { STAT } from './statIds';

const data = getGameData();
const FISH = 'job.fishing';
const DOCK = 'zone.dock';
const levels = data.masteryLevelsByJob[FISH]!;
const quickAt = levels.find((l) => l.quick)!.xp;

const fresh = (seed = 'mastery'): GameState => createInitialState(data, { seed, now: 0 });

/** 낚시 한 판: 계획의 앞 n번 던짐을 다 낚는다(n=0이면 빈 판) */
function fishRound(s: GameState, n = 0, bait?: string) {
  s = reduce(s, { type: 'job/start', jobId: FISH, zoneId: DOCK }, data).state;
  const plan = fishingPlanFor(s, data, bait ?? null)!;
  const catches = plan.casts.slice(0, n).map((cast, castIndex) => ({
    castIndex,
    distance: 0,
    itemId: catchFor(plan.catches, 0, cast.catchRoll).itemId,
  }));
  const result: FishingResult = {
    casts: plan.casts.length,
    catches,
    missed: 0,
    broke: 0,
    escaped: 0,
    ...(bait ? { bait } : {}),
  };
  return reduce(s, { type: 'job/complete', result }, data);
}

const sleep = (s: GameState) => reduce(s, { type: 'day/sleep' }, data).state;

describe('숙련도', () => {
  it('직접 끝낸 판 하나에 경험치 1, 단계를 넘으면 알리고 효과가 능력치에 쌓인다', () => {
    let s = fresh();
    const base = statValue(s, data, STAT.fishingHookWindowMs);
    let leveled = 0;
    for (let i = 0; i < levels[0]!.xp; i++) {
      if (s.clock.hour >= data.game.calendar.dayEndHour) s = sleep(s);
      const r = fishRound(s);
      s = r.state;
      if (r.events.some((e) => e.type === 'mastery/leveled')) leveled++;
    }
    expect(s.jobs.mastery[FISH]).toBe(levels[0]!.xp);
    expect(masteryLevel(s, data, FISH)).toBe(1);
    expect(leveled).toBe(1);
    const add = levels[0]!.effects.find((e) => e.stat === STAT.fishingHookWindowMs);
    expect(statValue(s, data, STAT.fishingHookWindowMs)).toBe(
      base + (add && 'add' in add ? add.add : 0),
    );
  });

  it('소모품을 쓰지 않은 판만 최근 기록에 남기고, 자리마다 recentRounds개까지', () => {
    let s = structuredClone(fresh());
    addToInventory(s.inventory, 'supply.worm', 1);
    s = fishRound(s, 2, 'supply.worm').state;
    expect(recentRounds(s, FISH, DOCK)).toHaveLength(0);
    const n = data.mastery.quick.recentRounds + 2;
    for (let i = 0; i < n; i++) {
      if (s.clock.hour >= data.game.calendar.dayEndHour) s = sleep(s);
      s = fishRound(s, i % 3).state;
    }
    const recent = recentRounds(s, FISH, DOCK);
    expect(recent).toHaveLength(data.mastery.quick.recentRounds);
    expect(recent.at(-1)!.money).toBe(0);
  });
});

describe('빠른 작업', () => {
  /** 숙련이 빠른 작업 단계에 이르고 최근 기록이 있는 상태 */
  function ready(seed = 'quick'): GameState {
    const s = structuredClone(fresh(seed));
    s.jobs.mastery[FISH] = quickAt;
    s.jobs.recent[`${FISH}/${DOCK}`] = [
      { items: { 'fish.goby': 4, 'fish.mackerel': 1 }, money: 0 },
      { items: { 'fish.goby': 2, 'fish.red_seabream': 1 }, money: 0 },
      { items: { 'fish.goby': 3, 'fish.mackerel': 2 }, money: 0 },
    ];
    return s;
  }

  it('빠른 작업 단계 전에는 잠겨 있고, 최근 기록이 모자라면 할 수 없다', () => {
    const s = structuredClone(fresh());
    expect(isQuickUnlocked(s, data, FISH)).toBe(false);
    const quick = { type: 'job/quick', jobId: FISH, zoneId: DOCK } as const;
    expect(reduce(s, quick, data).events[0]).toMatchObject({ reason: 'locked' });
    s.jobs.mastery[FISH] = quickAt;
    expect(reduce(s, quick, data).events[0]).toMatchObject({ reason: 'no-recent' });
    expect(
      reduce(s, { type: 'job/quick', jobId: 'job.haggle', zoneId: 'stall.ferry_market' }, data)
        .events[0],
    ).toMatchObject({ type: 'action/rejected' });
  });

  it('최근 평균 × ratio, 희귀품은 빼고, 같은 시간이 들며 경험치·최근 기록은 그대로', () => {
    const s = ready();
    const exp = quickExpectation(s, data, FISH, DOCK)!;
    const ratio = data.mastery.quick.ratio;
    expect(exp.items.get('fish.goby')).toBeCloseTo((9 / 3) * ratio);
    expect(exp.items.get('fish.mackerel')).toBeCloseTo((3 / 3) * ratio);
    expect(exp.items.has('fish.red_seabream')).toBe(false);

    const r = reduce(s, { type: 'job/quick', jobId: FISH, zoneId: DOCK }, data);
    const done = r.events[0]!;
    expect(done).toMatchObject({ type: 'job/completed', quick: true, hours: 1 });
    expect(r.state.clock.hour).toBe(s.clock.hour + 1);
    expect(r.state.jobs.mastery[FISH]).toBe(quickAt);
    expect(r.state.jobs.recent).toEqual(s.jobs.recent);
    expect(r.state.stats[`quick.${FISH}`]).toBe(1);
    const goby = r.state.inventory.find((l) => l.itemId === 'fish.goby')?.qty ?? 0;
    expect([2, 3]).toContain(goby);
  });

  it('소수점은 시드 난수로 올려, 여러 번 하면 기대값에 가깝다', () => {
    let total = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      const s = ready(`q${i}`);
      total += quickReward(s, data, FISH, DOCK)!.items.get('fish.mackerel') ?? 0;
    }
    expect(total / N).toBeGreaterThan(0.8 * 0.85);
    expect(total / N).toBeLessThan(0.8 * 1.15);
  });

  it('날씨로 닫힌 날·시간이 없을 때는 일반 판과 같이 거부한다', () => {
    const s = ready();
    s.clock.hour = data.game.calendar.dayEndHour;
    expect(
      reduce(s, { type: 'job/quick', jobId: FISH, zoneId: DOCK }, data).events[0],
    ).toMatchObject({ reason: 'not-enough-time' });
  });
});

describe('평판 단계', () => {
  it('값이 속한 단계를 고르고, 단계 효과가 능력치에 들어간다', () => {
    const tiers = data.reputation.tiers;
    expect(reputationTierOf(data, data.reputation.min).id).toBe(tiers[0]!.id);
    for (const t of tiers) {
      expect(reputationTierOf(data, t.min).id).toBe(t.id);
      if (t.min > data.reputation.min) expect(reputationTierOf(data, t.min - 1).id).not.toBe(t.id);
    }
    const s = structuredClone(fresh());
    expect(statValue(s, data, STAT.questsRewardMul)).toBe(1);
    const known = tiers.find((t) =>
      t.effects.some((e) => e.stat === STAT.questsRewardMul && 'mul' in e && e.mul > 1),
    )!;
    s.player.reputation = known.min;
    expect(reputationTier(s, data).id).toBe(known.id);
    expect(statValue(s, data, STAT.questsRewardMul)).toBeGreaterThan(1);
  });

  it('평판이 높으면 의뢰 보수가 오른다(같은 의뢰)', () => {
    const a = structuredClone(fresh('rep'));
    const b = structuredClone(fresh('rep'));
    b.player.reputation = data.reputation.max;
    const mul = statValue(b, data, STAT.questsRewardMul);
    const offersA = questBoard(a, data);
    const offersB = questBoard(b, data);
    expect(offersB.map((o) => o.templateId)).toEqual(offersA.map((o) => o.templateId));
    for (let i = 0; i < offersA.length; i++) {
      expect(offersB[i]!.reward).toBeGreaterThanOrEqual(offersA[i]!.reward);
      expect(offersB[i]!.reward).toBeCloseTo(offersA[i]!.reward * mul, -1.5);
    }
  });
});

describe('바가지', () => {
  function g2Haggle(seed: string, reputation = 0): GameState {
    const s = structuredClone(createInitialState(data, { seed, now: 0 }));
    s.player.gradeId = 'grade.g2';
    s.player.reputation = reputation;
    addToInventory(s.inventory, 'fish.rockfish', 6);
    addToInventory(s.inventory, 'ore.iron', 8);
    return reduce(s, { type: 'job/start', jobId: 'job.haggle', zoneId: 'stall.ferry_market' }, data)
      .state;
  }
  const display = [
    { itemId: 'fish.rockfish', age: 0, quality: 0 },
    { itemId: 'ore.iron', age: 0, quality: 0 },
  ];

  it('장터 값의 기준 배율 이상에 판 손님마다 평판이 내려간다', () => {
    let checked = 0;
    for (let k = 0; k < 20 && checked < 3; k++) {
      const s = g2Haggle(`gouge${k}`);
      const plan = hagglePlanFor(s, data)!;
      const start = startHaggle(plan, display);
      if (!start.ok) continue;
      const session = start.session;
      const moves: HaggleMove[] = [];
      for (let v = currentVisit(session); v; v = currentVisit(session)) {
        const move: HaggleMove = { kind: 'offer', price: v.wtp };
        moves.push(move);
        applyHaggleMove(session, move);
      }
      const gouges = session.visits.filter((v) => v.status === 'sold' && isGouge(plan, v)).length;
      if (gouges === 0) continue;
      checked++;
      const r = reduce(s, { type: 'job/complete', result: { display, moves } }, data);
      expect(r.state.player.reputation).toBe(gouges * data.jobs.haggle.params.gouge.reputation);
      expect(r.state.stats['haggle.gouges']).toBe(gouges);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('평판이 높으면 손님 지불 의사가 오른다', () => {
    const low = hagglePlanFor(g2Haggle('wtp', 0), data)!;
    const high = hagglePlanFor(g2Haggle('wtp', data.reputation.max), data)!;
    const ratio = high.customers[0]!.mult / low.customers[0]!.mult;
    expect(ratio).toBeGreaterThan(1);
  });

  it('판 도중에는 의뢰를 납품·포기할 수 없다', () => {
    const s = structuredClone(g2Haggle('busy'));
    s.quests.active.push({
      id: 1,
      templateId: 'quest.goby',
      clientId: 'client.inn',
      itemId: 'ore.iron',
      qty: 1,
      reward: 10,
      acceptedDay: 1,
      dueDay: 3,
      minTier: 0,
    });
    s.quests.nextId = 2;
    expect(reduce(s, { type: 'quest/deliver', questId: 1 }, data).events[0]).toMatchObject({
      reason: 'job-in-progress',
    });
    expect(reduce(s, { type: 'quest/abandon', questId: 1 }, data).events[0]).toMatchObject({
      reason: 'job-in-progress',
    });
  });
});
