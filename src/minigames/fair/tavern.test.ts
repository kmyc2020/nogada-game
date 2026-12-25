import { expect, it } from 'vitest';
import { getGameData } from '../../data';
import { tavernLines, tavernText } from '../../ui/tavernText';
import { wrap } from './cards';
import { words } from './frame';
import { SAY_WIDTH, tavernBoard } from './tavern';

const data = getGameData();
const patron = data.tavern.patrons[0]!;
const bowl = (itemId: string, qty = 1) => ({
  itemId,
  quality: 0,
  qty,
  name: itemId,
  emoji: '🍲',
  tier: '소박한',
  traits: data.tavern.tags.filter((t) => data.tavern.traits[itemId]!.includes(t.id)),
});
const board = (regular = false) =>
  tavernBoard(
    {
      asks: 1,
      seats: [0, 1].map((i) => ({
        name: patron.name,
        look: patron.look,
        need: patron.needs[i]!,
        lines: tavernLines[patron.needs[i]!.id]!,
        regular,
      })),
      tray: [bowl('meal.herb_soup'), bowl('meal.grilled_fish')],
    },
    words(tavernText.labels),
  );
const press = (b: ReturnType<typeof board>, id: string) => {
  const btn = b.buttons().find((x) => x.id === id);
  expect(btn, id).toBeTruthy();
  expect(btn!.off ?? false, id).toBe(false);
  btn!.press();
};

it('첫마디와 속말은 저마다 두 줄 안에 들어간다', () => {
  for (const [id, lines] of Object.entries(tavernLines))
    for (const l of lines) expect(wrap(l, SAY_WIDTH).length, id).toBeLessThanOrEqual(2);
});

it('손님과 음식을 고르면 내고, 물어보는 횟수는 정해져 있다', () => {
  const b = board();
  press(b, 'seat-0');
  press(b, 'ask');
  press(b, 'seat-1');
  expect(b.buttons().find((x) => x.id === 'ask')!.off).toBe(true);
  press(b, 'seat-0');
  press(b, 'food-0');
  press(b, 'serve');
  expect(b.serves!()).toEqual([{ itemId: 'meal.herb_soup', quality: 0 }, null]);
  expect(b.inspect()).toMatchObject({ verdicts: [2, null], asks: 0 });
  // 결과를 보여 주는 동안에는 눌리지 않는다
  expect(b.busy(0)).toBe(true);
  expect(b.buttons()).toEqual([]);
});

it('단골은 묻지 않아도 속말까지 해 주어 물어볼 것이 없다', () => {
  const b = board(true);
  press(b, 'seat-0');
  expect(b.buttons().some((x) => x.id === 'ask')).toBe(false);
});

it('두 번 눌러야 저녁을 접는다', () => {
  const b = board();
  press(b, 'end');
  expect(b.won()).toBeNull();
  press(b, 'end');
  expect(b.won()).toBe(false);
});
