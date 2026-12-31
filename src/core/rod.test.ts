import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { CATCHES, rodData, type CatchId, type RodPart } from '../data/rod';
import { reduce } from './reducer';
import { makeSaveFile, readSaveText, saveFileToJson } from './save';
import { dockLook, rodAt, rodBag, rodDone, rodFind } from './rod';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const back = (s: GameState, at: RodPart, ended: boolean, bag: CatchId[] = []) =>
  reduce(s, { type: 'rod/back', at, ended, bag }, data);
const start = () => {
  const s = createInitialState(data, { seed: 'rod', now: 0 });
  s.stats['rounds.job.fishing'] = 5;
  return s;
};
const qty = (s: GameState, id: string) =>
  s.inventory.filter((x) => x.itemId === id).reduce((n, x) => n + x.qty, 0);

it('나루에 익기 전에는 아무 일도 없다', () => {
  const s = createInitialState(data, { seed: 'rod', now: 0 });
  expect(back(s, 4, true).state).toEqual(s);
});

it('그만두면 그 장면부터 이어지고, 낚은 것은 남는다', () => {
  const s = back(start(), 2, false, ['fan', 'laundry']).state;
  expect([rodAt(s), rodDone(s), rodBag(s)]).toEqual([2, 0, ['laundry', 'fan']]);
  expect(dockLook(s)).toEqual({ bag: ['laundry', 'fan'], sweeper: false });
  // 앞에서 다시 하다 그만두어도 뒤로 가지 않는다. 그만두면 건진 것은 없다
  const again = back(s, 1, false, ['fan']);
  expect(rodAt(again.state)).toBe(2);
  expect(again.state.inventory).toEqual(start().inventory);
});

it('끝까지 가면 비질하는 사람이 나루에 서고, 건진 것은 하루에 한 번이다', () => {
  const s = start();
  const id = rodFind(s)!;
  const one = back(s, 4, true, ['candy']);
  expect(one.events).toContainEqual({
    type: 'rod/prize',
    item: id,
    full: false,
    fresh: 1,
    first: true,
  });
  expect(dockLook(one.state)).toEqual({ bag: ['candy'], sweeper: true });
  expect(qty(one.state, id)).toBe(qty(s, id) + 1);
  const two = back(one.state, 1, true, [...CATCHES]).state;
  expect(qty(two, id)).toBe(qty(one.state, id));
  expect([rodDone(two), rodBag(two)]).toEqual([1, [...CATCHES]]);
  expect([two.clock, two.player.money]).toEqual([s.clock, s.player.money]);
  const saved = readSaveText(saveFileToJson(makeSaveFile(two, '1.67.0', 1)), data);
  expect(saved.ok && dockLook(saved.file.state)).toEqual({ bag: [...CATCHES], sweeper: true });
});

it('자리와 이웃이 진짜로 있다', () => {
  expect(data.placeById[rodData.place]!.window.type).toBe('rod');
});
