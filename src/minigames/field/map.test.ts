/** M8-08b: 모든 필드의 땅 — 막힌 곳 없이 걸을 수 있고, 싸움터가 벽과 물에 많이 가리지 않는다 */
import { describe, expect, it } from 'vitest';
import { ARENA } from '../../core/duel';
import { getGameData } from '../../data';
import { canStand, findPath, groundAt } from '../../world/walk';
import { fieldWalk, placeArena } from './map';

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
    ...f.secrets.map((s) => [s.name, s.at] as const),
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
