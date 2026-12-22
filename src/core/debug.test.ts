import { RECORD } from './statIds';
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { MARKET_FROZEN_FLAG } from './market';
import { reduce } from './reducer';
import { createInitialState } from './state';

const data = getGameData();
const REGION = 'region.mulbitnaru';
const fresh = () => createInitialState(data, { seed: 'debug', now: 0 });

describe('디버그 액션', () => {
  it('debug/grant: 돈과 물건을 주고 debugUsed를 켠다', () => {
    const s0 = fresh();
    const { state, events } = reduce(
      s0,
      { type: 'debug/grant', money: 1000, items: [{ itemId: 'fish.mackerel', qty: 3 }] },
      data,
    );
    expect(state.player.money).toBe(s0.player.money + 1000);
    expect(state.inventory).toContainEqual({ itemId: 'fish.mackerel', qty: 3, age: 0, quality: 0 });
    expect(state.meta.debugUsed).toBe(true);
    expect(events).toContainEqual({ type: 'debug/applied', action: 'debug/grant' });
    // 하루 수입 통계에는 넣지 않는다
    expect(state.today).toEqual(s0.today);
    // '번 돈'으로 열리는 산길은 바로 가 볼 수 있다
    expect(state.stats[RECORD.earned]).toBe(1000);
  });

  it('debug/grant: 잘못된 값은 거부하고 아무것도 바꾸지 않는다', () => {
    const s0 = fresh();
    const bad: Action[] = [
      { type: 'debug/grant', money: -5 },
      { type: 'debug/grant', money: 1.5 },
      { type: 'debug/grant', items: [{ itemId: 'nope', qty: 1 }] },
      { type: 'debug/grant', items: [{ itemId: 'fish.mackerel', qty: 0 }] },
    ];
    for (const action of bad) {
      const { state, events } = reduce(s0, action, data);
      expect(state).toBe(s0);
      expect(events[0]?.type).toBe('action/rejected');
    }
  });

  it('debug/market-freeze: 켜면 자고 나도 시세 변동(X)이 그대로다', () => {
    let s = reduce(fresh(), { type: 'debug/market-freeze', frozen: true }, data).state;
    expect(s.flags[MARKET_FROZEN_FLAG]).toBe(true);
    const before = Object.fromEntries(
      Object.entries(s.market[REGION]!).map(([id, c]) => [id, c.x]),
    );
    for (let i = 0; i < 3; i++) s = reduce(s, { type: 'day/sleep' }, data).state;
    for (const [id, c] of Object.entries(s.market[REGION]!)) expect(c.x).toBe(before[id]);

    s = reduce(s, { type: 'debug/market-freeze', frozen: false }, data).state;
    expect(s.flags[MARKET_FROZEN_FLAG]).toBeUndefined();
    for (let i = 0; i < 3; i++) s = reduce(s, { type: 'day/sleep' }, data).state;
    const moved = Object.entries(s.market[REGION]!).some(([id, c]) => c.x !== before[id]);
    expect(moved).toBe(true);
  });

  it('debug/set-grade: 심사 없이 등급을 바꾸고, 없는 등급은 거부한다', () => {
    const s0 = fresh();
    const { state } = reduce(s0, { type: 'debug/set-grade', gradeId: 'grade.g2' }, data);
    expect(state.player.gradeId).toBe('grade.g2');
    expect(state.player.money).toBe(s0.player.money);
    expect(state.meta.debugUsed).toBe(true);
    const bad = reduce(s0, { type: 'debug/set-grade', gradeId: 'grade.nope' }, data);
    expect(bad.events[0]).toMatchObject({ type: 'action/rejected', reason: 'unknown-grade' });
  });
});
