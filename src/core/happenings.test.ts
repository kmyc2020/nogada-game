import { describe, expect, it } from 'vitest';
import { getGameData, type HappeningPlay } from '../data';
import {
  barterDeals,
  happeningHere,
  happeningParts,
  happeningTrade,
  isHappeningDone,
  isTwisted,
  NO_HAPPENING,
  rollHappening,
} from './happenings';
import { seasonOf } from './calendar';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { weatherOn } from './world';

const data = getGameData();
const { kinds, fromDay, noRepeat } = data.happenings;
const start = (edit?: (s: GameState) => void, seed = 'hap') => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  edit?.(s);
  return s;
};
const today = (id: string, edit?: (s: GameState) => void) =>
  start((s) => {
    s.clock.day = 9;
    s.happening = { ...NO_HAPPENING, id };
    edit?.(s);
  });
const owned = (s: GameState, id: string) =>
  s.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);

/** 날마다 잠만 자며 나온 오늘의 일을 모은다 */
function days(n: number, seed: string, edit?: (s: GameState) => void) {
  let s = start(edit, seed);
  const out: { day: number; id: string | null; state: GameState }[] = [];
  for (let i = 0; i < n; i++) {
    s = reduce(s, { type: 'day/sleep' }, data).state;
    out.push({ day: s.clock.day, id: s.happening.id, state: s });
  }
  return out;
}

describe('오늘의 일 고르기 (M8-01)', () => {
  it('처음 며칠은 조용하고, 그 뒤로 하루 하나씩 생긴다', () => {
    expect(start().happening).toEqual(NO_HAPPENING);
    const log = days(40, 'a', (s) => (s.player.gradeId = 'grade.g3'));
    expect(log.filter((x) => x.day < fromDay).every((x) => x.id === null)).toBe(true);
    expect(log.find((x) => x.id)!.day).toBe(fromDay);
    expect(log.filter((x) => x.id).length).toBeGreaterThan(36);
  });

  it('같은 시드는 같은 일을 내고, 상태를 바꿔 저장했다 읽어도 다시 굴리지 않는다', () => {
    expect(days(20, 'b').map((x) => x.id)).toEqual(days(20, 'b').map((x) => x.id));
    const s = days(5, 'b').at(-1)!.state;
    expect(rollHappening(s, data)).toEqual(rollHappening(structuredClone(s), data));
  });

  it('며칠 안에 같은 일이 되풀이되지 않는다(사건을 따라오는 고기 떼는 빼고)', () => {
    for (const seed of ['c', 'd', 'e']) {
      const ids = days(60, seed, (s) => (s.player.gradeId = 'grade.g3')).map((x) => x.id);
      ids.forEach((id, i) => {
        if (!id || kinds.find((k) => k.id === id)!.event) return;
        expect(ids.slice(Math.max(0, i - noRepeat), i)).not.toContain(id);
      });
    }
  });

  it('여러 시드에서 모든 일이 나오고, 날씨 조건을 지킨다', () => {
    const seen = new Set<string>();
    for (const seed of ['f', 'g', 'h', 'i'])
      for (const { id, day, state } of days(160, seed, (s) => (s.player.gradeId = 'grade.g3'))) {
        if (!id) continue;
        seen.add(id);
        const def = data.happeningById[id]!;
        if (def.spots) expect(def.spots[state.player.regionId]).toBeDefined();
        if (def.season) expect(seasonOf(data, day).id).toBe(def.season);
        if (def.after) expect(def.after).toContain(weatherOn(data, state.meta, day - 1).id);
        expect(def.not ?? []).not.toContain(weatherOn(data, state.meta, day).id);
      }
    expect([...seen].sort()).toEqual(kinds.map((k) => k.id).sort());
  });

  it('다른 마을에 가면 그 마을 일이 아니면 보이지 않는다', () => {
    const calf = today('happening.calf');
    expect(happeningHere(calf, data)?.id).toBe('happening.calf');
    calf.player.regionId = 'region.soljae';
    expect(happeningHere(calf, data)).toBeNull();
    const e = reduce(calf, { type: 'happening/do', part: 0 }, data).events[0];
    expect(e).toMatchObject({ type: 'action/rejected', reason: 'no-happening' });
  });
});

describe('마을에서 하는 일', () => {
  for (const id of ['happening.magpie', 'happening.calf', 'happening.crate'])
    it(`${data.happeningById[id]!.name}: 선물을 한 번만 받고, 시간은 쓰지 않는다`, () => {
      const s = today(id);
      const trade = happeningTrade(s, data, 0)!;
      const { state } = reduce(s, { type: 'happening/do', part: 0 }, data);
      for (const g of trade.get) expect(owned(state, g.itemId)).toBe(g.qty + owned(s, g.itemId));
      expect(state.clock.hour).toBe(s.clock.hour);
      expect(state.player.reputation).toBe(s.player.reputation + trade.reputation);
      expect(isHappeningDone(state, data)).toBe(true);
      const again = reduce(state, { type: 'happening/do', part: 0 }, data);
      expect(again.events[0]).toMatchObject({ reason: 'already-done' });
      expect(again.state).toBe(state);
    });

  it('버섯은 한 송이씩 세 번 딴다', () => {
    let s = today('happening.mushroom');
    const def = happeningHere(s, data)!;
    expect(happeningParts(def)).toBe(3);
    for (let part = 0; part < 3; part++) {
      expect(isHappeningDone(s, data)).toBe(false);
      s = applyOk(s, part);
    }
    expect(owned(s, 'herb.rain_mushroom')).toBe(3);
    expect(isHappeningDone(s, data)).toBe(true);
  });

  it('창고가 차면 받지 못하고, 다시 할 수 있다', () => {
    const s = today('happening.mushroom', (x) =>
      x.inventory.push({ itemId: 'fish.goby', age: 0, quality: 0, qty: 9999 }),
    );
    const r = reduce(s, { type: 'happening/do', part: 0 }, data);
    expect(r.events[0]).toMatchObject({ reason: 'storage-full' });
    expect(r.state.happening.done).toEqual([]);
  });

  it('떠돌이 장수: 받은 것을 다음 거래에 내며, 값어치가 거래마다 늘어난다', () => {
    const price = (x: { itemId: string; qty: number }) =>
      data.itemById[x.itemId]!.basePrice * x.qty;
    for (const [rank, seed] of [
      [1, 'p'],
      [2, 'q'],
      [3, 'r'],
      [5, 's'],
    ] as const) {
      let s = today('happening.peddler', (x) => {
        x.meta.seed = seed;
        x.happening.rank = rank;
      });
      const play = happeningHere(s, data)!.play as Extract<HappeningPlay, { kind: 'barter' }>;
      const deals = barterDeals(s, data, play);
      expect(reduce(s, { type: 'happening/do', part: 0 }, data).events[0]).toMatchObject({
        reason: 'not-enough-items',
      });
      const first = deals[0]!.give;
      s.inventory.push({ itemId: first.itemId, qty: first.qty, age: 0, quality: 0 });
      deals.forEach((d, i) => {
        if (i > 0) expect(d.give).toEqual(deals[i - 1]!.get);
        s = applyOk(s, i);
      });
      const last = deals.at(-1)!.get;
      expect(s.inventory.map((l) => [l.itemId, l.qty])).toEqual([[last.itemId, last.qty]]);
      expect(price(last)).toBeGreaterThan(price(first) * 1.3);
    }
  });

  it('아무것도 하지 않아도 잃는 것이 없다', () => {
    const s = today('happening.calf');
    const next = reduce(s, { type: 'day/sleep' }, data).state;
    const calm = reduce(today('happening.none'), { type: 'day/sleep' }, data).state;
    expect(next.player).toEqual(calm.player);
    expect(next.inventory).toEqual(calm.inventory);
  });
});

describe('노가다를 바꾸는 일', () => {
  it('정해진 자리만 바뀐다', () => {
    const s = today('happening.school');
    expect(isTwisted(s, data, 'zone.dock')).toBe(true);
    expect(isTwisted(s, data, 'mine.backhill')).toBe(false);
    expect(isHappeningDone(s, data)).toBe(false);
    expect(reduce(s, { type: 'happening/do', part: 0 }, data).events[0]).toMatchObject({
      type: 'action/rejected',
    });
  });
});

function applyOk(s: GameState, part: number): GameState {
  const r = reduce(s, { type: 'happening/do', part }, data);
  expect(r.events[0]).toMatchObject({ type: 'happening/done', part });
  return r.state;
}
