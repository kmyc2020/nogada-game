import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { SAIL } from '../data/sail';
import { ISLES } from '../ui/sailText';
import type { Action } from './actions';
import { roomPieces } from './fair';
import { addToInventory } from './inventory';
import { reduce } from './reducer';
import './reducerLate';
import { canSail, cargoPay, cargoToday, clearFog, dealToday, SEA_COLS, SEA_ROWS } from './sail';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const start = (prepare?: (s: GameState) => void) => {
  const s = structuredClone(createInitialState(data, { seed: 'sail', now: 0 }));
  s.player.gradeId = SAIL.grade;
  prepare?.(s);
  return s;
};
const rejected = (s: GameState, action: Action) => {
  const r = reduce(s, action, data);
  const no = r.events.find((e) => e.type === 'action/rejected');
  return no && 'reason' in no ? no.reason : null;
};
const worth = ([id, qty]: readonly [string, number]) => data.itemById[id]!.basePrice * qty;

describe('섬 데이터', () => {
  it('섬 열 곳이 저마다 말을 갖고, 가리키는 물건이 있고, 수수께끼 섬에는 물음이 있다', () => {
    expect(SAIL.isles).toHaveLength(10);
    expect(new Set(SAIL.isles.map((i) => i.id)).size).toBe(10);
    for (const { id, play, gift, fame, at } of SAIL.isles) {
      expect(ISLES[id]!.hello.length, id).toBeGreaterThan(1);
      expect(!!ISLES[id]!.riddles, id).toBe(play === 'riddle');
      expect(at[0] > 150 && at[0] < SEA_COLS * 100 - 150 && at[1] < SEA_ROWS * 100 - 150).toBe(
        true,
      );
      const prize = data.fete.isles.some((p) => p.isle === id);
      expect([!!gift, !!fame, prize].filter(Boolean), id).toHaveLength(1);
      if (gift) expect(worth(gift), id).toBeLessThanOrEqual(200);
    }
    for (const { isle } of data.fete.isles)
      if (isle) expect(SAIL.isles.some((i) => i.id === isle)).toBe(true);
  });
  it('맞바꾸기는 받는 것이 주는 것보다 비싸지 않고, 너무 밑지지도 않는다', () => {
    for (const { want, give } of Object.values(SAIL.deals).flat()) {
      expect(worth(give), give[0]).toBeLessThanOrEqual(worth(want));
      expect(worth(give), give[0]).toBeGreaterThan(worth(want) * 0.8);
    }
  });
});

describe('바다에 나가기', () => {
  it('등급이 되고 물빛나루에 있어야 하고, 섬마다 한 번만 받는다. 시간은 쓰지 않는다', () => {
    expect(canSail(createInitialState(data, { seed: 'a', now: 0 }), data)).toBe(false);
    const s = start();
    const r = reduce(s, { type: 'sail/find', isle: 'isle.pebble' }, data);
    expect(r.state.sail.found).toEqual(['isle.pebble']);
    expect(r.state.inventory.find((l) => l.itemId === 'supply.riceball')?.qty).toBe(3);
    expect(r.state.clock).toEqual(s.clock);
    expect(r.state.player.money).toBe(s.player.money);
    expect(rejected(r.state, { type: 'sail/find', isle: 'isle.pebble' })).toBe('already-done');
    expect(rejected(s, { type: 'sail/find', isle: 'isle.none' })).toBe('nothing-here');
    expect(rejected(s, { type: 'sail/win', isle: 'isle.cat' })).toBe('nothing-here');
  });
  it('섬에서 받은 장식과, 다 찾으면 바다 지도가 집에 놓을 것에 든다', () => {
    let s = start();
    const owned = (id: string) => roomPieces(s, data).find((p) => p.id === id)!.owned;
    expect(owned('prize.isle_cat')).toBe(false);
    for (const { id } of SAIL.isles) {
      expect(owned('prize.isle_map')).toBe(false);
      s = reduce(s, { type: 'sail/find', isle: id }, data).state;
    }
    for (const { id } of data.fete.isles) expect(owned(id), id).toBe(true);
  });
  it('맞바꾸기는 하루에 한 번', () => {
    let s = start((d) => {
      for (const isle of ['isle.jar', 'isle.cat'])
        for (const day of [0, 1]) {
          d.clock.day = 5 + day;
          addToInventory(d.inventory, ...dealToday(d, isle)!.want);
        }
      d.clock.day = 5;
    });
    expect(rejected(s, { type: 'sail/trade', isle: 'isle.jar' })).toBe('nothing-here');
    s.sail.found = ['isle.jar', 'isle.cat'];
    const { give } = dealToday(s, 'isle.jar')!;
    s = reduce(s, { type: 'sail/trade', isle: 'isle.jar' }, data).state;
    expect(s.inventory.find((l) => l.itemId === give[0])?.qty).toBe(give[1]);
    expect(rejected(s, { type: 'sail/trade', isle: 'isle.cat' })).toBe('already-done');
    s = structuredClone(s);
    s.clock.day = 6;
    expect(rejected(s, { type: 'sail/trade', isle: 'isle.cat' })).toBe(null);
    s.inventory = [];
    expect(rejected(s, { type: 'sail/trade', isle: 'isle.cat' })).toBe('not-enough-items');
  });
  it('걷은 안개는 합쳐지고 이상한 값은 버린다', () => {
    const fog = clearFog([1, 2], [2, -4, 2 ** 40 + 8]);
    expect(fog).toHaveLength(SEA_ROWS);
    expect(fog.slice(0, 4)).toEqual([3, 2, 8, 0]);
  });
});

describe('뱃길 장사', () => {
  const ready = () =>
    start((s) => {
      s.clock.day = 7;
      s.sail.found = SAIL.isles.map((i) => i.id);
    });
  it('섬 셋을 찾은 뒤부터, 가 본 섬 셋이 저마다 다른 짐을 부른다', () => {
    const s = ready();
    expect(cargoToday({ ...s, sail: { ...s.sail, found: ['isle.cat', 'isle.jar'] } })).toEqual([]);
    const orders = cargoToday(s);
    expect(new Set(orders.map((o) => o.isle.id)).size).toBe(3);
    expect(new Set(orders.map((o) => o.kind.weak)).size).toBe(3);
    expect(cargoToday(s)).toEqual(orders);
  });
  it('온전한 상자만큼 받고 한 시간이 흐르고, 하루에 한 번이다', () => {
    const s = ready();
    const isle = cargoToday(s)[0]!.isle.id;
    const r = reduce(s, { type: 'sail/deliver', isle, kept: 4 }, data).state;
    expect(r.player.money - s.player.money).toBe(cargoPay(s, data, isle, 4));
    expect(r.clock.hour).toBe(s.clock.hour + 1);
    expect(rejected(r, { type: 'sail/deliver', isle, kept: 4 })).toBe('already-done');
    const other = SAIL.isles.find((i) => cargoToday(s).every((o) => o.isle !== i))!.id;
    expect(rejected(s, { type: 'sail/deliver', isle: other, kept: 4 })).toBe('nothing-here');
    for (const kept of [0, 6, 2.5])
      expect(rejected(s, { type: 'sail/deliver', isle, kept })).toBe('invalid-result');
    const late = structuredClone(s);
    late.clock.hour = 19;
    late.clock.minute = 30;
    expect(rejected(late, { type: 'sail/deliver', isle, kept: 5 })).toBe('not-enough-time');
  });
  it('먼 섬일수록 많이 받는다', () => {
    const s = ready();
    expect(cargoPay(s, data, 'isle.totem', 5)).toBeGreaterThan(cargoPay(s, data, 'isle.gull', 5));
  });
});
