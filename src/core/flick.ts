import { flickData, type SpaFoe } from '../data/flick';
import type { GameData } from '../data';
import { isUnlocked } from './progression';
import { bearFriend } from './river';
import type { GameState } from './state';

/** 딴 알은 이긴 횟수로 알아낸다. 지난 저장에는 두 기록 모두 없다. */
export function flickStones(state: GameState) {
  return flickData.foes.flatMap(({ id, stone }) => (state.stats[`flick.${id}`] ? [stone] : []));
}

export function flickPrize(state: GameState, id: SpaFoe) {
  const record = `flick.${id}`;
  const daily = `${record}.day`;
  const wins = state.stats[record] ?? 0;
  const first = wins === 0;
  const item = !first && state.stats[daily] !== state.clock.day ? flickData.gift : null;
  return { record, daily, wins, first, item };
}

/** 지금 온천에 와 있는 상대. 곰은 언 강에서 이긴 뒤에 온다 */
export const flickFoes = (state: GameState) =>
  flickData.foes.filter(({ id }) => id !== 'bear' || bearFriend(state));

/** 온천 문과 같은 조건으로 판과 보상을 연다. */
export function canFlick(state: GameState, data: GameData) {
  const { site } = data.placeById['place.sol_spa']!.window;
  return (
    !!site &&
    state.player.regionId === flickData.region &&
    isUnlocked(state, data, data.fieldById[site]!.unlock)
  );
}
