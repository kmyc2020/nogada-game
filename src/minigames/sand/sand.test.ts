/** 모래 고장의 판(M9-60c): 달리기는 숨을 아껴야 잘되고, 붓질과 별 잇기는 어느 화면에서나 끝난다 */
import { describe, expect, it } from 'vitest';
import type { PadFrame, PadKey } from '../engine/types';
import { SAND } from '../../data/sand';
import { createDig } from './dig';
import type { Board } from './panel';
import { APART, createStars, makeSky } from './stars';
import { bottleOf, catches, makeDunes, startRide, stepRide, type Ride } from './run';

type Rule = (r: Ride, toTop: number) => boolean;
function race(seed: string, rule: Rule): { got: number; sec: number } {
  const dunes = makeDunes(seed);
  const r = startRide();
  const got = new Set<number>();
  let ms = 0;
  while (r.x < dunes.at(-1)!.x + 480 && ms < 300_000) {
    const next = dunes.find((d) => d.x > r.x);
    stepRide(r, dunes, rule(r, next ? next.x - r.x : 9999), 1000 / 60);
    dunes.forEach((_, i) => catches(r, bottleOf(dunes, i)) && got.add(i));
    ms += 1000 / 60;
  }
  return { got: got.size, sec: ms / 1000 };
}
const mean = (rule: Rule) => {
  const runs = Array.from({ length: 20 }, (_, i) => race(`r${i}`, rule));
  return {
    got: runs.reduce((n, r) => n + r.got, 0) / 20,
    sec: runs.reduce((n, r) => n + r.sec, 0) / 20,
  };
};

describe('언덕 달리기', () => {
  it('숨을 아꼈다가 언덕 앞에서 달리면 거의 다, 그냥 걸으면 거의 못 모은다', () => {
    const walk = mean(() => false);
    const mash = mean(() => true);
    const wise = mean((_, top) => top < 330);
    const late = mean((_, top) => top < 240);
    const early = mean((_, top) => top < 400);
    expect(walk.got).toBeLessThan(2);
    expect(wise.got).toBeGreaterThan(8);
    expect(mash.got).toBeLessThan(wise.got / 2);
    // 딱 맞추지 않아도 된다
    expect(Math.min(late.got, early.got)).toBeGreaterThan(7);
    expect(wise.sec).toBeLessThan(45);
  });
});

const pad = (keys: PadKey[], keyPressed: PadKey[] = []): PadFrame => ({
  pointers: [],
  pressed: [],
  keys: new Set(keys),
  keyPressed,
});
/** 한 걸음씩 돌리는 손. 쪽지가 뜨면 멈춘다 */
function hand(board: Board) {
  let now = 0;
  const open = () => board.inspect().choices !== null;
  const step = (keys: PadKey[] = [], pressed: PadKey[] = []) =>
    open() || board.update(16, pad(keys, pressed), (now += 16));
  const tap = (at: { x: number; y: number }) =>
    board.update(
      16,
      { ...pad([]), pressed: [{ id: 1, startX: at.x, startY: at.y, ...at }] },
      (now += 16),
    );
  /** 쪽지가 뜰 때까지 기다렸다가 '좋아요' */
  const agree = () => {
    for (let i = 0; i < 300 && !open(); i++) step();
    for (let i = 0; i < 20; i++) board.update(16, pad([]), (now += 16));
    board.update(16, pad([], ['attack']), (now += 16));
  };
  return { step, tap, agree };
}

describe('붓질과 별 잇기', () => {
  it('굳은 덩이를 두드리고 모래를 다 털면 끝난다', () => {
    let won = 0;
    let done = 0;
    const board = createDig(
      0,
      'dig',
      false,
      () => (won += 1),
      () => (done += 1),
    );
    const { step, agree } = hand(board);
    for (let i = 0; i < 60; i++) step(['left', 'up']);
    for (let row = 0; row < 9; row++) {
      for (let i = 0; i < 90; i++) step([row % 2 ? 'left' : 'right'], i % 4 ? [] : ['attack']);
      for (let i = 0; i < 10; i++) step(['down']);
    }
    expect(board.inspect().lumps).toHaveLength(0);
    expect(board.inspect().share).toBeGreaterThan(0.89);
    // 쪽지를 닫기 전에 이미 알렸다
    expect([won, done]).toEqual([1, 0]);
    agree();
    expect(done).toBe(1);
  });

  it('별은 손가락으로 가릴 수 있게 떨어져 있고, 있는 줄만 이어진다', () => {
    SAND.stars.forEach((shape, index) => {
      for (const seed of ['a', 'b', 'c']) {
        const sky = makeSky(index, seed);
        expect(sky.length).toBeGreaterThan(shape.at.length + 5);
        for (const [i, p] of sky.entries())
          for (const q of sky.slice(i + 1))
            expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(APART);
      }
      let won = 0;
      let done = 0;
      const board = createStars(
        index,
        true,
        'a',
        () => (won += 1),
        () => (done += 1),
      );
      const { tap, agree } = hand(board);
      const stars = board.inspect().stars as { x: number; y: number }[];
      // 딴 별과는 이어지지 않는다
      for (const i of [0, stars.length - 1, stars.length - 1]) tap(stars[i]!);
      expect(board.inspect().lines).toHaveLength(shape.lines.length);
      // 같은 별을 다시 누르면 놓는다
      for (const [a, b] of shape.lines) for (const i of [a, b, b]) tap(stars[i]!);
      expect(board.inspect().lines).toHaveLength(0);
      // 쪽지를 닫기 전에 이미 알렸다
      expect([won, done]).toEqual([1, 0]);
      agree();
      expect(done).toBe(1);
    });
  });
});
