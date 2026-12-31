import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import {
  BELLY,
  floorOf,
  R,
  ROOMS,
  SIDE,
  startBelly,
  stepBelly,
  type Belly,
  type BellyEvent,
  type BellyRoom,
  type Way,
} from './belly';

const rng = createRng('belly', 'test');
const IDLE = { x: 0, aim: null, pressed: false, held: false, hop: false };
/** 그쪽으로 꾹 */
function slam(s: Belly, way: Way): BellyEvent[] {
  const all: BellyEvent[] = [];
  for (let t = 0; t < BELLY.charge + 60; t += 16.7)
    all.push(...stepBelly(s, { ...IDLE, aim: way, held: true, pressed: t === 0 }, 16.7, rng));
  return all;
}
function wait(s: Belly, ms: number): BellyEvent[] {
  const all: BellyEvent[] = [];
  for (let t = 0; t < ms; t += 16.7) all.push(...stepBelly(s, IDLE, 16.7, rng));
  return all;
}
/** 매달린 놈을 모두 떨어뜨리고 가만히 둔다 */
function settle(room: BellyRoom): Belly {
  const s = startBelly(room, rng);
  for (const o of s.all) if (o.grip) ((o.grip = null), (o.dizzy = 1e9));
  wait(s, 900);
  return s;
}
const has = (all: BellyEvent[], type: BellyEvent['type']) => all.some((e) => e.type === type);
const pour = (s: Belly, ...ways: Way[]) =>
  ways.flatMap((w) => [...slam(s, w), ...wait(s, BELLY.flip + 900)]);

describe('큰 빙어의 뱃속', () => {
  it('오른쪽을 치면 오른쪽 벽이 바닥이 되고, 떨어진 것이 모두 쏟아진다', () => {
    const s = settle(0);
    expect(floorOf(s, 'right')).toBeCloseTo(SIDE.b);
    expect(has(pour(s, 'right'), 'puff')).toBe(true);
    // 그대로 눌러서는 안 되고, 딴 데로 굴렸다 와야 다시 부푼다
    expect(has(wait(s, 2500), 'lit')).toBe(false);
    for (let i = 0; i < 8 && s.litAt === null; i++) {
      for (const o of s.all) o.grip = null;
      pour(s, 'left', 'right');
    }
    expect(has(wait(s, BELLY.after + 100), 'over')).toBe(true);
  });
  it('매달린 놈은 방이 돌아도 안 떨어지고, 휘둘러 떼면 떨어진다', () => {
    const s = startBelly(0, rng);
    const held = s.all.filter((o) => o.grip);
    expect(held.length).toBeGreaterThan(4);
    const out = pour(s, 'left');
    expect(has(out, 'lit')).toBe(false);
    const still = held.filter((o) => o.grip).length;
    expect(still).toBeGreaterThan(1);
  });
  it('뼈 있는 방은 곧장 뒤집거나 가시 쪽으로 돌면 모자라고, 아가미 쪽으로 돌면 켜진다', () => {
    const flip = settle(1);
    expect(has(pour(flip, 'flip'), 'caught')).toBe(true);
    expect(flip.puffs).toBe(0);
    const thorn = settle(1);
    pour(thorn, 'right', 'right');
    wait(thorn, 1500);
    expect(thorn.puffs).toBe(0);
    const gill = settle(1);
    expect(has(pour(gill, 'left', 'left'), 'puff')).toBe(true);
  });
  it('아가미가 열릴 때 위에 있으면 새고, 다시 삼켜진다', () => {
    const s = settle(1);
    pour(s, 'left');
    const out = wait(s, 9000);
    expect(has(out, 'leak')).toBe(true);
    expect(has(out, 'gulp')).toBe(true);
  });
  it('마지막 방도 닫힌 아가미를 지나면 켜진다', () => {
    for (const way of ['left', 'right'] as const) {
      const s = settle(2);
      expect(has(pour(s, way, way), 'puff')).toBe(true);
    }
    const s = settle(2);
    expect(has(pour(s, 'flip'), 'caught')).toBe(true);
  });
  it('흰 담비는 방이 도는 동안 숨었다가 매달린 놈을 떼어 준다', () => {
    const s = startBelly(1, rng);
    slam(s, 'left');
    wait(s, BELLY.slam + 60);
    expect(s.kit?.under).toBe(true);
    // 바닥 둘레에 매달린 놈을 하나 만든다
    const o = s.all.find((b) => b.kind === 'bug')!;
    wait(s, BELLY.roll);
    o.grip = { at: s.down + 0.6, dir: 1, walk: 0, until: 1e9 };
    [o.x, o.y] = [Math.cos(s.down + 0.6) * (R - o.r), Math.sin(s.down + 0.6) * (R - o.r)];
    for (const b of s.all) if (b !== o) b.grip = null;
    const out = wait(s, 400);
    expect(out.find((e) => e.type === 'pop')).toMatchObject({ n: 1 });
    expect(s.kit?.under).toBe(false);
  });
  it('아무도 방을 벗어나지 않고 셈이 깨지지 않는다', () => {
    for (const room of [0, 1, 2] as const) {
      const s = startBelly(room, rng);
      for (let i = 0; i < 40; i++) {
        pour(s, (['left', 'right', 'flip'] as const)[i % 3]!);
        for (const o of s.all) {
          expect(Number.isFinite(o.x + o.y + o.spin)).toBe(true);
          expect(Math.hypot(o.x, o.y)).toBeLessThan(R + 1);
        }
        if (s.over) break;
      }
    }
    expect(ROOMS[1].gills).toHaveLength(1);
  });
});
