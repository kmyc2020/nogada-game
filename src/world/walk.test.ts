import { describe, expect, it } from 'vitest';
import { fateOf, mapOn } from '../core/calendar';
import { getGameData } from '../data';
import {
  buildWalkMap,
  canStand,
  findPath,
  groundAt,
  placeAt,
  placeNear,
  slide,
  type Point,
} from './walk';

const data = getGameData();
const { radius } = data.maps.walk;
// 하늘 나루는 한 단계만 지었을 때도 다 지었을 때도 막힘없이 걸어야 한다(M8-11b)
const sky = [1, 2, 3, 4, 5].map((n) => mapOn(data, fateOf('walk'), 'region.mulbitnaru', 3, n));
const maps = [...data.maps.maps, ...sky].map((def) => buildWalkMap(def, radius));
const pt = ([x, y]: readonly [number, number]): Point => ({ x, y });

describe('마을 지도 (MV-01)', () => {
  it('구름섬 길목은 똑바로 걸어 오르내릴 수 있다', () => {
    const def = sky[4]!;
    for (const [x, from, to] of [
      [488, 1060, 1300],
      [420, 1300, 1560],
      [540, 1300, 1560],
    ] as const)
      for (let y = from; y < to; y += 2)
        expect(canStand(def, x, y, radius), `${x},${y}`).toBe(true);
  });

  for (const map of maps) {
    const { def } = map;
    describe(`${def.region} ${def.height} ${def.places.length}`, () => {
      it('시작 자리와 모든 장소의 문 앞에 설 수 있다', () => {
        expect(canStand(def, def.spawn[0], def.spawn[1], radius)).toBe(true);
        const stuck = def.places.filter((p) => !canStand(def, p.at[0], p.at[1], radius));
        expect(stuck.map((p) => p.id)).toEqual([]);
      });

      it('시작 자리에서 모든 장소까지 걸어갈 수 있다', () => {
        for (const p of def.places) {
          const path = findPath(map, pt(def.spawn), pt(p.at));
          expect(path, p.id).not.toBeNull();
          expect(path!.at(-1)).toEqual(pt(p.at));
        }
      });

      it('문 앞에 서면 그 장소가 잡힌다', () => {
        for (const p of def.places) expect(placeNear(def, pt(p.at))?.id).toBe(p.id);
      });

      it('건물 가운데를 누르면 그 건물이 잡힌다', () => {
        for (const p of def.places) {
          const c = { x: p.art.x + p.art.w / 2, y: p.art.y + p.art.h / 2 };
          expect(placeAt(def, c)?.id).toBe(p.id);
        }
      });

      it('주민이 다니는 길과 일꾼 자리가 바다·비탈이 아니다', () => {
        for (const w of def.walkers)
          for (const [x, y] of w.path) expect(canStand(def, x, y, 4), `주민 ${x},${y}`).toBe(true);
        for (const s of data.neighbors.spots)
          if (s.region === def.region)
            for (const [x, y] of s.at)
              expect(canStand(def, x, y, radius), `${s.name} ${x},${y}`).toBe(true);
        for (const p of def.places)
          if (p.keeper?.pos) expect(groundAt(def, ...p.keeper.pos)).not.toBe('hill');
      });
    });
  }

  it('건물에 부딪히면 옆으로 미끄러지고, 뚫고 지나가지 못한다', () => {
    const map = maps[0]!;
    const house = map.def.places[0]!.art;
    let p: Point = { x: house.x + 20, y: house.y + house.h + 12 };
    for (let i = 0; i < 200; i++) p = slide(map, p, 0, -2);
    expect(p.y).toBeGreaterThan(house.y + house.h);
    const before = p.x;
    p = slide(map, p, 2, -2);
    expect(p.x).toBeGreaterThan(before);
  });

  it('바다를 눌러도 갈 수 있는 가장 가까운 물가로 간다', () => {
    const map = maps[0]!;
    const path = findPath(map, pt(map.def.spawn), { x: 200, y: 1100 });
    const end = path!.at(-1)!;
    expect(canStand(map.def, end.x, end.y, radius)).toBe(true);
    expect(end.y).toBeGreaterThan(850);
  });
});
