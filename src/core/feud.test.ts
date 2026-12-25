import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  call,
  fold,
  isSweating,
  LEAP,
  limitOf,
  makeLots,
  rivalsTurn,
  startLot,
  type AuctionGame,
} from './auctionPlay';
import {
  auctionSeed,
  isAuctionDay,
  LOT_COUNT,
  lotsInside,
  MAX_IN,
  MAX_SCORE,
  MIN_IN,
  STOCK,
  TURNS,
  warDay,
} from './feud';
import { feudWon, HABITS, habitsOn, hisTags, openStalls, startFeud } from './feudPlay';
import { roomPieces } from './fair';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import type { Action } from './actions';

const data = getGameData();
const { war, auction } = data.feud;
const at = (day: number, money = 100_000): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'feud', now: 0 }));
  s.clock.day = day;
  s.player.money = money;
  return s;
};
const run = (s: GameState, ...actions: Action[]) =>
  actions.reduce(
    (r, a) => {
      const next = reduce(r.state, a, data);
      return { state: next.state, events: [...r.events, ...next.events] };
    },
    { state: s, events: [] as ReturnType<typeof reduce>['events'] },
  );
const reason = (s: GameState, a: Action) => {
  const [e] = reduce(s, a, data).events;
  return e?.type === 'action/rejected' ? e.reason : null;
};

describe('장사 겨루기의 규칙', () => {
  it('싼 쪽이 팔고, 값이 같으면 마음이 기운 쪽이 판다. 재고와 남긴 돈이 맞는다', () => {
    for (let i = 0; i < 40; i++) {
      let g = startFeud({ seed: `s${i}`, habits: [HABITS[i % 5]!] });
      while (feudWon(g) === null) {
        const mine = [3, 4, 5];
        const his = hisTags(g);
        const before = g;
        g = openStalls(g, mine);
        const have = [...before.stock];
        const rival = [...before.rival];
        before.crowds[before.turn]!.forEach(({ want, purse, lean }, k) => {
          const a = have[want]! > 0 && mine[want]! <= purse ? mine[want]! : 99;
          const b = rival[want]! > 0 && his[want]! <= purse ? his[want]! : 99;
          const to =
            a === 99 && b === 99 ? null : a < b || (a === b && lean === 'me') ? 'me' : 'him';
          expect(g.sales[k]!.to).toBe(to);
          if (to) (to === 'me' ? have : rival)[want]!--;
        });
        expect(g.stock).toEqual(have);
        expect(Math.min(...g.stock, ...g.rival)).toBeGreaterThanOrEqual(0);
      }
      expect(g.turn).toBe(TURNS);
      expect(Math.max(g.mine, g.his)).toBeLessThanOrEqual(MAX_SCORE);
      expect(g.stock.every((n) => n <= STOCK)).toBe(true);
    }
  });

  it('낌새대로 값을 붙인다: 베끼기는 지난 값 그대로, 깎기는 1냥 싸게', () => {
    const copy = openStalls(startFeud({ seed: 'a', habits: ['copy'] }), [5, 4, 3]);
    expect(hisTags(copy)).toEqual([5, 4, 3]);
    const under = openStalls(startFeud({ seed: 'a', habits: ['under'] }), [5, 4, 3]);
    expect(hisTags(under)).toEqual([4, 3, 3]);
  });

  it('사흘 동안 다섯 버릇이 모두 한 번씩 나온다', () => {
    const all = [0, 1, 2].flatMap((d) => habitsOn('seed', 3, d));
    expect([...all].sort()).toEqual([...HABITS].sort());
  });
});

describe('읽는 사람이 이긴다', () => {
  const tags = [3, 4, 5].flatMap((a) => [3, 4, 5].flatMap((b) => [3, 4, 5].map((c) => [a, b, c])));
  const DAYS = 40;
  /** 다섯 버릇의 짝을 돌아가며 겨뤄 이긴 비율 */
  const rate = (play: (g: ReturnType<typeof startFeud>) => ReturnType<typeof startFeud>) => {
    let won = 0;
    for (let i = 0; i < DAYS; i++) {
      const g = play(startFeud({ seed: `b${i}`, habits: habitsOn(`b${i}`, 1, i % 3) }));
      if (feudWon(g)) won++;
    }
    return won / DAYS;
  };
  const fixed = (t: number[]) =>
    rate((g) => {
      let now = g;
      while (feudWon(now) === null) now = openStalls(now, t);
      return now;
    });

  it('늘 같은 값이면 열에 일곱도 못 이기고, 넉살의 값을 내다보면 여덟은 이긴다', () => {
    for (const n of [3, 4, 5]) expect(fixed([n, n, n])).toBeLessThan(0.7);
    const reader = rate((g) => {
      let beam = [g];
      for (let t = 0; t < TURNS; t++)
        beam = beam
          .flatMap((x) => tags.map((v) => openStalls(x, v)))
          .sort((a, b) => b.mine - b.his - (a.mine - a.his))
          .slice(0, 12);
      return beam[0]!;
    });
    expect(reader).toBeGreaterThan(0.8);
  });

  it('경매: 어림의 한가운데까지 부르는 이보다 속을 보고 아래에서만 사는 이가 더 남긴다', () => {
    const gain = (stop: (g: AuctionGame) => number) => {
      let sum = 0;
      for (let i = 0; i < 200; i++)
        for (const l of makeLots(`g${i}`)) {
          let g: AuctionGame = rivalsTurn(startLot(l));
          while (!g.over) g = g.price + 1 <= stop(g) ? rivalsTurn(call(g, false)) : fold(g);
          if (g.sold === 'me') sum += l.inside - g.price;
        }
      return sum / 200;
    };
    const careful = gain((g) => g.lot.peekLow - 1);
    expect(careful).toBeGreaterThan(gain((g) => (g.lot.low + g.lot.high) / 2) * 1.5);
    expect(careful).toBeGreaterThan(gain((g) => g.lot.high) * 3);
  });
});

describe('경매의 규칙', () => {
  const lots = Array.from({ length: 60 }, (_, i) => makeLots(`q${i}`)).flat();

  it('어림 안에 늘 진짜 개수가 있고, 들여다보면 두 칸이 된다', () => {
    for (const l of lots) {
      expect(l.inside).toBeGreaterThanOrEqual(Math.max(MIN_IN, l.low));
      expect(l.inside).toBeLessThanOrEqual(Math.min(MAX_IN, l.high));
      expect(l.inside).toBeGreaterThanOrEqual(l.peekLow);
      expect(l.inside).toBeLessThanOrEqual(l.peekHigh);
      expect(l.peekHigh - l.peekLow).toBeLessThanOrEqual(1);
    }
  });

  it('맞수는 끝값을 넘겨 부르지 않고, 손을 떼면 반드시 끝난다', () => {
    for (const l of lots) {
      const g = fold(rivalsTurn(startLot(l)));
      expect(g.over).toBe(true);
      if (typeof g.sold === 'number') expect(g.price).toBeLessThanOrEqual(limitOf(g, g.sold));
    }
  });

  it('계속 부르면 언젠가 내 것이 된다. 크게 부르면 신중한 이는 덜, 욱하는 이는 더 따라온다', () => {
    for (const l of lots) {
      let g: AuctionGame = rivalsTurn(startLot(l));
      for (let i = 0; i < 30 && !g.over; i++) g = rivalsTurn(call(g, false));
      expect(g.sold).toBe('me');
      const leap = call(rivalsTurn(startLot(l)), true);
      expect(leap.price).toBe(1 + LEAP);
      const calm = { ...leap, loud: false };
      expect(limitOf(leap, 0)).toBeLessThanOrEqual(limitOf(calm, 0));
      expect(limitOf(leap, 2)).toBeGreaterThanOrEqual(limitOf(calm, 2));
    }
  });

  it('허풍쟁이의 땀은 대체로 참이다', () => {
    let honest = 0;
    let all = 0;
    for (const l of lots)
      for (let price = 1; price <= 10; price++) {
        const g = { ...startLot(l), price };
        if (!isSweating(g, 1)) continue;
        all++;
        if (price >= l.bidders[1]!.guess) honest++;
      }
    expect(honest / all).toBeGreaterThan(0.75);
  });
});

describe('언제 열리고 무엇을 받나', () => {
  it('사흘 가운데 이틀을 이기면 간판과 하트를 한 번 받는다', () => {
    const day = war.firstDay;
    let s = at(day);
    const seasons: (string | null)[] = [];
    for (let d = 0; d < war.days; d++) {
      s = structuredClone(s);
      s.clock.day = day + d;
      s.clock.hour = 9;
      const r = run(s, { type: 'feud/enter' }, { type: 'feud/finish', mine: 12, his: 9 });
      s = r.state;
      const e = r.events.find((x) => x.type === 'feud/finished');
      if (e?.type === 'feud/finished') seasons.push(e.season);
      expect(reason(s, { type: 'feud/enter' })).toBe('already-done');
    }
    expect(seasons).toEqual([null, 'season.spring', null]);
    expect(s.player.money).toBe(100_000 + 3 * 12 * war.coin);
    expect(s.feud).toMatchObject({ wins: 3, losses: 0, won: { 'season.spring': 1 } });
    expect(roomPieces(s, data).find((p) => p.id === war.seasons[0]!.prize.id)!.owned).toBe(true);
  });

  it('철이 바뀌면 새로 세고, 비기면 넉살이 이긴 것이다', () => {
    const s = at(war.firstDay + data.game.calendar.seasonLength);
    Object.assign(s.feud, { season: 1, wins: 1, losses: 1 });
    const r = run(s, { type: 'feud/enter' }, { type: 'feud/finish', mine: 9, his: 9 });
    expect(r.state.feud).toMatchObject({ season: 2, wins: 0, losses: 1 });
  });

  it('열리는 날이 아니거나 말이 안 되는 점수면 막는다', () => {
    expect(warDay(data, war.firstDay - 1)).toBe(-1);
    expect(warDay(data, war.firstDay + war.days)).toBe(-1);
    expect(reason(at(1), { type: 'feud/enter' })).toBe('nothing-here');
    expect(reason(at(1), { type: 'auction/enter' })).toBe('nothing-here');
    expect(reason(at(1), { type: 'feud/finish', mine: 1, his: 0 })).toBe('nothing-here');
    const open = run(at(war.firstDay), { type: 'feud/enter' }).state;
    expect(reason(open, { type: 'feud/finish', mine: MAX_SCORE + 1, his: 0 })).toBe(
      'invalid-result',
    );
  });

  it('산 궤짝에서는 든 만큼 나오고, 낸 값만큼 돈이 준다', () => {
    const day = auction.days[0]!;
    expect(isAuctionDay(data, day)).toBe(true);
    const s = run(at(day), { type: 'auction/enter' }).state;
    const { lots } = s.feud.auction;
    expect(new Set(lots).size).toBe(LOT_COUNT);
    const inside = lotsInside(auctionSeed(s, day));
    const r = run(s, { type: 'auction/finish', bids: [2, null, 1] });
    const unit = (i: number) => data.itemById[lots[i]!]!.basePrice;
    expect(r.state.player.money).toBe(s.player.money - 2 * unit(0) - unit(2));
    const have = (i: number) =>
      r.state.inventory.filter((l) => l.itemId === lots[i]).reduce((n, l) => n + l.qty, 0);
    expect([have(0), have(1), have(2)]).toEqual([inside[0], 0, inside[2]]);
    const e = r.events.find((x) => x.type === 'auction/finished');
    expect(e).toMatchObject({ gain: (inside[0]! - 2) * unit(0) + (inside[2]! - 1) * unit(2) });
    expect(r.state.feud.auction).toMatchObject({ at: 0, done: day, lots: [] });
  });

  it('돈보다 비싸게는 못 사고, 가난하면 싼 물건만 나온다', () => {
    const day = auction.days[0]!;
    const poor = run(at(day, 1_000), { type: 'auction/enter' }).state;
    for (const id of poor.feud.auction.lots)
      expect(data.itemById[id]!.basePrice).toBeLessThanOrEqual(130);
    expect(reason(poor, { type: 'auction/finish', bids: [99, null, null] })).toBe(
      'not-enough-money',
    );
    expect(reason(poor, { type: 'auction/finish', bids: [1.5, null, null] })).toBe(
      'invalid-result',
    );
    expect(reason(at(day, 5), { type: 'auction/enter' })).toBe('not-enough-money');
  });
});
