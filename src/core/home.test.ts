import { describe, expect, it } from 'vitest';
import v60 from '../../tests/fixtures/saves/v60.json';
import { getGameData } from '../data';
import type { Action } from './actions';
import {
  cellBlock,
  doorCell,
  fixtures,
  freeCell,
  HOME_COLS,
  homeGuest,
  isFloorCell,
  LADDER,
  type Cell,
} from './homeRoom';
import { reduce } from './reducer';
import { migrateState } from './save/migrations';
import { createInitialState, type GameState } from './state';
import { storageCapacity } from './storage';

const data = getGameData();
const own = data.fair.decor.map((d) => d.id);
const fresh = (): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'home', now: 0 }));
  s.fair.own = [...own];
  return s;
};
const run = (s: GameState, ...actions: Action[]) => {
  const no: string[] = [];
  for (const a of actions) {
    const r = reduce(s, a, data);
    s = r.state;
    for (const e of r.events) if (e.type === 'action/rejected') no.push(e.reason);
  }
  return { s: structuredClone(s), no };
};

describe('우리 집', () => {
  it('예전에 아홉 자리에 놓은 것은 모두 놓을 수 있는 칸으로 옮겨 온다', () => {
    const old = structuredClone(v60.state) as unknown as { fair: { room: (string | null)[] } };
    old.fair.room = own.slice(0, 9);
    const s = migrateState(old, 60) as GameState;
    expect(Object.keys(s.home.put)).toEqual(own.slice(0, 9));
    expect(new Set(Object.values(s.home.put).map(String)).size).toBe(9);
    for (const [id, at] of Object.entries(s.home.put)) expect(cellBlock(s, id, at), id).toBeNull();
  });

  it('문·살림·놓인 것 위에는 못 놓고, 길을 막지 못한다', () => {
    const s = fresh();
    const kept: Cell[] = [doorCell(0), ...fixtures(0).flatMap((f) => f.cells), [0, 6], [8, 0]];
    for (const at of kept) expect(cellBlock(s, own[0]!, at)).toBe('no-spot');
    // 구석을 두 개로 에워싸면 막힌다
    const r = run(
      s,
      { type: 'room/put', piece: own[0]!, at: [0, 4] },
      { type: 'room/put', piece: own[1]!, at: [0, 4] },
      { type: 'room/put', piece: own[1]!, at: [1, 5] },
      { type: 'room/put', piece: own[1]!, at: [2, 5] },
    );
    expect(r.no).toEqual(['no-spot', 'no-spot']);
    expect(r.s.home.put).toEqual({ [own[0]!]: [0, 4], [own[1]!]: [2, 5] });
    expect(run(r.s, { type: 'room/put', piece: own[0]!, at: null }).s.home.put).toEqual({
      [own[1]!]: [2, 5],
    });
  });

  it('빈 데 놓기만 눌러도 가진 것을 다 놓을 때까지 놓인다', () => {
    let s = fresh();
    for (const piece of own) {
      const r = run(s, { type: 'room/put', piece, at: freeCell(s, piece) });
      expect(r.no).toEqual([]);
      s = r.s;
    }
    expect(Object.keys(s.home.put)).toHaveLength(own.length);
  });

  it('돈과 재료를 내고 마루·마당·다락 차례로 넓힌다. 새 문과 사다리 자리의 것은 거둔다', () => {
    let s = fresh();
    s.player.gradeId = 'grade.g5';
    const cap = storageCapacity(s, data);
    s.home.put = { [own[0]!]: [LADDER.low[0], LADDER.low[1]], [own[1]!]: [2, 4] };
    expect(run(s, { type: 'home/widen' }).no).toEqual(['not-enough-money']);
    s.player.money = 1_000_000;
    const short = run(s, { type: 'home/widen' });
    expect(short.no).toEqual(['not-enough-items']);
    expect(short.s.player.money).toBe(1_000_000);
    s.inventory = data.fair.home.flatMap((h) =>
      h.items.map(({ item, qty }) => ({ itemId: item, qty, age: 0, quality: 0 })),
    );
    for (let i = 1; i <= 3; i++) {
      const r = run(s, { type: 'home/widen' });
      expect(r.no).toEqual([]);
      s = r.s;
      expect(s.home.wide).toBe(i);
    }
    expect(s.player.money).toBe(1_000_000 - data.fair.home.reduce((n, h) => n + h.price, 0));
    expect(storageCapacity(s, data)).toBe(cap + 40);
    expect(s.home.put).toEqual({ [own[1]!]: [2, 4] });
    expect(isFloorCell(3, [0, 12]) && isFloorCell(3, [HOME_COLS - 1, 17])).toBe(true);
    expect(cellBlock(s, own[2]!, [2, 16])).toBeNull();
    expect(run(s, { type: 'home/widen' }).no).toEqual(['already-done']);
  });

  it('친한 이웃만 가끔 놀러 온다', () => {
    const s = fresh();
    const came = () => {
      let n = 0;
      for (let day = 1; day <= 60; day++) {
        s.clock.day = day;
        if (homeGuest(s, data)) n++;
      }
      return n;
    };
    expect(came()).toBe(0);
    const { id } = data.neighbors.people[0]!;
    s.neighbors[id] = { step: 1, heard: 1, day: 1, bond: 5, told: 0, shown: [] };
    expect(came()).toBeGreaterThan(8);
    expect(came()).toBeLessThan(35);
  });
});
