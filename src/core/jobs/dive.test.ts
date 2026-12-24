/** M6-04: 섬 물질 — 판 계획, 숨·망사리 규칙, 재생 검증, 보상 */
import { describe, expect, it } from 'vitest';
import { playDive } from '../../../sim/diveBot';
import { profiles } from '../../../sim/schema';
import { getGameData } from '../../data';
import { reduce } from '../reducer';
import { createRng } from '../rng';
import { createInitialState, type GameState } from '../state';
import {
  diveHaul,
  makeDivePlan,
  moveCost,
  replayDive,
  startDive,
  stepDive,
  type DiveCell,
  type DiveMove,
  type DivePlan,
} from './dive';

const data = getGameData();
const job = data.jobs.dive;
const REEF = 'reef.meonmul';

const fresh = (seed = 'dive', tool?: string): GameState => {
  const s = createInitialState(data, { seed, now: 0 });
  s.today.jobs[job.id] = 1; // 하루 첫 판 덤은 variety.test.ts에서 따로 본다
  s.player.gradeId = 'grade.g5';
  s.player.regionId = 'region.meonmul';
  s.explore['trail.grotto'] = { trips: 1, best: 4, dry: 0, wins: 1, tired: 0 };
  if (tool) {
    s.tools.owned.push(tool);
    s.tools.equipped['slot.dive'] = tool;
  }
  return s;
};
const planOf = (seed: string, tool?: string) => makeDivePlan(fresh(seed, tool), data, REEF, 1, 8);

/** 빈 물에 몇 칸만 놓은 판(가운데 열에서 시작) */
const custom = (put: Record<string, DiveCell>, over: Partial<DivePlan> = {}): DivePlan => {
  const base = planOf('custom');
  return {
    ...base,
    breath: 10,
    ...over,
    cells: base.cells.map((_, i) => {
      const key = `${i % base.cols},${Math.floor(i / base.cols)}`;
      return put[key] ?? { kind: 'water' };
    }),
  };
};
const C = planOf('custom').start;
const run = (plan: DivePlan, moves: string) => replayDive(plan, { moves });

describe('판 계획', () => {
  it('같은 시드·날짜·시각이면 같은 바다이고, 들어가는 줄은 바위로 막히지 않는다', () => {
    expect(planOf('a')).toEqual(planOf('a'));
    expect(planOf('a').cells).not.toEqual(planOf('b').cells);
    for (let k = 0; k < 40; k++) {
      const p = planOf(`open${k}`);
      for (let row = 0; row < p.rows; row++)
        expect(p.cells[row * p.cols + p.start]!.kind).not.toBe('rock');
    }
  });

  it('물질 도구가 좋을수록 숨이 길고, 물옷이면 바닥까지 다녀올 수 있다', () => {
    const breaths = [undefined, 'tool.dive.goggles', 'tool.dive.float', 'tool.dive.suit'].map(
      (t) => planOf('t', t).breath,
    );
    expect([...breaths].sort((a, b) => a - b)).toEqual(breaths);
    expect(breaths[3]).toBeGreaterThanOrEqual((job.params.rows - 1) * 2);
    expect(breaths[0]).toBeLessThan((job.params.rows - 1) * 2);
  });
});

describe('숨과 망사리', () => {
  it('한 칸에 숨 1, 물 위에서 옆으로는 0, 바위와 바다 밖으로는 못 간다', () => {
    const p = custom({ [`${C},2`]: { kind: 'rock' } });
    let s = startDive(p);
    expect(moveCost(p, s, 'L')).toBe(0);
    expect(moveCost(p, s, 'U')).toBeNull();
    s = stepDive(p, s, 'D')!.state;
    expect(s.breath).toBe(p.breath - 1);
    expect(stepDive(p, s, 'D')).toBeNull();
  });

  it('보이는 것은 지나가며 담고, 돌무더기는 캐야 담긴다. 물 위로 나와야 내 것이다', () => {
    const p = custom({
      [`${C},1`]: { kind: 'item', item: 'sea.conch' },
      [`${C},2`]: { kind: 'pile', item: 'sea.abalone' },
    });
    expect(run(p, 'DD')).toMatchObject({ bag: ['sea.conch'], kept: [], breath: 8 });
    const dug = run(p, 'DDP')!;
    expect(dug.bag).toEqual(['sea.conch', 'sea.abalone']);
    expect(dug.breath).toBe(8 - p.digCost);
    expect(run(p, 'DDPP')).toBeNull();
    const up = run(p, 'DDPUU')!;
    expect(up).toMatchObject({ bag: [], breath: p.breath, divesLeft: p.dives - 1 });
    expect(diveHaul(up)).toEqual(
      new Map([
        ['sea.conch', 1],
        ['sea.abalone', 1],
      ]),
    );
    expect(diveHaul(dug).size).toBe(0);
  });

  it('숨이 다하면 담은 것의 절반을 놓치고 떠오른다', () => {
    const put = Object.fromEntries(
      [1, 2, 3, 4].map((r) => [`${C},${r}`, { kind: 'item', item: 'sea.conch' } as DiveCell]),
    );
    const s = run(custom(put, { breath: 5 }), 'DDDDD')!;
    expect(s).toMatchObject({ row: 0, bag: [], kept: ['sea.conch', 'sea.conch'] });
  });

  it('해파리는 숨을 더 뺏고, 공기 방울은 채워 주고, 무거우면 올라갈 때 숨이 더 든다', () => {
    const p = custom({
      [`${C},1`]: { kind: 'jelly' },
      [`${C},2`]: { kind: 'bubble' },
    });
    expect(run(p, 'D')!.breath).toBe(p.breath - 1 - p.jellyCost);
    expect(run(p, 'DD')!.breath).toBe(Math.min(p.breath, 10 - 2 - p.jellyCost + p.bubbleGain));
    const s = { ...startDive(p), row: 3, bag: Array(p.heavyFrom).fill('sea.conch') as string[] };
    expect(moveCost(p, s, 'U')).toBe(2);
    expect(moveCost(p, s, 'D')).toBe(1);
  });

  it('정한 횟수만큼 나오면 판이 끝난다', () => {
    const p = custom({});
    const s = run(p, 'DU'.repeat(p.dives))!;
    expect(s.over).toBe(true);
    expect(run(p, 'DU'.repeat(p.dives) + 'D')).toBeNull();
  });
});

describe('성과 검증과 보상', () => {
  it('엉뚱한 성과는 거부한다', () => {
    const p = planOf('bad');
    for (const bad of [null, {}, { moves: 3 }, { moves: 'X' }, { moves: 'U' }])
      expect(replayDive(p, bad), JSON.stringify(bad)).toBeNull();
    expect(replayDive(p, { moves: 'LR'.repeat(1001) })).toBeNull();
  });

  it('봇이 낸 성과를 코어가 받아 해산물을 창고에 넣고 시간을 쓴다', () => {
    const before = fresh('haul');
    const started = reduce(before, { type: 'job/start', jobId: job.id, zoneId: REEF }, data).state;
    const plan = makeDivePlan(started, data, REEF, 1, before.clock.hour);
    const result = playDive(plan, data, profiles[1]!.dive, createRng('bot'));
    const { state, events } = reduce(started, { type: 'job/complete', result }, data);
    expect(events.map((e) => e.type)).toContain('job/completed');
    expect(events.filter((e) => e.type === 'action/rejected')).toEqual([]);
    expect(state.clock.hour).toBe(before.clock.hour + job.round.hours);
    const haul = diveHaul(replayDive(plan, result)!);
    expect(haul.size).toBeGreaterThan(0);
    for (const [id, qty] of haul) {
      const have = state.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);
      expect(have, id).toBe(qty);
      expect(state.stats[`gathered.${id}`]).toBe(qty);
    }
  });

  it('섬 밖이나 등급이 모자라면 시작할 수 없다', () => {
    const s = fresh();
    s.player.gradeId = 'grade.g4';
    const r = reduce(s, { type: 'job/start', jobId: job.id, zoneId: REEF }, data);
    expect(r.events[0]?.type).toBe('action/rejected');
  });

  it('봇은 불가능한 움직임을 하지 않고, 물질을 끝까지 한다', () => {
    for (const p of profiles)
      for (let k = 0; k < 15; k++) {
        const plan = planOf(`bot${k}`, 'tool.dive.float');
        const end = replayDive(plan, playDive(plan, data, p.dive, createRng(p.id, k)));
        expect(end, `${p.id} ${k}`).not.toBeNull();
        expect(end!.kept.length).toBeGreaterThan(0);
      }
  });

  it('움직임 글자는 다섯 가지뿐이다', () => {
    const all: DiveMove[] = ['U', 'D', 'L', 'R', 'P'];
    const p = custom({});
    for (const m of all) expect(() => stepDive(p, startDive(p), m)).not.toThrow();
  });

  it('용 구슬 물옷을 입으면 돌무더기 속이 보이고 해파리에도 쏘이지 않는다(M8-06b)', () => {
    expect(planOf('pearl').pearl).toBeUndefined();
    expect(planOf('pearl', 'tool.dive.dragon')).toMatchObject({ pearl: true, stingproof: true });
  });
});
