/** 엄니 거는 날의 규칙(jobs/tusk.md) */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { nextAct, startTusk, stepTusk, TUSK, type Tusk, type TuskInput } from './tusk';
import { ROUNDS, shown, startToast, stepToast, TOAST } from './toast';

const DT = 1000 / 60;
const STILL: TuskInput = { move: { x: 0, y: 0 }, cursor: null, hit: false, roll: false };
type Hand = (s: Tusk, n: number) => Partial<TuskInput>;
function play(hand: Hand, wide = false, limit = 200) {
  const s = wide ? startTusk(560, 300) : startTusk(340, 400);
  let n = 0;
  for (; s.phase !== 'end' && n * DT < limit * 1000; n++) {
    if (s.phase === 'tell') nextAct(s);
    stepTusk(s, { ...STILL, ...hand(s, n) }, DT);
  }
  return { s, sec: (n * DT) / 1000 };
}
/** late만큼 늦게 알아보고 옆으로 걷거나 굴러 비키고, 어질하면 다가가 친다. miss: 못 비키는 비율 */
function hand(late: number, seed = 'a', miss = 0): Hand {
  const rng = createRng(seed, 'tusk');
  let key = -1;
  let skip = false;
  let turn = { at: -1, k: 1 };
  return (s, n) => {
    const { me, boar: b } = s;
    const d = Math.hypot(b.x - me.x, b.y - me.y);
    const to = { x: (b.x - me.x) / (d || 1), y: (b.y - me.y) / (d || 1) };
    if (b.at !== key) {
      key = b.at;
      if (b.mode === 'wind' || b.mode === 'air') skip = rng.next() < miss;
    }
    const age = s.t - b.at;
    if (b.mode === 'dizzy') {
      if (age < late) return {};
      return d > 62 ? { move: to } : { hit: n % 20 === 0 };
    }
    if (skip) return {};
    if (b.mode === 'air') {
      // 그림자 밖으로
      if (age < TUSK.air * TUSK.airLock + late) return {};
      const k = b.to.x < s.w / 2 ? 1 : -1;
      return { move: { x: k, y: 0 } };
    }
    const from = b.close === -1 ? late : TUSK.wind * TUSK.lock + late;
    if (b.mode !== 'rush' && !(b.mode === 'wind' && age > from)) return {};
    // 들이받는 길에서 옆으로. 벽이 가까우면 반대쪽으로
    const side = { x: -Math.sin(b.dir), y: Math.cos(b.dir) };
    if (turn.at !== b.at && b.mode === 'wind') {
      const mid = (s.w / 2 - me.x) * side.x + (s.h / 2 - me.y) * side.y;
      turn = { at: b.at, k: mid < 0 ? -1 : 1 };
    }
    return { move: { x: side.x * turn.k, y: side.y * turn.k } };
  };
}
const SEEDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

describe('달래가 멧돼지 흉내', () => {
  it.each([false, true])('느리게 비키고 치면 이긴다(가로 %s)', (wide) => {
    const { s, sec } = play(hand(180), wide);
    expect(s.won).toBe(true);
    expect(sec).toBeGreaterThan(20);
    expect(sec).toBeLessThan(80);
    expect(s.nears).toBeGreaterThan(2);
  });
  it('셋에 하나쯤 받혀도 거의 이긴다', () => {
    const won = SEEDS.filter((x) => play(hand(200, x, 0.33)).s.won).length;
    expect(won).toBeGreaterThanOrEqual(8);
  });
  it.each([
    ['가만히 서 있으면', () => ({})],
    ['아무 데나 치기만 하면', (_: Tusk, n: number) => ({ hit: n % 15 === 0 })],
  ] as [string, Hand][])('%s 손님이 다 나간다', (_, h) => {
    const { s } = play(h);
    expect(s.won).toBe(false);
    expect(s.guests).toBe(0);
  });
  it('들이받기 전에 길을 보여 준 뒤로는 방향을 안 바꾼다', () => {
    const s = startTusk(340, 400);
    while (s.boar.mode !== 'wind') stepTusk(s, STILL, DT);
    while (s.t - s.boar.at < TUSK.wind * TUSK.lock + 20) stepTusk(s, STILL, DT);
    const { dir } = s.boar;
    for (let n = 0; n < 200 && !s.cheer; n++) {
      stepTusk(s, { ...STILL, move: { x: 1, y: 0 } }, DT);
      expect(s.boar.dir).toBe(dir);
    }
    expect(s.hurts).toBe(0);
  });
  it('둘째 대목은 두 번 들이받고, 셋째 대목에는 난다', () => {
    const modes = (act: number) => {
      const s = startTusk(340, 400, act);
      const seen: string[] = [];
      const h = hand(150);
      for (let n = 0; n < 1500 && s.phase === 'play'; n++)
        for (const e of stepTusk(s, { ...STILL, ...h(s, n), hit: false }, DT)) seen.push(e.type);
      return seen;
    };
    expect(modes(0)).not.toContain('turn');
    expect(modes(1)).toContain('turn');
    expect(modes(2)).toContain('leap');
  });
});

describe('건배', () => {
  /** 테가 닿는 때에서 lag만큼 늦게, 흔들리며 친다 */
  function drink(lag: number, wobble: number, seed: string, books = false, limit = 120) {
    const s = startToast();
    const rng = createRng(seed, 'toast');
    const off = new Map<number, number>();
    for (let n = 0; s.phase !== 'end' && n * DT < limit * 1000; n++) {
      const c = s.calls.find((x) => shown(s, x) && (books || x.kind !== 'book'));
      let tap = null;
      if (c) {
        if (!off.has(c.due)) off.set(c.due, lag + (rng.next() * 2 - 1) * wobble);
        if (s.t >= c.due + off.get(c.due)!) tap = { seat: c.seat };
      }
      stepToast(s, tap, DT);
    }
    return s;
  }
  it('때맞춰 치면 한 번에 끝난다', () => {
    const s = drink(0, 20, 'a');
    expect(s.phase).toBe('end');
    expect(s.again).toBe(0);
    expect(s.clinks).toBe(ROUNDS.flat().filter((b) => b[3] !== 'book').length);
  });
  it('0.12초 늦고 0.2초씩 흔들리는 손도 거의 안 되돌아간다', () => {
    const all = SEEDS.map((x) => drink(120, 200, x));
    expect(all.every((s) => s.phase === 'end')).toBe(true);
    expect(all.filter((s) => s.again <= 1).length).toBeGreaterThanOrEqual(8);
  });
  it('마구 누르거나 가만히 있으면 끝나지 않는다', () => {
    for (const every of [6, 1e9]) {
      const s = startToast();
      for (let n = 1; n * DT < 60_000; n++)
        stepToast(s, n % every === 0 ? { seat: null } : null, DT);
      expect(s.phase).not.toBe('end');
      expect(s.again).toBeGreaterThan(1);
    }
  });
  it('장부를 누르면 외상이 하나 늘고, 안 누르면 그냥 들어간다', () => {
    const s = startToast(1);
    const book = s.calls.find((c) => c.kind === 'book')!;
    while (!shown(s, book)) {
      const c = s.calls.find((x) => x !== book && shown(s, x));
      stepToast(s, c && s.t >= c.due ? { seat: c.seat } : null, DT);
    }
    const other = structuredClone(s);
    expect(stepToast(s, { seat: 6 }, DT).map((e) => e.type)).toContain('billed');
    expect(s.bills).toBe(1);
    for (let t = 0; t < TOAST.book + 50; t += DT) stepToast(other, null, DT);
    expect(other.calls.find((c) => c.kind === 'book')!.state).toBe('gone');
    expect(other.spills).toBeLessThanOrEqual(1);
  });
});
