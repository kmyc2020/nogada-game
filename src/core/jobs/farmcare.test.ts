/** M3-03: 밭 돌보기 — 판 계획, 누르기·시간 흐름, 재생 검증, 돌봄 점수와 작물 적용 */
import { describe, expect, it } from 'vitest';
import { playFarmcare } from '../../../sim/farmcareBot';
import { getGameData } from '../../data';
import { careAverage, careToday, qualityFor } from '../farm';
import { reduce } from '../reducer';
import { deriveRng } from '../rng';
import { addPet } from '../pets';
import { createInitialState, type GameState } from '../state';
import {
  applyTap,
  bugNext,
  idleDamage,
  makeFarmcarePlan,
  replayFarmcare,
  tapKind,
  tick,
  type FarmcarePlan,
} from './farmcare';

const data = getGameData();
const job = data.jobs.farmcare;
const field = job.fields[0]!.id;
const radish = data.cropById['crop.radish']!;

const fresh = (seed = 'care'): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g3';
  s.player.money = 100_000;
  s.stats['money.earned'] = 1500;
  return s;
};
const act = (s: GameState, a: Parameters<typeof reduce>[1]) => reduce(s, a, data);
const rejectReason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const planOf = (seed: string): FarmcarePlan => makeFarmcarePlan(fresh(seed), data, field, 1, 8);

describe('판 계획', () => {
  it('같은 시드·날짜·시각이면 같은 밭, 일거리 수는 데이터 구간 안', () => {
    const a = planOf('x');
    expect(planOf('x')).toEqual(a);
    expect(planOf('y')).not.toEqual(a);
    const p = job.params;
    const dry = a.start.cells.filter((c) => c.dry).length;
    const weeds = a.start.cells.filter((c) => c.weed === 1).length;
    expect(dry).toBeGreaterThanOrEqual(p.dry[0]);
    expect(dry).toBeLessThanOrEqual(p.dry[1]);
    expect(weeds).toBeGreaterThanOrEqual(p.weeds[0]);
    expect(weeds).toBeLessThanOrEqual(p.weeds[1]);
    expect(a.start.bugs.length).toBeGreaterThanOrEqual(p.bugs[0]);
    expect(a.start.bugs.length).toBeLessThanOrEqual(p.bugs[1]);
    expect(a.start.cells).toHaveLength(p.size * p.size);
  });
});

describe('누르기와 시간 흐름', () => {
  const blank = (): FarmcarePlan => {
    const plan = planOf('blank');
    return {
      ...plan,
      start: {
        cells: plan.start.cells.map(() => ({
          dry: false,
          weed: 0 as const,
          weedTimer: 0,
          weedTugs: 0,
          bites: 0,
        })),
        bugs: [],
        turn: 0,
      },
    };
  };

  it('벌레 > 잡초 > 마른 흙 순으로 일하고, 할 일 없는 칸은 손을 쓰지 않는다', () => {
    const plan = blank();
    const b = plan.start;
    b.cells[0] = { dry: true, weed: 1, weedTimer: 3, weedTugs: 0, bites: 0 };
    b.bugs.push({ cell: 0, dir: 1 });
    expect(tapKind(plan, b, 0)).toBe('bug');
    const after = applyTap(plan, b, 0)!.board;
    expect(after.bugs).toHaveLength(0);
    expect(tapKind(plan, after, 0)).toBe('pull');
    const after2 = applyTap(plan, after, 0)!.board;
    expect(tapKind(plan, after2, 0)).toBe('water');
    expect(tapKind(plan, b, 1)).toBeNull();
    expect(applyTap(plan, b, 1)).toBeNull();
  });

  it('큰 잡초는 정해진 횟수만큼 당겨야 뽑힌다', () => {
    const plan = blank();
    plan.start.cells[12] = { dry: false, weed: 2, weedTimer: 9, weedTugs: 0, bites: 0 };
    let b = plan.start;
    for (let k = 1; k < plan.bigWeedTaps; k++) {
      expect(tapKind(plan, b, 12)).toBe('tug');
      b = applyTap(plan, b, 12)!.board;
    }
    expect(tapKind(plan, b, 12)).toBe('pull');
    expect(applyTap(plan, b, 12)!.board.cells[12]!.weed).toBe(0);
  });

  it('벌레는 화살표 방향으로 가며 갉고, 가장자리에서 돌아선다', () => {
    const plan = blank();
    const size = plan.size;
    expect(bugNext(size, { cell: 0, dir: 0 })).toEqual({ cell: size, dir: 2 });
    expect(bugNext(size, { cell: 0, dir: 1 })).toEqual({ cell: 1, dir: 1 });
    plan.start.bugs.push({ cell: 0, dir: 1 });
    const b = tick(plan, plan.start);
    expect(b.bugs[0]!.cell).toBe(1);
    expect(b.cells[1]!.bites).toBe(1);
  });

  it('싹은 차례가 다하면 큰 잡초가 되고, 큰 잡초는 옆 칸에 싹을 퍼뜨린다', () => {
    const plan = blank();
    plan.start.cells[12] = { dry: false, weed: 1, weedTimer: 1, weedTugs: 0, bites: 0 };
    let b = tick(plan, plan.start);
    expect(b.cells[12]!.weed).toBe(2);
    for (let k = 0; k < plan.weedGrowTurns; k++) b = tick(plan, b);
    expect(b.cells.filter((c) => c.weed === 1)).toHaveLength(1);
    expect(b.cells[12 - plan.size]!.weed).toBe(1); // 위 칸부터
  });
});

describe('재생과 점수', () => {
  it('아무것도 안 하면 0점, 할 일 없는 칸·손보다 많은 누름은 실패', () => {
    const plan = planOf('r');
    expect(idleDamage(plan)).toBeGreaterThan(0);
    const idle = replayFarmcare(plan, { taps: [] });
    expect(idle.ok && idle.replay.care).toBe(0);
    const emptyCell = plan.start.cells.findIndex((_, i) => tapKind(plan, plan.start, i) === null);
    expect(replayFarmcare(plan, { taps: [emptyCell] }).ok).toBe(false);
    expect(replayFarmcare(plan, { taps: Array(plan.actions + 1).fill(0) }).ok).toBe(false);
    expect(replayFarmcare(plan, null).ok).toBe(false);
  });

  it('잘 돌보는 봇은 여러 시드에서 높은 점수를 받고, 덤벙대는 봇은 그보다 낮다', () => {
    const scores = (mistake: number) =>
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((seed) => {
        const plan = planOf(seed);
        const r = replayFarmcare(plan, playFarmcare(plan, mistake, deriveRng(seed, 'bot', 0, 0)));
        if (!r.ok) throw new Error(r.reason);
        return r.replay.care;
      });
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const good = mean(scores(0));
    expect(good).toBeGreaterThan(0.6);
    expect(mean(scores(0.6))).toBeLessThan(good);
  });
});

describe('작물에 돌봄 적용', () => {
  const planted = (seed = 'tend') => {
    const r = act(fresh(seed), { type: 'farm/sow', cropId: radish.id, plots: 2 });
    return r.state;
  };
  const playRound = (s: GameState, taps: (plan: FarmcarePlan) => number[]) => {
    const started = act(s, { type: 'job/start', jobId: job.id, zoneId: field });
    expect(started.events[0]?.type).toBe('job/started');
    const st = started.state;
    const plan = makeFarmcarePlan(st, data, field, st.jobs.active!.day, st.jobs.active!.hour);
    return act(st, { type: 'job/complete', result: { taps: taps(plan) } });
  };
  const best = (plan: FarmcarePlan) => playFarmcare(plan, 0, deriveRng('t', 'bot', 0, 0)).taps;

  it('자라는 작물이 없으면 시작할 수 없다', () => {
    expect(rejectReason(act(fresh(), { type: 'job/start', jobId: job.id, zoneId: field }))).toBe(
      'nothing-to-tend',
    );
  });

  it('점수가 그날 몫으로 자라는 칸 모두에 들어가고, 다시 하면 더 좋은 점수만 남는다', () => {
    const s = planted();
    const done = playRound(s, best);
    const ev = done.events.find((e) => e.type === 'job/completed');
    expect(ev?.type === 'job/completed' && ev.care?.plots).toBe(2);
    const score = ev?.type === 'job/completed' ? ev.care!.score : 0;
    expect(score).toBeGreaterThan(0);
    for (const p of done.state.farm.plantings) expect(p.care).toEqual([score]);
    expect(careToday(done.state, data, done.state.clock.day)).toBe(score);
    const again = playRound(done.state, () => []);
    for (const p of again.state.farm.plantings) expect(p.care).toEqual([score]);
  });

  it('꿀벌은 밭을 돌보고 온 날에만 심은 것을 하루 앞당긴다(M8-08e)', () => {
    const s = structuredClone(planted());
    s.pets.with = [addPet(s, data, 'pet.bee').no];
    const pollen = (r: ReturnType<typeof playRound>) => {
      const e = r.events.find((x) => x.type === 'job/completed');
      return e?.type === 'job/completed' ? e.care?.pollen : undefined;
    };
    const idle = playRound(s, () => []);
    expect(pollen(idle)).toBe(0);
    const tended = playRound(idle.state, best);
    expect(pollen(tended)).toBe(2);
    expect(tended.state.farm.plantings.every((p) => p.pollen)).toBe(true);
    // 한 번 심은 것에 한 번
    expect(pollen(playRound(tended.state, best))).toBe(0);
  });

  it('자라는 날마다 잘 돌보면 품질이 오른다', () => {
    let s = planted('q');
    for (let d = 0; d < radish.growthDays; d++) {
      s = playRound(s, best).state;
      s = act(s, { type: 'day/sleep' }).state;
    }
    const p = s.farm.plantings[0]!;
    expect(p.care).toHaveLength(radish.growthDays);
    expect(qualityFor(data, careAverage(data, p))).toBeGreaterThanOrEqual(1);
    // 익은 칸은 더 돌볼 수 없다
    expect(rejectReason(act(s, { type: 'job/start', jobId: job.id, zoneId: field }))).toBe(
      'nothing-to-tend',
    );
  });
});
