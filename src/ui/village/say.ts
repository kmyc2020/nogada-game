/** 마을에서 말을 걸었을 때의 한마디(M9-40d). 고르는 규칙은 core/talk */
import { pickNow } from '../../core/court';
import { pickOverheard, pickSay, sayKey } from '../../core/talk';
import type { GameData } from '../../data';
import type { GameState } from '../../core/state';
import type { GameStore } from '../../store/gameStore';
import { closer } from '../dallaeText';
import { moodOf, MOODS, PICKS, TALK_RIGHT, TALK_WRONG } from '../courtText';

/** 고른 뒤 이만큼은 바라던 이웃이 그 이야기를 한다(M9-40h) */
const FRESH = 6;
/** 관아 마당과 철마다 고른 것을 두고 하는 말 */
export function courtSays(state: GameState, data: GameData, who: string | number): string[] {
  const { court, clock } = state;
  if (state.player.regionId !== data.court.region) return [];
  if (typeof who === 'string') {
    const now = pickNow(state, data);
    return data.court.picks.flatMap((p) => {
      const side = p.wish.indexOf(who);
      if (side < 0) return [];
      const words = PICKS[p.options[side]!]!;
      if (p === now) return [words.wish];
      const got = court.picks[p.id];
      if (!got || clock.day - got.day > FRESH) return [];
      return [got.to === side ? words.happy : words.sulk];
    });
  }
  const last = Object.values(court.cases).at(-1);
  if (!last) return [];
  const mood = moodOf(court);
  return [
    ...(clock.day - court.day <= 1 ? (last.right ? TALK_RIGHT : TALK_WRONG) : []),
    ...(mood === null ? [] : MOODS[mood]!.lines),
  ];
}

export function sayTo(
  game: GameStore,
  data: GameData,
  who: string | number,
  list: readonly string[],
): string | null {
  const def = typeof who === 'string' ? data.neighborById[who] : undefined;
  const always = new Set(def ? [...def.later, ...def.friend] : []);
  const own = (x: string) => closer(game.getState(), x);
  const said = pickSay(
    game.getState(),
    data,
    who,
    [...courtSays(game.getState(), data, who), ...list.filter((x) => !always.has(x))].map(own),
    list.filter((x) => always.has(x)).map(own),
  );
  // 말투가 없는 사람이면 있던 말을 차례로 한다
  if (!said) {
    game.dispatch({ type: 'talk/heard', key: sayKey(list[0] ?? '') });
    return null;
  }
  game.dispatch({ type: 'talk/heard', key: said.key });
  return said.text;
}

/** 한자리에 있는 두 이웃의 말을 엿듣는다(M9-40g) */
export function overhear(game: GameStore, data: GameData, a: string, b: string) {
  const found = pickOverheard(game.getState(), data, a, b);
  if (found) game.dispatch({ type: 'talk/heard', key: found.key, aside: true });
  return found?.lines ?? null;
}

export const ouched = (game: GameStore): void =>
  void game.dispatch({ type: 'talk/heard', key: '', ouch: true });
