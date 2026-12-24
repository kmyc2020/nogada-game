/**
 * 명장 시험(M9-20d, IDEAS 12나): 일마다 한 번 보는 어려운 판. 붙으면 그 일에 새 재주가 생긴다.
 * 판을 차리고 붙었는지 보는 규칙은 examPlay.ts(창과 함께 받는다). 여기서는 언제 볼 수 있는지와 재주만 정한다.
 */
import type { Effect, GameData } from '../data';
import type { ExamDef } from '../data/schema';
import type { RejectReason } from './events';
import { masteryXp } from './mastery';
import type { GameState } from './state';
import { canSpendHours } from './time';

export interface ExamState {
  /** 시험을 본 횟수. 판의 씨앗이 된다 */
  tries: number;
  /** 보고 있는 시험. 하다 나가도 같은 판을 처음부터 다시 본다 */
  at: string | null;
  /** 붙은 시험들(붙은 차례대로) */
  passed: string[];
  /** 넉넉한 손으로 두 그릇을 끓인 날 */
  doubled: number;
}
export const NEW_EXAMS: ExamState = { tries: 0, at: null, passed: [], doubled: 0 };

/** 그 일을 직접 해 본 판 수. 부엌은 끓인 음식 수 */
export const examPractice = (state: GameState, exam: ExamDef): number =>
  exam.job === 'kitchen' ? (state.stats['cooked.meals'] ?? 0) : masteryXp(state, exam.job);

export const isPassed = (state: GameState, id: string): boolean => state.exams.passed.includes(id);

export function examBlock(state: GameState, data: GameData, id: string): RejectReason | null {
  const { exams } = data;
  const exam = exams.exams.find((e) => e.id === id);
  if (!exam || state.player.regionId !== exams.region) return 'nothing-here';
  if (state.jobs.active) return 'job-in-progress';
  if (state.exams.at || isPassed(state, id)) return 'already-done';
  if (examPractice(state, exam) < exam.need) return 'locked';
  return canSpendHours(state, data, exams.hours) ? null : 'not-enough-time';
}

/** 붙어서 얻은 재주들 */
export const examEffects = (state: GameState, data: GameData): Effect[] =>
  state.exams.passed.flatMap(
    (id) => data.exams.exams.find((e) => e.id === id)?.skill.effects ?? [],
  );
