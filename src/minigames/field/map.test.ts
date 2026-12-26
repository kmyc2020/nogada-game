/** M8-08b: 모든 필드의 땅 — 막힌 곳 없이 걸을 수 있고, 싸움터가 벽과 물에 많이 가리지 않는다 */
import { describe, expect, it } from 'vitest';
import { ARENA } from '../../core/duel';
import { getGameData } from '../../data';
import { canStand, findPath, groundAt } from '../../world/walk';
import { arenaCorner, fieldWalk, placeArena, rideWalk } from './map';

const data = getGameData();
const pt = ([x, y]: readonly [number, number]) => ({ x, y });
/** 화면 밖으로 난 길목은 땅 안으로 당겨서 본다 */
const inside = (v: number, max: number) => Math.min(max - 20, Math.max(20, v));

describe.each(data.fields.fields.map((f) => [f.name, f] as const))('%s', (_, f) => {
  const walk = fieldWalk(f, 7);
  // 조금 큰 걸음으로도 지나갈 만큼 틈이 넓은지
  const wide = fieldWalk(f, 11);
  const spots: [string, readonly [number, number]][] = [
    ...f.foes.spots.map((s, i) => [`적 ${i}`, s] as const),
    ...f.nodes.spots.map((s, i) => [`줍는 곳 ${i}`, s] as const),
    ['모닥불', f.fire],
    ['동물', f.meets.at],
    ...(f.road ? [['길에서 만나는 일', f.road.at] as const] : []),
    ...f.exits.map((e) => [e.to, [inside(e.at[0], f.width), inside(e.at[1], f.height)]] as const),
    ...f.secrets.filter((s) => s.open.by !== 'ride').map((s) => [s.name, s.at] as const),
    ...(f.work ? [[f.work.name, f.work.at] as const] : []),
    ...f.doors.map((d) => [d.id, [d.at[0], d.at[1] + 30]] as const),
  ].map(([name, at]) => [name as string, at as readonly [number, number]]);

  it('들어선 자리에서 모든 곳까지 걸어갈 수 있다', () => {
    expect(canStand(walk.def, ...f.spawn, 7)).toBe(true);
    for (const [name, at] of spots) {
      const end = findPath(wide, pt(f.spawn), pt(at))?.at(-1);
      expect(end, name).toBeDefined();
      expect(Math.hypot(end!.x - at[0], end!.y - at[1]), name).toBeLessThanOrEqual(24);
    }
  });

  it('이정표 돌로 와서 서는 문 앞이 비어 있다', () => {
    for (const { id, at } of f.doors)
      expect(canStand(walk.def, at[0], at[1] + 70 + 12, 7), id).toBe(true);
  });

  it('싸움터가 벽과 물에 많이 가리지 않는다', () => {
    const blocked = (a: readonly [number, number], b: readonly [number, number]) => {
      const o = placeArena(f, pt(a), pt(b));
      let all = 0;
      let shut = 0;
      for (let x = ARENA.left; x <= ARENA.right; x += 20)
        for (let y = ARENA.top; y <= ARENA.bottom; y += 20) {
          all += 1;
          if (['hill', 'sea'].includes(groundAt(f, x + o.x, y + o.y))) shut += 1;
        }
      return shut / all;
    };
    f.foes.spots.forEach(([x, y], i) =>
      expect(blocked([x, y], [x, y + 40]), `적 ${i}`).toBeLessThan(0.13),
    );
    if (f.road) {
      const [x, y] = f.road.at;
      expect(blocked([x, y], [x, y + 60]), '너구리 떼').toBeLessThan(0.13);
    }
    for (const d of f.doors)
      expect(blocked([d.at[0], d.at[1] + 56], [d.at[0], d.at[1] + 60]), d.id).toBeLessThan(0.06);
  });
});

/** 타고 가야 닿는 숨은 길(M9-05 ③): 걸어서는 못 가고, 그 길을 지나는 펫을 타면 간다 */
describe('타고 가는 숨은 길', () => {
  const rides = data.fields.fields.flatMap((f) =>
    f.secrets.flatMap((s) => (s.open.by === 'ride' ? [[f.name, f, s, s.open.way] as const] : [])),
  );
  it('숲마다 하나씩 있다', () => {
    expect(rides).toHaveLength(data.fields.fields.length);
  });
  it.each(rides)('%s', (_, f, s, way) => {
    const from = pt(f.spawn);
    const gap = (walk: ReturnType<typeof rideWalk>) => {
      const end = findPath(walk, from, pt(s.at))?.at(-1);
      return end ? Math.hypot(end.x - s.at[0], end.y - s.at[1]) : Infinity;
    };
    expect(gap(rideWalk(f, 7))).toBeGreaterThan(14);
    expect(gap(rideWalk(f, 11, [way]))).toBeLessThan(12);
  });
});

it('어떤 화면에서도 싸움터가 위로 잘리거나 체력 막대에 가리지 않는다', () => {
  // 폰 세로, 긴 폰, PC(가로는 높이 480), 넓은 PC, 네모난 창
  for (const [width, height] of [
    [360, 640],
    [360, 780],
    [700, 480],
    [853, 480],
    [700, 700],
  ] as const) {
    const at = arenaCorner({ x: 1000, y: 500 }, { width, height });
    const top = 500 + ARENA.top - at.y;
    expect(top, `${width}×${height} 위`).toBeGreaterThanOrEqual(62);
    expect(top + ARENA.bottom - ARENA.top, `${width}×${height} 아래`).toBeLessThanOrEqual(height);
  }
});
