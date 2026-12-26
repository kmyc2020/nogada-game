/** 굴의 방 여덟(M9-101 나): 차례와, 금딱지 굴·무너지는 방이 규칙에 남기는 것 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { DENS, denFloor, denOf, denOrder, type DenId } from './abyssDens';
import { maxHpOf } from './field';
import { standIn } from './field.testkit';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const SEED = 'dens';
function inside(floor: number): GameState {
  const s = structuredClone(createInitialState(data, { seed: SEED, now: 0 }));
  s.player.regionId = 'region.meonmul';
  s.fields.doors['door.charcoal'] = 1;
  const t = standIn(s, data, data.fieldById[data.abyss.at]!);
  const { out } = t.fields;
  out!.abyss = { floor, day: 1, boons: [], picks: 0, beaten: [], trial: null };
  out!.hp = maxHpOf(t, data);
  return t;
}
const floorOf = (id: DenId) => denFloor(SEED, 1, id);
const win = (s: GameState, more: object) =>
  reduce(
    s,
    {
      type: 'field/fight',
      foe: 0,
      result: { outcome: 'won', hp: 30, ate: 0, bombs: 0, mates: [], ...more },
    },
    data,
  );

describe('굴의 방 여덟', () => {
  it('여덟이 다 나온 뒤에 되풀이하고, 다섯 층 안에 같은 방이 없다', () => {
    for (let i = 0; i < 30; i++) {
      const seq = denOrder(`s${i}`, i, 47);
      expect(new Set(seq.slice(0, 8)).size).toBe(8);
      expect(new Set(seq.slice(0, 4))).toEqual(new Set(['shrooms', 'tops', 'pour', 'gold']));
      for (let k = 8; k + 8 <= 48; k += 8) expect(new Set(seq.slice(k, k + 8)).size).toBe(8);
      for (let k = 1; k < 48; k++) expect(seq.slice(Math.max(0, k - 3), k)).not.toContain(seq[k]);
    }
  });
  it('1·2층과 보스 층, 끝자리 1·6·9는 그냥 무리다', () => {
    const at = (floor: number) => {
      const s = inside(floor);
      return denOf(s, data, s.fields.out!.abyss!);
    };
    for (const f of [1, 2, 5, 6, 9, 10, 11, 15, 16, 19, 20]) expect(at(f)).toBeNull();
    for (const f of [3, 4, 7, 8, 12, 13, 14, 17, 18, 22]) expect(DENS).toContain(at(f));
  });
  it('금딱지를 잡은 만큼 전리품이 는다. 다른 방에서는 안 된다', () => {
    const qty = (gold: number) => {
      const { events } = win(inside(floorOf('gold')), { gold });
      const e = events.find((x) => x.type === 'field/fought');
      return e?.type === 'field/fought' ? e.items.reduce((n, l) => n + l.qty, 0) : -1;
    };
    expect(qty(0)).toBeGreaterThan(0);
    expect(qty(8)).toBe(qty(0) * 3);
    expect(win(inside(floorOf('pour')), { gold: 1 }).events[0]).toMatchObject({
      type: 'action/rejected',
    });
  });
  it('무너지는 방에서 떨어지면 전리품도 힘도 없이 바로 다음 층이다', () => {
    const floor = floorOf('crumble');
    const s = inside(floor);
    const { state, events } = win(s, { fell: true });
    const run = state.fields.out!.abyss!;
    expect(run).toMatchObject({ floor: floor + 1, beaten: [], picks: 0 });
    expect(state.fields.abyss).toBe(floor);
    expect(state.fields.out!.bag).toEqual(s.fields.out!.bag);
    expect(events.map((e) => e.type)).toContain('abyss/entered');
    expect(win(inside(floorOf('dark')), { fell: true }).state.fields.out!.abyss!.floor).toBe(
      floorOf('dark'),
    );
  });
  it('저녁이라 시간이 모자라면 떨어져도 비운 것으로만 친다', () => {
    const floor = floorOf('crumble');
    const s = inside(floor);
    s.clock.hour = data.game.calendar.dayEndHour;
    const { state } = win(s, { fell: true });
    expect(state.fields.out!.abyss).toMatchObject({ floor, beaten: [0] });
  });
});
