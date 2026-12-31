import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { sledData, type HatKind } from '../data/sled';
import { reduce } from './reducer';
import { makeSaveFile, readSaveText, saveFileToJson } from './save';
import { packHats, sledBest, sledFind, sledTold, snowman, unpackHats } from './sled';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const land = (s: GameState, bumps: number, hats: HatKind[] = []) =>
  reduce(s, { type: 'sled/landed', bumps, hats }, data);
const qty = (s: GameState, id: string) =>
  s.inventory.filter((x) => x.itemId === id).reduce((n, x) => n + x.qty, 0);
function arrive() {
  const fresh = createInitialState(data, { seed: 'sled', now: 0 });
  expect(land(fresh, 0).state).toEqual(fresh);
  const s = reduce(fresh, { type: 'debug/set-grade', gradeId: 'grade.g4' }, data).state;
  const trip = reduce(s, { type: 'travel/go', to: sledData.region }, data).state;
  expect(land(trip, 0).state).toEqual(trip);
  return reduce(trip, { type: 'debug/set-grade', gradeId: 'grade.g5' }, data).state;
}

it('머리에 얹힌 것을 차례까지 그대로 적고 되읽는다', () => {
  for (const hats of [[], ['fish'], ['snow', 'snow', 'nest', 'bucket', 'fish']] as HatKind[][])
    expect(unpackHats(packHats(hats))).toEqual(hats);
});

it('끝까지 내려가면 눈사람이 내가 얹고 온 것을 쓰고, 가장 덜 부딪힌 판이 남는다', () => {
  const s = arrive();
  expect([snowman(s), sledBest(s), sledTold(s)]).toEqual([null, null, false]);
  expect(sledTold(reduce(s, { type: 'sled/start' }, data).state)).toBe(true);
  const one = land(s, 3, ['nest', 'fish']).state;
  expect(snowman(one)).toEqual({ hats: ['nest', 'fish'], flag: false });
  expect(sledBest(one)).toBe(3);
  const two = land(land(one, 0).state, 5, ['snow']).state;
  expect(sledBest(two)).toBe(0);
  expect(snowman(two)).toEqual({ hats: ['snow'], flag: true });
  expect(two.clock).toEqual(s.clock);
  expect(two.player.money).toBe(s.player.money);
  const saved = readSaveText(saveFileToJson(makeSaveFile(two, '1.66.0', 1)), data);
  expect(saved.ok && snowman(saved.file.state)).toEqual(snowman(two));
});

it('강아지는 하루에 하나만 파내고, 창고가 차면 몫이 남는다', () => {
  const s = arrive();
  const find = sledFind(s)!;
  const one = land(s, 1);
  expect(one.events).toContainEqual({
    type: 'sled/prize',
    item: find,
    full: false,
    best: true,
    first: true,
  });
  expect(qty(one.state, find)).toBe(qty(s, find) + 1);
  expect(sledFind(one.state)).toBeNull();
  const again = land(one.state, 1);
  expect(again.events).toContainEqual({
    type: 'sled/prize',
    item: null,
    full: false,
    best: false,
    first: false,
  });
  expect(qty(again.state, find)).toBe(qty(one.state, find));
  expect(sledFind(reduce(one.state, { type: 'day/sleep' }, data).state)).not.toBeNull();
  const stuffed = structuredClone(s);
  stuffed.inventory.push({ itemId: find, qty: 999999, age: 0, quality: 0 });
  const full = land(stuffed, 1);
  expect(full.events).toContainEqual({
    type: 'sled/prize',
    item: null,
    full: true,
    best: true,
    first: true,
  });
  expect(sledFind(full.state)).toBe(find);
});

it('있을 수 없는 성과는 받지 않는다', () => {
  const s = arrive();
  expect(land(s, -1).state).toEqual(s);
  expect(land(s, 0.5).state).toEqual(s);
  expect(land(s, 0, Array<HatKind>(6).fill('snow')).state).toEqual(s);
});
