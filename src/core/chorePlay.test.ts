import { describe, expect, it } from 'vitest';
import {
  crossings,
  cutFair,
  fitAt,
  hear,
  jugBest,
  LEAN_MAX,
  makeBeat,
  makeCut,
  makeFit,
  makeHook,
  makeJug,
  makeKnot,
  makePair,
  makePipe,
  makeRope,
  makeTruth,
  truths,
  makeWeigh,
  suspects,
  turn,
  wetTiles,
  type Cell,
  type FitSetup,
} from './chorePlay';
import { createRng } from './rng';

const each = (run: (rng: ReturnType<typeof createRng>, hard: boolean) => void) => {
  for (let i = 0; i < 40; i++) run(createRng('chore', String(i)), i % 2 === 1);
};

/** 빈 칸을 앞에서부터 메워 보는 풀이 */
function solveFit(s: FitSetup): boolean {
  const full = new Set<number>();
  const go = (left: Cell[][]): boolean => {
    if (left.length === 0) return full.size === s.w * s.h;
    let i = 0;
    while (full.has(i)) i++;
    const at: Cell = [i % s.w, Math.floor(i / s.w)];
    return left.some((p, k) => {
      const cells = p.map(([x, y]) => [at[0] - p[0]![0] + x, at[1] - p[0]![1] + y] as const);
      const ok = cells.every(
        ([x, y]) => x >= 0 && y >= 0 && x < s.w && y < s.h && !full.has(y * s.w + x),
      );
      if (!ok) return false;
      cells.forEach(([x, y]) => full.add(y * s.w + x));
      if (go(left.filter((_, j) => j !== k))) return true;
      cells.forEach(([x, y]) => full.delete(y * s.w + x));
      return false;
    });
  };
  return go(s.pieces);
}

describe('짧은 놀이판은 늘 풀 수 있다 (M9-30g)', () => {
  it('조각 메우기', () =>
    each((rng, hard) => {
      const s = makeFit(rng, hard);
      expect(s.pieces.every((p) => p.length >= 3)).toBe(true);
      expect(solveFit(s)).toBe(true);
      // 누른 칸을 덮는 자리를 찾아 준다
      const at = fitAt(s, s.pieces[0]!, [2, 2], () => false);
      if (at) expect(s.pieces[0]!.some(([x, y]) => at[0] + x === 2 && at[1] + y === 2)).toBe(true);
    }));

  it('소리는 가까울수록 달라지고 그 칸에서만 찾는다', () =>
    each((rng, hard) => {
      const s = makeHook(rng, hard);
      let found = 0;
      for (let x = 0; x < s.size; x++)
        for (let y = 0; y < s.size; y++) if (hear(s, x, y) === 0) found++;
      expect(found).toBe(1);
    }));

  it('줄타기: 부채를 알맞은 차례로 쓰면 끝까지 간다', () =>
    each((rng, hard) => {
      const { gusts, cards } = makeRope(rng, hard);
      const go = (i: number, lean: number, left: number[]): boolean =>
        i === gusts.length ||
        left.some((c, k) => {
          const to = lean + gusts[i]! + c;
          return (
            Math.abs(to) <= LEAN_MAX &&
            go(
              i + 1,
              to,
              left.filter((_, j) => j !== k),
            )
          );
        });
      expect(go(0, 0, cards)).toBe(true);
    }));

  it('짝은 둘씩', () =>
    each((rng, hard) => {
      const { cards } = makePair(rng, hard);
      for (const c of new Set(cards)) expect(cards.filter((x) => x === c)).toHaveLength(2);
    }));

  it('물길: 처음에는 끊겨 있고, 칸을 돌려 이을 수 있다', () =>
    each((rng, hard) => {
      const s = makePipe(rng, hard);
      expect(wetTiles(s).done).toBe(false);
      const n = s.size;
      // 들어온 쪽을 막지 않게 돌려 가며 끝까지 가 본다
      const go = (i: number, from: number, seen: Set<number>): boolean => {
        let mask = s.tiles[i]!;
        for (let k = 0; k < 4; k++, mask = turn(mask)) {
          if (!(mask & from)) continue;
          if (i === n * n - 1 && mask & 2) return true;
          for (const [d, out, into] of [
            [-n, 1, 4],
            [1, 2, 8],
            [n, 4, 1],
            [-1, 8, 2],
          ] as const) {
            const j = i + d;
            if (!(mask & out) || out === from || j < 0 || j >= n * n || seen.has(j)) continue;
            if (Math.abs(d) === 1 && Math.floor(j / n) !== Math.floor(i / n)) continue;
            if (go(j, into, new Set([...seen, j]))) return true;
          }
        }
        return false;
      };
      expect(go(0, 8, new Set([0]))).toBe(true);
    }));

  it('장단은 갈수록 길어진다', () =>
    each((rng, hard) => {
      const { beats, rounds } = makeBeat(rng, hard);
      expect(beats).toHaveLength(rounds.at(-1)!);
      expect(beats.every((b) => b >= 0 && b < 4)).toBe(true);
    }));

  it('저울: 셋씩 달면 두 번 만에 가려낸다', () =>
    each((rng, hard) => {
      const { n, light, tries } = makeWeigh(rng, hard);
      expect(tries).toBeGreaterThanOrEqual(2);
      let left = [...Array(n).keys()];
      for (let t = 0; t < 2; t++) {
        const k = left.length / 3;
        const [a, b] = [left.slice(0, k), left.slice(k, k * 2)];
        const up = a.includes(light) ? 'left' : b.includes(light) ? 'right' : null;
        left = suspects(left, a, b, up);
      }
      expect(left).toEqual([light]);
    }));

  it('떡 나누기: 돌리고 밀어서 닿는 답이 있다', () =>
    each((rng, hard) => {
      const s = makeCut(rng, hard);
      let ok = 0;
      for (let t = 0; t < 12; t++)
        for (let off = -20; off <= 20; off++) if (cutFair(s, { turn: t, off })) ok++;
      expect(ok).toBeGreaterThan(0);
      expect(cutFair(s, { turn: 0, off: 0 })).toBe(false);
    }));

  it('엉킨 줄: 처음에는 겹치고, 둥근 차례로 놓으면 풀린다', () =>
    each((rng, hard) => {
      const s = makeKnot(rng, hard);
      expect(crossings(s, s.spots)).toBeGreaterThanOrEqual(4);
      expect(crossings(s, [...Array(s.n).keys()])).toBe(0);
    }));

  it('됫박: 적힌 횟수 안에 잴 수 있다', () =>
    each((rng, hard) => {
      const s = makeJug(rng, hard);
      expect(jugBest(s.sizes, s.goal)).toBe(s.best);
      expect(s.best).toBeLessThanOrEqual(8);
    }));

  it('거짓말 가리기: 답은 하나뿐이고, 첫 이야기는 누가 그랬는지만 말한다', () =>
    each((rng, hard) => {
      const s = makeTruth(rng, hard);
      expect(s.cases.length).toBeGreaterThan(s.need);
      for (const c of s.cases)
        expect(truths(c.claims)).toEqual([{ culprit: c.culprit, honest: c.honest }]);
      expect(s.cases[0]!.claims.some((c) => c.kind === 'true' || c.kind === 'lie')).toBe(false);
    }));
});
