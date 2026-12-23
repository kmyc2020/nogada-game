import { describe, expect, it } from 'vitest';
import { getGameData, type GameData } from '../src/data';
import { loadGameData } from '../src/data/load';
import { rawGameData } from '../src/data/raw';
import type { RawGameData } from '../src/data/schema';
import { checkFishingResult, makeFishingPlan } from '../src/core/jobs/fishing';
import { checkMiningResult, makeMiningPlan } from '../src/core/jobs/mining';
import {
  defaultDisplay,
  haggleSales,
  isGouge,
  makeHagglePlan,
  replayHaggle,
} from '../src/core/jobs/haggle';
import { createRng } from '../src/core/rng';
import { createInitialState } from '../src/core/state';
import { endingDays, evaluate, quantile, runSim } from './evaluate';
import { fishingResultFor, miningResultFor } from './model';
import { playHaggle } from './haggleBot';
import { playLogMarkdown, summarizePlayLog } from './playlog';
import { runOne } from './run';
import { profiles, targets } from './schema';

const data = getGameData();
const normal = profiles.find((p) => p.id === 'normal')!;

interface EditableRaw {
  items: { id: string; basePrice: number }[];
  tools: { tools: { id: string; price: number }[]; supplies: { item: string }[] };
}

/** 데이터를 고쳐서 다시 검증·로드한다 */
function tweak(mutate: (raw: EditableRaw) => void): GameData {
  const raw = structuredClone(rawGameData);
  mutate(raw as unknown as EditableRaw);
  return loadGameData(raw as RawGameData);
}

const small = (d: GameData) =>
  runSim(d, {
    seeds: 3,
    days: 10,
    profiles: profiles.filter((p) => p.id !== 'expert'),
    // 무작위형은 불변식 점검용이라 판정 테스트에서는 뺀다(따로 테스트한다)
    bots: ['labor', 'balanced', 'saver', 'trader'],
    hourlyRounds: 20,
  });

/** 작은 시뮬을 돌리는 판정 테스트의 시간 한도(ms) */
const SIM_TIMEOUT = 30_000;

/**
 * 60일째를 보는 저축형 비교는 뺀다: 균형형이 첫 설비·밭에 돈을 들이는 10일째에는 뜻이 없고,
 * 시드 3개로는 흔들린다. G2 도달일 비율도 뺀다: 첫 레어를 하루 일찍 만난 것만으로 5일 가운데 하루가 움직인다(M8-07a).
 * 둘 다 `npm run sim:quick`과 전체 시뮬이 더 많은 시드로 판정한다(M8-02a).
 */
const shortTargets = targets.filter((t) => t.id !== 'dominance.saver' && t.id !== 'dominance.g2');

const failedIds = (d: GameData) =>
  evaluate(d, small(d), shortTargets)
    .filter((c) => !c.pass)
    .map((c) => c.target.id);

describe('성과 모델', () => {
  it('모델이 만든 성과는 코어 검증을 통과한다(모든 숙련)', () => {
    const s = createInitialState(data, { seed: 'model', now: 0 });
    s.inventory.push({ itemId: 'ore.iron', age: 0, quality: 0, qty: 20 });
    s.inventory.push({ itemId: 'gem.amethyst', age: 0, quality: 0, qty: 3 });
    for (const p of profiles) {
      for (let k = 0; k < 10; k++) {
        const rng = createRng('test.haggle', p.id, k);
        const hp = makeHagglePlan(s, data, data.jobs.haggle.stalls[0]!.id, 1, 8 + k);
        const result = playHaggle(hp, defaultDisplay(hp), p.haggle, rng);
        const replay = replayHaggle(hp, result);
        expect(replay.ok).toBe(true);
        if (!replay.ok) continue;
        expect(haggleSales(replay.session).length).toBeGreaterThan(0);
        // 바가지를 피하는 숙련은 빨간 눈금 이상으로 팔지 않는다
        if (p.haggle.avoidGouge) {
          for (const v of replay.session.visits.filter((x) => x.status === 'sold'))
            expect(isGouge(hp, v)).toBe(false);
        }
      }
      for (let k = 0; k < 10; k++) {
        const rng = createRng('test', p.id, k);
        const fp = makeFishingPlan(s, data, 'zone.dock', 1, 8 + k);
        expect(checkFishingResult(fp, fishingResultFor(data, fp, p, rng)).ok).toBe(true);
        const mp = makeMiningPlan(s, data, 'mine.backhill', 1, 8 + k);
        expect(checkMiningResult(mp, miningResultFor(mp, p, rng)).ok).toBe(true);
      }
    }
  });
});

describe('실행기', () => {
  it(
    '같은 시드면 같은 결과, 불변식 위반·거부된 행동이 없다',
    () => {
      for (const bot of ['labor', 'balanced', 'saver', 'trader'] as const) {
        const a = runOne(data, { bot, profile: normal, seed: 'det', days: 8 });
        const b = runOne(data, { bot, profile: normal, seed: 'det', days: 8 });
        expect(a).toEqual(b);
        expect(a.invariantViolations).toEqual([]);
        expect(a.rejections).toEqual({});
        expect(a.netWorthByDay).toHaveLength(8);
        expect(a.earnedByDay[0]).toBeGreaterThan(0);
      }
    },
    SIM_TIMEOUT,
  );

  it('무작위형: 같은 시드면 같은 결과, 거부는 있어도 불변식은 지키며 뒤 등급 기능까지 닿는다', () => {
    const a = runOne(data, { bot: 'random', profile: normal, seed: 'rnd', days: 16 });
    const b = runOne(data, { bot: 'random', profile: normal, seed: 'rnd', days: 16 });
    expect(a).toEqual(b);
    expect(a.invariantViolations).toEqual([]);
    expect(Object.keys(a.rejections).length).toBeGreaterThan(5);
    expect(a.rounds[data.jobs.haggle.id] ?? 0).toBeGreaterThan(0);
    expect(a.quickRounds).toBeGreaterThan(0);
  });

  it('무작위형을 G4부터 돌려도 길 떠나기·일꾼 고용이 불변식을 지킨다(M4-08)', () => {
    const r = runOne(data, {
      bot: 'random',
      profile: normal,
      seed: 'rnd4',
      days: 20,
      prepare: (s) => {
        s.player.gradeId = 'grade.g4';
        s.player.money = 50_000;
      },
    });
    expect(r.invariantViolations).toEqual([]);
    expect(r.trips).toBeGreaterThan(0);
    expect(r.hired).toBeGreaterThan(0);
    expect(r.workerValue).toBeGreaterThan(0);
  });

  it('균형형은 G4에서 교역과 일꾼으로 돈을 번다(M4-08)', () => {
    const r = runOne(data, {
      bot: 'balanced',
      profile: normal,
      seed: 'g4',
      days: 10,
      prepare: (s) => {
        s.player.gradeId = 'grade.g4';
        s.player.money = 80_000;
      },
    });
    expect(r.invariantViolations).toEqual([]);
    expect(r.trips).toBeGreaterThan(3);
    expect(r.tradeProfit).toBeGreaterThan(0);
    expect(r.hired).toBeGreaterThan(2);
  });

  it('파산 날 아침에 현금·예금·재고를 잃고, 회복 일수를 센다', () => {
    const r = runOne(data, {
      bot: 'balanced',
      profile: normal,
      seed: 'broke',
      days: 12,
      bankruptOnDay: 10,
    });
    expect(r.netWorthByDay[9]!).toBeLessThan(r.netWorthByDay[8]!);
    expect(r.recoveryDays).toBeGreaterThanOrEqual(1);
    expect(r.invariantViolations).toEqual([]);
    expect(r.rejections).toEqual({});
  });

  it('저축형은 도구를 사지 않고, 매매형은 흥정한다', () => {
    const saver = runOne(data, { bot: 'saver', profile: normal, seed: 'kind', days: 12 });
    expect(saver.toolBuys).toEqual([]);
    const trader = runOne(data, { bot: 'trader', profile: normal, seed: 'kind', days: 12 });
    expect(trader.rounds[data.jobs.haggle.id] ?? 0).toBeGreaterThan(0);
  });

  it('엔딩 실행: 마지막 등급에서 시작한 봇은 큰장을 완공하고, 짧은 실행은 못 간 것으로 센다', () => {
    const late = runOne(data, {
      bot: 'balanced',
      profile: normal,
      seed: 'grand',
      days: 30,
      prepare: (s) => {
        s.player.gradeId = 'grade.g6';
        s.player.money = 300_000;
        for (const site of data.jobs.explore.sites)
          s.explore[site.id] = { trips: 1, best: site.stages.length, dry: 0, wins: 1, tired: 0 };
      },
    });
    expect(late.endingDay).toBeLessThanOrEqual(30);
    expect(late.endingSeconds).toBeGreaterThan(0);
    const short = runSim(data, {
      seeds: 1,
      days: 2,
      profiles: [normal],
      bots: ['labor'],
      recoverySeeds: 0,
      hourlyRounds: 1,
      endings: [{ bot: 'balanced', profile: 'normal', seeds: 2, days: 2 }],
    });
    expect(endingDays(short, 'balanced', 'normal')).toEqual([Infinity, Infinity]);
  }, 60_000);

  it('분위수: 도달 못 한 실행(무한대)은 큰 값으로 취급한다', () => {
    expect(quantile([1, 2, 3], 0.5)).toBe(2);
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([5, Infinity, Infinity], 0.5)).toBe(Infinity);
  });
});

describe('목표치 판정', () => {
  it(
    '지금 데이터는 판정에 쓰는 주요 목표를 통과한다',
    () => {
      expect(failedIds(data)).toEqual([]);
    },
    SIM_TIMEOUT,
  );

  it(
    '물건 값을 4배로 부풀리면 G2 도달일·첫날 수입 목표에서 걸린다',
    () => {
      const inflated = tweak((raw) => {
        // 가게에서 파는 물건은 되파는 값보다 싸질 수 없다(검증)
        const sold = new Set(raw.tools.supplies.map((s) => s.item));
        for (const item of raw.items) if (!sold.has(item.id)) item.basePrice *= 4;
      });
      const failed = failedIds(inflated);
      expect(failed).toContain('g2.balanced.normal');
      expect(failed).toContain('day1.labor.normal');
    },
    SIM_TIMEOUT,
  );

  it(
    '물건 값을 1/6로 깎으면 파산 복구 목표에서 걸린다',
    () => {
      const cheap = tweak((raw) => {
        for (const item of raw.items)
          if (!item.id.startsWith('supply.'))
            item.basePrice = Math.max(1, Math.round(item.basePrice / 6));
      });
      expect(failedIds(cheap)).toContain('recovery.normal');
    },
    SIM_TIMEOUT,
  );

  it(
    '광석 값만 3배로 올리면 노가다별 시간당 수입 균형 목표에서 걸린다',
    () => {
      const ore = tweak((raw) => {
        for (const item of raw.items)
          if (item.id.startsWith('ore.') || item.id.startsWith('gem.')) item.basePrice *= 3;
      });
      expect(failedIds(ore)).toContain('jobs.hourly.g1');
    },
    SIM_TIMEOUT,
  );

  it(
    '유리섬유 낚싯대가 터무니없이 비싸면 회수 기간 목표에서 걸린다',
    () => {
      const pricey = tweak((raw) => {
        const rod = raw.tools.tools.find((t) => t.id === 'tool.rod.fiberglass')!;
        rod.price *= 5;
      });
      expect(failedIds(pricey)).toContain('rod.payback.max');
    },
    SIM_TIMEOUT,
  );
});

describe('플레이 기록 요약', () => {
  const base = {
    v: 1,
    at: 0,
    appVersion: '0',
    siteId: 's',
    day: 1,
    hour: 8,
    gradeId: 'grade.g1',
    toolId: null,
    debug: false,
    items: [],
  };
  it('노가다별로 시간·성공률을 묶는다', () => {
    const [fishing, mining] = summarizePlayLog([
      {
        ...base,
        jobId: 'job.fishing',
        elapsedMs: 40_000,
        perf: {
          kind: 'fishing',
          casts: 5,
          caught: 3,
          missed: 1,
          broke: 1,
          escaped: 0,
          distances: [0.2, 0.4, 0.6],
        },
      },
      {
        ...base,
        jobId: 'job.fishing',
        elapsedMs: 60_000,
        debug: true,
        perf: {
          kind: 'fishing',
          casts: 5,
          caught: 3,
          missed: 1,
          broke: 0,
          escaped: 1,
          distances: [0.4, 0.4, 0.4],
        },
      },
      {
        ...base,
        jobId: 'job.mining',
        elapsedMs: 70_000,
        perf: {
          kind: 'mining',
          strokes: 20,
          strokesUsed: 10,
          oreCells: 8,
          collected: 4,
          kept: 2,
          rockfall: true,
        },
      },
    ]);
    expect(fishing).toMatchObject({
      jobId: 'job.fishing',
      rounds: 2,
      debugRounds: 1,
      secondsMedian: 50,
    });
    expect(fishing!.fishing!.landRate).toBeCloseTo(0.75);
    expect(fishing!.fishing!.missRate).toBeCloseTo(0.2);
    expect(fishing!.fishing!.meanDistance).toBeCloseTo(0.4);
    expect(mining!.mining).toEqual({
      collectRate: 0.5,
      rockfallRate: 1,
      strokesUsedRate: 0.5,
      keptPerRound: 2,
    });
    expect(playLogMarkdown([fishing!, mining!], profiles)).toContain('끌어올린 비율: 75%');
  });
});
