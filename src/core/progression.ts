/** 등급·능력치·해금 계산. 해금 여부는 저장하지 않고 조건으로 매번 계산한다 */
import { cheatEffects, cheatOn } from './cheats';
import { outfitEffects } from './outfit';
import { soarOf } from './pets';
import type { Condition, Effect, GameData, GradeDef } from '../data';
import { mealEffects } from './cooking';
import { trailEffects, trailRecord } from './explore';
import { toolEffects } from './gear';
import { gearInUse } from './repair';
import { selfEffects } from './growth';
import { masteryEffects } from './mastery';
import { neighborEffects } from './neighbors';
import { shelfEffects } from './shelf';
import { homeEffects } from './home';
import { feteEffects } from './fete';
import { petSkillEffects } from './petSkills';
import { duoEffects } from './petUp';
import { reputationTier } from './reputation';
import { applyEffects, evaluateCondition, type ConditionContext } from './dsl';
import { netWorth } from './selectors';
import { RECORD, STAT } from './statIds';
import type { GameState } from './state';
import { builtCount, isBuilt, worksEffects } from './works';
import { lordEffects } from './lords';
import { artEffects } from './wanderers';
import { examEffects } from './exams';
import { villageChanges } from './hunts';
import { weatherOn } from './world';
import { skyOn } from './calendar';

export function currentGrade(state: GameState, data: GameData): GradeDef {
  const grade = data.gradeById[state.player.gradeId];
  if (!grade) throw new Error(`알 수 없는 등급: ${state.player.gradeId}`);
  return grade;
}

/** 현재 다음 등급(최고 등급이면 undefined) */
export function nextGrade(state: GameState, data: GameData): GradeDef | undefined {
  return data.grades[currentGrade(state, data).order];
}

/** 현재 적용 중인 효과: 지금까지 오른 모든 등급 + 장착한 도구 + 오늘 날씨 */
export function activeEffects(state: GameState, data: GameData): Effect[] {
  const order = currentGrade(state, data).order;
  const effects: Effect[] = [];
  for (const grade of data.grades) if (grade.order <= order) effects.push(...grade.effects);
  for (const slotId of Object.keys(state.tools.equipped)) {
    const tool = gearInUse(state, data, slotId);
    if (tool) effects.push(...toolEffects(state, data, tool));
  }
  // 꺼지지 않는 모닥불이 있는 마을에서는 궂은 날에도 손님이 줄지 않는다(M8-06b)
  const changes = villageChanges(state, data);
  const calm = changes.filter((c) => c.region === state.player.regionId).flatMap((c) => c.calm);
  effects.push(
    ...weatherOn(data, state.meta, state.clock.day).effects.filter(
      (e) => !calm.includes(e.stat) || ('add' in e ? e.add > 0 : e.mul > 1),
    ),
  );
  for (const { luck } of changes) if (luck) effects.push({ stat: STAT.luckAll, add: luck });
  effects.push(...reputationTier(state, data).effects);
  effects.push(...masteryEffects(state, data));
  effects.push(...trailEffects(state, data));
  effects.push(...worksEffects(state, data));
  effects.push(...neighborEffects(state, data));
  effects.push(...feteEffects(state, data));
  effects.push(...shelfEffects(state, data));
  effects.push(...homeEffects(state, data));
  effects.push(...mealEffects(state, data));
  effects.push(...selfEffects(state, data));
  effects.push(...outfitEffects(state, data));
  effects.push(...duoEffects(state, data));
  effects.push(...petSkillEffects(state, data));
  effects.push(...lordEffects(state, data));
  effects.push(...artEffects(state, data));
  effects.push(...examEffects(state, data));
  const soar = soarOf(state, data)?.soar;
  if (soar) effects.push({ stat: STAT.luckMul, mul: soar.luck });
  effects.push(...cheatEffects(state, data));
  return effects;
}

/** 모든 능력치의 현재 값 */
/**
 * 다 정해진(얼린) 상태의 능력치는 다시 물어도 같으므로 기억해 둔다.
 * 바뀌는 중인 상태(immer 초안)나 테스트가 손으로 만든 상태는 얼지 않았으니 늘 새로 셈한다.
 */
const statCache = new WeakMap<GameState, { data: GameData; stats: Record<string, number> }>();

export function computeStats(state: GameState, data: GameData): Record<string, number> {
  if (!Object.isFrozen(state)) return statsOf(state, data);
  const hit = statCache.get(state);
  if (hit?.data === data) return hit.stats;
  const stats = Object.freeze(statsOf(state, data));
  statCache.set(state, { data, stats });
  return stats;
}

function statsOf(state: GameState, data: GameData): Record<string, number> {
  const defaults: Record<string, number> = {};
  for (const s of data.stats) defaults[s.id] = s.default;
  return applyEffects(defaults, activeEffects(state, data));
}

export function statValue(state: GameState, data: GameData, statId: string): number {
  const value = computeStats(state, data)[statId];
  if (value === undefined) throw new Error(`알 수 없는 능력치: ${statId}`);
  return value;
}

/** 단골 값을 붙인 값(M8-07e). stat = price.* */
export const priced = (state: GameState, data: GameData, stat: string, price: number): number =>
  Math.round(price * statValue(state, data, stat));

/** 누적 기록과, 상태에서 바로 세는 기록 */
function recordValue(state: GameState, data: GameData, id: string): number {
  if (id === RECORD.projects) return builtCount(state, data);
  if (id === RECORD.workers) return state.workers.crew.length;
  return state.stats[id] ?? 0;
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
    reputation: () => state.player.reputation,
    record: (id) => recordValue(state, data, id),
    beaten: (siteId) => trailRecord(state, siteId).wins > 0,
    beatenDoor: (id) => (state.fields.doors[id] ?? 0) > 0,
    built: (id) => isBuilt(state, data, id),
    skyToday: (id) => skyOn(data, state.meta, state.clock.day).some((s) => s.id === id),
  };
}

export function isUnlocked(state: GameState, data: GameData, condition: Condition): boolean {
  return cheatOn(state, 'open') || evaluateCondition(condition, conditionContext(state, data));
}

// ── 승급 심사 ──────────────────────────────────────────────

/** 조건 한 줄의 진행도(화면 표시용). 수치 조건은 current/target, 나머지는 충족 여부만 */
export type ConditionProgress =
  | { kind: 'netWorth' | 'money' | 'reputation'; current: number; target: number; met: boolean }
  | { kind: 'stat'; statId: string; current: number; target: number; met: boolean }
  | { kind: 'record'; recordId: string; current: number; target: number; met: boolean }
  | { kind: 'grade'; gradeId: string; met: boolean }
  | { kind: 'flag'; flagId: string; met: boolean }
  | { kind: 'boss'; siteId: string; met: boolean }
  | { kind: 'project'; projectId: string; met: boolean }
  | { kind: 'sky'; skyId: string; met: boolean }
  | { kind: 'other'; met: boolean };

/** 조건을 줄 단위로 펼친다. 최상위 all은 풀어서 각 조건을 한 줄씩, any·not은 한 줄로 */
export function conditionProgress(
  state: GameState,
  data: GameData,
  condition: Condition | undefined,
): ConditionProgress[] {
  if (!condition) return [];
  const ctx = conditionContext(state, data);
  const lines: ConditionProgress[] = [];
  const visit = (c: Condition) => {
    const met = evaluateCondition(c, ctx);
    if ('all' in c) for (const child of c.all) visit(child);
    else if ('netWorth' in c)
      lines.push({ kind: 'netWorth', current: ctx.netWorth(), target: c.netWorth, met });
    else if ('money' in c)
      lines.push({ kind: 'money', current: ctx.money(), target: c.money, met });
    else if ('reputation' in c)
      lines.push({
        kind: 'reputation',
        current: ctx.reputation(),
        target: c.reputation,
        met,
      });
    else if ('stat' in c)
      lines.push({ kind: 'stat', statId: c.stat, current: ctx.stat(c.stat), target: c.min, met });
    else if ('record' in c)
      lines.push({
        kind: 'record',
        recordId: c.record,
        current: ctx.record(c.record),
        target: c.min,
        met,
      });
    else if ('grade' in c) lines.push({ kind: 'grade', gradeId: c.grade, met });
    else if ('boss' in c) lines.push({ kind: 'boss', siteId: c.boss, met });
    else if ('project' in c) lines.push({ kind: 'project', projectId: c.project, met });
    else if ('sky' in c) lines.push({ kind: 'sky', skyId: c.sky, met });
    else if ('flag' in c) lines.push({ kind: 'flag', flagId: c.flag, met });
    else lines.push({ kind: 'other', met });
  };
  visit(condition);
  return lines;
}

export type PromotionBlock = 'max-grade' | 'requirements-not-met' | 'not-enough-money';

/** 다음 등급 심사를 받을 수 있는지. 조건을 먼저 보고, 그다음 심사비를 본다 */
export function promotionBlock(state: GameState, data: GameData): PromotionBlock | null {
  const next = nextGrade(state, data);
  if (!next) return 'max-grade';
  if (next.requires && !isUnlocked(state, data, next.requires)) return 'requirements-not-met';
  if (state.player.money < next.fee) return 'not-enough-money';
  return null;
}

// ── 해금 비교 ──────────────────────────────────────────────

/** 두 상태 사이에 새로 열린 것들(승급 알림용) */
export type FeatureId = 'bank' | 'term' | 'loan' | 'quests' | 'farm' | 'shop' | 'workers' | 'works';

/** 등급 조건으로 열리는 기능과 그 조건 */
export function featureUnlocks(data: GameData): readonly { id: FeatureId; unlock: Condition }[] {
  return [
    { id: 'bank', unlock: data.bank.deposit.unlock },
    { id: 'term', unlock: data.bank.term.unlock },
    { id: 'loan', unlock: data.bank.loan.unlock },
    { id: 'quests', unlock: data.quests.unlock },
    { id: 'farm', unlock: data.farm.unlock },
    { id: 'shop', unlock: data.shop.unlock },
    { id: 'workers', unlock: data.workers.unlock },
    { id: 'works', unlock: data.works.unlock },
  ];
}

export interface Unlocks {
  regions: string[];
  jobs: string[];
  /** 노가다를 하는 곳(낚시 자리·광맥 층·짐 일감) */
  zones: string[];
  tools: string[];
  /** 새로 열린 기능(은행·정기예금·대출·의뢰·밭·가게) */
  features: FeatureId[];
  /** 값이 바뀐 능력치 */
  stats: { statId: string; from: number; to: number }[];
}

export function unlocksBetween(before: GameState, after: GameState, data: GameData): Unlocks {
  const opened = (
    list: readonly { id: string; unlock: Condition; deprecated?: boolean | undefined }[],
  ) =>
    list
      .filter(
        (x) =>
          !x.deprecated && !isUnlocked(before, data, x.unlock) && isUnlocked(after, data, x.unlock),
      )
      .map((x) => x.id);
  const from = computeStats(before, data);
  const to = computeStats(after, data);
  const stats: Unlocks['stats'] = [];
  for (const s of data.stats) {
    const a = from[s.id] ?? s.default;
    const b = to[s.id] ?? s.default;
    if (a !== b) stats.push({ statId: s.id, from: a, to: b });
  }
  return {
    regions: opened(data.regions),
    jobs: opened(Object.values(data.jobById)),
    zones: opened([
      ...Object.values(data.zoneById),
      ...Object.values(data.layerById),
      ...Object.values(data.errandById),
      ...Object.values(data.stallById),
      ...Object.values(data.trailById),
    ]),
    tools: opened(data.tools),
    features: featureUnlocks(data)
      .filter((f) => !isUnlocked(before, data, f.unlock) && isUnlocked(after, data, f.unlock))
      .map((f) => f.id),
    stats,
  };
}
