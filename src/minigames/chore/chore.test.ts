import { describe, expect, it } from 'vitest';
import {
  crossings,
  cutFair,
  jugStep,
  JUG_MOVES,
  LEAN_MAX,
  wetTiles,
  turn,
  type Cell,
} from '../../core/chorePlay';
import { getGameData } from '../../data';
import { choreText } from '../../ui/choreText';
import type { Ctx } from '../../gfx/figure';
import { words, type Board } from '../fair/frame';
import { choreBoard } from './index';
import { SKINS } from './skins';

const view = {} as never;
const g = new Proxy({} as Record<string, unknown>, {
  get: (o, k: string) => o[k] ?? (() => ({ width: 10, addColorStop() {} })),
  set: (o, k: string, v) => ((o[k] = v), true),
}) as unknown as Ctx;

/** 화면에서처럼 시간이 흐르고, 막힌 단추는 눌리지 않는다 */
function table(board: Board) {
  let now = 0;
  const wait = (ms: number) => {
    for (const end = now + ms; now < end; now += 50) board.draw(g, view, now);
  };
  wait(100);
  return {
    wait,
    look: <T>() => board.inspect() as T,
    press(id: string) {
      for (let k = 0; board.busy(now) && k < 400; k++) wait(50);
      const b = board.buttons().find((x) => x.id === id);
      if (!b || b.off) throw new Error(`누를 수 없음: ${id}`);
      b.press();
      wait(50);
    },
  };
}
type Table = ReturnType<typeof table>;

const SOLVE: Record<string, (t: Table) => void> = {
  fit(t) {
    const { pieces } = t.look<{ pieces: Cell[][] }>();
    const cells = pieces.flat().length;
    const w = cells / 5;
    const put = pieces.map((): Cell | null => null);
    const full = new Set<number>();
    const go = (): boolean => {
      const at = [...Array(cells).keys()].find((i) => !full.has(i));
      if (at === undefined) return true;
      const [x, y] = [at % w, Math.floor(at / w)];
      return pieces.some((p, i) => {
        if (put[i]) return false;
        const [ox, oy] = [x - p[0]![0], y - p[0]![1]];
        const list = p.map(([a, b]) => [ox + a, oy + b] as const);
        if (list.some(([a, b]) => a < 0 || a >= w || b >= 5 || full.has(b * w + a))) return false;
        list.forEach(([a, b]) => full.add(b * w + a));
        put[i] = [ox, oy];
        if (go()) return true;
        list.forEach(([a, b]) => full.delete(b * w + a));
        put[i] = null;
        return false;
      });
    };
    expect(go()).toBe(true);
    pieces.forEach((p, i) => {
      t.press(`piece-${i}`);
      t.press(`cell-${put[i]![0] + p[0]![0]}-${put[i]![1] + p[0]![1]}`);
      expect(t.look<{ at: Cell[] }>().at[i]).toEqual(put[i]);
    });
  },
  hook(t) {
    const { at } = t.look<{ at: Cell }>();
    t.press(at[0] === 0 ? 'cell-1-0' : 'cell-0-0');
    t.press(`cell-${at[0]}-${at[1]}`);
  },
  rope(t) {
    const { gusts, cards } = t.look<{ gusts: number[]; cards: number[] }>();
    const path = (lean: number, used: number[]): number[] | null => {
      if (used.length === gusts.length) return used;
      for (let i = 0; i < cards.length; i++) {
        const to = lean + gusts[used.length]! + cards[i]!;
        if (used.includes(i) || Math.abs(to) > LEAN_MAX) continue;
        const out = path(to, [...used, i]);
        if (out) return out;
      }
      return null;
    };
    // 한 번 떨어져도 처음부터 다시 할 수 있다
    const bad = cards.findIndex((c) => Math.abs(gusts[0]! + c) > LEAN_MAX);
    if (bad >= 0) {
      t.press(`card-${bad}`);
      t.wait(1200);
    }
    for (const i of path(0, [])!) t.press(`card-${i}`);
  },
  pair(t) {
    const { cards } = t.look<{ cards: number[] }>();
    t.press('card-0');
    t.press(`card-${cards.findIndex((c) => c !== cards[0])}`);
    for (const c of new Set(cards))
      cards.forEach((x, i) => {
        if (x === c) t.press(`card-${i}`);
      });
  },
  pipe(t) {
    const { tiles, size } = t.look<{ tiles: number[]; size: number }>();
    const now = [...tiles];
    // 물이 닿은 끝에서부터 돌려 가며 이어 본다
    const DIR = [
      [-size, 1, 4],
      [1, 2, 8],
      [size, 4, 1],
      [-1, 8, 2],
    ] as const;
    const find = (i: number, from: number, seen: Set<number>): Map<number, number> | null => {
      for (let k = 0, m = now[i]!; k < 4; k++, m = turn(m)) {
        if (!(m & from)) continue;
        if (i === size * size - 1 && m & 2) return new Map([[i, k]]);
        for (const [d, out, into] of DIR) {
          const j = i + d;
          if (!(m & out) || out === from || j < 0 || j >= size * size || seen.has(j)) continue;
          if (Math.abs(d) === 1 && Math.floor(j / size) !== Math.floor(i / size)) continue;
          const rest = find(j, into, new Set([...seen, j]));
          if (rest) return rest.set(i, k);
        }
      }
      return null;
    };
    for (const [i, k] of find(0, 8, new Set([0]))!)
      for (let n = 0; n < k; n++)
        if (!wetTiles({ size, tiles: t.look<{ tiles: number[] }>().tiles }).done)
          t.press(`tile-${i}`);
  },
  beat(t) {
    t.press('replay');
    const { beats } = t.look<{ beats: number[] }>();
    t.press(`pad-${(beats[0]! + 1) % 4}`);
    for (let k = 0; k < 3; k++) {
      const { many } = t.look<{ many: number }>();
      for (const b of beats.slice(0, many)) t.press(`pad-${b}`);
    }
  },
  weigh(t) {
    const { light } = t.look<{ light: number }>();
    t.press('item-0');
    t.press('item-1');
    t.press('item-1');
    t.press('weigh');
    // 틀리면 다른 것이 가벼운 새 판이 된다
    const wrong = light === 0 ? 1 : 0;
    for (let k = 0; t.look<{ picked: number }>().picked !== wrong && k < 3; k++)
      t.press(`item-${wrong}`);
    t.press('pick');
    t.press('fresh');
    const next = t.look<{ light: number }>().light;
    expect(next).not.toBe(light);
    t.press(`item-${next}`);
    t.press('pick');
  },
  cut(t) {
    const s = t.look<{ shape: [number, number][]; nuts: [number, number][] }>();
    for (let k = 0; k < 24; k++)
      for (let off = -26; off <= 26; off++)
        if (cutFair(s, { turn: k, off })) {
          t.press('cut');
          for (let n = 0; n < k; n++) t.press('turn-r');
          for (let n = 0; n < Math.abs(off); n++) t.press(off < 0 ? 'push-l' : 'push-r');
          return t.press('cut');
        }
    throw new Error('답이 없음');
  },
  knot(t) {
    const { spots, lines } = t.look<{ spots: number[]; lines: [number, number][] }>();
    const goal = spots.map((_, i) => i);
    expect(crossings({ lines }, goal)).toBe(0);
    for (const i of goal) {
      const now = t.look<{ spots: number[]; cross: number }>();
      if (now.cross === 0) return;
      const j = now.spots.indexOf(i);
      if (j === i) continue;
      t.press(`knob-${i}`);
      t.press(`knob-${j}`);
    }
  },
  truth(t) {
    type Look = { culprit: number; honest: number; right: number; need: number };
    // 한 번 틀려도 다음 이야기로 이어진다
    t.press(`who-${(t.look<Look>().culprit + 1) % 3}`);
    t.press('say');
    expect(t.look<Look>().right).toBe(0);
    t.press('say');
    for (const { need } = t.look<Look>(); t.look<Look>().right < need;) {
      t.press(`who-${t.look<Look>().culprit}`);
      t.press('say');
      t.press('say');
    }
  },
  jug(t) {
    const { sizes, goal } = t.look<{ sizes: [number, number]; goal: number }>();
    const queue: { now: [number, number]; path: string[] }[] = [{ now: [0, 0], path: [] }];
    const seen = new Set(['0,0']);
    for (const { now, path } of queue) {
      if (now.includes(goal)) return path.forEach((m) => t.press(m));
      for (const m of JUG_MOVES) {
        const next = jugStep(sizes, now, m);
        if (seen.has(next.join())) continue;
        seen.add(next.join());
        queue.push({ now: next, path: [...path, m] });
      }
    }
  },
};

describe('짧은 일의 놀이판 (M9-30g)', () => {
  const say = words(choreText.labels);
  const kinds = getGameData().happenings.kinds.flatMap(({ name, play }) =>
    play.kind === 'board' ? [{ name, ...play }] : [],
  );
  it.each(kinds)('$name: 단추만 눌러 끝까지 풀린다', ({ board, skin }) => {
    for (const hard of [false, true])
      for (const seed of ['가', '나', '다']) {
        const b = choreBoard({ board, skin, seed, hard, title: '' }, SKINS[skin]!, say);
        const t = table(b);
        for (const x of b.buttons()) {
          expect(Math.min(x.w, x.h), `${board} ${x.id}`).toBeGreaterThanOrEqual(44);
          expect(x.y + x.h).toBeLessThanOrEqual(640);
        }
        expect(b.won()).toBeNull();
        SOLVE[board]!(t);
        t.wait(1500);
        expect(b.won(), `${board} ${seed} ${hard}`).toBe(true);
      }
  });
});
