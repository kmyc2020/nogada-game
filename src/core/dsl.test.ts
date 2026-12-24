import { describe, expect, it } from 'vitest';
import type { Condition } from '../data';
import { applyEffects, evaluateCondition, type ConditionContext } from './dsl';

const ctx: ConditionContext = {
  gradeOrder: (id) => ({ 'grade.g1': 1, 'grade.g2': 2, 'grade.g3': 3 })[id],
  currentGradeOrder: () => 2,
  netWorth: () => 5000,
  money: () => 300,
  beaten: (id) => id === 'trail.done',
  skyToday: (id: string) => id === 'sky.solar',
  beatenDoor: (id) => id === 'door.done',
  built: (id) => id === 'project.done',
  hasFlag: (id) => id === 'flag.bridge',
  stat: (id) => (id === 'fishing.maxPower' ? 4 : 0),
  reputation: () => 20,
  record: (id) => (id === 'quests.completed' ? 8 : 0),
};

describe('조건 DSL', () => {
  const cases: [Condition, boolean][] = [
    [{ grade: 'grade.g1' }, true],
    [{ grade: 'grade.g2' }, true],
    [{ grade: 'grade.g3' }, false],
    [{ grade: 'grade.unknown' }, false],
    [{ netWorth: 5000 }, true],
    [{ netWorth: 5001 }, false],
    [{ money: 300 }, true],
    [{ money: 301 }, false],
    [{ flag: 'flag.bridge' }, true],
    [{ flag: 'flag.tower' }, false],
    [{ stat: 'fishing.maxPower', min: 4 }, true],
    [{ stat: 'fishing.maxPower', min: 5 }, false],
    [{ record: 'quests.completed', min: 8 }, true],
    [{ record: 'quests.completed', min: 9 }, false],
    [{ reputation: 20 }, true],
    [{ reputation: 21 }, false],
    [{ all: [{ grade: 'grade.g2' }, { money: 100 }] }, true],
    [{ all: [{ grade: 'grade.g2' }, { money: 1000 }] }, false],
    [{ any: [{ grade: 'grade.g3' }, { money: 100 }] }, true],
    [{ any: [{ grade: 'grade.g3' }, { money: 1000 }] }, false],
    [{ not: { grade: 'grade.g3' } }, true],
    [{ all: [{ any: [{ not: { flag: 'flag.tower' } }] }, { netWorth: 1 }] }, true],
  ];
  it.each(cases)('%j → %s', (condition, expected) => {
    expect(evaluateCondition(condition, ctx)).toBe(expected);
  });
});

describe('효과 DSL', () => {
  it('(기본값 + Σadd) × Πmul, 순서 무관', () => {
    const defaults = { a: 100, b: 3, c: 7 };
    const effects = [
      { stat: 'a', mul: 1.2 },
      { stat: 'a', add: 10 },
      { stat: 'a', mul: 1.5 },
      { stat: 'b', add: 1 },
      { stat: 'b', add: 2 },
    ];
    const out = applyEffects(defaults, effects);
    expect(out.a).toBeCloseTo((100 + 10) * 1.2 * 1.5);
    expect(out.b).toBe(6);
    expect(out.c).toBe(7);
    expect(applyEffects(defaults, [...effects].reverse())).toEqual(out);
  });

  it('기본값에 없는 능력치 효과는 무시한다', () => {
    expect(applyEffects({ a: 1 }, [{ stat: 'z', add: 5 }])).toEqual({ a: 1 });
  });
});
