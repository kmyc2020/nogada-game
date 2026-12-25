/** 명절 넷과 이웃 생일(M9-40c): 날짜, 기념품, 하루짜리 음식, 생일 선물 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { BIRTHDAYS, FETE_LINES } from '../ui/feteText';
import type { Action } from './actions';
import { isMarketDay, moonOn } from './calendar';
import { birthdayGoods, birthdayOn, feteOn, nextFete } from './fete';
import { isFairDay, roomPieces } from './fair';
import { isAuctionDay, warDay } from './feud';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { seasons, seasonLength } = data.game.calendar;
const YEAR = seasons.length * seasonLength;
const dayOf = (at: { season: string; day: number }) =>
  seasons.findIndex((s) => s.id === at.season) * seasonLength + at.day;

function start(day: number): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'fete', now: 0 }));
  s.clock.day = day;
  s.stats['money.earned'] = 100_000;
  return s;
}
const run = (s: GameState, action: Action) => reduce(s, action, data);

describe('명절', () => {
  it('해마다 철마다 하루씩 오고, 장날·겨루기·경매·월식과 겹치지 않는다', () => {
    const days = Array.from({ length: YEAR * 2 }, (_, i) => i + 1).filter((d) => feteOn(data, d));
    expect(days).toHaveLength(8);
    expect(days.slice(4)).toEqual(days.slice(0, 4).map((d) => d + YEAR));
    const red = data.world.sky.kinds.find((k) => k.look === 'lunar')!;
    for (const d of days) {
      expect(isMarketDay(data, d) || isFairDay(data, d) || isAuctionDay(data, d)).toBe(false);
      expect(warDay(data, d)).toBe(-1);
      expect((d - red.first) % red.every).not.toBe(0);
    }
    // 달맞이는 보름 바로 앞
    const moon = data.fete.list.find((f) => f.kind === 'moon')!;
    expect(moonOn(data, dayOf(moon) + 1)).toBe('full');
    expect(nextFete(data, days[0]!).left).toBe(0);
    expect(nextFete(data, days[0]! + 1)).toEqual({
      fete: feteOn(data, days[1]!),
      left: days[1]! - days[0]! - 1,
    });
  });

  it('다 놀면 집 장식이 한 번만 생기고, 시간도 돈도 쓰지 않는다', () => {
    for (const fete of data.fete.list) {
      const s = start(dayOf(fete));
      const piece = (x: GameState) => roomPieces(x, data).find((p) => p.id === fete.prize.id)!;
      expect(piece(s).owned).toBe(false);
      const first = run(s, { type: 'fete/enjoy', ate: false, played: true });
      expect(first.events).toContainEqual({
        type: 'fete/enjoyed',
        id: fete.id,
        ate: false,
        prize: fete.prize.id,
      });
      expect(piece(first.state).owned).toBe(true);
      expect(first.state.clock).toEqual(s.clock);
      expect(first.state.player).toEqual(s.player);
      const again = run(first.state, { type: 'fete/enjoy', ate: true, played: true });
      expect(again.events[0]).toMatchObject({ type: 'fete/enjoyed', prize: null });
    }
  });

  it('음식의 힘은 먹은 날에만 있다', () => {
    const [fete] = data.fete.list;
    const s = start(dayOf(fete!));
    const { stat } = fete!.food.effects[0]!;
    const before = statValue(s, data, stat);
    const { state } = run(s, { type: 'fete/enjoy', ate: true, played: false });
    expect(statValue(state, data, stat)).toBeGreaterThan(before);
    const next = structuredClone(state);
    next.clock.day += 1;
    expect(data.fete.list.some((f) => state.fete.went[f.id])).toBe(false);
    const plain = start(next.clock.day);
    expect(statValue(next, data, stat)).toBe(statValue(plain, data, stat));
  });

  it('명절이 아니거나 다른 마을이면 놀 수 없다', () => {
    const enjoy = { type: 'fete/enjoy', ate: true, played: true } as const;
    expect(run(start(1), enjoy).events[0]?.type).toBe('action/rejected');
    const away = start(dayOf(data.fete.list[0]!));
    away.player.regionId = data.regions.find((r) => r.id !== data.fete.region)!.id;
    expect(run(away, enjoy).events[0]?.type).toBe('action/rejected');
  });
});

describe('이웃 생일', () => {
  it('여덟 이웃 모두 한 해에 하루씩 있고 할 말이 있다', () => {
    const all = Array.from({ length: YEAR }, (_, i) => birthdayOn(data, i + 1)).filter(Boolean);
    expect([...all].sort()).toEqual(data.neighbors.people.map((n) => n.id).sort());
    for (const { id } of data.neighbors.people) {
      expect(BIRTHDAYS[id]).toBeDefined();
      for (const f of data.fete.list) expect(FETE_LINES[id]![f.kind]).toBeTruthy();
    }
  });

  it('빈손이어도 축하할 수 있고, 좋아하는 물건이면 호감이 조금 더 오른다. 하루 한 번', () => {
    const at = data.fete.birthdays.find((b) => b.id === 'neighbor.dallae')!;
    const s = start(dayOf(at));
    const def = data.neighborById[at.id]!;
    const free = run(s, { type: 'neighbor/greet', id: at.id, gift: 'letter' });
    expect(free.state.neighbors[at.id]!.bond).toBe(1);
    const twice = run(free.state, { type: 'neighbor/greet', id: at.id, gift: 'song' });
    expect(twice.events[0]?.type).toBe('action/rejected');
    // 다음 해에는 또 축하할 수 있다
    const nextYear = structuredClone(free.state);
    nextYear.clock.day += YEAR;
    expect(
      run(nextYear, { type: 'neighbor/greet', id: at.id, gift: 'song' }).state.neighbors[at.id]!
        .bond,
    ).toBe(2);

    const meal = data.items.find((i) => i.category === 'meal')!.id;
    expect(run(s, { type: 'neighbor/greet', id: at.id, gift: meal }).events[0]?.type).toBe(
      'action/rejected',
    );
    s.inventory = [{ itemId: meal, qty: 2, age: 0, quality: 0 }];
    expect(birthdayGoods(s, data, def)).toEqual([meal]);
    const given = run(s, { type: 'neighbor/greet', id: at.id, gift: meal });
    expect(given.state.neighbors[at.id]!.bond).toBe(2);
    expect(given.state.inventory[0]!.qty).toBe(1);
    const late = structuredClone(s);
    late.clock.day += 1;
    expect(run(late, { type: 'neighbor/greet', id: at.id, gift: 'song' }).events[0]?.type).toBe(
      'action/rejected',
    );
  });
});
