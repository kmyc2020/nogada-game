/** 떠돌이 고수: 어디 머무는지, 이기면 무엇이 남는지 (M9-20c) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { fillFieldProps } from '../data/fieldProps';
import { fieldWalk } from '../minigames/field/map';
import type { Action } from './actions';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { bladeEdge, wandererNow, wandererTips } from './wanderers';

const data = getGameData();
const { people, spots, stayDays, hours } = data.wanderers;
const base = (seed = 'w'): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.clock.day = 30;
  return s;
};
/** 고수가 머무는 숲에 들어선다 */
const outing = (s = base()): GameState => {
  const field = data.fieldById[wandererNow(s, data)!.field]!;
  s.fields.days[field.id] ??= { day: s.clock.day, foes: [], nodes: [] } as never;
  s.fields.out = {
    at: field.id,
    minutes: 0,
    hp: 50,
    belt: [],
    pack: { foods: [], bombs: 0 },
    bag: {},
    haul: [],
    load: [],
    fights: 0,
    bombs: 0,
    abyss: null,
  } as never;
  return s;
};
const run = (s: GameState, ...actions: Action[]) => {
  let state = s;
  let events: ReturnType<typeof reduce>['events'] = [];
  for (const a of actions) ({ state, events } = reduce(state, a, data));
  return { state, events, no: events.find((e) => e.type === 'action/rejected') };
};
const enter: Action = { type: 'wander/enter' };
const finish = (won: boolean, known = 1): Action => ({ type: 'wander/finish', won, known });

describe('떠돌이 고수', () => {
  it('사흘 동안 한 숲에 머물고, 날이 지나면 여러 숲을 돈다', () => {
    const s = base();
    const at = (day: number) => {
      s.clock.day = day;
      return wandererNow(s, data)!.field;
    };
    expect(at(stayDays * 10 + 2)).toBe(at(stayDays * 10));
    const seen = new Set(Array.from({ length: 60 }, (_, i) => at(i * stayDays)));
    expect(seen.size).toBe(spots.length);
    s.player.gradeId = 'grade.g1';
    expect(wandererNow(s, data)).toBeNull();
  });
  it('서 있는 자리는 걸어서 닿는 땅이다', () => {
    fillFieldProps(data);
    for (const { field, at } of spots) {
      const map = data.fieldById[field]!;
      const w = fieldWalk(map, data.combat.player.radius);
      const c = Math.floor(at[0] / (map.width / w.cols));
      const r = Math.floor((at[1] + 30) / (map.height / w.rows));
      expect(w.blocked[r * w.cols + c], field).toBeFalsy();
    }
  });
  it('한 시간이 들고, 하다 나가도 같은 판을 이어 한다', () => {
    expect(run(base(), enter).no).toMatchObject({ reason: 'nothing-here' });
    const s = outing();
    const { state } = run(s, enter);
    expect(state.fields.out!.minutes).toBe(hours * 60);
    expect(state.wanderers).toMatchObject({ at: people[0]!.id, bouts: 1 });
    expect(run(state, enter).no).toMatchObject({ reason: 'already-done' });
    s.clock.hour = 21;
    expect(run(s, enter).no).toMatchObject({ reason: 'not-enough-time' });
  });
  it('지면 수첩과 귀띔이 남고 바로 다시 겨룰 수 있다', () => {
    const { state, events } = run(outing(), enter, finish(false, 0b101));
    expect(events.find((e) => e.type === 'wander/finished')).toMatchObject({
      first: false,
      fame: 0,
      tip: people[0]!.tips[0],
    });
    expect(state.wanderers.seen[people[0]!.id]).toBe(0b101);
    expect(wandererTips(state, people[0]!)).toHaveLength(1);
    const again = run(state, enter, finish(false, 0b010));
    expect(again.no).toBeUndefined();
    expect(again.state.wanderers.seen[people[0]!.id]).toBe(0b111);
    expect(run(state, enter, finish(false, 8)).no).toMatchObject({ reason: 'invalid-result' });
  });
  it('이기면 상금과 한 수를 얻고, 며칠 뒤 다음 사람이 온다', () => {
    const s = outing();
    const { state } = run(s, enter, finish(true));
    const [first, second] = people;
    expect(state.player.money).toBe(s.player.money + first!.money);
    expect(statValue(state, data, 'combat.dashes')).toBe(statValue(s, data, 'combat.dashes') + 1);
    expect(wandererNow(state, data)).toBeNull();
    const later = structuredClone(state);
    later.clock.day += stayDays;
    expect(wandererNow(later, data)!.who).toBe(second);
  });
  it('모두 꺾은 뒤에는 돌아가며 다시 오고, 다시 이기면 명성만 조금 오른다', () => {
    const s = base();
    for (const p of people) s.wanderers.wins[p.id] = 1;
    expect(bladeEdge(s, data)).toBe(2);
    const came = new Set(
      people.map((_, i) => {
        s.clock.day = 30 + i * stayDays;
        return wandererNow(s, data)!.who.id;
      }),
    );
    expect(came.size).toBe(people.length);
    const before = outing(s);
    const { state, events } = run(before, enter, finish(true));
    expect(state.player.money).toBe(before.player.money);
    expect(events.find((e) => e.type === 'wander/finished')).toMatchObject({
      first: false,
      fame: data.wanderers.fame.again,
    });
  });
});
