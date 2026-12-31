import { describe, expect, it, vi } from 'vitest';
import { createSledScene } from './index';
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
const input = {
  taps: [],
  drags: [],
  pointer: null,
  pad: { keys: new Set(), pressed: [], keyPressed: [], pointers: [] },
} as unknown as InputFrame;

vi.stubGlobal(
  'Path2D',
  class {
    constructor() {
      return strict() as never;
    }
  },
);

describe('눈사태 썰매의 그림', () => {
  it.each([
    [360, 640],
    [1040, 480],
  ])('손을 놓고 있어도 처음부터 끝까지 그려지고 끝난다 (%i×%i)', (width, height) => {
    let landed: boolean | null = null;
    const scene = createSledScene({ from: 0 }, {
      finish: (r: { landed: boolean }) => (landed = r.landed),
      labels: {},
      view: { width, height },
    } as never);
    const g = strict();
    for (let i = 0; i < 60 * 130 && landed === null; i++) {
      scene.update(16.7, input, i * 16.7);
      if (i % 3 === 0) scene.render(g, { width, height } as never);
    }
    expect(landed).toBe(true);
  });
});
