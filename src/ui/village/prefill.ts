/** 다른 창에서 골라 온 것(조합 사전의 '바로 하기', 창고의 '어디에 쓰지?'). 창이 열릴 때 한 번만 꺼내 쓴다 */
import type { Ingredient } from '../../core/cooking';
import type { GameEvent } from '../../core/events';

export interface Prefills {
  travel: 'house';
  /** 솥에 미리 넣어 둘 재료 */
  pot: Ingredient[];
  /** 섞어 심을 두 작물 */
  mix: { cropId: string; mate: string };
  /** 밭 창을 이 탭으로 연다 */
  farm: 'grove';
  /** 대장간을 이 갈래로 연다 */
  smith: string;
  /** 수레로 다른 고장에 닿은 결과. 그곳 수레 터가 보여 준다 */
  cart: Extract<GameEvent, { type: 'cart/finished' }>;
  /** 수첩을 이 쪽으로 연다 */
  book: { tab: BookTab; query?: string };
}
export type BookTab = 'money' | 'clues' | 'combos' | 'items' | 'calendar' | 'names' | 'diary';

const held: { [K in keyof Prefills]?: Prefills[K] } = {};

export function putPrefill<K extends keyof Prefills>(kind: K, value: Prefills[K]): void {
  held[kind] = value as (typeof held)[K];
}

export function takePrefill<K extends keyof Prefills>(kind: K): Prefills[K] | undefined {
  const value = held[kind];
  delete held[kind];
  return value;
}
