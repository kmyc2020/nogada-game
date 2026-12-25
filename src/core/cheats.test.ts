import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { boostEarned, CHEATS, type Cheat } from './cheats';
import { selfLevel } from './growth';
import { isUnlocked, statValue } from './progression';
import { reduce } from './reducer';
import { findStateProblems } from './save';
import { createInitialState, type GameState } from './state';
import { RECORD, STAT } from './statIds';
import { hoursLeftOf, spendHours, spendMinutes } from './time';

const data = getGameData();
const { cheats } = data.game;
const fresh = () => createInitialState(data, { seed: 'cheat', now: 0 });
const run = (s: GameState, ...actions: Action[]) =>
  actions.reduce((now, a) => reduce(now, a, data).state, s);
const on = (id: Cheat, s = fresh()) => run(s, { type: 'debug/cheat', id, on: true });

describe('치트', () => {
  it('켜면 표시가 남고, 끄면 규칙이 처음대로 돌아온다', () => {
    let s = fresh();
    for (const id of CHEATS) s = on(id, s);
    expect(s.meta.debugUsed).toBe(true);
    for (const id of CHEATS) s = run(s, { type: 'debug/cheat', id, on: false });
    expect(s.flags).toEqual({});
    expect(statValue(s, data, STAT.combatAttack)).toBe(statValue(fresh(), data, STAT.combatAttack));
  });

  it('버는 돈: 팔아서 번 돈은 배로 들어오고, 돈 주기는 그대로다', () => {
    const goods = [{ itemId: 'fish.mackerel', qty: 1 }];
    const sell = (s: GameState) => {
      const ready = run(s, { type: 'debug/grant', items: goods });
      const next = structuredClone(ready) as GameState;
      next.player.money += 100;
      next.stats[RECORD.earned] = (next.stats[RECORD.earned] ?? 0) + 100;
      next.today.earned += 100;
      boostEarned(ready, next, data, 'market/sell');
      return next;
    };
    const s = sell(on('earn'));
    expect(s.player.money).toBe(fresh().player.money + 100 * cheats.earnMul);
    expect(s.today.earned).toBe(100 * cheats.earnMul);
    expect(sell(fresh()).player.money).toBe(fresh().player.money + 100);
    const given = run(on('earn'), { type: 'debug/grant', money: 500 });
    expect(given.player.money).toBe(fresh().player.money + 500);
  });

  it('싸움과 걸음이 배로 는다', () => {
    const base = fresh();
    expect(statValue(on('strong'), data, STAT.combatHp)).toBe(
      statValue(base, data, STAT.combatHp) * cheats.hpMul,
    );
    expect(statValue(on('walk'), data, STAT.walkSpeed)).toBeCloseTo(
      statValue(base, data, STAT.walkSpeed) * cheats.walkMul,
    );
  });

  it('잠긴 곳이 열리고, 등급은 그대로다', () => {
    const top = { grade: data.grades.at(-1)!.id };
    expect(isUnlocked(fresh(), data, top)).toBe(false);
    expect(isUnlocked(on('open'), data, top)).toBe(true);
    expect(on('open').player.gradeId).toBe(fresh().player.gradeId);
  });

  it('시간이 멈춰도 자면 다음 날이 된다', () => {
    const s = structuredClone(on('time')) as GameState;
    s.clock.hour = data.game.calendar.dayEndHour;
    expect(hoursLeftOf(s, data)).toBeGreaterThan(0);
    spendHours(s, data, 3);
    expect(spendMinutes(s, data, 30)).toBe(0);
    expect(s.clock.hour).toBe(data.game.calendar.dayEndHour);
    expect(run(s, { type: 'day/sleep' }).clock.day).toBe(2);
  });

  it('레벨을 올린다', () => {
    expect(selfLevel(run(fresh(), { type: 'debug/level', levels: 10 }), data)).toBe(11);
    expect(reduce(fresh(), { type: 'debug/level', levels: 0 }, data).events[0]?.type).toBe(
      'action/rejected',
    );
  });

  it('다 켠 채로 온 고장과 숲을 다니고 스무 날을 자도 저장이 멀쩡하다', () => {
    let s = fresh();
    for (const id of CHEATS) s = on(id, s);
    s = run(s, { type: 'debug/grant', money: 10_000_000 }, { type: 'debug/level', levels: 50 });
    const been = new Set<string>();
    const go = (a: Action) => {
      const r = reduce(s, a, data);
      if (r.events[0]?.type === 'action/rejected') return;
      s = r.state;
      been.add(s.player.regionId);
      expect(findStateProblems(s, data)).toEqual([]);
    };
    for (let round = 0; round < 3; round++)
      for (const r of data.regions) {
        // 솔재와 먼물섬은 물빛나루를 거쳐 오간다
        go({ type: 'travel/go', to: 'region.mulbitnaru' });
        go({ type: 'travel/go', to: r.id });
        for (const f of data.fields.fields) {
          go({ type: 'field/enter', to: f.id, foods: [], bombs: 0 });
          if (s.fields.out) go({ type: 'field/go', to: r.id });
        }
        go({ type: 'day/sleep' });
      }
    expect(been.size).toBe(data.regions.filter((r) => !r.deprecated).length);
    for (let i = 0; i < 20; i++) go({ type: 'day/sleep' });
    expect(s.clock.day).toBeGreaterThan(20);
    // 다 끄면 멈춰 둔 시각에서 그대로 이어진다
    for (const id of CHEATS) go({ type: 'debug/cheat', id, on: false });
    expect(hoursLeftOf(s, data)).toBeLessThanOrEqual(24);
  });
});
