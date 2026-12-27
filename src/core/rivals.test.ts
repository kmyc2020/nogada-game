import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { rivalData } from '../data/rivals';
import { isUnlocked } from './progression';
import { reduce } from './reducer';
import { rivalNow } from './rivals';
import { createInitialState } from './state';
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
    expect(again.events).toContainEqual({ type: 'rival/beaten', id: DAE, round: 3, first: false });
    expect(again.state.stats['rivals.daepae']).toBe(3);
    expect(again.state.stats['rivals.daepae.made']).toBe(3);
  });
  it('지면 잃는 것 없이 바로 다시 겨룬다', () => {
    const s = fresh();
    const { state } = reduce(s, { type: 'rival/lost', id: NEO! }, data);
    expect(rivalNow(state, NEO!)).toMatchObject({ ready: true, fresh: false, forfeit: 'me' });
    expect(state.player.money).toBe(s.player.money);
  });
});
