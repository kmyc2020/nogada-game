/** 어제와 오늘 한 일(M9-40d). 따로 적지 않고 최근 이벤트(`log`)를 정산으로 끊어 본다 */
import type { GameEvent } from './events';
import type { GameState } from './state';

/** 오늘과 어제의 이벤트. 하루에 한 일이 아주 많으면 어제의 앞부분은 이미 지워졌을 수 있다 */
export function dayLog({ log }: Pick<GameState, 'log'>): {
  today: GameEvent[];
  yesterday: GameEvent[];
} {
  const nights = log.flatMap((e, i) => (e.type === 'day/settled' ? [i] : []));
  const last = nights.at(-1) ?? -1;
  const before = nights.at(-2) ?? -1;
  return { today: log.slice(last + 1), yesterday: log.slice(before + 1, Math.max(0, last)) };
}

const WORK = new Set<GameEvent['type']>([
  'job/started',
  'job/completed',
  'field/entered',
  'farm/harvested',
  'farm/sown',
  'cook/made',
  'quest/delivered',
]);

/** 어제 하루를 통째로 쉬었는지 */
export function hasBeenIdle(state: GameState): boolean {
  const { lastReport } = state;
  if (!lastReport || lastReport.earned > 0) return false;
  // 어제의 처음이 남아 있을 때만 안다
  const nights = state.log.filter((e) => e.type === 'day/settled').length;
  return nights >= 2 && !dayLog(state).yesterday.some((e) => WORK.has(e.type));
}
