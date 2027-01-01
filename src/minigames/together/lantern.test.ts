import { describe, expect, it } from 'vitest';
import {
  LANTERN,
  known,
  startLantern,
  stepLantern,
  stoneAt,
  STONES,
  type Lantern,
} from './lantern';

const DT = 1000 / 60;
const DOWN = Math.PI / 2;
function play(hand: (s: Lantern) => number, max = 200) {
  const s = startLantern();
  const count: Record<string, number> = {};
  for (let i = 0; i < max * 60 && s.phase !== 'end'; i++)
    for (const e of stepLantern(s, hand(s), DT)) count[e.type] = (count[e.type] ?? 0) + 1;
  return { s, count, sec: s.t / 1000 };
}
/** late ms 늦게 마음을 바꾸는 손. 가까운 눈빛을 먼저, 없으면 앞길 */
function slowHand(late: number) {
  const past: number[] = [];
  return (s: Lantern) => {
    const bad = s.eyes
      .filter((e) => e.gone === null && e.kind !== 'owl')
      .sort((a, b) => a.far - b.far)[0];
    const i = s.passed;
    const stone = i < STONES.length && !known(s, i) ? stoneAt(s, i) : null;
    const want =
      stone && stone.far < 130 && (!bad || bad.far > 90) ? stone.dir : bad ? bad.dir : DOWN;
    past.push(want);
    return past[Math.max(0, past.length - 1 - Math.round(late / DT))]!;
  };
}

describe('업혀 내려오는 밤', () => {
  it('0.5초 늦는 손으로도 1분 반 안에 마을에 닿는다', () => {
    for (const late of [250, 500]) {
      const { s, count, sec } = play(slowHand(late));
      expect(s.phase).toBe('end');
      expect(sec).toBeGreaterThan(30);
      expect(sec).toBeLessThan(90);
      expect(count.hop).toBeGreaterThan(8);
      expect(s.pup).toBe(true);
    }
  });
  it('앞만 비추거나 빙빙 돌리기만 해서는 못 내려온다', () => {
    expect(play(() => DOWN).s.phase).not.toBe('end');
    expect(play((s) => s.t / 300).s.phase).not.toBe('end');
  });
  it('돌은 한 번 비춰 두면 딴 데를 봐도 안 걸린다', () => {
    const s = startLantern();
    s.y = STONES[0]! - 120;
    s.came = 99;
    const seen: string[] = [];
    for (let i = 0; i < 240; i++)
      for (const e of stepLantern(s, i < 20 ? DOWN : -DOWN, DT)) seen.push(e.type);
    expect(seen.slice(0, 2)).toEqual(['spot', 'hop']);
  });
  it('세 번 다치면 그 굽이의 처음부터 다시 간다', () => {
    const s = startLantern();
    s.leg = 1;
    s.y = LANTERN.ends[0] + 200;
    s.hearts = 1;
    s.passed = STONES.findIndex((y) => y > s.y);
    s.came = 99;
    const seen: string[] = [];
    for (let i = 0; i < 600 && !seen.includes('again'); i++)
      for (const e of stepLantern(s, -DOWN, DT)) seen.push(e.type);
    expect(seen).toEqual(['trip', 'down', 'again']);
    expect(s.y).toBe(LANTERN.ends[0]);
    expect(s.hearts).toBe(LANTERN.hearts);
  });
});
