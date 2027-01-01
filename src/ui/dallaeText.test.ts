import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { BIRTHDAYS, FETE_LINES } from './feteText';
import { CLOSE } from './dallaeText';
import { fairText } from './fairText';
import { FEAST_LINES } from './feastText';
import { STORIES } from './spaText';
import { BACKED } from './tradeText';
import { PICKS } from './courtText';

it('달래가 나에게 하는 말은 모두 놓은 말이 있고, 어긋난 것이 없다', () => {
  const id = 'neighbor.dallae';
  const data = getGameData();
  const def = data.neighborById[id]!;
  const own = [
    ...def.favors.flatMap((f) => [f.ask, f.thanks]),
    ...def.hearts.map((h) => h.text),
    ...def.later,
    ...def.friend,
    ...BACKED[id]!,
    ...fairText.room.lines[id]!,
    ...STORIES.filter((s) => s.who === id).flatMap((s) => s.lines),
    ...Object.values(FETE_LINES[id]!),
    ...Object.values(BIRTHDAYS[id]!),
    ...Object.values(FEAST_LINES[id]!).filter((x) => typeof x === 'string'),
    ...data.court.picks.flatMap((p) => {
      const side = p.wish.indexOf(id);
      if (side < 0) return [];
      const { wish, happy, sulk } = PICKS[p.options[side]!]!;
      return [wish, happy, sulk];
    }),
  ];
  expect(Object.keys(CLOSE).sort()).toEqual([...own].sort());
  // 반말이다
  for (const line of Object.values(CLOSE)) expect(line).not.toMatch(/요[.!?…]|니다|(죠|세요)[.?]/);
});
