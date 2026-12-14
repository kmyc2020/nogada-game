import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { reduce } from './reducer';
import { createInitialState, LOG_LIMIT } from './state';

const data = getGameData();
const fresh = () => createInitialState(data, { seed: 'r', now: 0 });

describe('reducer', () => {
  it('가진 도구를 장착하면 새 상태와 이벤트를 돌려주고 원래 상태는 그대로다', () => {
    const s0 = fresh();
    s0.tools.owned.push('tool.rod.fiberglass');
    const frozen = JSON.stringify(s0);
    const { state, events } = reduce(
      s0,
      { type: 'tool/equip', toolId: 'tool.rod.fiberglass' },
      data,
    );
    expect(state.tools.equipped['slot.rod']).toBe('tool.rod.fiberglass');
    expect(events).toEqual([
      {
        type: 'tool/equipped',
        slotId: 'slot.rod',
        toolId: 'tool.rod.fiberglass',
        previousToolId: 'tool.rod.bamboo',
      },
    ]);
    expect(state.log).toEqual(events);
    expect(JSON.stringify(s0)).toBe(frozen);
    expect(Object.isFrozen(state)).toBe(true);
  });

  it('없는 도구·가지지 않은 도구는 거부하고 상태를 바꾸지 않는다', () => {
    const s0 = fresh();
    const r1 = reduce(s0, { type: 'tool/equip', toolId: 'tool.rod.nope' }, data);
    expect(r1.state).toBe(s0);
    expect(r1.events).toEqual([
      { type: 'action/rejected', action: 'tool/equip', reason: 'unknown-tool' },
    ]);
    const r2 = reduce(s0, { type: 'tool/equip', toolId: 'tool.rod.carbon' }, data);
    expect(r2.state).toBe(s0);
    expect(r2.events[0]).toMatchObject({ reason: 'tool-not-owned' });
  });

  it('이미 장착한 도구는 변화 없음(이벤트 없음)', () => {
    const s0 = fresh();
    const { state, events } = reduce(s0, { type: 'tool/equip', toolId: 'tool.rod.bamboo' }, data);
    expect(events).toEqual([]);
    expect(state).toBe(s0);
  });

  it('로그는 상한을 넘지 않는다', () => {
    let s = fresh();
    s.tools.owned.push('tool.rod.fiberglass');
    for (let i = 0; i < LOG_LIMIT + 10; i++) {
      const toolId = i % 2 === 0 ? 'tool.rod.fiberglass' : 'tool.rod.bamboo';
      s = reduce(s, { type: 'tool/equip', toolId }, data).state;
    }
    expect(s.log.length).toBe(LOG_LIMIT);
  });
});
