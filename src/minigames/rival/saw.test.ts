import { describe, expect, it } from 'vitest';
import { createRng, type Rng } from '../../core/rng';
import {
  cutBy,
  leftAll,
  leftIn,
  LESSON,
  pins,
  reach,
  startLesson,
  startSaw,
  think,
  wins,
  type Count,
  type Round,
  type Saw,
} from './saw';

const at = (round: Round, left: number): Saw => {
  const s = startSaw(round, 'me');
  s.logs[0]!.cut = s.logs[0]!.rings - left;
  return s;
};

type Way = 'any' | 'four' | 'hum' | 'read';
/** 사람 흉내: 아무렇게나 / 셋 남기지 않기 / 거기에 마지막 콧노래 잡기 / 다 읽기 */
function mine(s: Saw, way: Way, rng: Rng): { log: number; n: Count } {
  const good = wins(s).filter((w) => !s.pinned || w.n < 3);
  if (way === 'read' && good.length > 0) return good[0]!;
  const open = s.logs.flatMap((l, i) => (leftIn(l) > 0 ? [i] : []));
  const log = open[rng.int(0, open.length - 1)]!;
  const all = ([1, 2, 3] as const).filter((n) => n <= leftIn(s.logs[log]!) && !(s.pinned && n > 2));
  const left = leftAll(s);
  const safe = way === 'any' ? [] : all.filter((n) => left - n === 0 || left - n > 3);
  const list = safe.length > 0 ? safe : all;
  return { log, n: list[rng.int(0, list.length - 1)]! };
}
function play(round: Round, way: Way, seed: number): boolean {
  const rng = createRng('saw', way, seed);
  const s = startSaw(round, 'me');
  while (!s.winner) {
    if (s.turn === 'me') {
      const m = mine(s, way, rng);
      cutBy(s, m.log, m.n, false);
    } else {
      const t = think(s, rng);
      const grab =
        s.holds.me > 0 &&
        t.n > 1 &&
        ((way === 'hum' && t.hum && leftAll(s) <= 3) || (way === 'read' && t.hum));
      cutBy(s, t.log, t.n, grab);
      pins(s, rng);
    }
  }
  return s.winner === 'me';
}
const rate = (round: Round, way: Way, n = 2000) =>
  Array.from({ length: n }, (_, i) => play(round, way, i)).filter(Boolean).length / n;

describe('톱질 겨루기', () => {
  it('배우는 나무: 시키는 대로 켜면 옹이·꽉 잡기·넷 남기기를 거쳐 이긴다', () => {
    const s = startLesson();
    const left = LESSON.map((l) => {
      expect(s.turn).toBe(l.who);
      cutBy(s, 0, l.n, l.held);
      return leftAll(s);
    });
    expect(left).toEqual([9, 7, 4, 2, 0]);
    expect(s.winner).toBe('me');
  });
  it('옹이와 끝에서 선다', () => {
    const { logs } = startSaw(1, 'me');
    expect(reach({ ...logs[0]!, cut: 7 }, 3)).toBe(9);
    expect(reach({ ...logs[0]!, cut: 9 }, 3)).toBe(12);
    expect(reach({ ...logs[0]!, cut: 14 }, 3)).toBe(15);
  });
  it('첫 나무는 남은 결 15·11·7·4가 지는 자리다', () => {
    const lose = Array.from({ length: 15 }, (_, i) => 15 - i).filter(
      (left) => wins(at(1, left)).length === 0,
    );
    expect(lose).toEqual([15, 11, 7, 4]);
  });
  it('통나무 셋은 이기는 수가 있고, 두면 상대가 지는 자리다', () => {
    const s = startSaw(3, 'me');
    const w = wins(s)[0]!;
    cutBy(s, w.log, w.n, false);
    expect(wins(s)).toEqual([]);
  });
  it('꽉 잡으면 하나 줄고, 하나는 그대로 하나다', () => {
    const s = startSaw(2, 'him');
    expect(cutBy(s, 0, 3, true)).toBe(2);
    expect(s.holds.me).toBe(0);
    const one = startSaw(2, 'him');
    expect(cutBy(one, 0, 1, true)).toBe(1);
  });
  it('발에 눌리면 셋을 못 켜고, 켜고 나면 풀린다', () => {
    const s = startSaw(2, 'me');
    s.pinned = true;
    expect(cutBy(s, 0, 3, false)).toBe(2);
    expect(s.pinned).toBe(false);
  });
  it('첫 판: 아무렇게나 하면 지고, 읽을수록 이긴다', () => {
    const [any, four, hum, read] = (['any', 'four', 'hum', 'read'] as const).map((w) => rate(1, w));
    expect(any).toBeGreaterThan(0.1);
    expect(any).toBeLessThan(0.3);
    expect(four).toBeGreaterThan(0.35);
    expect(four).toBeLessThan(0.55);
    expect(hum!).toBeGreaterThan(four! + 0.1);
    expect(read!).toBeGreaterThan(hum! + 0.1);
  });
  it('둘째 판과 셋째 판도 읽으면 이긴다', () => {
    expect(rate(2, 'any')).toBeLessThan(0.25);
    expect(rate(2, 'read')).toBeGreaterThan(0.75);
    expect(rate(3, 'read')).toBeGreaterThan(0.75);
  });
});
