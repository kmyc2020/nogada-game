/** 마을에서 말을 걸었을 때의 한마디(M9-40d). 고르는 규칙은 core/talk */
import { pickSay, sayKey } from '../../core/talk';
import type { GameData } from '../../data';
import type { GameStore } from '../../store/gameStore';

export function sayTo(
  game: GameStore,
  data: GameData,
  who: string | number,
  list: readonly string[],
): string | null {
  const def = typeof who === 'string' ? data.neighborById[who] : undefined;
  const always = new Set(def ? [...def.later, ...def.friend] : []);
  const said = pickSay(
    game.getState(),
    data,
    who,
    list.filter((x) => !always.has(x)),
    list.filter((x) => always.has(x)),
  );
  // 말투가 없는 사람이면 있던 말을 차례로 한다
  if (!said) {
    game.dispatch({ type: 'talk/heard', key: sayKey(list[0] ?? '') });
    return null;
  }
  game.dispatch({ type: 'talk/heard', key: said.key });
  return said.text;
}

export const ouched = (game: GameStore): void =>
  void game.dispatch({ type: 'talk/heard', key: '', ouch: true });
