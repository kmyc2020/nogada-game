import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { FEAST } from '../data/feast';
import { FEAST_LINES } from '../ui/feastText';
import {
  feastBlock,
  feastFoods,
  feastGuests,
  feastLikes,
  feastPrice,
  foodGroup,
  type FeastPlan,
} from './feast';
import { roomPieces } from './fair';
import { addToInventory } from './inventory';
import { reduce } from './reducer';
import { NEW_NEIGHBOR } from './neighbors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const FISH = ['fish.mackerel', 'fish.squid', 'crop.radish'];
const SWEET = ['crop.peach', 'crop.tangerine', 'craft.dried_persimmon'];
const home = (): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'feast', now: 0 }));
  s.player.money = 5000;
  s.clock.day = 5;
  for (const n of data.neighbors.people) s.neighbors[n.id] = { ...NEW_NEIGHBOR, step: 1, heard: 1 };
  for (const id of [...FISH, ...SWEET]) addToInventory(s.inventory, id, 3);
  return s;
};
const sea: FeastPlan = { foods: FISH, play: 'river', decor: 'flag' };

it('이웃 여덟의 입맛과 말이 모두 있고, 가리키는 것이 있는 것이다', () => {
  const ids = data.neighbors.people.map((n) => n.id).sort();
  expect(Object.keys(FEAST.likes).sort()).toEqual(ids);
  expect(Object.keys(FEAST_LINES).sort()).toEqual(ids);
  const groups = FEAST.groups.map((g) => g.id);
  for (const l of Object.values(FEAST.likes)) {
    expect(l.foods.every((f) => groups.includes(f))).toBe(true);
    expect(FEAST.plays.some((p) => p.id === l.play)).toBe(true);
    expect(FEAST.decors.some((d) => d.id === l.decor)).toBe(true);
  }
  for (const g of FEAST.groups)
    for (const id of g.items) expect(data.itemById[id], id).toBeTruthy();
  expect(data.items.some((i) => foodGroup(data, i.id)?.id === 'bowl')).toBe(true);
});

it('차림에 따라 오는 이웃이 다르다', () => {
  const s = home();
  const fish = feastGuests(s, data, sea);
  const sweet = feastGuests(s, data, { foods: SWEET, play: 'blossom', decor: 'screen' });
  expect(fish).toContain('neighbor.noeul');
  expect(fish).not.toContain('neighbor.neoksal');
  expect(sweet).toContain('neighbor.neoksal');
  expect(sweet).not.toContain('neighbor.noeul');
  expect(feastLikes(data, 'neighbor.noeul', sea)).toMatchObject({
    play: true,
    decor: true,
    score: 5,
  });
});

it('재료와 돈을 쓰고 이웃과 친해진다. 열흘 안에는 또 열지 않는다', () => {
  const s = home();
  const { state, events } = reduce(s, { type: 'feast/hold', plan: sea }, data);
  const guests = feastGuests(s, data, sea);
  expect(events).toContainEqual({ type: 'feast/held', guests, first: guests });
  expect(state.player.money).toBe(5000 - feastPrice(sea));
  expect(state.inventory.filter((l) => FISH.includes(l.itemId)).map((l) => l.qty)).toEqual([
    1, 1, 1,
  ]);
  expect(state.neighbors[guests[0]!]!.bond).toBe(1);
  expect(state.clock).toEqual(s.clock);
  expect(state.feast).toEqual({ last: 5, came: guests });
  expect(feastBlock(state, data, null)).toBe('already-done');
  const later = structuredClone(state);
  later.clock.day = 15;
  expect(feastBlock(later, data, null)).toBeNull();
});

it('모자라거나 상한 음식, 같은 음식으로는 열 수 없다', () => {
  const s = home();
  expect(feastBlock(s, data, { ...sea, foods: ['fish.squid', 'fish.squid', 'crop.radish'] })).toBe(
    'not-enough-items',
  );
  for (const l of s.inventory) if (l.itemId === 'fish.squid') l.age = 99;
  expect(feastFoods(s, data)).not.toContain('fish.squid');
  expect(reduce(s, { type: 'feast/hold', plan: sea }, data).events[0]!.type).toBe(
    'action/rejected',
  );
  s.neighbors = {};
  expect(feastBlock(s, data, null)).toBe('locked');
});

it('여덟이 모두 다녀가면 방명록을 집에 놓는다', () => {
  const s = home();
  const book = () => roomPieces(s, data).find((p) => p.id === data.fete.guestbook.id)!.owned;
  expect(data.fete.guestbook.after).toBe(data.neighbors.people.length);
  expect(book()).toBe(false);
  s.feast.came = data.neighbors.people.map((n) => n.id);
  expect(book()).toBe(true);
});
