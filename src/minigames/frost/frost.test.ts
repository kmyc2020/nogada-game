/** 얼음 고장의 놀이 셋(M9-60d)을 글쇠만 쓰는 손으로 끝까지 해 본다 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { FROST } from '../../data/frost';
import type { PadFrame, PadKey } from '../engine/types';
import type { Board } from '../sand/panel';
import { NEW_FROST } from '../../core/frostState';
import { createFishing, nextFish } from './fish';
import { createFrostScene } from './index';
import { createSledding, makeSlope } from './sled';
import { createSong } from './song';

const pad = (keys: PadKey[], keyPressed: PadKey[]): PadFrame => ({
  pointers: [],
  pressed: [],
  keys: new Set(keys),
  keyPressed,
});
/** 쪽지가 뜰 때까지, 많아야 n걸음 */
function play(
  board: Board,
  n: number,
  think: (look: Record<string, unknown>) => { keys?: PadKey[]; press?: PadKey[] },
): Record<string, unknown> {
  let now = 0;
  for (let i = 0; i < n && !board.inspect().choices; i++) {
    const { keys = [], press = [] } = think(board.inspect());
    board.update(16, pad(keys, press), (now += 16));
  }
  return board.inspect();
}

describe('얼음낚시', () => {
  const catchOne = (seed: string, think: Parameters<typeof play>[2]) => {
    const got: Record<string, number> = {};
    const board = createFishing(
      createRng(seed, 'fish'),
      () => got,
      true,
      (id, cm) => (got[id] = cm),
      () => undefined,
    );
    play(board, 6000, think);
    return got;
  };
  it('쑥 들어갈 때 채고 버틸 때 쉬면 잡힌다', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const got = catchOne(seed, (b) => ({
        press: b.phase === 'under' || (b.phase === 'pull' && !b.fighting) ? ['attack'] : [],
      }));
      const [id, cm] = Object.entries(got)[0]!;
      const [low, high] = FROST.fish.find((f) => f.id === id)!.size;
      expect(cm).toBeGreaterThanOrEqual(low);
      expect(cm).toBeLessThanOrEqual(high);
    }
  });
  it('마구 누르면 달아나기만 한다', () => {
    expect(catchOne('a', () => ({ press: ['attack'] }))).toEqual({});
  });
  it('할아범은 나머지를 다 본 뒤에 온다', () => {
    const rng = createRng('a', 'next');
    const seen: Record<string, number> = {};
    for (let i = 0; i < 200; i++) {
      const f = nextFish(rng, seen);
      if (f.id === 'elder') break;
      seen[f.id] = 1;
    }
    expect(Object.keys(seen)).toHaveLength(FROST.fish.length - 1);
  });
});

describe('눈썰매', () => {
  it('눈꽃을 따라가면 거의 다 받고, 가만있어도 끝까지 간다', () => {
    for (const seed of ['a', 'b', 'c']) {
      const make = () =>
        createSledding(
          seed,
          [],
          false,
          true,
          () => undefined,
          () => undefined,
        );
      const good = play(make(), 4000, (b) => {
        const d = Number(b.next) - Number(b.x);
        return { keys: d > 8 ? ['right'] : d < -8 ? ['left'] : [] };
      });
      expect(good.got).toBeGreaterThanOrEqual(FROST.sled.flakes * 0.8);
      const idle = play(make(), 6000, () => ({}));
      expect(idle.choices).not.toBeNull();
      expect(idle.got).toBeLessThan(FROST.sled.flakes * 0.7);
      expect(makeSlope(seed).flakes).toHaveLength(FROST.sled.flakes);
    }
  });
});

describe('오로라의 노래', () => {
  it('들은 차례로 두드리면 다섯 마디를 부른다. 한 번 틀려도 이어 부른다', () => {
    const sung: number[] = [];
    let slip = true;
    const board = createSong(
      createRng('a', 'song'),
      true,
      (n) => sung.push(n),
      () => undefined,
    );
    let at = 2;
    const end = play(board, 9000, (b) => {
      if (b.want === null) return {};
      const want = slip && b.verse === 1 ? (Number(b.want) + 1) % 5 : Number(b.want);
      if (at === want) {
        if (b.verse === 1) slip = false;
        return { press: ['attack'] };
      }
      at = (at + 1) % 5;
      return { press: ['right'] };
    });
    expect(end.choices).not.toBeNull();
    expect(sung).toEqual(FROST.song);
  });
});

describe('마을 걷기', () => {
  it('화롯불이나 집에 막혀도 돌아서 누른 곳까지 간다', () => {
    const plan = { seed: 'a', day: 1, frost: { ...NEW_FROST, logs: 12 }, pets: [], touch: false };
    const scene = createFrostScene(plan, { finish: () => undefined, labels: {} });
    let now = 0;
    const step = (at?: { x: number; y: number }) => {
      const p = at && [{ id: 1, startX: at.x, startY: at.y, ...at }];
      const input = { pad: { ...pad([], []), pointers: p ?? [], pressed: p ?? [] } };
      scene.update(16, input as never, (now += 16));
    };
    const me = () => scene.inspect!() as { x: number; y: number };
    const walking = () => (scene.inspect!() as { goal: unknown }).goal !== null;
    // 그리지 않으면 화면 좌표가 곧 마을 좌표다
    for (const to of [
      { x: 440, y: 480 },
      { x: 440, y: 650 },
      { x: 60, y: 560 },
      { x: 520, y: 500 },
      { x: 890, y: 850 },
      { x: 640, y: 680 },
    ]) {
      step(to);
      step();
      for (let i = 0; i < 600; i++) step();
      expect(Math.hypot(me().x - to.x, me().y - to.y), JSON.stringify([to, me()])).toBeLessThan(12);
    }
    // 얼음집 한가운데를 누르면 곁까지만 가서 선다
    step({ x: 575, y: 780 });
    step();
    for (let i = 0; i < 600; i++) step();
    expect(walking()).toBe(false);
    expect(Math.hypot(me().x - 575, me().y - 780)).toBeLessThan(80);
  });
});
