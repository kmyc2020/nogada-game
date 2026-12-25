/** 모래 고장(M9-60c): 하루 한 번 시간이 들고, 물은 저마다 하루 한 번, 도읍은 별자리와 번갈아 드러난다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { SAND } from '../data/sand';
import { roomPieces } from './fair';
import { reduce } from './reducer';
import type { Action } from './actions';
import { digWait, RUINS, runWater, SAND_PIECES, starIsNew, starNext } from './sand';
import { createInitialState, type GameState } from './state';

const data = getGameData();
function ready(): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'sand', now: 0 }));
  s.player.gradeId = 'grade.g4';
  s.player.regionId = SAND.region;
  return s;
}
const act = (s: GameState, a: Action) => {
  const r = reduce(s, a, data);
  return { s: r.state, no: r.events.some((e) => e.type === 'action/rejected') };
};

describe('모래 고장', () => {
  it('상회 주인부터, 솔재에서, 하루 첫걸음에만 시간이 든다', () => {
    const s = ready();
    s.player.gradeId = 'grade.g3';
    expect(act(s, { type: 'sand/go' }).no).toBe(true);
    expect(act(ready(), { type: 'sand/do', what: 'well' }).no).toBe(true);
    const a = act(ready(), { type: 'sand/go' }).s;
    expect(a.clock.hour).toBe(ready().clock.hour + SAND.hours);
    const b = act(a, { type: 'sand/go' });
    expect(b.no).toBe(false);
    expect(b.s.clock).toEqual(a.clock);
  });

  it('물은 저마다 하루 한 번이고, 물로만 바꾼다. 냥은 그대로다', () => {
    let { s } = act(ready(), { type: 'sand/go' });
    const { money } = s.player;
    s = act(s, { type: 'sand/do', what: 'well' }).s;
    expect(act(s, { type: 'sand/do', what: 'well' }).no).toBe(true);
    s = act(s, { type: 'sand/do', what: 'run', score: 9 }).s;
    s = act(s, { type: 'sand/do', what: 'run', score: 10 }).s;
    expect(s.sand).toMatchObject({ water: SAND.well + runWater(9), best: 10 });
    expect(act(s, { type: 'sand/do', what: 'run', score: 99 }).no).toBe(true);
    const [food] = SAND.foods;
    s = act(s, { type: 'sand/swap', id: food!.id }).s;
    expect(s.inventory.find((l) => l.itemId === food!.id)?.qty).toBe(1);
    expect(act(s, { type: 'sand/swap', id: SAND.foods[1]!.id }).no).toBe(true);
    const mat = SAND_PIECES[1]!;
    s = act(s, { type: 'sand/swap', id: mat.id }).s;
    expect(s.sand.water).toBe(SAND.well + runWater(9) - food!.water - mat.water);
    expect(roomPieces(s, data).find((p) => p.id === mat.id)!.owned).toBe(true);
    // 모래시계는 물로 못 바꾼다
    expect(act(s, { type: 'sand/swap', id: SAND_PIECES[0]!.id }).no).toBe(true);
    expect(s.player.money).toBe(money);
  });

  it('하루에 한 자리씩, 별자리가 알려 준 곳을 다섯 날에 걸쳐 드러낸다', () => {
    let s = ready();
    for (let i = 0; i < RUINS; i++) {
      s = structuredClone(s);
      s.clock.day += 1;
      s = act(s, { type: 'sand/go' }).s;
      if (i > 0) {
        expect(digWait(s.sand)).toBe('star');
        expect(starIsNew(s.sand)).toBe(true);
        expect(starNext(s.sand)).toBe(i - 1);
        s = act(s, { type: 'sand/do', what: 'star' }).s;
      }
      s = act(s, { type: 'sand/do', what: 'dig' }).s;
      expect(s.sand.dug).toBe(i + 1);
      expect(act(s, { type: 'sand/do', what: 'dig' }).no).toBe(true);
    }
    expect(digWait(s.sand)).toBe('all');
    expect(s.player.reputation).toBe(ready().player.reputation + SAND.fame);
    expect(roomPieces(s, data).find((p) => p.id === SAND_PIECES[0]!.id)!.owned).toBe(true);
  });

  it('데이터가 가리키는 것이 있고, 별자리 줄은 있는 별끼리 잇는다', () => {
    expect(RUINS).toBe(5);
    expect(data.regionById[SAND.region]).toBeDefined();
    for (const f of SAND.foods) expect(data.itemById[f.id]).toBeDefined();
    for (const c of SAND.stars)
      for (const [a, b] of c.lines) {
        expect(c.at[a]).toBeDefined();
        expect(c.at[b]).toBeDefined();
      }
  });
});
