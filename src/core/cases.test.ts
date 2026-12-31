import { bigToHelp } from './bigWeather';
/** 수상한 사건(M9-40f): 언제 만나고, 풀면 무엇을 받는지 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { BIG_GOAL, CASE_GOAL } from '../world/happening';
import { todaysGoal, worldView } from '../world/view';
import { buildWalkMap, canStand } from '../world/walk';
import { caseHere, caseStars, nextCase } from './cases';
import { roomPieces } from './fair';
import { NEW_NEIGHBOR } from './neighbors';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { list, restDays, reputation, bond } = data.cases;
/** 이웃을 모두 만난 가게 주인 */
function known(): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'case', now: 0 }));
  s.player.gradeId = 'grade.g3';
  s.clock.day = 30;
  s.happening.id = null;
  s.stats['reputation.best'] = 1e9;
  // 넉살의 부름(M9-111)은 할 일 맨 앞에 선다. 여기서는 마친 것으로 둔다
  s.folk.who['folk.neoksal'] = { step: 2, day: 1, put: 0 };
  for (const n of data.neighbors.people)
    s.neighbors[n.id] = { ...NEW_NEIGHBOR, shown: [], heard: 1 };
  return s;
}
const solve = (s: GameState, id: string, stars = 3) =>
  reduce(s, { type: 'case/solve', id, stars }, data);

describe('수상한 사건', () => {
  it('이름이 알려지고 이웃을 만난 뒤에야 벌어진다', () => {
    const s = known();
    s.player.gradeId = 'grade.g2';
    expect(nextCase(s, data)?.wait).toBe('known');
    expect(caseHere(s, data)).toBeNull();
    expect(solve(s, list[0]!.id).events[0]).toMatchObject({ type: 'action/rejected' });
    expect(caseHere(known(), data)?.id).toBe(list[0]!.id);
    // 노을을 아직 모르면 그 이웃이 나오는 편은 건너뛴다
    const t = known();
    delete t.neighbors['neighbor.noeul'];
    expect(caseHere(t, data)?.folk).not.toContain('neighbor.noeul');
  });

  it('하나씩 차례로 풀고, 처음 풀 때만 고마움과 장식을 받는다', () => {
    let s = known();
    list.forEach((c, i) => {
      expect(caseHere(s, data)?.id).toBe(c.id);
      // 날짜가 정해진 큰 날씨 준비가 먼저다
      expect(todaysGoal(s, data)?.placeId).toBe(bigToHelp(s, data) ? BIG_GOAL : CASE_GOAL);
      const piece = () => roomPieces(s, data).find((p) => p.id === c.prize.id)!.owned;
      expect(piece()).toBe(false);
      const { state, events } = solve(s, c.id, 2);
      expect(events[0]).toMatchObject({
        type: 'case/solved',
        first: true,
        stars: 2,
        reputation,
      });
      expect(state.player.reputation).toBe(s.player.reputation + reputation);
      expect(state.player.money).toBe(s.player.money);
      expect(state.clock).toEqual(s.clock);
      if (c.friend)
        expect(state.neighbors[c.friend]!.bond).toBe(s.neighbors[c.friend]!.bond + bond);
      s = structuredClone(state);
      expect(piece()).toBe(true);
      expect(caseHere(s, data)).toBeNull();
      if (i < list.length - 1) expect(nextCase(s, data)?.wait).toBe('rest');
      s.clock.day += restDays + 1;
    });
    expect(nextCase(s, data)).toBeNull();
    // 다시 풀면 별만 는다
    const again = solve(s, list[0]!.id, 3);
    expect(again.events).toHaveLength(1);
    expect(again.state.cases.done[list[0]!.id]).toBe(3);
    expect(again.state.player.reputation).toBe(s.player.reputation);
    expect(solve(again.state, list[0]!.id, 1).state.cases.done[list[0]!.id]).toBe(3);
  });

  it('덜 틀릴수록 별이 많다', () => {
    expect([0, 1, 2, 3, 40].map(caseStars)).toEqual([3, 2, 2, 1, 1]);
  });

  it('부탁하는 사람은 걸어서 갈 수 있는 빈자리에 서 있다', () => {
    const s = known();
    const map = buildWalkMap(data.mapByRegion[data.cases.region]!, data.maps.walk.radius);
    for (const c of list) {
      expect(canStand(map.def, c.at[0], c.at[1], data.maps.walk.radius), c.id).toBe(true);
    }
    expect(worldView(s, data).probe).toMatchObject({ kind: 'case', x: list[0]!.at[0] });
  });
});
