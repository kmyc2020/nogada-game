/** 주막 씨름판의 규칙: 저녁부터, 한 명씩, 지면 귀띔 (M9-03) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { roomPieces } from './fair';
import { innEdge, innTips, nextRival } from './inn';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { rivals } = data.inn;
const start = (hour = 17): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'inn', now: 0 }));
  s.clock.hour = hour;
  return s;
};
const run = (s: GameState, ...actions: Action[]) => {
  let state = s;
  let events: ReturnType<typeof reduce>['events'] = [];
  for (const a of actions) ({ state, events } = reduce(state, a, data));
  return { state, events, no: events.find((e) => e.type === 'action/rejected') };
};
const enter = (n: number): Action => ({ type: 'inn/enter', who: rivals[n]!.id });
const finish = (won: boolean): Action => ({ type: 'inn/finish', won });

describe('주막 씨름판', () => {
  it('저녁부터 열리고, 한 시간이 들고, 아래부터 한 명씩이다', () => {
    expect(run(start(16), enter(0)).no).toMatchObject({ reason: 'too-early' });
    expect(run(start(20), enter(0)).no).toMatchObject({ reason: 'not-enough-time' });
    expect(run(start(), enter(1)).no).toMatchObject({ reason: 'locked' });
    const { state } = run(start(), enter(0));
    expect(state.clock.hour).toBe(18);
    expect(state.inn).toMatchObject({ at: rivals[0]!.id, bouts: 1 });
    // 하던 판을 두고 새로 잡을 수 없다
    expect(run(state, enter(0)).no).toMatchObject({ reason: 'already-done' });
  });
  it('처음 꺾을 때만 상금을 받고, 다시 이기면 명성만 조금 오른다', () => {
    const first = run(start(), enter(0), finish(true));
    expect(first.state.player.money).toBe(start().player.money + rivals[0]!.money);
    expect(first.events.find((e) => e.type === 'inn/finished')).toMatchObject({ first: true });
    expect(nextRival(first.state, data)).toBe(rivals[1]);
    const again = run(first.state, enter(0), finish(true));
    expect(again.state.player.money).toBe(first.state.player.money);
    expect(again.state.fame.points[data.inn.field]).toBe(data.inn.fame.first + data.inn.fame.again);
    expect(run(again.state, finish(true)).no).toMatchObject({ reason: 'nothing-here' });
  });
  it('질 때마다 달래가 버릇을 하나씩 알려 준다', () => {
    const r = rivals[0]!;
    const one = run(start(), enter(0), finish(false));
    expect(one.events.find((e) => e.type === 'inn/finished')).toMatchObject({ tip: r.tips[0] });
    expect(innTips(one.state, data, r)).toEqual([r.tips[0]]);
    const two = run(one.state, enter(0), finish(false));
    expect(innTips(two.state, data, r)).toEqual(r.tips);
    const three = run(two.state, enter(0), finish(false));
    expect(three.events.find((e) => e.type === 'inn/finished')).toMatchObject({ tip: null });
  });
  it('넷을 꺾을 때마다 힘이 늘고, 기념물은 방에 놓을 수 있다', () => {
    const s = start();
    expect(innEdge(s, data)).toBe(0);
    for (const r of rivals) s.inn.wins[r.id] = 1;
    expect(innEdge(s, data)).toBe(2);
    expect(nextRival(s, data)).toBeNull();
    const mine = roomPieces(s, data).filter((p) => p.owned);
    expect(mine.map((p) => p.id)).toEqual(rivals.flatMap((r) => r.prize?.id ?? []));
  });
});
