/**
 * 세 번 진화하는 나의 첫째(M9-89 가, docs/design/SELF.md §1.2·§3.1, jobs/self.md §12).
 *   레벨이 차면 집 거울이 빛나고, 그림자를 이기면 그때부터 칼에서 초승달이 나간다.
 *   그 앞의 몇 레벨은 힘이 샌다: 가볍게 몇 번에 한 번 제멋대로 날아간다.
 * 숫자 하나씩만 남기므로 저장은 `stats`에 적는다.
 */
import type { GameData } from '../data';
import type { EvoKit } from './duelEvo';
import { selfLevel } from './growth';
import type { GameState } from './state';

export const EVO_STAT = {
  /** 몇 번 진화했나 */
  done: 'self.evo',
  /** 그림자의 체력을 백에 얼마까지 깎아 봤나. 한 번도 안 갔으면 없다 */
  shadow: 'self.shadow',
  /** 1이면 진화한 모습을 감춘다 */
  plain: 'self.plain',
} as const;

export const evoOf = (state: GameState): 0 | 1 => ((state.stats[EVO_STAT.done] ?? 0) > 0 ? 1 : 0);
/** 거울이 빛난다: 들어가면 그림자와 만난다 */
export const canEvolve = (state: GameState, data: GameData): boolean =>
  evoOf(state) === 0 && selfLevel(state, data) >= data.level.evolve.level;
export const evoShown = (state: GameState): boolean =>
  evoOf(state) > 0 && !state.stats[EVO_STAT.plain];
/** 그림자에게 남은 체력(0~1). 한 번도 안 만났으면 null */
export const shadowLeft = (state: GameState): number | null => {
  const left = state.stats[EVO_STAT.shadow];
  return left === undefined ? null : left / 100;
};
/** 힘이 새는 때면 가볍게 몇 번에 한 번인지. 아니면 0 */
export function leakOf(state: GameState, data: GameData): number {
  if (evoOf(state) > 0) return 0;
  const level = selfLevel(state, data);
  return data.level.evolve.leak.filter(([from]) => level >= from).at(-1)?.[1] ?? 0;
}

/** 싸움에 넘길 진화한 힘. 아무것도 아니면 null. 초승달은 아직 칼에만 있다 */
export function evoKit(state: GameState, data: GameData, style: string): EvoKit | null {
  const moon = style === 'style.sword';
  if (evoOf(state) > 0)
    return { level: 1, moon, ...(!evoShown(state) && { plain: true as const }) };
  const leak = moon ? leakOf(state, data) : 0;
  return leak > 0 ? { level: 0, leak } : null;
}
