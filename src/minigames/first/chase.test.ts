import { describe, expect, it } from 'vitest';
import { loadGameData } from '../../data/load';
import { createRng } from '../../core/rng';
import { buildWalkMap, clearLine } from '../../world/walk';
import {
  alongOf,
  ROUTE,
  startChase,
  stepChase,
  TOTAL,
  type Chase,
  type ChaseEvent,
  type ChaseInput,
} from './chase';

const data = loadGameData();
const region = data.maps.maps.find((m) => m.region === 'region.mulbitnaru')!;
const { walk } = data.maps;
const map = buildWalkMap(region, walk.radius);
const DT = 1000 / 60;
const NONE: ChaseInput = { moveX: 0, moveY: 0, run: false, roll: false };

function play(pick: (c: Chase) => Partial<ChaseInput>, limitMs = 60_000) {
  const c = startChase();
  const seen: ChaseEvent[] = [];
  let widest = 0;
  let ms = 0;
  for (; ms < limitMs && !c.over; ms += DT) {
    stepChase(c, map, walk, { ...NONE, ...pick(c) }, DT);
    seen.push(...c.events);
    if (c.dog.at > alongOf(c.me))
      widest = Math.max(widest, Math.hypot(c.me.x - c.dog.x, c.me.y - c.dog.y));
  }
  return {
    c,
    seen,
    widest,
    ms,
    count: (t: ChaseEvent['type']) => seen.filter((e) => e.type === t).length,
  };
}
/** 길을 따라 강아지 쪽으로 걷는다 */
const follow = (more: Partial<ChaseInput> = {}) => {
  let i = 1;
  return (c: Chase) => {
    while (i < ROUTE.length - 1 && Math.hypot(ROUTE[i]!.x - c.me.x, ROUTE[i]!.y - c.me.y) < 9) i++;
    const to = ROUTE[i]!;
    const d = Math.hypot(to.x - c.me.x, to.y - c.me.y) || 1;
    return { moveX: (to.x - c.me.x) / d, moveY: (to.y - c.me.y) / d, ...more };
  };
};

describe('첫 5분의 쫓기', () => {
  it('강아지가 가는 길은 이웃한 점끼리 곧게 이어진다', () => {
    for (const [i, b] of ROUTE.entries())
      if (i > 0) expect(clearLine(map, ROUTE[i - 1]!, b), `${i}`).toBe(true);
    expect(Math.round(TOTAL)).toBeGreaterThan(1700);
  });

  it('내가 서면 강아지도 서서 기다리고, 다가가면 다시 뛴다', () => {
    const { c } = play(() => NONE, 6000);
    expect(c.dog.mode).toBe('wait');
    expect(c.over).toBe(false);
    const at = c.dog.at;
    for (let i = 0; i < 300; i++) stepChase(c, map, walk, NONE, DT);
    expect(c.dog.at).toBe(at);
    for (let i = 0; i < 90; i++) stepChase(c, map, walk, { ...NONE, moveY: -1 }, DT);
    expect(c.dog.at).toBeGreaterThan(at);
  });

  it('걷기만 해도 끝에 닿는다: 널빤지는 세 번 부딪히면 들어 준다', () => {
    const { c, count, ms, widest } = play(follow());
    expect(c.over).toBe(true);
    expect(ms).toBeLessThan(40_000);
    expect(Math.hypot(c.me.x - c.dog.x, c.me.y - c.dog.y)).toBeLessThan(60);
    expect(count('bonk')).toBe(3);
    expect(count('lift')).toBe(1);
    expect(widest).toBeLessThan(200);
  });

  it('장난은 저마다 한 번이다', () => {
    const roll = (c: Chase) => c.me.x > 610 && c.me.x < 650 && c.me.y > 700;
    const go = follow({ run: true });
    const { c, count } = play((s) => ({ ...go(s), roll: roll(s) }));
    expect(c.over).toBe(true);
    expect(c.done).toEqual({ net: true, sniff: true, plank: true, puddle: true });
    for (const t of [
      'bark',
      'gulls',
      'tangle',
      'almost',
      'under',
      'tofu',
      'splash',
      'arrive',
    ] as const)
      expect(count(t), t).toBe(1);
    expect(count('bonk')).toBe(0);
  });

  it('어디로 가든 1분 안에 끝난다', () => {
    for (let n = 0; n < 12; n++) {
      const rng = createRng(`chase${n}`, 'test');
      let hold = 0;
      let input = NONE;
      const { c } = play(() => {
        if (hold-- <= 0) {
          hold = rng.int(10, 70);
          const a = rng.range(0, Math.PI * 2);
          input = {
            moveX: Math.cos(a),
            moveY: Math.sin(a),
            run: rng.next() < 0.5,
            roll: rng.next() < 0.1,
          };
        }
        return input;
      });
      expect(c.over, `${n}`).toBe(true);
    }
  });

  it('지름길로 앞질러도 강아지가 다시 앞으로 나온다', () => {
    const { c } = play((s) => (s.me.y > 600 ? { moveY: -1, run: true } : NONE), 12_000);
    expect(c.me.y).toBeLessThan(620);
    expect(c.dog.at).toBeGreaterThan(alongOf({ x: 560, y: 745 }) - 1);
  });
});
