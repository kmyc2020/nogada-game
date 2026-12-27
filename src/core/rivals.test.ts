import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { rivalData } from '../data/rivals';
import type { Action } from './actions';
import { NEW_NEIGHBOR } from './neighbors';
import { isUnlocked } from './progression';
import { reduce } from './reducer';
import { rivalNow } from './rivals';
import { createInitialState } from './state';
import { worldView } from '../world/view';
import { whereabouts } from './whereabouts';

const data = getGameData();
const fresh = () => createInitialState(data, { seed: 'rivals', now: 0 });
const [DAE, NEO] = ['neighbor.daepae', 'neighbor.neoksal'];
type S = ReturnType<typeof fresh>;
const win = (s: S, id = DAE!, made: number | null = null) =>
  reduce(s, { type: 'rival/won', id, made }, data);
const after = (s: S, days: number): S => ({ ...s, clock: { ...s.clock, day: s.clock.day + days } });

describe('맞수(M9-82)', () => {
  it('첫날부터 제 일터에 서 있다', () => {
    const at = whereabouts(fresh(), data).map((w) => w.id);
    for (const { id } of rivalData.list) expect(at).toContain(id);
  });
  it('이기면 공방과 좌판이 열리고, 며칠 뒤 더 센 판으로 돌아온다', () => {
    const s = fresh();
    expect(isUnlocked(s, data, data.jobs.workshop.unlock)).toBe(false);
    const { state } = win(s);
    expect(isUnlocked(state, data, data.jobs.workshop.unlock)).toBe(true);
    expect(isUnlocked(state, data, data.jobs.haggle.unlock)).toBe(false);
    expect(isUnlocked(win(s, NEO).state, data, data.jobs.haggle.unlock)).toBe(true);
    const now = rivalNow(state, DAE!)!;
    expect(now).toMatchObject({ won: 1, round: 2, ready: false, forfeit: 'him' });
    expect(win(state).events[0]).toMatchObject({ type: 'action/rejected' });
    expect(rivalNow(after(state, 1), DAE!)!.forfeit).toBeNull();
    expect(rivalNow(after(state, rivalData.rest[1]), DAE!)!.ready).toBe(true);
  });
  it('마지막 판에서만 만든 것을 놓고, 그 뒤로는 재미로 겨룬다', () => {
    let s = fresh();
    expect(win(s, DAE, 1).events[0]).toMatchObject({ type: 'action/rejected' });
    for (let i = 0; i < 2; i++) s = after(win(s).state, 6);
    s = win(s, DAE, 2).state;
    expect(s.stats['rivals.daepae.made']).toBe(2);
    const again = win(s, DAE, 3);
    expect(again.events).toContainEqual({
      type: 'rival/beaten',
      id: DAE,
      round: 3,
      first: false,
      gifts: [],
    });
    expect(again.state.stats['rivals.daepae']).toBe(3);
    expect(again.state.stats['rivals.daepae.made']).toBe(3);
  });
  it('첫날에 이겨도 받은 건조대와 칼로 곧장 공방과 대숲에 간다', () => {
    const s = fresh();
    const { state, events } = win(s);
    const gifts = rivalData.list[0]!.gifts!;
    expect(events).toContainEqual({ type: 'rival/beaten', id: DAE, round: 1, first: true, gifts });
    for (const g of gifts) expect(state.tools.equipped[data.toolById[g]!.slot]).toBe(g);
    const enter: Action = { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 };
    expect(reduce(s, enter, data).state.fields.out).toBeNull();
    expect(reduce(state, enter, data).state.fields.out).not.toBeNull();
    // 이미 쓰는 것이 있으면 그대로 두고, 둘째 판부터는 주지 않는다
    const own = structuredClone(s);
    own.tools.owned.push('tool.weapon.bow1');
    own.tools.equipped['slot.weapon'] = 'tool.weapon.bow1';
    expect(win(own).state.tools.equipped['slot.weapon']).toBe('tool.weapon.bow1');
    expect(win(after(state, 6)).events).toContainEqual(expect.objectContaining({ gifts: [] }));
  });
  it('다 이긴 맞수는 여느 이웃처럼 마을에서 말한다', () => {
    let s = fresh();
    s.neighbors[DAE!] = { ...NEW_NEIGHBOR, heard: 1 };
    for (let i = 0; i < 3; i++) s = after(win(s, DAE, i === 2 ? 1 : null).state, 6);
    const now = rivalNow(s, DAE!)!;
    expect(now).toMatchObject({ done: true, ready: true });
    expect(worldView(s, data).neighbors.find((n) => n.id === DAE)!.mark).not.toBe(now.def.emoji);
  });
  it('지면 잃는 것 없이 바로 다시 겨룬다', () => {
    const s = fresh();
    const { state } = reduce(s, { type: 'rival/lost', id: NEO! }, data);
    expect(rivalNow(state, NEO!)).toMatchObject({ ready: true, fresh: false, forfeit: 'me' });
    expect(state.player.money).toBe(s.player.money);
  });
});
