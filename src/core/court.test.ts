/** 고을 원님과 철마다 하나 고르기(M9-40h): 다툼마다 답이 하나뿐이고 늘 드러나는지, 잃는 것이 없는지 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { courtCalls, courtLeft, courtView, judged, pickNow } from './court';
import { ASKS, caseNow, CASES, clues } from './courtCases';
import { roomPieces } from './fair';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const YEAR = data.game.calendar.seasonLength;
function start(day = 10): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'court', now: 0 }));
  s.clock.day = day;
  s.player.gradeId = 'grade.g3';
  s.player.reputation = 20;
  return s;
}
const run = (s: GameState, action: Action) => reduce(s, action, data);
/** 물음 가운데 셋을 고르는 모든 길 */
const triples = [0, 1, 2, 3].map((skip) => [0, 1, 2, 3].filter((i) => i !== skip));

describe('다툼', () => {
  it('스물네 가지이고 이름이 겹치지 않는다', () => {
    expect(CASES).toHaveLength(data.court.cases);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
    const names = CASES.flatMap((c) => c.sides.map((s) => s.name));
    expect(new Set(names).size).toBe(names.length);
    // 어느 한쪽으로 찍어서 맞히지 못한다
    for (const who of [0, 1, null]) {
      const n = CASES.filter((c) => c.liar === who).length;
      expect(n).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(10);
    }
  });

  it.each(CASES.map((c) => [c.name, c] as const))('%s: 답은 하나이고 늘 드러난다', (_, c) => {
    expect([c.asks.length, c.proofs.length, c.ways.length, ASKS]).toEqual([4, 2, 3, 3]);
    // 묻지 않고는 모른다
    expect(clues(c, [])).toEqual({ liars: [], both: 0 });
    for (const asked of [...triples, [0, 1, 2, 3]]) {
      const got = clues(c, asked);
      expect(got.liars).toEqual(c.liar === null ? [] : [c.liar]);
      if (c.liar === null) expect(got.both).toBeGreaterThan(0);
      else expect(got.both).toBe(0);
    }
  });
});

it('많이 묻는 쪽이 늘 거짓말쟁이인 것은 아니다', () => {
  const lies = CASES.filter((c) => c.liar !== null);
  const twice = lies.filter((c) => c.asks.filter((a) => a.to === c.liar).length === 2).length;
  expect(twice / lies.length).toBeGreaterThan(0.3);
  expect(twice / lies.length).toBeLessThan(0.7);
});

describe('원님 자리', () => {
  it('평판과 등급이 되어야 맡기고, 앉을 때까지 기다린다', () => {
    const s = start();
    s.player.reputation = 0;
    expect(courtLeft(s, data)).toBeNull();
    const open = start();
    expect(caseNow(open, data)?.id).toBe('case.hen');
    const late = start(19);
    expect(caseNow(late, data)?.id).toBe('case.hen');
    expect(courtCalls(late, data)).toBe(true);
  });

  it('스물넷을 다 판결하면 끝나고, 돈과 시간은 그대로다', () => {
    let s = start();
    const { money } = s.player;
    const seen: string[] = [];
    while (judged(s) < data.court.cases) {
      const c = caseNow(s, data)!;
      seen.push(c.id);
      const { state, events } = run(s, {
        type: 'court/judge',
        id: c.id,
        blame: c.liar as 0 | 1 | null,
        way: 2,
      });
      expect(events).toContainEqual(expect.objectContaining({ type: 'court/judged', right: true }));
      expect(state.clock).toEqual(s.clock);
      expect(caseNow(state, data)).toBeNull();
      s = structuredClone(state);
      s.clock.day += data.court.every;
    }
    expect(new Set(seen).size).toBe(data.court.cases);
    expect(s.player.money).toBe(money);
    expect(s.player.reputation).toBe(20 + data.court.cases);
    expect(courtLeft(s, data)).toBeNull();
    const pieces = roomPieces(s, data).filter((p) => p.id.startsWith('prize.court'));
    expect(pieces).toHaveLength(data.court.prizes.length);
    expect(pieces.every((p) => p.owned)).toBe(true);
  });

  it('잘못 짚어도 잃는 것이 없다', () => {
    const s = start();
    const { state } = run(s, { type: 'court/judge', id: 'case.hen', blame: 0, way: 0 });
    expect(state.player).toEqual(s.player);
    expect(state.court.cases['case.hen']).toEqual({ way: 0, right: false });
  });

  it('마을의 작은 일은 판결한 만큼 열리고 바꿀 수 있다', () => {
    const s = start();
    const set = (x: GameState, option: string) =>
      run(x, { type: 'court/rule', id: 'rule.play', option });
    expect(set(s, 'beach').events[0]).toMatchObject({ type: 'action/rejected', reason: 'locked' });
    s.court.cases['case.hen'] = { way: 0, right: true };
    const a = set(s, 'beach').state;
    expect(courtView(set(a, 'hill').state, data)?.rules).toEqual({ 'rule.play': 'hill' });
  });
});

describe('철마다 하나 고르기', () => {
  it('철이 바뀌면 하나를 묻고, 고른 것은 이튿날 선다. 호감은 바라던 이웃만 오른다', () => {
    expect(pickNow(start(YEAR), data)).toBeNull();
    const s = start(YEAR + 1);
    const pick = pickNow(s, data)!;
    const { state } = run(s, { type: 'court/pick', id: pick.id, to: 1 });
    expect(state.player.money).toBe(s.player.money);
    expect(state.neighbors[pick.wish[1]]?.bond).toBe(1);
    expect(state.neighbors[pick.wish[0]]).toEqual(s.neighbors[pick.wish[0]]);
    expect(courtView(state, data)?.built).toEqual([{ id: pick.options[1], ready: false }]);
    const next = structuredClone(state);
    next.clock.day += 1;
    expect(courtView(next, data)?.built[0]?.ready).toBe(true);
    expect(pickNow(next, data)).toBeNull();
  });

  it('늦게 와도 밀린 것을 하루에 하나씩 모두 고를 수 있다', () => {
    let s = start(YEAR * 20);
    for (let i = 0; i < data.court.picks.length; i++) {
      const pick = pickNow(s, data)!;
      expect(pick.id).toBe(data.court.picks[i]!.id);
      s = structuredClone(run(s, { type: 'court/pick', id: pick.id, to: 0 }).state);
      expect(pickNow(s, data)).toBeNull();
      s.clock.day += 1;
    }
    expect(pickNow(s, data)).toBeNull();
    // 마을 사업과 이름이 겹치지 않는다
    const ids = new Set(data.works.projects.map((p) => p.id));
    expect(data.court.picks.some((p) => ids.has(p.id))).toBe(false);
  });
});
