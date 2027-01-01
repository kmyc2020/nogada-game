/** 담 위에서 부르는 사람(M9-91): 걸어서 닿고, 그날 저녁의 할 일 맨 앞에 뜬다 */
import { rivalData } from '../data/rivals';
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../core/state';
import { mapNow } from '../core/calendar';
import { getGameData } from '../data';
import { folkData } from '../data/folk';
import { createHappening, FOLK_GOAL } from './happening';
import { todaysGoal, worldView } from './view';
import { buildWalkMap, canStand, findPath } from './walk';

const data = getGameData();
const { radius } = data.maps.walk;
const evening = () => {
  const s = structuredClone(createInitialState(data, { seed: 'folk', now: 0 }));
  s.clock.day = folkData.wall.fromDay;
  s.clock.hour = folkData.wall.hour;
  return s;
};

/** 물빛나루의 맞수 둘(M9-82): 아직 만든 것도 벌칙도 없다 */
const RIVALS = rivalData.list.map(({ id, at }) => ({ id, at, made: 0, forfeit: null }));

describe('담 위에서 부르는 사람', () => {
  it('집에서 걸어가 말을 걸 수 있고, 부를 때만 그 자리에 있다', () => {
    const s = evening();
    const def = mapNow(s, data);
    const map = buildWalkMap(def, radius);
    let called = 0;
    const scene = createHappening({
      map: () => map,
      onDo: () => {},
      onTrade: () => called++,
      burst: () => {},
      throwAt: () => {},
    });
    const view = worldView(s, data);
    expect(view.folk).toEqual({
      manor: true,
      put: 0,
      tree: null,
      silly: 0,
      page: null,
      inn: null,
      bear: null,
      bat: false,
      smelt: false,
      giant: false,
      snowman: null,
      dock: null,
      rivals: RIVALS,
    });
    scene.setView(view.call);
    const [x, y] = def.spawn;
    const end = findPath(map, { x, y }, scene.stand(0)!)!.at(-1)!;
    expect(canStand(def, end.x, end.y, radius)).toBe(true);
    expect(scene.reach(end, 0)?.verb).toBe('call');
    expect(scene.use(end, 0)).toBe(true);
    expect(called).toBe(1);
    s.clock.hour--;
    expect(worldView(s, data).call).toBeNull();
  });

  it('그날 저녁에는 다른 일보다 먼저 알린다', () => {
    const s = evening();
    expect(todaysGoal(s, data)?.placeId).toBe(FOLK_GOAL);
    s.folk.who[folkData.wall.id] = { step: 1, day: s.clock.day, put: 0 };
    expect(todaysGoal(s, data)?.placeId).not.toBe(FOLK_GOAL);
  });

  it('감나무는 집 곁에 있어도 길을 막지 않고, 다른 고장에서는 보이지 않는다', () => {
    const s = evening();
    s.folk.tree = 3;
    expect(worldView(s, data).folk.tree).toBe(0);
    s.player.regionId = 'region.soljae';
    expect(worldView(s, data).folk).toEqual({
      manor: false,
      put: null,
      tree: null,
      silly: 0,
      page: null,
      inn: null,
      bear: null,
      bat: false,
      smelt: false,
      giant: false,
      snowman: null,
      dock: null,
      rivals: [],
    });
  });
});
