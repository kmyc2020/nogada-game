/** 간판 다는 날(M9-76g): 기우는 쪽을 받치면 서고, 놔두면 넘어진다 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { isSteady, SIGN, startSign, stepSign, type Side, type Sign, type SignEvent } from './sign';

const DT = 1000 / 60;
/** 늦게 보고(late ms), 이만큼 기울어야(from) 움직이는 손. 너무 밀면 뗀다 */
function play(seed: number, hand: (s: Sign, n: number) => Side, late: number, nail = 0) {
  const s = startSign(nail);
  const rng = createRng('sign', String(seed));
  const seen: Side[] = [];
  const events: SignEvent[] = [];
  const lag = Math.round(late / DT);
  while (s.phase !== 'end' && s.phase !== 'lost' && s.t < 240_000) {
    seen.push(hand(s, seen.length));
    events.push(...stepSign(s, seen.at(-1 - lag) ?? 0, DT, rng));
  }
  return { s, events };
}
const catcher =
  (from: number) =>
  (s: Sign): Side => {
    const going = s.lean + s.v * 0.3;
    return going > from ? 1 : going < -from ? -1 : 0;
  };
const wins = (hand: (s: Sign, n: number) => Side, late: number, of = 40) =>
  Array.from({ length: of }, (_, i) => play(i, hand, late)).filter((r) => r.s.phase === 'end')
    .length;

describe('간판 다는 날', () => {
  it('보통 손은 대개 달고, 느린 손도 절반은 넘게 단다. 가만히 있거나 한쪽만 받치면 진다', () => {
    const table = {
      fast: wins(catcher(0.12), 220),
      usual: wins(catcher(0.18), 330),
      slow: wins(catcher(0.25), 430),
      idle: wins(() => 0, 0),
      one: wins(() => 1, 0),
      mash: wins((_, n) => (Math.floor(n / 12) % 2 ? 1 : -1), 0),
    };
    expect(table.fast, JSON.stringify(table)).toBe(40);
    expect(table.usual, JSON.stringify(table)).toBeGreaterThanOrEqual(36);
    expect(table.slow, JSON.stringify(table)).toBeGreaterThanOrEqual(22);
    expect(table.idle + table.one, JSON.stringify(table)).toBe(0);
    expect(table.mash, JSON.stringify(table)).toBeLessThanOrEqual(8);
  });

  it('1분 안에 끝나고, 못마다 흔드는 것이 다르며 늘 먼저 알려 준다', () => {
    const { s, events } = play(3, catcher(0.15), 250);
    expect(s.t).toBeLessThan(50_000);
    const warned = events.flatMap((e) => (e.type === 'warn' ? [e.kind] : []));
    expect(new Set(warned)).toEqual(new Set(['reach', 'wind', 'goat']));
    expect(SIGN.warn).toBeGreaterThanOrEqual(480);
  });

  it('넘어지면 그 못만 다시 박고, 세 번 넘어지면 그 못에서 진다', () => {
    const { s, events } = play(1, () => 1, 0, 1);
    expect(s).toMatchObject({ phase: 'lost', nail: 1, hit: 0, falls: SIGN.falls });
    expect(events.filter((e) => e.type === 'up')).toHaveLength(SIGN.falls - 1);
  });

  it('많이 기울면 망치질을 멈춘다', () => {
    const s = startSign();
    s.lean = 0.5;
    expect(isSteady(s)).toBe(false);
    s.beat = SIGN.every - 1;
    expect(stepSign(s, 0, DT, createRng('sign', 'x'))).toEqual([]);
  });
});
