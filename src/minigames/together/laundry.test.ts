/** 빨래 줄다리기의 규칙(jobs/laundry.md) */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import {
  CLOTHES,
  LAUNDRY,
  startLaundry,
  stepLaundry,
  thingAt,
  THINGS,
  type Laundry,
  type LaundryInput,
} from './laundry';

const DT = 1000 / 60;
const STILL: LaundryInput = { move: { x: 0, y: 0 }, cursor: null, pull: false, pup: false };
type Hand = (s: Laundry, n: number) => Partial<LaundryInput>;
function play(hand: Hand, seed = 'a', wide = false, from = 0) {
  const s = wide ? startLaundry(560, 300, from) : startLaundry(340, 400, from);
  const rng = createRng(seed, 'laundry');
  let n = 0;
  for (; s.phase !== 'end' && n * DT < 240_000; n++)
    stepLaundry(s, { ...STILL, ...hand(s, n) }, DT, rng);
  return { s, sec: (n * DT) / 1000 };
}
/** late만큼 늦게 알아보고, tap마다 당긴다. slip: 버티는데도 못 멈추는 비율 */
function hand(
  late: number,
  tap: number,
  o: { slip?: number; pup?: boolean; seed?: string } = {},
): Hand {
  const rng = createRng(o.seed ?? 'h', 'hand');
  let seen = { at: -1, slip: false };
  return (s, n) => {
    const { goat: q, me } = s;
    if (q.at !== seen.at) seen = { at: q.at, slip: rng.next() < (o.slip ?? 0) };
    const age = s.t - q.at;
    if (q.mode === 'drift') {
      const d = Math.hypot(q.x - me.x, q.y - me.y) || 1;
      return age < late || d < 12 ? {} : { move: { x: (q.x - me.x) / d, y: (q.y - me.y) / d } };
    }
    if (q.mode === 'run') {
      if (o.pup) return { pup: age > 700 };
      // 끌려가는 쪽에 있는 살림에서 비켜난다
      const near = THINGS.map((_, i) => thingAt(s, i)).find(
        (p) => Math.hypot(p.x - me.x, p.y - me.y) < p.r + 40,
      );
      if (!near || o.slip === 1) return {};
      const d = Math.hypot(me.x - near.x, me.y - near.y) || 1;
      return { move: { x: (me.x - near.x) / d, y: (me.y - near.y) / d } };
    }
    const ok =
      (q.mode === 'chew' || q.mode === 'stun') && age > late
        ? true
        : q.mode === 'tell'
          ? age < late
          : q.mode === 'brace' && seen.slip;
    return { pull: ok && n % Math.round(tap / DT) === 0 };
  };
}
const SEEDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

describe('빨래 줄다리기', () => {
  const wins = (h: (x: string) => Hand, wide = false) =>
    SEEDS.filter((x) => play(h(x), x, wide).s.won).length;
  it('우물거릴 때만 당기면 이기고, 보통 손도 거의 이긴다', () => {
    const fast = SEEDS.map((x) => play(hand(250, 260, { seed: x }), x));
    expect(fast.every((r) => r.s.won)).toBe(true);
    for (const r of fast) {
      expect(r.sec).toBeGreaterThan(25);
      expect(r.sec).toBeLessThan(75);
    }
    expect(wins((x) => hand(400, 340, { seed: x, slip: 0.2 }))).toBeGreaterThanOrEqual(8);
    expect(wins((x) => hand(400, 340, { seed: x, slip: 0.2 }), true)).toBeGreaterThanOrEqual(7);
  });
  it('느린 손은 강아지를 부르면 이긴다', () => {
    expect(wins((x) => hand(550, 450, { seed: x, slip: 0.35, pup: true }))).toBeGreaterThanOrEqual(
      7,
    );
  });
  it('많이 느리면 지기도 하지만, 진 빨래부터 다시 하면 된다', () => {
    const slow = (x: string) => hand(550, 450, { seed: x, slip: 0.35 });
    const first = SEEDS.map((x) => play(slow(x), x).s);
    expect(first.filter((s) => s.won).length).toBeLessThan(10);
    const again = SEEDS.map(
      (x, i) => first[i]!.won || play(slow(x), `${x}2`, false, first[i]!.saved).s.won,
    );
    expect(again.filter(Boolean).length).toBeGreaterThanOrEqual(7);
  });
  it.each([
    ['가만히 있으면', () => ({})],
    ['마구 당기기만 하면', (_: Laundry, n: number) => ({ pull: n % 14 === 0 })],
  ] as [string, Hand][])('%s 염소가 앞치마를 삼킨다', (_, h) => {
    for (const x of SEEDS) {
      const { s } = play(h, x);
      expect(s.won).toBe(false);
      expect(s.spare).toBe(0);
    }
  });
  it('버티기 전에 반드시 귀를 눕히고, 버틸 때 두 번 당기면 찢어진다', () => {
    const s = startLaundry(340, 400, 2);
    const rng = createRng('a', 'laundry');
    let told = -1;
    for (let n = 0; n < 3600 && !s.tears; n++) {
      const was = s.goat.mode;
      const pull = was === 'brace';
      for (const e of stepLaundry(s, { ...STILL, pull }, DT, rng)) {
        if (e.type === 'tell') told = s.t;
        if (e.type === 'brace') expect(s.t - told).toBeGreaterThanOrEqual(LAUNDRY.tell - DT);
      }
    }
    expect(s.tears).toBe(1);
    expect(s.spare).toBe(LAUNDRY.spare - 1);
  });
  it('강아지가 길을 막으면 염소가 놀라 서고, 그동안은 먹지 못한다', () => {
    const s = startLaundry(340, 400);
    const rng = createRng('b', 'laundry');
    let n = 0;
    while (s.goat.mode !== 'stun' && n++ < 600) stepLaundry(s, { ...STILL, pup: true }, DT, rng);
    expect(s.blocks).toBe(1);
    const { eat } = s;
    while (s.goat.mode === 'stun') stepLaundry(s, STILL, DT, rng);
    expect(s.eat).toBe(eat);
  });
  it('이불은 바람을 안고 난다. 내려올 때 염소 등에 타면 한참 당길 수 있다', () => {
    const { s } = play(hand(250, 260), 'c', false, 3);
    expect(CLOTHES[3]!.id).toBe('quilt');
    expect(s.rides).toBeGreaterThan(0);
  });
});
