import { describe, expect, it } from 'vitest';
import { getGameData } from '../src/data';
import { dealTasks, isJudged, judgedFrom, runSim, simTasks } from './evaluate';
import { focusOptions, focusRows, perRun, spread } from './focus';
import { profiles, targets } from './schema';

const data = getGameData();
const pick = (...ids: string[]) => targets.filter((t) => ids.includes(t.id));

describe('맞춤 시뮬', () => {
  it('고른 목표에 필요한 봇·숙련·날수만 돌린다', () => {
    const legend = focusOptions(pick('find.legend.normal'), []);
    expect(legend).toMatchObject({ bots: ['balanced'], days: 80, recoverySeeds: 0, endings: [] });
    expect(legend.profiles.map((p) => p.id)).toEqual(['normal']);
    // 견주는 목표는 균형형도 함께 돌린다
    expect(focusOptions(pick('dominance.saver'), []).bots).toEqual(['balanced', 'saver']);
    // 엔딩 목표는 매일 도는 봇을 돌리지 않는다
    const late = focusOptions(pick('ending.balanced.novice'), ['--seeds', '5']);
    expect(late.bots).toEqual([]);
    expect(late.endings).toEqual([{ bot: 'balanced', profile: 'novice', seeds: 5, days: 170 }]);
    // 봇을 안 정한 목표(불변식)는 모두 돌린다
    expect(focusOptions(pick('invariants'), []).bots).toHaveLength(7);
    expect(focusOptions(pick('invariants'), []).profiles).toEqual(profiles);
  });

  it('모든 목표를 하나씩 골라도 판정할 수 있는 설정이 나온다', () => {
    for (const t of targets) {
      const o = focusOptions([t], []);
      expect(o.days, t.id).toBeGreaterThanOrEqual(Math.max(1, judgedFrom(t)));
      const work = (o.bots ?? []).length + (o.endings ?? []).length + (o.recoverySeeds ?? 0);
      expect(work + (o.hourlyRounds ?? 0), t.id).toBeGreaterThan(0);
    }
  });

  it('60일째 값은 60일을 돌린 시뮬에서만 판정한다', () => {
    const t = pick('dominance.saver')[0]!;
    expect([16, 59, 60, 80].map((d) => isJudged(t, d))).toEqual([false, false, true, true]);
  });

  it('값·흔들리는 범위·판마다 값을 보이고, 시드가 적으면 알린다', () => {
    const goal = pick('day1.labor.normal');
    const result = runSim(data, { ...focusOptions(goal, ['--seeds', '4', '--days', '2']) });
    const [lo, hi] = spread(data, result, goal[0]!)!;
    const each = perRun(data, result, goal[0]!);
    expect(each).toHaveLength(4);
    expect(lo).toBeGreaterThanOrEqual(each[0]!);
    expect(hi).toBeLessThanOrEqual(each[3]!);
    const { rows } = focusRows(data, result, goal);
    expect(rows.join('\n')).toContain('흔들림');
    expect(rows.at(-1)).toContain('시드 4개로는 결정하지 않습니다');
  });

  it('나눠 돌릴 몫은 빠지거나 겹치지 않고 고르다', () => {
    const { runs, recovery, endings } = simTasks({
      seeds: 30,
      days: 80,
      profiles,
      recoverySeeds: 50,
      endings: [{ bot: 'balanced', profile: 'novice', seeds: 11, days: 170 }],
    });
    const all = [...runs, ...recovery, ...endings];
    const shares = dealTasks(all, 32);
    expect(shares.flat().sort((a, b) => a - b)).toEqual(all.map((_, i) => i));
    const days = shares.map((ids) => ids.filter((i) => all[i]!.days > 100).length);
    expect(Math.max(...days)).toBeLessThanOrEqual(1);
  });
});
