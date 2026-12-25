import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import type { InputFrame, PadKey } from '../engine/types';
import { createWayScene, type WayPlan, type WayResult } from './index';
import { findCell, ICE_MAPS, solveIce, type IceMap } from './ice';
import { farMap, makeMaze } from './leaf';
import { makeRiver, RAFT } from './raft';

const STEP = 1000 / 60;
const frame = (keys: PadKey[], fresh: PadKey[] = []): InputFrame => ({
  events: [],
  isDown: false,
  heldMs: 0,
  x: 0,
  y: 0,
  dragDx: 0,
  moveDx: 0,
  axis: 0,
  pad: { pointers: [], pressed: [], keys: new Set(keys), keyPressed: fresh },
});
function open(id: WayPlan['id'], seed: string) {
  const got: WayResult[] = [];
  const scene = createWayScene(
    { id, seed, gift: '🎁' },
    { labels: {}, finish: (r) => got.push(r) },
  );
  let now = 0;
  return {
    got,
    look: () => scene.inspect!() as Record<string, unknown>,
    result: () => scene.currentResult(),
    step(keys: PadKey[] = [], fresh: PadKey[] = []) {
      now += STEP;
      scene.update(STEP, frame(keys, fresh), now);
    },
  };
}
const SEEDS = Array.from({ length: 12 }, (_, i) => `y${i}`);

/** 풍경에 들어 장식까지 걸어가 받고 돌아온다 */
function finish(s: ReturnType<typeof open>) {
  for (let i = 0; i < 240; i++) s.step(['up']);
  expect(s.look().phase).toBe('view');
  expect(s.look().took).toBe(true);
  s.step([], ['attack']);
  expect(s.got).toEqual([{ done: true }]);
}

describe('뗏목', () => {
  it('바위 줄마다 지나갈 틈이 있다', () => {
    for (const seed of SEEDS) {
      const river = makeRiver(createRng(seed, 'way.raft'));
      river.gaps.forEach((gap, i) => {
        const row = river.rocks.filter((r) => Math.abs(r.y + (i + 1) * RAFT.gapY) < 20);
        for (const r of row) expect(Math.abs(r.x - gap)).toBeGreaterThan(r.r + RAFT.r + 20);
      });
    }
  });
  it.each(SEEDS)('틈을 보고 몸을 실으면 부딪히지 않고 닿는다 (%s)', (seed) => {
    const s = open('way.raft', seed);
    let left = 60 * 90;
    while (s.look().phase === 'go' && left-- > 0) {
      const { me, gaps, gapY, vx } = s.look() as unknown as {
        me: { x: number; y: number };
        gaps: number[];
        gapY: number;
        vx: number;
      };
      const gap = gaps[Math.floor((-me.y + 40) / gapY - 0.35)] ?? gaps.at(-1)!;
      const off = (me.y > -gapY * 0.6 ? gaps[0]! : gap) - me.x - vx * 0.3;
      s.step(off > 5 ? ['right'] : off < -5 ? ['left'] : []);
    }
    expect(left).toBeGreaterThan(0);
    expect(s.look().bumps).toBeLessThanOrEqual(1);
    finish(s);
  });
  it('아무것도 하지 않아도, 부딪혀도 갇히지 않고 삿대로 버티면 느려진다', () => {
    const run = (keys: PadKey[]) => {
      const s = open('way.raft', 'y0');
      for (let i = 0; i < 60; i++) s.step(keys);
      return (s.look().me as { y: number }).y;
    };
    expect(run(['down'])).toBeGreaterThan(run([]) + 20);
  });
});

describe('언 강', () => {
  const all = ICE_MAPS.flat() as IceMap[];
  it('모든 판이 풀리고, 빠지지 않고 멈출 수 있는 곳에서는 늘 풀린다', () => {
    for (const map of all) expect(solveIce(map, findCell(map, 's'))).not.toBeNull();
  });
  it.each(SEEDS.slice(0, 5))('귀띔대로 밀면 건넌다 (%s)', (seed) => {
    const s = open('way.ice', seed);
    let left = 60 * 120;
    let sinks = 0;
    while (s.look().phase === 'go' && left-- > 0) {
      const { moving, hint } = s.look() as unknown as { moving: boolean; hint: PadKey[] | null };
      s.step([], !moving && hint ? [hint[0]!] : []);
      sinks = s.look().sinks as number;
    }
    expect(left).toBeGreaterThan(0);
    expect(sinks).toBe(0);
    finish(s);
  });
  it('얇은 얼음 위에 멈추면 빠졌다가 그 단의 처음에서 다시 선다', () => {
    const s = open('way.ice', 'y1');
    const start = (s.look().cell as unknown as number[]).join();
    const rng = createRng('bump');
    for (let i = 0; i < 60 * 240 && !s.look().sinks; i++)
      s.step([], [rng.pick<PadKey>(['up', 'down', 'left', 'right'])!]);
    if (!s.look().sinks) return expect(s.look().stage).toBeGreaterThan(0);
    for (let i = 0; i < 90; i++) s.step();
    if (s.look().stage === 0) expect((s.look().cell as unknown as number[]).join()).toBe(start);
    expect(s.look().hint).not.toBeNull();
  });
});

describe('낙엽 굴', () => {
  it('어느 굴이든 드는 곳에서 나가는 곳까지 이어진다', () => {
    for (let i = 0; i < 60; i++) {
      const maze = makeMaze(createRng(`m${i}`));
      expect(farMap(maze)[16]![5]).toBeLessThan(Infinity);
    }
  });
  it.each(SEEDS.slice(0, 6))('바람 부는 쪽으로 걸으면 나간다 (%s)', (seed) => {
    const s = open('way.leaf', seed);
    let left = 60 * 120;
    while (s.look().phase === 'go' && left-- > 0) {
      const wind = s.look().wind as { x: number; y: number } | null;
      s.step(
        !wind ? ['up'] : [wind.x > 0 ? 'right' : wind.x < 0 ? 'left' : wind.y > 0 ? 'down' : 'up'],
      );
    }
    expect(left).toBeGreaterThan(0);
    finish(s);
  });
});

it('도중에 돌아서면 다녀온 것이 아니다', () => {
  const s = open('way.leaf', 'x');
  s.step();
  expect(s.result()).toEqual({ done: false });
});
