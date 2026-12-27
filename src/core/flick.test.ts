import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { flickData, type SpaFoe } from '../data/flick';
import { flickStones } from './flick';
import { reduce } from './reducer';
import { makeSaveFile, saveFileToJson, readSaveText } from './save';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const fresh = () => createInitialState(data, { seed: 'flick', now: 0 });
const win = (s: GameState, id: SpaFoe) => reduce(s, { type: 'flick/won', id }, data);
function arrive() {
  const s = reduce(fresh(), { type: 'debug/set-grade', gradeId: 'grade.g4' }, data).state;
  const trip = reduce(s, { type: 'travel/go', to: flickData.region }, data);
  expect(trip.state.player.regionId).toBe('region.soljae');
  expect(win(trip.state, 'kid').state).toEqual(trip.state);
  return reduce(trip.state, { type: 'debug/set-grade', gradeId: 'grade.g5' }, data).state;
}

it('첫날 물빛나루에서는 못 두고, 솔재에서 큰상인이 되어 두 상대를 이겨 딴 알은 저장 뒤에도 남는다', () => {
  const start = fresh();
  expect(win(start, 'kid').state).toEqual(start);
  expect(
    reduce(start, { type: 'travel/go', to: flickData.region }, data).state.player.regionId,
  ).toBe('region.mulbitnaru');
  const spa = arrive();
  expect(spa.clock.day).toBe(1);
  const ready = reduce(spa, { type: 'flick/start' }, data).state;
  const a = win(ready, 'kid').state;
  expect(flickStones(a)).toEqual(['bouncy']);
  expect(ready.stats['flick.picked']).toBeUndefined();
  const pick = reduce(a, { type: 'flick/start' }, data).state;
  expect(pick.stats['flick.picked']).toBe(1);
  const b = win(pick, 'granpa').state;
  expect(b.inventory).toEqual(spa.inventory);
  expect(b.clock).toEqual(spa.clock);
  expect(b.player.money).toBe(spa.player.money);
  const saved = readSaveText(saveFileToJson(makeSaveFile(b, '1.57.0', 1)), data);
  expect(saved.ok).toBe(true);
  if (saved.ok) {
    expect(flickStones(saved.file.state)).toEqual(['flat', 'bouncy']);
    expect(saved.file.state.stats['flick.played']).toBe(1);
  }
});

it('다시 이긴 상은 상대마다 하루 하나씩이고 다음 날 돌아온다', () => {
  const a = win(win(arrive(), 'granpa').state, 'kid').state;
  const b = win(win(a, 'granpa').state, 'granpa').state;
  const c = win(b, 'kid').state;
  const qty = (s: GameState) =>
    s.inventory.filter((x) => x.itemId === flickData.gift).reduce((n, x) => n + x.qty, 0);
  expect(qty(b)).toBe(1);
  expect(qty(c)).toBe(2);
  expect(c.stats['flick.granpa']).toBe(3);
  expect(flickStones(c)).toEqual(['flat', 'bouncy']);
  const next = reduce(c, { type: 'day/sleep' }, data).state;
  expect(qty(win(next, 'kid').state)).toBe(qty(next) + 1);
});

it('창고가 차도 이긴 기록이 남고 오늘 받을 몫은 사라지지 않는다', () => {
  const s = structuredClone(win(arrive(), 'granpa').state);
  s.inventory.push({ itemId: flickData.gift, qty: 999999, age: 0, quality: 0 });
  const r = win(s, 'granpa');
  expect(r.events).toContainEqual({ type: 'flick/prize', first: false, item: null, full: true });
  expect(r.state.stats['flick.granpa']).toBe(2);
  expect(r.state.stats['flick.granpa.day']).toBeUndefined();
});
