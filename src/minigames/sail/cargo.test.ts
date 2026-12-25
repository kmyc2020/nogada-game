import { describe, expect, it } from 'vitest';
import { HARBOR } from '../../core/sail';
import { SAIL } from '../../data/sail';
import { Cargo, STORM_R } from './cargo';

const kind = (weak: string) => SAIL.cargo.kinds.find((k) => k.weak === weak)!;
const make = (weak: string, to = 'isle.octopus', seed = 'a/3') => {
  const [x, y] = SAIL.isles.find((i) => i.id === to)!.at;
  const plan = { to, kind: kind(weak), boxes: SAIL.cargo.boxes, pay: [] };
  return new Cargo(plan, seed, { x, y }, HARBOR, { label: (k) => k, say: () => {} });
};

describe('뱃길 장사의 바다', () => {
  it('약한 일에는 두 상자, 다른 일에는 한 상자. 마지막 하나는 남는다', () => {
    const c = make('rock');
    c.hurt('rock', 0, HARBOR);
    expect(c.left).toBe(3);
    c.hurt('wave', 100, HARBOR);
    expect(c.left, '잇달아 잃지 않는다').toBe(3);
    for (let t = 1; t < 9; t++) c.hurt('rock', t * 5000, HARBOR);
    expect(c.left).toBe(1);
  });
  it('풍랑과 물도깨비는 나루와 갈 섬에서 떨어져 있고, 풍랑끼리 겹치지 않는다', () => {
    for (const { id, at } of SAIL.isles)
      for (const seed of ['a/1', 'b/2', 'c/3', 'd/4']) {
        const c = make('wave', id, seed);
        expect(c.storms.length, id).toBe(2);
        expect(c.imps.length, id).toBe(3);
        const [p, q] = c.storms;
        expect(Math.hypot(p!.x - q!.x, p!.y - q!.y)).toBeGreaterThan(STORM_R * 2);
        for (const s of [...c.storms, ...c.imps])
          for (const o of [HARBOR, { x: at[0], y: at[1] }])
            expect(Math.hypot(s.x - o.x, s.y - o.y)).toBeGreaterThan(250);
      }
  });
  it('물도깨비는 붙어 있어야 빼앗고, 빼앗으면 돌아가 숨는다. 달아나면 놓친다', () => {
    const c = make('imp');
    const imp = c.imps[0]!;
    const me = { x: imp.x + 40, y: imp.y, vx: 0, vy: 0 };
    let t = 1000;
    for (; t < 1500; t += 50) c.update(0.05, t, me);
    expect(c.left).toBe(5);
    const gone = { ...me, x: me.x + 900 };
    for (; t < 3000; t += 50) c.update(0.05, t, gone);
    expect([c.left, imp.held]).toEqual([5, 0]);
    Object.assign(me, { x: imp.x + 30, y: imp.y });
    for (; t < 4500; t += 50) c.update(0.05, t, me);
    expect(c.left).toBe(3);
    expect(imp.awayUntil).toBeGreaterThan(t);
  });
  it('풍랑 속 파도는 알린 뒤에 오고, 뱃머리를 그쪽으로 두면 넘는다', () => {
    const ride = (turn: boolean) => {
      const c = make('wave');
      const me = { ...c.storms[0]!, vx: 0, vy: 0 };
      c.imps.length = 0;
      for (let t = 0; t < 12_000; t += 50) {
        const wave = c.inspect().wave;
        Object.assign(me, c.storms[0]);
        const s = wave ? (turn ? -180 : 180) : 0;
        me.vx = Math.cos(wave?.dir ?? 0) * s;
        me.vy = Math.sin(wave?.dir ?? 0) * s;
        c.update(0.05, t, me);
      }
      return c.left;
    };
    expect(ride(true)).toBe(5);
    expect(ride(false)).toBe(1);
  });
});
