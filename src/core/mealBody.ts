/**
 * 먹으면 바뀌는 몸을 요리에 잇는다(M9-107, docs/design/MAKE.md §5.1). 몸마다의 짓은 `body.ts`.
 *
 * - 솥에 든 맛 가운데 가장 많은 것이 몸을 정한다. 같으면 먼저 넣은 것. 몸이 없는 맛도 있다
 * - 한 음식의 몸은 마지막으로 끓인 솥을 따른다(그릇은 음식마다 한 묶음이라 솥을 따로 적지 않는다)
 * - 잠들 때까지 간다. 물을 마시면 몸만 돌아오고 음식의 힘은 남는다
 */
import type { GameData } from '../data';
import type { BodyId } from './body';
import { tasteOf } from './ownDish';
import type { GameState } from './state';

/** 넣은 차례대로의 재료 셋이 만드는 몸. 여느 몸이면 null */
export function potBody(data: GameData, itemIds: readonly string[]): BodyId | null {
  const tastes = itemIds.map((id) => tasteOf(data, id));
  const count = (x: (typeof tastes)[number]) => tastes.filter((y) => y === x).length;
  let best = tastes[0] ?? null;
  for (const x of tastes) if (count(x) > count(best)) best = x;
  return best?.body ?? null;
}

/** 끓였다: 그 음식의 몸을 적는다 */
export function noteBrew(
  draft: GameState,
  data: GameData,
  dish: string,
  itemIds: readonly string[],
): void {
  const body = potBody(data, itemIds);
  if (body) draft.kitchen.brews[dish] = body;
  else delete draft.kitchen.brews[dish];
}

/** 이 음식을 먹으면 되는 몸 */
export const brewOf = (state: GameState, dish: string): BodyId | null =>
  state.kitchen.brews[dish] ?? null;

/** 오늘의 몸 */
export const bodyToday = (state: GameState): BodyId | null =>
  state.kitchen.body?.day === state.clock.day ? state.kitchen.body.id : null;
