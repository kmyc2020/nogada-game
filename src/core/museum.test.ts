import { describe, expect, it } from 'vitest';
import { getGameData } from '../content';
import { buildHall, frontOf, HALL_W, slotNear } from '../minigames/museum/layout';
import { findPath } from '../world/walk';
import { collectibles } from './collection';
import { museum, MUSEUM_STEPS, museumFame } from './museum';
import { reduce } from './reducer';
import './reducerLate';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const fresh = (): GameState => createInitialState(data, { seed: 'museum', now: 0 });
/** 앞에서부터 n점을 채운 상태 */
function filled(n: number): GameState {
  const s = fresh();
  const items = museum(s, data)
    .rooms.flatMap((r) => r.exhibits)
    .filter((e) => e.kind === 'item');
  for (const e of items.slice(0, n)) s.stats[`found.${e.id}`] = 1;
  return s;
}

describe('전시관(M9-40e)', () => {
  it('처음에는 방 하나, 채울수록 방이 열리고 구경꾼이 는다', () => {
    const none = museum(fresh(), data);
    expect(none.rooms.map((r) => r.open)).toEqual([true, false, false, false]);
    expect(none.guests).toBe(0);
    for (const [i, { opens }] of data.museum.rooms.entries()) {
      expect(museum(filled(opens), data).rooms[i]!.open).toBe(true);
      if (opens > 0) expect(museum(filled(opens - 1), data).rooms[i]!.open).toBe(false);
    }
    const some = museum(filled(20), data);
    expect(some.guests).toBeGreaterThan(1);
    expect(museum(filled(90), data).guests).toBe(data.museum.guests.max);
  });

  it('바치지 않아도 도감 기록과 물의 주인, 우두머리, 펫에서 저절로 채워진다', () => {
    const s = fresh();
    s.stats['caught.fish.mackerel'] = 2;
    s.lords.wins['zone.dock'] = 1;
    s.stats['pets.sent.pet.puppy'] = 1;
    s.explore['trail.backhill'] = { wins: 1 } as GameState['explore'][string];
    const have = museum(s, data)
      .rooms.flatMap((r) => r.exhibits)
      .filter((e) => e.have)
      .map((e) => e.id);
    expect(have).toEqual(['fish.mackerel', 'zone.dock', 'trail.backhill', 'pet.puppy']);
  });

  it('소문도 못 들은 전설은 이름을 숨기고, 나머지 빈자리에는 이름과 얻는 곳이 있다', () => {
    const all = museum(fresh(), data).rooms.flatMap((r) => r.exhibits);
    const hidden = all.filter((e) => e.name === null).map((e) => e.id);
    expect([...hidden].sort()).toEqual(data.legends.legends.map((l) => l.item).sort());
    expect(all.filter((e) => e.from.length === 0).map((e) => e.id)).toEqual([]);
  });

  it('찬 만큼만 평판을 한 번씩 준다', () => {
    const { every, add } = data.museum.fame;
    const s = filled(every * 2 + 1);
    expect(museumFame(s, data)).toEqual({ steps: 2, add: 2 * add });
    const once = reduce(s, { type: 'museum/visit' }, data).state;
    expect(once.player.reputation).toBe(s.player.reputation + 2 * add);
    expect(once.stats[MUSEUM_STEPS]).toBe(2);
    expect(reduce(once, { type: 'museum/visit' }, data).state).toEqual(once);
  });

  it('열린 방의 전시품 앞에는 모두 걸어가 설 수 있고, 닫힌 방에는 못 들어간다', () => {
    for (const n of [0, 10, 60, collectibles(data).length]) {
      const m = museum(filled(n), data);
      const hall = buildHall(m);
      const door = { x: HALL_W / 2, y: hall.height - 48 };
      for (const c of hall.cases)
        for (const s of c.slots) {
          const to = frontOf(c, s);
          const end = findPath(hall.map, door, to)?.at(-1);
          if (!m.rooms[c.room]!.open) {
            expect(end).toBeUndefined();
            break;
          }
          expect(end).toEqual(to);
          expect(slotNear(hall, to.x, to.y)?.s.ex.id).toBe(s.ex.id);
        }
    }
  });
});
