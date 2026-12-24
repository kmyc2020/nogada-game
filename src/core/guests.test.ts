/** 내 가게의 까다로운 손님: 누가 언제 오고, 한 번 부른 값이 어떻게 되는지 (M9-30a) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { guestLines } from '../ui/guestText';
import { guestPool, isRegular, knowsHabit, todaysGuests } from './guests';
import { addToInventory } from './inventory';
import {
  applyHaggleMove,
  currentVisit,
  defaultDisplay,
  guestMeetings,
  hagglePlanFor,
  isGouge,
  makeHagglePlan,
  startHaggle,
  tierPrices,
  type HaggleMove,
  type HagglePlan,
  type HaggleSession,
} from './jobs/haggle';
import { reduce } from './reducer';
import { shopCustomerRate } from './shop';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { fussy } = data.jobs.haggle.params;
const SHOP = 'stall.shop_main';

function keeper(seed = 'guests', day = 5): GameState {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g3';
  s.clock.day = day;
  s.shop = { spotId: 'spot.naru_main', slots: [null, null, null, null, null], clerk: false };
  s.today.jobs['job.haggle'] = 1;
  for (const id of ['fish.red_seabream', 'ore.gold', 'gem.amethyst'])
    addToInventory(s.inventory, id, 30);
  return s;
}

/** 까다로운 손님에게는 pick이 고른 값을, 나머지는 보낸다 */
function play(plan: HagglePlan, pick: (mood: number) => number) {
  const start = startHaggle(plan, defaultDisplay(plan));
  if (!start.ok) throw new Error(start.problem);
  const s: HaggleSession = start.session;
  const moves: HaggleMove[] = [];
  for (let v = currentVisit(s); v; v = currentVisit(s)) {
    const f = plan.customers[v.customer]!.fussy;
    const move: HaggleMove = f
      ? { kind: 'offer', price: tierPrices(plan, v.marketPrice)[pick(f.mood)]! }
      : { kind: 'pass' };
    expect(applyHaggleMove(s, move).ok).toBe(true);
    moves.push(move);
  }
  return { s, result: { display: defaultDisplay(plan), moves } };
}

describe('까다로운 손님', () => {
  it('내 가게에만, 하루 첫 판에 셋이 온다', () => {
    const s = keeper();
    const at = (stall: string) =>
      makeHagglePlan(s, data, stall, 5, 10).customers.filter((c) => c.fussy).length;
    expect(at(SHOP)).toBe(fussy.perDay);
    expect(at('stall.ferry_market')).toBe(0);
    // 한 사람만 맞고 접으면 나머지 둘은 다음 판에 온다
    const three = todaysGuests(s, data, 5).map((v) => v.id);
    s.guests.day = 5;
    s.guests.met = [three[0]!];
    expect(todaysGuests(s, data, 5).map((v) => v.id)).toEqual(three.slice(1));
    s.guests.met = three;
    expect(at(SHOP)).toBe(0);
  });

  it('값은 한 번만 묻는다: 넘으면 떠나고, 마음에 딱 맞으면 맞힌 것이다', () => {
    const plan = makeHagglePlan(keeper(), data, SHOP, 5, 10);
    const right = play(plan, (m) => m).s;
    expect(guestMeetings(right).map((m) => m.hit)).toEqual([true, true, true]);
    for (const v of right.visits) if (v.status === 'sold') expect(isGouge(plan, v)).toBe(false);
    const greedy = play(plan, () => 3).s;
    for (const v of greedy.visits) {
      const f = plan.customers[v.customer]!.fussy;
      if (f) expect(v.status).toBe(f.mood === 3 ? 'sold' : 'left');
    }
    // 마지막 값을 물어 판 것은 읽은 것이 아니다
    const asked = startHaggle({ ...plan, asks: 99 }, defaultDisplay(plan));
    if (!asked.ok) throw new Error();
    while (currentVisit(asked.session)) {
      expect(applyHaggleMove(asked.session, { kind: 'ask' }).ok).toBe(true);
      expect(applyHaggleMove(asked.session, { kind: 'accept' }).ok).toBe(true);
    }
    expect(guestMeetings(asked.session).some((m) => m.hit)).toBe(false);
    // 그냥 보내면 마음은 알 수 없다
    const shy = startHaggle(plan, defaultDisplay(plan));
    if (!shy.ok) throw new Error();
    while (currentVisit(shy.session)) applyHaggleMove(shy.session, { kind: 'pass' });
    expect(guestMeetings(shy.session).every((m) => m.mood === null && !m.hit)).toBe(true);
  });

  it('네 값이 다 다르지 않은 헐한 물건은 보지 않는다', () => {
    const s = keeper();
    s.inventory = [];
    addToInventory(s.inventory, 'junk.old_sandal', 20);
    const { s: done } = play(makeHagglePlan(s, data, SHOP, 5, 10), () => 1);
    expect(guestMeetings(done).every((m) => !m.hit && m.mood === null)).toBe(true);
  });

  it('마음을 읽는 사람이 늘 같은 값을 부르는 사람보다 훨씬 많이 번다', () => {
    let read = 0;
    const same = [0, 0, 0, 0];
    for (let day = 1; day <= 80; day++) {
      const plan = makeHagglePlan(keeper('money', day), data, SHOP, day, 10);
      const worth = (pick: (m: number) => number) =>
        play(plan, pick).s.visits.reduce(
          (n, v) => n + (v.status === 'sold' ? v.price / v.marketPrice : 0),
          0,
        );
      read += worth((m) => m);
      same.forEach((_, t) => (same[t]! += worth(() => t)));
    }
    expect(read).toBeGreaterThan(Math.max(...same) * 1.3);
  });

  it('판을 마치면 수첩에 적히고, 세 번 맞히면 단골이 되어 가게 손님이 는다', () => {
    let s = keeper();
    const crowd = (x: GameState) => shopCustomerRate(x, data, data.spotById['spot.naru_main']!, 1);
    const rate = crowd(s);
    const first = fussy.guests[0]!.id;
    for (let day = 5; !isRegular(s, data, first); day++) {
      expect(day).toBeLessThan(40);
      s = structuredClone(s);
      s.clock.day = day;
      s.clock.hour = 10;
      s = reduce(s, { type: 'job/start', jobId: 'job.haggle', zoneId: SHOP }, data).state;
      const { result } = play(hagglePlanFor(s, data)!, (m) => m);
      const r = reduce(s, { type: 'job/complete', result }, data);
      s = r.state;
      const done = r.events.find((e) => e.type === 'job/completed');
      expect(done).toMatchObject({ guests: [{ hit: true }, { hit: true }, { hit: true }] });
      expect(s.guests.day).toBe(day);
      expect(todaysGuests(s, data, day)).toEqual([]);
    }
    expect(knowsHabit(s, data, first)).toBe(true);
    expect(s.guests.notes[first]!.seen.length).toBeGreaterThan(0);
    expect(guestPool(s, data).length).toBeGreaterThan(fussy.pool);
    expect(crowd(s)).toBeGreaterThan(rate);
  });
});

it('손님마다 말과 몸짓이 있고, 한 손님의 네 마음은 몸짓이 서로 다르다', () => {
  for (const g of fussy.guests) {
    const lines = guestLines[g.id]!;
    expect(new Set(lines.moods.map((m) => m.act)).size, g.id).toBe(4);
  }
});
