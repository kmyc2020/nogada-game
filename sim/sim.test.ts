import { describe, expect, it } from 'vitest';
import { getGameData, loadGameData, type GameData } from '../src/data';
import { rawGameData } from '../src/data/raw';
import type { RawGameData } from '../src/data/schema';
import { checkFishingResult, makeFishingPlan } from '../src/core/jobs/fishing';
import { checkMiningResult, makeMiningPlan } from '../src/core/jobs/mining';
import { createRng } from '../src/core/rng';
import { createInitialState } from '../src/core/state';
import { evaluate, quantile, runSim } from './evaluate';
import { fishingResultFor, miningResultFor } from './model';
import { playLogMarkdown, summarizePlayLog } from './playlog';
import { runOne } from './run';
import { profiles, targets } from './schema';

const data = getGameData();
const normal = profiles.find((p) => p.id === 'normal')!;

interface EditableRaw {
  items: { id: string; basePrice: number }[];
  tools: { tools: { id: string; price: number }[] };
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
    hourlyRounds: 20,
  });

const failedIds = (d: GameData) =>
  evaluate(d, small(d), targets)
    .filter((c) => !c.pass)
    .map((c) => c.target.id);

describe('성과 모델', () => {
  it('모델이 만든 성과는 코어 검증을 통과한다(모든 숙련)', () => {
    const s = createInitialState(data, { seed: 'model', now: 0 });
    for (const p of profiles) {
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
  it('같은 시드면 같은 결과, 불변식 위반·거부된 행동이 없다', () => {
    for (const bot of ['labor', 'balanced'] as const) {
      const a = runOne(data, { bot, profile: normal, seed: 'det', days: 8 });
      const b = runOne(data, { bot, profile: normal, seed: 'det', days: 8 });
      expect(a).toEqual(b);
      expect(a.invariantViolations).toEqual([]);
      expect(a.rejections).toEqual({});
      expect(a.netWorthByDay).toHaveLength(8);
      expect(a.earnedByDay[0]).toBeGreaterThan(0);
    }
  });

  it('분위수: 도달 못 한 실행(무한대)은 큰 값으로 취급한다', () => {
    expect(quantile([1, 2, 3], 0.5)).toBe(2);
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([5, Infinity, Infinity], 0.5)).toBe(Infinity);
  });
});

describe('목표치 판정', () => {
  it('지금 데이터는 판정에 쓰는 주요 목표를 통과한다', () => {
    expect(failedIds(data)).toEqual([]);
  });

  it('물건 값을 4배로 부풀리면 G2 도달일·첫날 수입 목표에서 걸린다', () => {
    const inflated = tweak((raw) => {
      for (const item of raw.items) if (!item.id.startsWith('supply.')) item.basePrice *= 4;
    });
    const failed = failedIds(inflated);
    expect(failed).toContain('g2.balanced.normal');
    expect(failed).toContain('day1.labor.normal');
  });

  it('광석 값만 3배로 올리면 노가다별 시간당 수입 균형 목표에서 걸린다', () => {
    const ore = tweak((raw) => {
      for (const item of raw.items)
        if (item.id.startsWith('ore.') || item.id.startsWith('gem.')) item.basePrice *= 3;
    });
    expect(failedIds(ore)).toContain('jobs.hourly.g1');
  });

  it('유리섬유 낚싯대가 터무니없이 비싸면 회수 기간 목표에서 걸린다', () => {
    const pricey = tweak((raw) => {
      const rod = raw.tools.tools.find((t) => t.id === 'tool.rod.fiberglass')!;
      rod.price *= 5;
    });
    expect(failedIds(pricey)).toContain('rod.payback.max');
  });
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
