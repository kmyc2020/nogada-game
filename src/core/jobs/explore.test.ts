/** M5-04: 탐험 — 판 계획, 성과 검증과 보상, 희귀 재료 보장, 지면 하루가 가지만 잃지 않음, 우두머리 효과 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { bossTired, trailRecord, tripsToRare } from '../explore';
import { isUnlocked, promotionBlock, statValue } from '../progression';
import { reduce } from '../reducer';
import { hoursLeft, itemCount } from '../selectors';
import { createInitialState, type GameState } from '../state';
import {
  explorePlanFor,
  makeExplorePlan,
  placeLoot,
  replayExplore,
  type ExplorePlan,
  type ExploreResult,
} from './explore';

const data = getGameData();
const job = data.jobs.explore;
// 다른 산길은 필드가 되었다(field.test.ts). 산길 규칙은 아직 산길인 달그늘 숲으로 본다
const site = data.trailById['trail.moonshade']!;
const act = (s: GameState, a: Parameters<typeof reduce>[1]) => reduce(s, a, data);
const reason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const fresh = (seed = 'trail'): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.today.jobs[job.id] = 1; // 하루 첫 판 덤은 variety.test.ts에서 따로 본다
  s.player.gradeId = 'grade.g5';
  s.player.regionId = site.region;
  delete s.depots[site.region];
  s.player.money = 50_000;
  s.stats['money.earned'] = 15_000;
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  s.explore['trail.grotto'] = { trips: 1, best: 4, dry: 0, wins: 1, tired: 0 };
  return s;
};
const started = (s = fresh()) => {
  const r = act(s, { type: 'job/start', jobId: job.id, zoneId: site.id });
  expect(reason(r)).toBeNull();
  return { state: r.state, plan: explorePlanFor(r.state, data)! };
};
/** 모든 갈림길의 첫 길을 다 뒤지며 count곳까지 간다 */
const walk = (plan: ExplorePlan, count = plan.stages.length): ExploreResult => {
  const path = plan.stages.slice(0, count).map(() => 0);
  return {
    start: 0,
    path,
    done: path.map((c, i) => {
      const place = plan.stages[i]![c]!;
      return place.kind === 'gather' ? place.nodes.map((_, n) => n) : [0];
    }),
    used: [],
    gifts: plan.stages.slice(0, count).flatMap((stage) => {
      const place = stage[0]!;
      return place.kind === 'meet' ? [{ petId: place.petId, itemId: 'supply.riceball' }] : [];
    }),
    outcome: count === plan.stages.length ? 'won' : 'home',
  };
};
const finish = (s: GameState, result: ExploreResult) => act(s, { type: 'job/complete', result });

describe('탐험 계획', () => {
  it('같은 저장·날·시각이면 같은 길이고, 끝에는 우두머리가 있다', () => {
    const a = makeExplorePlan(fresh(), data, site.id, 3, 10)!;
    expect(makeExplorePlan(fresh(), data, site.id, 3, 10)).toEqual(a);
    expect(makeExplorePlan(fresh(), data, site.id, 4, 10)!.stages).not.toEqual(a.stages);
    expect(a.stages).toHaveLength(site.stages.length + 1);
    expect(a.stages.at(-1)).toMatchObject([{ kind: 'boss', foeId: site.boss.foe }]);
    for (const stage of a.stages.slice(0, -1)) expect(stage.length).toBeGreaterThanOrEqual(2);
    expect(a.stages.at(-2)!.some((p) => p.kind === 'rest')).toBe(true);
  });

  it('무기가 없거나 G5 전이면 떠날 수 없다', () => {
    const bare = fresh();
    delete bare.tools.equipped['slot.weapon'];
    const start = (s: GameState) =>
      reason(act(s, { type: 'job/start', jobId: job.id, zoneId: site.id }));
    expect(start(bare)).toBe('no-tool');
    const poor = fresh();
    poor.player.gradeId = 'grade.g3';
    expect(start(poor)).toBe('locked');
  });
});

describe('성과와 보상', () => {
  it('지나온 곳에서 얻은 것을 받고, 지름길이 열리고, 3시간이 흐른다', () => {
    const { state, plan } = started();
    const result = walk(plan, 2);
    const want = new Map<string, number>();
    for (const i of [0, 1])
      for (const l of placeLoot(plan.stages[i]![0]!, result.done[i]!))
        want.set(l.itemId, (want.get(l.itemId) ?? 0) + l.qty);
    const before = hoursLeft(state, data);
    const r = finish(state, result);
    for (const [id, qty] of want) expect(itemCount(r.state, id)).toBe(qty);
    expect(hoursLeft(r.state, data)).toBe(before - job.round.hours);
    expect(trailRecord(r.state, site.id)).toEqual({ trips: 1, best: 2, dry: 0, wins: 0, tired: 0 });
    // 다음에는 지름길로 갈 수 있다
    const next = started(r.state);
    expect(next.plan.best).toBe(2);
    expect(replayExplore(data, next.plan, { ...walk(next.plan, 0), start: 2 })).not.toBeNull();
    expect(replayExplore(data, next.plan, { ...walk(next.plan, 0), start: 3 })).toBeNull();
  });

  it('지면 그날 남은 시간이 모두 가지만, 얻은 물건과 장비는 남는다', () => {
    let s = fresh();
    s.inventory.push({ itemId: 'supply.riceball', qty: 3, age: 0, quality: 0 });
    let plan: ExplorePlan;
    ({ state: s, plan } = started(s));
    const at = plan.stages[1]!.findIndex((p) => p.kind === 'fight');
    const base = walk(plan, 1);
    const result: ExploreResult = {
      ...base,
      path: [0, at],
      done: [base.done[0]!, []],
      used: [{ itemId: 'supply.riceball', qty: 2 }],
      outcome: 'lost',
    };
    const money = s.player.money;
    const r = finish(s, result);
    expect(reason(r)).toBeNull();
    expect(hoursLeft(r.state, data)).toBe(0);
    expect(r.state.player.money).toBe(money);
    expect(r.state.tools).toEqual(s.tools);
    expect(itemCount(r.state, 'supply.riceball')).toBe(1);
    const got = placeLoot(plan.stages[0]![0]!, base.done[0]!);
    expect(itemCount(r.state, got[0]!.itemId)).toBeGreaterThan(0);
    expect(trailRecord(r.state, site.id).best).toBe(1);
  });

  it('우두머리를 처음 쫓아내면 희귀 재료와 마을에 남는 효과를 얻는다', () => {
    const { state, plan } = started();
    const [effect] = site.reward.effects;
    const cut = statValue(state, data, effect!.stat);
    const r = finish(state, walk(plan));
    const done = r.events.find((e) => e.type === 'job/completed');
    expect(done).toMatchObject({ trip: { won: true, lost: false, rare: true, firstWin: true } });
    expect(itemCount(r.state, site.rare)).toBeGreaterThan(0);
    expect(statValue(r.state, data, effect!.stat)).toBe(cut + (effect as { add: number }).add);
    const again = started(r.state);
    const r2 = finish(again.state, walk(again.plan));
    expect(r2.events.find((e) => e.type === 'job/completed')).toMatchObject({
      trip: { won: true, firstWin: false },
    });
    // 두 번 이겨도 효과는 한 번만
    expect(statValue(r2.state, data, effect!.stat)).toBe(cut + (effect as { add: number }).add);
  });

  it('물길 바위굴은 큰상인부터 열리고, 큰상인이 되려면 안개골 우두머리를 쫓아내야 한다', () => {
    const grotto = data.trailById['trail.grotto']!;
    const s = fresh('grotto');
    s.player.gradeId = 'grade.g4';
    s.stats['money.earned'] = 400_000;
    s.player.money = 50_000;
    expect(isUnlocked(s, data, grotto.unlock)).toBe(false);
    s.workers.crew = Array.from({ length: 4 }, (_, i) => ({
      id: i + 1,
      siteId: 'worksite.fishery',
      days: 0,
    }));
    expect(promotionBlock(s, data)).toBe('requirements-not-met');
    s.explore['trail.foggy'] = { trips: 1, best: 4, dry: 0, wins: 1, tired: 0 };
    expect(promotionBlock(s, data)).toBeNull();
    s.player.gradeId = 'grade.g5';
    expect(isUnlocked(s, data, grotto.unlock)).toBe(true);
    const plan = makeExplorePlan(s, data, grotto.id, 1, 8)!;
    expect(plan.theme).toBe('cave');
  });

  it('희귀 재료는 마지막 갈림길까지 가면 늦어도 정한 횟수 안에 보인다', () => {
    const { rareBy } = job.params;
    for (let n = 0; n < 30; n++) {
      const s = fresh(`rare${n}`);
      s.explore[site.id] = { trips: 5, best: 3, dry: rareBy - 1, wins: 0, tired: 0 };
      expect(tripsToRare(s, data, site)).toBe(1);
      const plan = makeExplorePlan(s, data, site.id, 1, 8)!;
      const last = plan.stages.at(-2)!.filter((p) => p.kind !== 'rest' && p.kind !== 'meet');
      expect(last.every((p) => 'rare' in p && p.rare === site.rare)).toBe(true);
    }
  });

  it('우두머리에게 질 때마다 다음 우두머리가 지치고(한도까지), 이기면 처음으로 돌아간다', () => {
    const { tireStep, tireMax } = job.params;
    const forks = site.stages.length;
    const boss = (s: GameState) => {
      const place = makeExplorePlan(s, data, site.id, s.clock.day, 8)!.stages.at(-1)![0]!;
      if (place.kind !== 'boss') throw new Error('우두머리가 아님');
      return place;
    };
    const trip = (s: GameState, done: number[]) => {
      s.clock.day += 1;
      s.clock.hour = data.game.calendar.dayStartHour;
      s.explore[site.id]!.best = forks;
      const { state } = started(s);
      return structuredClone(
        finish(state, {
          start: forks,
          path: [0],
          done: [done],
          used: [],
          gifts: [],
          outcome: done.length > 0 ? 'won' : 'lost',
        }).state,
      );
    };
    let s = fresh();
    s.explore[site.id] = { trips: 1, best: forks, dry: 0, wins: 0, tired: 0 };
    const full = boss(s);
    s = trip(s, []);
    expect(trailRecord(s, site.id)).toMatchObject({ tired: 1, wins: 0 });
    expect(boss(s).foeHp).toBeCloseTo(full.foeHp * (1 - tireStep));
    expect(boss(s).foeDamage).toBeCloseTo(full.foeDamage * (1 - tireStep));
    for (let n = 0; n < 8; n++) s = trip(s, []);
    expect(bossTired(s, data, site.id)).toBe(tireMax);
    s = trip(s, [0]);
    expect(trailRecord(s, site.id)).toMatchObject({ tired: 0, wins: 1 });
    expect(boss(s)).toMatchObject({ foeHp: full.foeHp, foeDamage: full.foeDamage });
  });

  it('규칙에 맞지 않는 성과는 거절한다', () => {
    const { state, plan } = started();
    const ok = walk(plan, 2);
    const bad: unknown[] = [
      null,
      {},
      { ...ok, start: 1 },
      { ...ok, path: [9, 0] },
      { ...ok, done: [ok.done[0]] },
      { ...ok, done: [[0, 0], ok.done[1]] },
      { ...ok, outcome: 'won' },
      { ...ok, outcome: 'lost' },
      { ...ok, used: [{ itemId: 'supply.riceball', qty: 5 }] },
      { ...ok, used: [{ itemId: 'fish.goby', qty: 1 }] },
      { ...ok, used: [{ itemId: 'supply.riceball', qty: -1 }] },
    ];
    for (const result of bad) expect(replayExplore(data, plan, result)).toBeNull();
    // 가지고 있지 않은 주먹밥을 먹었다고 할 수도 없다
    const cheat = finish(state, { ...ok, used: [{ itemId: 'supply.riceball', qty: 1 }] });
    expect(reason(cheat)).toBe('invalid-result');
  });
});
