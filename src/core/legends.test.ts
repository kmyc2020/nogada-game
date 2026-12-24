/** M8-07f: 전설 찾기 — 자리·때·방법, 실마리, 징조, 확률 */
import { fateOf } from './calendar';
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { moonOn } from './calendar';
import { harvestYield } from './farm';
import { checkFishingResult, makeFishingPlan } from './jobs/fishing';
import { makeDivePlan, replayDive } from './jobs/dive';
import { liftHit, makeMiningPlan, openSides, replayMining, sidesOf } from './jobs/mining';
import type { GameEvent } from './events';
import {
  CLUES,
  cluesOf,
  gatherClues,
  isLegendKnown,
  isLegendTime,
  legendChance,
  legendsToday,
  legendSight,
  rodNeeded,
} from './legends';
import { reduce } from './reducer';
import { createInitialState, type GameState, type Planting } from './state';
import { isRainbowDay, weatherOn } from './world';

const data = getGameData();
const { legends } = data.legends;
const by = (id: string) => data.legendById[`legend.${id}`]!;

const fresh = (seed: string): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  s.stats['money.earned'] = 1_000_000;
  s.farm.nextId = 100;
  return s;
};
const give = (s: GameState, itemId: string, qty: number) =>
  s.inventory.push({ itemId, qty, age: 0, quality: 0 });
const sure = (s: GameState) => {
  for (const l of legends) s.legends.misses[l.id] = 10;
  return s;
};
const dayWhen = (ok: (day: number) => boolean) => {
  for (let day = 1; day < 400; day++) if (ok(day)) return day;
  throw new Error('그런 날이 없습니다');
};
const run = (s: GameState, ...actions: Parameters<typeof reduce>[1][]) => {
  let state = s;
  const events = [];
  for (const a of actions) {
    const r = reduce(state, a, data);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
};

describe('만날 확률', () => {
  it('못 만날 때마다 오르고, 여섯 판 안에는 꼭 만난다', () => {
    const s = fresh('chance');
    const def = by('moon_bream');
    expect(legendChance(s, data, def)).toBeCloseTo(data.legends.chance.base);
    s.legends.misses[def.id] = 5;
    expect(legendChance(s, data, def)).toBe(1);
  });
});

describe('달바다 참돔(낚시)', () => {
  const full = dayWhen(
    (d) => moonOn(data, d) === 'full' && weatherOn(data, fateOf('sea'), d).id !== 'x',
  );
  const planAt = (s: GameState, zone: string, day: number, hour: number, bait: string | null) =>
    makeFishingPlan(s, data, zone, day, hour, bait);

  it('자리·때·미끼가 모두 맞아야 나오고, 멀리에 나타난다', () => {
    const s = sure(fresh('sea'));
    const plan = planAt(s, 'zone.breakwater', full, 18, 'supply.glint');
    expect(plan.find?.itemId).toBe('fish.moon_bream');
    const spots = plan.casts.flatMap((c) =>
      (c.shadows ?? []).filter((x) => x.itemId === 'fish.moon_bream').map((x) => x.distance),
    );
    expect(spots.length).toBeGreaterThan(0);
    for (const d of spots) expect(d).toBeGreaterThan(0.8);
    for (const [zone, day, hour, bait] of [
      ['zone.dock', full, 18, 'supply.glint'],
      ['zone.breakwater', full + 1, 18, 'supply.glint'],
      ['zone.breakwater', full, 17, 'supply.glint'],
      ['zone.breakwater', full, 18, null],
    ] as const)
      expect(planAt(s, zone, day, hour, bait).find?.grade).not.toBe('legend');
  });

  it('둘만 맞으면 징조가 보이고 맞은 것이 실마리로 남는다. 다 알면 다시 보이지 않는다', () => {
    const s = fresh('sea');
    s.clock = { day: full, hour: 18, minute: 0 };
    s.player.regionId = 'region.mulbitnaru';
    const started = run(s, { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.breakwater' });
    const plan = planAt(started.state, 'zone.breakwater', full, 18, null);
    expect(plan.omen?.legendId).toBe('legend.moon_bream');
    const empty = { casts: 0, catches: [], missed: 0, broke: 0, escaped: 0 };
    const done = run(started.state, { type: 'job/complete', result: empty });
    expect(cluesOf(done.state, 'legend.moon_bream')).toEqual([CLUES.site, CLUES.when]);
    const news = done.events.find((e) => e.type === 'job/completed');
    expect(news?.type === 'job/completed' && news.omen).toEqual({
      legendId: 'legend.moon_bream',
      missed: 2,
    });
    expect(planAt(done.state, 'zone.breakwater', full, 18, null).omen).toBeUndefined();
    expect(legendSight(done.state, data, 'job.fishing', 'zone.dock', full + 1, 8)).toBeNull();
  });
});

describe('안개나루 할배(귀한 갈치 미끼)', () => {
  it('못 낚으면 갈치가 그대로 남고, 낚으면 하나 준다', () => {
    const s = sure(fresh('fog'));
    const fog = dayWhen((d) => weatherOn(data, fateOf('fog'), d).id === 'weather.fog');
    s.clock = { day: fog, hour: 9, minute: 0 };
    s.player.regionId = 'region.meonmul';
    s.explore['trail.grotto'] = { trips: 1, best: 4, dry: 0, wins: 1, tired: 0 };
    s.works.projects['project.lighthouse'] = { paid: 1, items: {}, startedDay: -99 };
    give(s, 'fish.silver_hairtail', 1);
    // 가장 좋은 낚싯대
    for (const t of data.tools.filter((x) => x.slot === data.jobs.fishing.toolSlot)) {
      s.tools.owned.push(t.id);
      s.tools.equipped[t.slot] = t.id;
    }
    const { state } = run(s, {
      type: 'job/start',
      jobId: 'job.fishing',
      zoneId: 'zone.offshore',
    });
    expect(state.jobs.active).not.toBeNull();
    const bait = 'fish.silver_hairtail';
    const plan = makeFishingPlan(state, data, 'zone.offshore', fog, 9, bait);
    expect(plan.find?.itemId).toBe('fish.old_ferryman');
    const miss = { casts: 1, catches: [], missed: 1, broke: 0, escaped: 0, bait };
    const lost = run(state, { type: 'job/complete', result: miss }).state;
    expect(lost.inventory.find((l) => l.itemId === bait)?.qty).toBe(1);
    const castIndex = plan.casts.findIndex((c) => c.shadows?.length);
    const at = plan.casts[castIndex]!.shadows![0]!;
    const hit = {
      ...miss,
      casts: castIndex + 1,
      missed: 0,
      catches: [{ castIndex, distance: at.distance, itemId: 'fish.old_ferryman' }],
    };
    expect(checkFishingResult(plan, hit)).toEqual({ ok: true });
    const won = run(state, { type: 'job/complete', result: hit });
    expect(won.state.inventory.find((l) => l.itemId === bait)).toBeUndefined();
    expect(won.state.inventory.find((l) => l.itemId === 'fish.old_ferryman')?.qty).toBe(1);
    expect(isLegendKnown(won.state, by('old_ferryman'))).toBe(true);
    expect(won.state.legends.misses['legend.old_ferryman']).toBe(0);
    for (const n of Object.values(won.state.fame.points)) expect(Number.isFinite(n)).toBe(true);
    expect(Number.isFinite(won.state.self.xp)).toBe(true);
  });
});

describe('밤하늘 원석(통째로 들어내기)', () => {
  const dark = dayWhen((d) => moonOn(data, d) === 'new');
  const master = (seed: string) => {
    const s = sure(fresh(seed));
    s.player.regionId = 'region.soljae';
    s.fame.points['fame.miner'] = data.fame.tiers[2]!.min;
    return s;
  };

  it('광부 명인이라야 나온다', () => {
    const s = master('pit');
    const plan = makeMiningPlan(s, data, 'mine.soljae_pit', dark, 8);
    expect(plan.find?.itemId).toBe('gem.night_sky');
    expect(plan.find?.glint).toEqual([]);
    s.fame.points['fame.miner'] = data.fame.tiers[1]!.min;
    const low = makeMiningPlan(s, data, 'mine.soljae_pit', dark, 8);
    expect(low.find?.grade).not.toBe('legend');
    expect(low.omen?.legendId).toBe('legend.night_sky');
  });

  it('곡괭이는 튕기고, 둘레가 트이면 들어낸다', () => {
    const plan = {
      ...makeMiningPlan(master('pit'), data, 'mine.soljae_pit', dark, 8),
      strokes: 60,
    };
    plan.cells = plan.cells.map((c, i) =>
      plan.find!.cells.includes(i) ? c : { ...c, cracked: false },
    );
    const [cell] = plan.find!.cells;
    const bounced = replayMining(plan, [cell!]);
    expect(bounced.ok && bounced.replay.felt).toEqual([cell]);
    expect(bounced.ok && bounced.replay.dug[cell!]).toBe(false);
    const early = replayMining(plan, [liftHit(cell!)]);
    expect(early.ok && early.replay.lifts[0]!.ok).toBe(
      openSides(plan, bounced.ok ? bounced.replay.dug : []) >= plan.liftSides,
    );
    const around = [
      ...new Set(
        plan
          .find!.cells.flatMap((i) => sidesOf(plan.size, i))
          .filter((i) => !plan.find!.cells.includes(i)),
      ),
    ];
    const hits = around.flatMap((i) =>
      plan.revealed.includes(i) ? [] : Array(plan.cells[i]!.hard ? plan.hardHits : 1).fill(i),
    ) as number[];
    const r = replayMining(plan, [...hits, liftHit(cell!)]);
    expect(r.ok ? r.replay.lifts : r.problem).toEqual([{ cell, ok: true }]);
    expect(r.ok && r.replay.kept).toContain('gem.night_sky');
  });
});

describe('무지개 참외(밭)', () => {
  const day = dayWhen((d) => d > 8 && isRainbowDay(data, fateOf('rain'), d));
  const plots = (moss: boolean, care = 1): Planting[] =>
    [0, 1, 2, 3].map((id) => ({
      id,
      cropId: 'crop.radish',
      sownDay: day - 3,
      care: [care, care, care],
      find: null,
      strain: 0,
      ...(moss && { moss }),
    }));
  const field = (moss: boolean) => {
    const s = sure(fresh('rain'));
    s.clock = { day, hour: 9, minute: 0 };
    s.farm.plantings = plots(moss);
    return s;
  };

  it('같은 작물 네 칸, 이끼 거름과 돌봄, 무지개 뜬 날이면 함께 열린다', () => {
    const { state, events } = run(field(true), { type: 'farm/harvest' });
    expect(state.inventory.some((l) => l.itemId === 'crop.rainbow_melon')).toBe(true);
    const e = events.find((x) => x.type === 'farm/harvested');
    expect(e?.type === 'farm/harvested' && e.finds?.[0]?.grade).toBe('legend');
  });

  it('물빛 용이 푼 무지개가 있으면 비 갠 이튿날이 아니어도 열린다(M8-06b)', () => {
    const plain = dayWhen((d) => d > 8 && !isRainbowDay(data, fateOf('rain'), d));
    const melon = (won: boolean) => {
      const s = field(true);
      s.clock.day = plain;
      for (const p of s.farm.plantings) p.sownDay = plain - 3;
      if (won) s.fields.doors['door.water_dragon'] = 1;
      const { state } = run(s, { type: 'farm/harvest' });
      return state.inventory.some((l) => l.itemId === 'crop.rainbow_melon');
    };
    expect(melon(false)).toBe(false);
    expect(melon(true)).toBe(true);
  });

  it('거름이 없으면 자리와 때만 알게 된다', () => {
    const { state } = run(field(false), { type: 'farm/harvest' });
    expect(state.inventory.some((l) => l.itemId === 'crop.rainbow_melon')).toBe(false);
    expect(cluesOf(state, 'legend.rainbow_melon')).toEqual([CLUES.site, CLUES.when]);
  });

  it('다 알고 준비가 됐으면 오늘 할 일로 알린다', () => {
    const s = field(true);
    expect(legendsToday(s, data)).toEqual([]);
    s.legends.clues['legend.rainbow_melon'] = [0, 1, 2, 3];
    expect(legendsToday(s, data).map((l) => l.id)).toEqual(['legend.rainbow_melon']);
  });

  it('이끼 거름은 거두는 양도 늘린다', () => {
    const s = field(true);
    const [fed] = plots(true, 0);
    const [plain] = plots(false, 0);
    expect(harvestYield(s, data, fed!).qty).toBeGreaterThanOrEqual(
      harvestYield(s, data, plain!).qty,
    );
  });
});

describe('용궁 진주(물질)', () => {
  const windy = dayWhen((d) => weatherOn(data, fateOf('wind'), d).id === 'weather.wind');
  const planOf = () => {
    const s = sure(fresh('wind'));
    s.player.regionId = 'region.meonmul';
    return makeDivePlan(s, data, 'reef.deep', windy, 9);
  };
  it('바람 부는 날 깊은 자리에 문이 서고, 숨이 절반 넘게 남아야 열린다', () => {
    const base = planOf();
    expect(base.find?.itemId).toBe('gem.dragon_pearl');
    const at = base.find!.at;
    const col = at % base.cols;
    const row = Math.floor(at / base.cols);
    expect(base.cells[at]).toMatchObject({ kind: 'gate' });
    const start = base.start;
    const side = col < start ? 'L' : 'R';
    const moves = side.repeat(Math.abs(col - start)) + 'D'.repeat(row);
    const deep = { ...base, breath: 60 };
    deep.cells = base.cells.map((c) => (c.kind === 'jelly' ? { kind: 'water' as const } : c));
    const open = replayDive(deep, { moves: moves + 'U'.repeat(row) });
    expect(open?.kept).toContain('gem.dragon_pearl');
    const short = replayDive({ ...deep, breath: row + 3 }, { moves });
    expect(short?.shut).toBe(true);
    expect(short?.bag ?? []).not.toContain('gem.dragon_pearl');
  });
});

describe('실마리가 모이는 길', () => {
  it('이웃의 이야기만으로도 다섯 가지를 모두 알 수 있다', () => {
    let s = fresh('talk');
    for (const job of ['fishing', 'dive']) s.stats[`rounds.job.${job}`] = 9;
    s.player.regionId = 'region.mulbitnaru';
    for (const p of data.neighbors.people)
      s.neighbors[p.id] = { step: 0, heard: 0, day: 0, bond: 999, told: 0, shown: [] };
    for (const p of data.neighbors.people)
      for (let i = 0; i < p.hearts.length; i++) {
        s = { ...s, player: { ...s.player, regionId: p.region } };
        s = run(s, { type: 'neighbor/listen', id: p.id }).state;
      }
    for (const l of legends) expect(isLegendKnown(s, l), l.id).toBe(true);
  });

  it('명성만으로도 다섯 가지를 모두 알 수 있다', () => {
    let s = fresh('name');
    const seen: number[] = [];
    // 분야마다 한 단 바로 아래에서 자랑 하나(처음 얻은 레어)로 오른다
    for (const tier of data.fame.tiers) {
      for (const field of data.fame.fields) {
        s.fame.points[field.id] = tier.min - 1;
        const before = s;
        s = structuredClone(s);
        s.fame.points[field.id] = tier.min;
        const at = data.fame.tiers.indexOf(tier) + 1;
        const events: GameEvent[] = [
          { type: 'fame/raised', field: field.id, tier: at, title: '' } as GameEvent,
        ];
        gatherClues(before, s, data, events);
      }
      seen.push(cluesOf(s, 'legend.moon_bream').length);
    }
    expect(seen).toEqual([0, 1, 2, 4]);
    // 초전설은 명성만으로는 모른다
    for (const l of legends)
      expect(isLegendKnown(s, l), l.id).toBe(data.itemById[l.item]!.rarity === 'legend');
  });

  it('낚싯대가 못 버티는 고기면 버티는 낚싯대를 알려 준다', () => {
    const s = fresh('rod');
    const def = by('moon_bream');
    const need = rodNeeded(s, data, def)!;
    expect(need.slot).toBe(data.jobs.fishing.toolSlot);
    s.tools.owned.push(need.id);
    s.tools.equipped[need.slot] = need.id;
    expect(rodNeeded(s, data, def)).toBeNull();
    expect(rodNeeded(s, data, by('night_sky'))).toBeNull();
  });

  it('때는 달·날씨·무지개로 정해진다', () => {
    const s = fresh('time');
    const def = by('dragon_pearl');
    for (let d = 1; d < 60; d++)
      expect(isLegendTime(s, data, def, d)).toBe(
        weatherOn(data, fateOf('time'), d).id === 'weather.wind',
      );
  });
});
