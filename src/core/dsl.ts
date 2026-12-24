/**
 * 조건·효과 DSL 평가 (형식: docs/DATA.md).
 * 상태를 직접 읽지 않고 접근자(ConditionContext)를 받아서, 순환 의존 없이 어디서든 쓸 수 있다.
 */
import type { Condition, Effect } from '../data';

export interface ConditionContext {
  /** 등급 ID → 순서(없으면 undefined) */
  gradeOrder(gradeId: string): number | undefined;
  currentGradeOrder(): number;
  netWorth(): number;
  money(): number;
  hasFlag(flagId: string): boolean;
  stat(statId: string): number;
  /** 평판(M4-07) */
  reputation(): number;
  /** 누적 기록(state.stats, M3-09) */
  record(recordId: string): number;
  /** 이 탐험지의 우두머리를 쫓아낸 적이 있는가(M5-06) */
  beaten(siteId: string): boolean;
  beatenDoor(doorId: string): boolean;
  /** 이 마을 사업이 완공되었는가(M6-02) */
  built(projectId: string): boolean;
  /** 오늘이 이 하늘의 날인가(M8-06d) */
  skyToday(skyId: string): boolean;
}

export function evaluateCondition(condition: Condition, ctx: ConditionContext): boolean {
  if ('grade' in condition) {
    const order = ctx.gradeOrder(condition.grade);
    return order !== undefined && ctx.currentGradeOrder() >= order;
  }
  if ('netWorth' in condition) return ctx.netWorth() >= condition.netWorth;
  if ('money' in condition) return ctx.money() >= condition.money;
  if ('flag' in condition) return ctx.hasFlag(condition.flag);
  if ('stat' in condition) return ctx.stat(condition.stat) >= condition.min;
  if ('reputation' in condition) return ctx.reputation() >= condition.reputation;
  if ('record' in condition) return ctx.record(condition.record) >= condition.min;
  if ('boss' in condition) return ctx.beaten(condition.boss);
  if ('door' in condition) return ctx.beatenDoor(condition.door);
  if ('project' in condition) return ctx.built(condition.project);
  if ('sky' in condition) return ctx.skyToday(condition.sky);
  if ('all' in condition) return condition.all.every((c) => evaluateCondition(c, ctx));
  if ('any' in condition) return condition.any.some((c) => evaluateCondition(c, ctx));
  return !evaluateCondition(condition.not, ctx);
}

/**
 * 효과를 능력치 기본값에 적용한다: (기본값 + Σadd) × Πmul.
 * 순서와 무관하게 같은 결과가 나온다.
 */
export function applyEffects(
  defaults: Readonly<Record<string, number>>,
  effects: Iterable<Effect>,
): Record<string, number> {
  const add: Record<string, number> = {};
  const mul: Record<string, number> = {};
  for (const e of effects) {
    if ('add' in e) add[e.stat] = (add[e.stat] ?? 0) + e.add;
    else mul[e.stat] = (mul[e.stat] ?? 1) * e.mul;
  }
  const out: Record<string, number> = {};
  for (const [id, base] of Object.entries(defaults)) {
    out[id] = (base + (add[id] ?? 0)) * (mul[id] ?? 1);
  }
  return out;
}

/** 조건이 이겨야 한다고 적은 돌문들 */
export function doorsIn(condition: Condition): string[] {
  if ('door' in condition) return [condition.door];
  if ('all' in condition) return condition.all.flatMap(doorsIn);
  if ('any' in condition) return condition.any.flatMap(doorsIn);
  return [];
}
