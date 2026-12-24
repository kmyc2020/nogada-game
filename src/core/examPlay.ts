/**
 * 명장 시험의 판(M9-20d): 노가다 판을 시험장 연장으로 어렵게 차리고, 끝난 판이 붙었는지 본다.
 * 내 장비·펫·비법은 듣지 않는다. 같은 씨앗이면 늘 같은 판이다.
 */
import type { GameData } from '../data';
import type { ExamDef, ExamTest } from '../data/schema';
import { replayFire, type FirePlan } from './cooking';
import {
  carryUnits,
  checkCarryResult,
  makeCarryPlan,
  type BoxKind,
  type CarryPlan,
  type CarryResult,
} from './jobs/carry';
import { diveHaul, makeDivePlan, replayDive, type DivePlan } from './jobs/dive';
import { makeFarmcarePlan, replayFarmcare, type FarmcarePlan } from './jobs/farmcare';
import {
  checkFishingResult,
  makeFishingPlan,
  type FishingPlan,
  type FishingResult,
} from './jobs/fishing';
import { makeHagglePlan, replayHaggle, type HagglePlan } from './jobs/haggle';
import { makeMiningPlan, replayMining, type MiningPlan, type MiningResult } from './jobs/mining';
import {
  nextState,
  replayWorkshop,
  startState,
  turnScore,
  type WorkshopPlan,
} from './jobs/workshop';
import { createRng, type Rng } from './rng';
import { createInitialState, type GameState } from './state';

export type ExamPlan =
  | { kind: 'fishing'; plan: FishingPlan }
  | { kind: 'mining'; plan: MiningPlan }
  | { kind: 'carry'; plan: CarryPlan }
  | { kind: 'haggle'; plan: HagglePlan }
  | { kind: 'farmcare'; plan: FarmcarePlan }
  | { kind: 'workshop'; plan: WorkshopPlan }
  | { kind: 'dive'; plan: DivePlan }
  | { kind: 'kitchen'; plan: FirePlan };

/** 붙었는지 보는 줄 하나: 얻은 것 / 넘어야 하는 것 */
export interface ExamLine {
  what: 'fish' | 'ore' | 'box' | 'sold' | 'price' | 'care' | 'craft' | 'shell' | 'fire';
  got: number;
  need: number;
}

type Test<K extends ExamTest['kind']> = Extract<ExamTest, { kind: K }>;

const mixed = <T>(rng: Rng, list: readonly T[]): T[] =>
  list
    .map((v) => ({ v, r: rng.next() }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.v);

export function makeExam(world: GameData, exam: ExamDef, seed: string): ExamPlan {
  const { test } = exam;
  // 장비도 펫도 날씨도 없는 빈손의 첫날
  const { weather } = world.world;
  const data: GameData = {
    ...world,
    world: {
      ...world.world,
      weather: { ...weather, kinds: weather.kinds.map((k) => ({ ...k, effects: [] })) },
    },
  };
  const state = createInitialState(data, { seed, now: 0 });
  const rng = createRng(seed, exam.id);
  switch (test.kind) {
    case 'fishing':
      return { kind: 'fishing', plan: windyPlan(state, data, test, rng) };
    case 'mining': {
      const layer = {
        ...data.layerById[test.site]!,
        oreCount: test.ores,
        crackCount: test.cracks,
        hardRatio: test.hardRatio,
        strokes: test.strokes,
      };
      const { mining } = data.jobs;
      const params = { ...mining.params, startRevealed: test.revealed };
      const cracked: GameData = {
        ...data,
        layerById: { ...data.layerById, [test.site]: layer },
        jobs: { ...data.jobs, mining: { ...mining, params } },
      };
      const { find: _find, omen: _omen, ...plan } = makeMiningPlan(state, cracked, test.site, 1, 0);
      return { kind: 'mining', plan };
    }
    case 'carry': {
      const { treasure: _treasure, ...plan } = makeCarryPlan(state, data, test.site, 1, 0);
      const kinds = Array.from({ length: test.pile }, (_, i): BoxKind =>
        i < test.heavy ? 'heavy' : i < test.heavy + test.fragile ? 'fragile' : 'plain',
      );
      const { physics: p } = plan;
      return {
        kind: 'carry',
        plan: {
          ...plan,
          boxes: test.boxes,
          pile: mixed(rng, kinds).map((kind) => ({
            kind,
            weight: kind === 'heavy' ? 2 : 1,
            pay: 1,
          })),
          physics: {
            ...p,
            gravity: p.gravity * test.wobble,
            bumpImpulse: p.bumpImpulse * test.wobble,
            slopeAccel: p.slopeAccel * test.wobble,
          },
        },
      };
    }
    case 'haggle': {
      const stocked = {
        ...state,
        inventory: test.goods.map((itemId) => ({ itemId, age: 0, quality: 0, qty: 30 })),
      };
      const plan = makeHagglePlan(stocked, data, test.site, 1, 0);
      const customers = mixed(rng, test.customers).map((id) => {
        const t = data.jobs.haggle.customers.find((c) => c.id === id)!;
        return {
          typeId: t.id,
          name: t.name,
          emoji: t.emoji,
          look: t.look,
          greeting: t.greeting,
          mult: rng.range(t.wtp[0], t.wtp[1]),
          want: rng.int(t.qty[0], t.qty[1]),
          patience: t.patience,
          counterStart: t.counterStart,
          counterStep: t.counterStep,
          walkAway: t.walkAway,
          // 어느 물건이든 보고 간다
          prefers: {},
          pick: rng.next(),
        };
      });
      return { kind: 'haggle', plan: { ...plan, slots: test.slots, customers } };
    }
    case 'farmcare': {
      const { farmcare } = data.jobs;
      const params = {
        ...farmcare.params,
        actions: test.actions,
        dry: [test.dry, test.dry] as [number, number],
        weeds: [test.weeds, test.weeds] as [number, number],
        bugs: [test.bugs, test.bugs] as [number, number],
      };
      const wild = { ...data, jobs: { ...data.jobs, farmcare: { ...farmcare, params } } };
      return { kind: 'farmcare', plan: makeFarmcarePlan(state, wild, test.site, 1, 0) };
    }
    case 'workshop':
      return { kind: 'workshop', plan: fairForge(data, test, rng) };
    case 'dive': {
      // 캘 것이 늘 비슷하게 있는 바다만 낸다
      for (let hour = 0; ; hour++) {
        const { find, omen: _omen, ...plan } = makeDivePlan(state, data, test.site, 1, hour);
        const rich = plan.cells.filter((c) => 'item' in c && test.items.includes(c.item)).length;
        if (!find && rich >= test.rich[0] && rich <= test.rich[1])
          return { kind: 'dive', plan: { ...plan, dives: test.dives, breath: test.breath } };
      }
    }
    case 'kitchen': {
      const marks = [0.35];
      while (marks.length < test.marks) {
        const last = marks.at(-1)!;
        const by = rng.range(...test.swing);
        // 더는 갈 수 없는 쪽이면 돌아선다
        const up = last + by > 0.85 ? false : last - by < 0.2 ? true : rng.chance(0.5);
        marks.push(last + (up ? by : -by));
      }
      const { fire } = data.cooking;
      // 점수가 곧 맞춘 몫이 되게 need는 1
      return {
        kind: 'kitchen',
        plan: { ticks: test.ticks, marks, fire: { ...fire, band: test.band, need: 1 } },
      };
    }
  }
}

/** 던질 때마다 큰 그림자 하나와 잔챙이 둘. 바람이 찌를 민다 */
function windyPlan(state: GameState, data: GameData, test: Test<'fishing'>, rng: Rng): FishingPlan {
  const { find: _find, omen: _omen, ...base } = makeFishingPlan(state, data, test.site, 1, 0);
  const small = base.catches.filter((c) => c.itemId !== test.target);
  const source = base.casts[0]!;
  const casts = Array.from({ length: test.casts }, () => {
    const slots = mixed(rng, [0, 1, 2]);
    const spot = (i: number) => slots[i]! / 3 + rng.range(test.reach, 1 / 3 - test.reach);
    const big = spot(0);
    const wind = test.gust * (rng.chance(0.5) ? 1 : -1) * rng.range(0.4, 1);
    const tiny = () => small[rng.int(0, small.length - 1)]!.itemId;
    return {
      ...source,
      catchRoll: 0,
      waitRoll: rng.next(),
      nibbles: [0.3, 0.6].filter(() => rng.chance(0.5)),
      pullSeed: rng.int(0, 2 ** 31 - 1),
      // 맞바람이 세도 힘껏 던지면 큰 그림자에 닿는다
      gust: Math.max(wind, big - 0.95),
      shadows: [
        { distance: big, reach: test.reach, itemId: test.target },
        { distance: spot(1), reach: test.reach * 0.7, itemId: tiny() },
        { distance: spot(2), reach: test.reach * 0.7, itemId: tiny() },
      ],
    };
  });
  const { safeTensionRatio } = base.params;
  return {
    ...base,
    casts,
    // 그림자를 벗어나면 큰 고기는 물지 않는다
    catches: base.catches.map((c) =>
      c.itemId === test.target ? { ...c, weightNear: 0, weightFar: 0 } : c,
    ),
    rod: {
      tensionMax: test.tension,
      reelSpeed: 1,
      maxPower: test.power,
      hookWindowMs: test.hookMs,
    },
    safeLow: test.tension * safeTensionRatio[0],
    safeHigh: test.tension * safeTensionRatio[1],
  };
}

/** 풀리는 화덕만 낸다: 가장 잘한 점수가 붙는 점수보다 넉넉한 판이 나올 때까지 다시 뽑는다 */
function fairForge(data: GameData, test: Test<'workshop'>, rng: Rng): WorkshopPlan {
  const { workshop } = data.jobs;
  const p = workshop.params;
  const facility = workshop.facilities.find((f) => f.slot === test.slot)!;
  for (;;) {
    const plan: WorkshopPlan = {
      jobId: workshop.id,
      recipeId: '',
      facility: facility.slot,
      gauge: facility.gauge,
      gaugeMax: p.gaugeMax,
      start: rng.int(p.start[0], p.start[1]),
      drifts: test.bands.map(() => rng.int(...test.drift)),
      bands: test.bands.map((b) => [b - test.half, b + test.half]),
      falloff: p.falloff,
      actions: facility.actions.map((a) => ({ ...a })),
      qualityThresholds: [...p.qualityThresholds],
      batches: 1,
      pals: [],
    };
    if (bestForge(plan) >= Math.min(1, test.get + 0.04)) return plan;
  }
}

/** 가장 잘했을 때의 평균 점수. 눈금과 이어질 변화가 같으면 같은 갈래로 묶어 센다 */
export function bestForge(plan: WorkshopPlan): number {
  let front = new Map([[`${plan.start}/0`, { state: startState(plan), sum: 0 }]]);
  plan.bands.forEach((_, turn) => {
    const next: typeof front = new Map();
    for (const { state, sum } of front.values())
      plan.actions.forEach((_a, choice) => {
        const to = nextState(plan, state, turn, choice);
        const total = sum + turnScore(plan, turn, to.gauge);
        const key = `${to.gauge}/${to.pending}`;
        if (total > (next.get(key)?.sum ?? -1)) next.set(key, { state: to, sum: total });
      });
    front = next;
  });
  return Math.max(...[...front.values()].map((x) => x.sum)) / plan.bands.length;
}

/** 끝난 판을 다시 해 보고 줄마다 얻은 것을 센다. 말이 안 되는 성과면 모두 0 */
export function examLines(exam: ExamDef, at: ExamPlan, result: unknown): ExamLine[] {
  const { test } = exam;
  if (test.kind === 'fishing' && at.kind === 'fishing') {
    const ok = checkFishingResult(at.plan, result).ok;
    const got = ok
      ? (result as FishingResult).catches.filter((c) => c.itemId === test.target).length
      : 0;
    return [{ what: 'fish', got, need: test.catch }];
  }
  if (test.kind === 'mining' && at.kind === 'mining') {
    const r = result as MiningResult | null;
    const replay = replayMining(at.plan, r?.hits, r?.blasts ?? []);
    return [{ what: 'ore', got: replay.ok ? replay.replay.kept.length : 0, need: test.get }];
  }
  if (test.kind === 'carry' && at.kind === 'carry') {
    const ok = checkCarryResult(at.plan, result).ok;
    return [
      { what: 'box', got: ok ? carryUnits(at.plan, result as CarryResult) : 0, need: test.get },
    ];
  }
  if (test.kind === 'haggle' && at.kind === 'haggle') {
    const replay = replayHaggle(at.plan, result);
    const sold = replay.ok ? replay.session.visits.filter((v) => v.status === 'sold') : [];
    const fair = sold.reduce((n, v) => n + v.marketPrice * v.qty, 0);
    const paid = sold.reduce((n, v) => n + v.price * v.qty, 0);
    return [
      { what: 'sold', got: sold.length, need: test.sold },
      { what: 'price', got: fair > 0 ? percent(paid / fair) : 0, need: percent(test.ratio) },
    ];
  }
  if (test.kind === 'farmcare' && at.kind === 'farmcare') {
    const replay = replayFarmcare(at.plan, result);
    const got = replay.ok ? percent(replay.replay.care) : 0;
    return [{ what: 'care', got, need: percent(test.get) }];
  }
  if (test.kind === 'workshop' && at.kind === 'workshop') {
    const replay = replayWorkshop(at.plan, result);
    const got = replay.ok ? percent(replay.replay.score) : 0;
    return [{ what: 'craft', got, need: percent(test.get) }];
  }
  if (test.kind === 'dive' && at.kind === 'dive') {
    const end = replayDive(at.plan, result);
    const haul = end ? diveHaul(end) : new Map<string, number>();
    const got = test.items.reduce((n, id) => n + (haul.get(id) ?? 0), 0);
    return [{ what: 'shell', got, need: test.get }];
  }
  if (test.kind === 'kitchen' && at.kind === 'kitchen')
    return [
      { what: 'fire', got: percent(replayFire(at.plan, result) ?? 0), need: percent(test.get) },
    ];
  return [];
}

const percent = (n: number) => Math.floor(n * 100 + 1e-6);

export const examPassed = (lines: readonly ExamLine[]): boolean =>
  lines.length > 0 && lines.every((l) => l.got >= l.need);
