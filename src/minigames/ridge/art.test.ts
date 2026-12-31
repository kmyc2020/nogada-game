import { describe, expect, it, vi } from 'vitest';
import { createRidgeScene, type RidgeResult } from './index';
import type { Ctx } from '../../gfx/figure';
import type { InputFrame } from '../engine/types';

/** 진짜처럼 음수 반지름을 거절하는 그림판 */
function strict(): Ctx {
  const grad = { addColorStop: () => undefined };
  return new Proxy({} as Record<string, unknown>, {
    get: (o, k) => {
      if (k in o) return o[k as string];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'measureText') return () => ({ width: 40 });
      return (...a: number[]) => {
        for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw Error(String(k));
        if (k === 'arc' && (a[2] ?? 0) < 0) throw Error('arc');
        if (k === 'ellipse' && ((a[2] ?? 0) < 0 || (a[3] ?? 0) < 0)) throw Error('ellipse');
      };
    },
    set: (o, k, v) => ((o[k as string] = v), true),
  }) as unknown as Ctx;
}
vi.stubGlobal(
  'Path2D',
  class {
    constructor() {
      return strict() as never;
    }
  },
);
vi.stubGlobal('document', {
  createElement: () => ({ width: 0, height: 0, getContext: () => strict() }),
});
type P = { x: number; y: number };
interface Look extends P {
  room: number;
  r: number;
  need: number;
  edge: { left: number; out: P };
  foes: (P & { ok: boolean })[];
  giant: (P & { on: string[]; loose: P[] }) | null;
}
const d = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
/** 방향키만 누르는 손 */
function keysFor(v: Look): Set<string> {
  const prey = v.foes.filter(
    (f) => f.ok && f.x > 45 && f.x < (v.room === 1 ? 435 : v.room ? 600 : 475),
  );
  prey.sort((a, b) => d(a, v) - d(b, v));
  const big = v.need > 0 && v.r >= v.need;
  const goal =
    v.giant?.loose[0] ??
    (big ? (v.giant ?? { x: v.room ? 240 : 260, y: -60 }) : (prey[0] ?? { x: 260, y: 340 }));
  let [x, y] = [goal.x - v.x, goal.y - v.y];
  if (v.edge.left < 60) [x, y] = [-v.edge.out.x * 99, -v.edge.out.y * 99];
  const keys = new Set<string>();
  if (Math.abs(x) > 12) keys.add(x > 0 ? 'right' : 'left');
  if (Math.abs(y) > 12) keys.add(y > 0 ? 'down' : 'up');
  return keys;
}

describe('눈보라 능선의 그림', () => {
  it.each([
    [360, 640],
    [1040, 480],
  ])('방향키만으로 세 방을 끝까지 하고 그려진다 (%i×%i)', (width, height) => {
    let end: RidgeResult | null = null;
    const scene = createRidgeScene({ from: 0, seed: 'art' }, {
      finish: (r: RidgeResult) => (end = r),
      labels: {},
      view: { width, height },
    } as never);
    const g = strict();
    for (let i = 0; i < 60 * 400 && !end; i++) {
      const input = {
        taps: [],
        drags: [],
        pointer: null,
        pad: {
          keys: keysFor(scene.inspect!() as never),
          pressed: [],
          keyPressed: [],
          pointers: [],
        },
      } as unknown as InputFrame;
      scene.update(16.7, input, i * 16.7);
      if (i % 3 === 0) scene.render(g, { width, height } as never);
    }
    expect(end).toMatchObject({ won: true, passed: 3 });
  });
});
