import { describe, expect, it, vi } from 'vitest';
import { createBellyScene, type BellyResult } from './index';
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
interface Look {
  phase: string;
  t: number;
  room: number;
  down: number;
  ember: number;
  need: number;
  loose: number;
  busy: boolean;
  me: { x: number };
  gripped: { x: number; y: number }[];
}
/** 길을 아는 손: 옆으로 돌고, 모자라면 매달린 놈을 떼러 간다. 단추보다 화살표를 먼저 놓는다 */
function hand() {
  let act: { key: string | null; from: number; swat: boolean } | null = null;
  let rest = 900;
  return (v: Look, now: number): Set<string> => {
    const keys = new Set<string>();
    if (v.phase !== 'play') return keys;
    if (act) {
      const age = now - act.from;
      if (act.key && age < (act.swat ? 300 : 440)) keys.add(act.key);
      if (act.swat ? age > 300 && age < 360 : age < 520) keys.add('attack');
      if (age > 560) [act, rest] = [null, now + 1300];
      return keys;
    }
    if (v.busy || now < rest) return keys;
    const prey = v.gripped[0];
    if (v.loose < v.need && prey)
      act = { key: prey.x > v.me.x ? 'right' : 'left', from: now, swat: true };
    else {
      const here = Math.cos(v.down - v.ember) > 0.9;
      const key = here ? null : v.room === 0 && Math.cos(v.down) < 0.9 ? 'right' : 'left';
      act = { key, from: now, swat: false };
    }
    return keys;
  };
}

describe('큰 빙어 뱃속의 그림', () => {
  it.each([
    [360, 588],
    [1040, 480],
  ])('글쇠만으로 세 방을 끝까지 하고 그려진다 (%i×%i)', (width, height) => {
    let end: BellyResult | null = null;
    const scene = createBellyScene({ from: 0, seed: 'art' }, {
      finish: (r: BellyResult) => (end = r),
      labels: {},
    } as never);
    const g = strict();
    const play = hand();
    let was = new Set<string>();
    for (let i = 0; i < 60 * 300 && !end; i++) {
      const keys = play(scene.inspect!() as never, i * 16.7);
      const input = {
        taps: [],
        drags: [],
        pointer: null,
        pad: { keys, pressed: [], keyPressed: [...keys].filter((k) => !was.has(k)), pointers: [] },
      } as unknown as InputFrame;
      was = keys;
      scene.update(16.7, input, i * 16.7);
      if (i % 3 === 0) scene.render(g, { width, height } as never);
    }
    expect(end).toMatchObject({ won: true, passed: 3 });
  });
});
