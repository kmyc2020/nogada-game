/** 등급·능력치·해금 계산. 해금 여부는 저장하지 않고 조건으로 매번 계산한다 */
import type { Condition, Effect, GameData, GradeDef } from '../data';
import { applyEffects, evaluateCondition, type ConditionContext } from './dsl';
import { netWorth } from './selectors';
import type { GameState } from './state';

export function currentGrade(state: GameState, data: GameData): GradeDef {
  const grade = data.gradeById[state.player.gradeId];
  if (!grade) throw new Error(`알 수 없는 등급: ${state.player.gradeId}`);
  return grade;
}

/** 현재 다음 등급(최고 등급이면 undefined) */
export function nextGrade(state: GameState, data: GameData): GradeDef | undefined {
  return data.grades[currentGrade(state, data).order];
}

/** 현재 적용 중인 효과: 지금까지 오른 모든 등급 + 장착한 도구 */
export function activeEffects(state: GameState, data: GameData): Effect[] {
  const order = currentGrade(state, data).order;
  const effects: Effect[] = [];
  for (const grade of data.grades) if (grade.order <= order) effects.push(...grade.effects);
  for (const toolId of Object.values(state.tools.equipped)) {
    const tool = data.toolById[toolId];
    if (tool) effects.push(...tool.effects);
  }
  return effects;
}

/** 모든 능력치의 현재 값 */
export function computeStats(state: GameState, data: GameData): Record<string, number> {
  const defaults: Record<string, number> = {};
  for (const s of data.stats) defaults[s.id] = s.default;
  return applyEffects(defaults, activeEffects(state, data));
}

export function statValue(state: GameState, data: GameData, statId: string): number {
  const value = computeStats(state, data)[statId];
  if (value === undefined) throw new Error(`알 수 없는 능력치: ${statId}`);
  return value;
}

export function conditionContext(state: GameState, data: GameData): ConditionContext {
  let stats: Record<string, number> | undefined;
  let worth: number | undefined;
  return {
    gradeOrder: (id) => data.gradeById[id]?.order,
    currentGradeOrder: () => currentGrade(state, data).order,
    netWorth: () => (worth ??= netWorth(state, data)),
    money: () => state.player.money,
    hasFlag: (id) => state.flags[id] === true,
    stat: (id) => (stats ??= computeStats(state, data))[id] ?? 0,
  };
}

export function isUnlocked(state: GameState, data: GameData, condition: Condition): boolean {
  return evaluateCondition(condition, conditionContext(state, data));
}
