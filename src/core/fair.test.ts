/** 큰 장날의 날짜·상대·상과 집 꾸미기 (M8-04) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import {
  contestOn,
  daysToFair,
  fairBlock,
  fairEdge,
  fairLevel,
  isFairDay,
  isMasterOpen,
  matchOf,
  roomPieces,
} from './fair';
import { heartsOf, neighborRecord } from './neighbors';
import { addPet } from './pets';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { todos } from './todo';

const data = getGameData();
const [cook, race] = data.fair.contests as [
  (typeof data.fair.contests)[number],
  (typeof data.fair.contests)[number],
];
const SEASON = data.game.calendar.seasonLength;

function fairDay(day = SEASON): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'fair', now: 0 }));
  s.clock.day = day;
  return s;
}
const run = (s: GameState, ...actions: Action[]) =>
  actions.reduce(
    (at, a) => {
      const r = reduce(at.state, a, data);
      return { state: r.state, events: [...at.events, ...r.events] };
    },
    { state: s, events: [] as ReturnType<typeof reduce>['events'] },
  );
const reasons = (r: ReturnType<typeof run>) =>
  r.events.flatMap((e) => (e.type === 'action/rejected' ? [e.reason] : []));

describe('큰 장날', () => {
  it('철의 마지막 날마다 그 철의 겨루기가 열린다', () => {
    expect([19, 20, 21, 40].map((d) => isFairDay(data, d))).toEqual([false, true, false, true]);
    expect([1, 19, 20, 21].map((d) => daysToFair(data, d))).toEqual([19, 1, 0, 19]);
    expect([20, 40, 60, 80, 100].map((d) => contestOn(data, d).kind)).toEqual([
      'cook',
      'race',
      'wrestle',
      'trade',
      'cook',
    ]);
  });

  it('장날이 아니거나 다른 마을이면 못 나가고, 할 일에도 안 뜬다', () => {
    expect(fairBlock(fairDay(19), data, cook.id)).toBe('nothing-here');
    const away = fairDay();
    away.player.regionId = 'region.soljae';
    expect(fairBlock(away, data, cook.id)).toBe('nothing-here');
    expect(fairBlock(fairDay(), data, race.id)).toBe('locked');
    expect(todos(fairDay(), data).some((x) => x.kind === 'fair')).toBe(true);
    expect(todos(fairDay(19), data).some((x) => x.kind === 'fair')).toBe(false);
  });

  it('이기면 상·명성·호감·경험치·실마리를 받고 그날은 다시 못 나간다', () => {
    const r = run(
      fairDay(),
      { type: 'fair/enter', who: cook.id },
      { type: 'fair/finish', won: true },
    );
    expect(r.state.clock.hour).toBe(data.game.calendar.dayStartHour + data.fair.hours);
    expect(r.events.find((e) => e.type === 'fair/finished')).toMatchObject({
      first: true,
      opening: true,
      fame: data.fair.fame.win[0],
    });
    expect(r.state.fame.points[cook.field]).toBe(data.fair.fame.win[0]);
    expect(neighborRecord(r.state, cook.host).bond).toBeGreaterThan(0);
    expect(heartsOf(r.state, data, cook.host)).toBeGreaterThan(0);
    expect(r.state.self.xp).toBeGreaterThan(0);
    expect(r.events.some((e) => e.type === 'legend/clue')).toBe(true);
    expect(roomPieces(r.state, data).find((p) => p.id === cook.prize.id)!.owned).toBe(true);
    expect(reasons(run(r.state, { type: 'fair/enter', who: cook.id }))).toEqual(['already-done']);
  });

  it('지면 한 번 더 나갈 수 있고, 진 명성은 그날 한 번만 준다', () => {
    const go: Action[] = [
      { type: 'fair/enter', who: cook.id },
      { type: 'fair/finish', won: false },
    ];
    const r = run(fairDay(), ...go, ...go);
    expect(reasons(r)).toEqual([]);
    expect(r.state.fair).toMatchObject({ tries: 2, won: [], wins: {} });
    expect(r.state.fame.points[cook.field]).toBe(data.fair.fame.lose);
  });

  it('나가지 않고 이겼다고 할 수 없고, 하루가 지나면 하던 겨루기는 사라진다', () => {
    expect(reasons(run(fairDay(), { type: 'fair/finish', won: true }))).toEqual(['nothing-here']);
    const r = run(
      fairDay(),
      { type: 'fair/enter', who: cook.id },
      { type: 'day/sleep' },
      { type: 'fair/finish', won: true },
    );
    expect(reasons(r)).toEqual(['nothing-here']);
  });

  it('이름이 알려질수록 상대가 세지고, 준비는 갖춘 만큼 센다', () => {
    const s = fairDay();
    expect(fairLevel(s, data, cook)).toBe(0);
    s.fame.points[cook.field] = data.fame.tiers[3]!.min;
    expect(fairLevel(s, data, cook)).toBe(2);
    expect(fairEdge(s, data, cook)).toBe(0);
    s.kitchen.meal = { day: s.clock.day, itemId: 'meal.grilled_fish', tier: 0 };
    s.inventory = [{ itemId: 'crop.radish', qty: 3, age: 0, quality: 1 }];
    expect(fairEdge(s, data, cook)).toBe(2);
  });

  it('명인은 초전설 동료가 있어야 겨루고, 으뜸은 넷을 이긴 뒤 그 철의 종목으로 나선다', () => {
    const s = fairDay();
    const [first] = data.fair.masters;
    const last = data.fair.masters.at(-1)!;
    expect(fairBlock(s, data, first!.id)).toBe('locked');
    addPet(s, data, 'pet.firebird');
    expect(fairBlock(s, data, first!.id)).toBeNull();
    expect(isMasterOpen(s, data, last)).toBe(false);
    for (const m of data.fair.masters) if (m.kind) s.fair.wins[m.id] = 1;
    expect(isMasterOpen(s, data, last)).toBe(true);
    expect(matchOf(data, 40, last.id)!.contest.kind).toBe('race');
    const r = run(s, { type: 'fair/enter', who: last.id }, { type: 'fair/finish', won: true });
    expect(r.state.pets.essence.legend).toBe(1);
  });
});

describe('집 꾸미기', () => {
  it('산 것과 받은 상만 놓고, 옮기면 있던 자리는 빈다', () => {
    const s = fairDay();
    const [plant] = data.fair.decor;
    s.player.money = plant!.price;
    const r = run(
      s,
      { type: 'room/buy', piece: plant!.id },
      { type: 'room/put', spot: 0, piece: plant!.id },
      { type: 'room/put', spot: 5, piece: plant!.id },
    );
    expect(reasons(r)).toEqual([]);
    expect(r.state.player.money).toBe(0);
    expect(r.state.fair.room.map((x) => !!x).indexOf(true)).toBe(5);
    expect(r.state.fair.room.filter(Boolean)).toHaveLength(1);
    expect(
      reasons(
        run(
          r.state,
          { type: 'room/buy', piece: plant!.id },
          { type: 'room/put', spot: 0, piece: cook.prize.id },
          { type: 'room/put', spot: 99, piece: null },
        ),
      ),
    ).toEqual(['already-done', 'locked', 'invalid-amount']);
  });
});
