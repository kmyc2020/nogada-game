/** 대나무로 나는 규칙(M9-96) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { canStand } from '../../world/walk';
import { fieldWalk } from '../field/map';
import { ESCAPE, makePoles, ROOT_SPOTS, STOPS } from './forest';
import { airOf, chained, landing, LEAP, pullOf, reachOf, whipHits } from './leap';

const map = getGameData().fields.fields.find((f) => f.id === 'field.bamboo')!;
const walk = fieldWalk(map, 7);
const poles = makePoles();
const aim = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.atan2(b.y - a.y, b.x - a.x);
/** 이만큼 날려면 당겨야 하는 정도 */
const pullFor = (far: number) => (far - LEAP.near) / (LEAP.far - LEAP.near);

describe('대나무로 난다', () => {
  it('0.35초 전에 놓으면 안 날고, 이어 날수록 빨리 휜다', () => {
    expect(pullOf(0.34, 0)).toBeLessThan(0);
    expect(pullOf(0.36, 0)).toBeGreaterThan(0);
    expect(pullOf(0.9, 0)).toBe(1);
    expect(pullOf(0.9 * 0.64, 2)).toBeCloseTo(1);
    expect(pullOf(0.5, 5)).toBe(pullOf(0.5, 2));
  });
  it('당긴 만큼 180에서 420까지 난다', () => {
    expect([reachOf(0), reachOf(0.5), reachOf(1)]).toEqual([180, 300, 420]);
    expect(airOf(1)).toBeCloseTo(0.85);
  });
  it('물과 비탈 위에는 못 내린다: 가장 가까운 땅으로 옮겨진다', () => {
    const from = poles[13]!;
    // 다리를 비켜 물 한가운데를 겨눈다
    const at = { x: 380, y: 1042 };
    const far = Math.hypot(at.x - from.x, at.y - from.y);
    const l = landing(from, aim(from, at), pullFor(far), walk, poles);
    expect(l.bad).toBe(true);
    expect(canStand(walk.def, l.to.x, l.to.y, 7)).toBe(true);
    expect(Math.hypot(l.to.x - at.x, l.to.y - at.y)).toBeLessThan(60);
  });
  it('7번에서 10번 쪽으로 189px을 당기면 저절로 붙잡는다', () => {
    const l = landing(poles[7]!, aim(poles[7]!, poles[10]!), pullFor(189), walk, poles);
    expect(l.catch).toBe(10);
    expect(l.bad).toBe(false);
    expect(chained(poles[7]!, poles, 7)).toBeNull();
  });
  it('산삼에서 어귀까지 본보기 길이 모두 닿는다', () => {
    for (let i = 1; i < ESCAPE.length; i++) {
      const [a, b] = [poles[ESCAPE[i - 1]!]!, poles[ESCAPE[i]!]!];
      const far = Math.hypot(a.x - b.x, a.y - b.y);
      expect(far).toBeGreaterThanOrEqual(LEAP.near);
      expect(far).toBeLessThanOrEqual(LEAP.far);
      expect(landing(a, aim(a, b), pullFor(far), walk, poles).catch).toBe(b.id);
    }
  });
  it('처음 대나무에서 위로 끝까지 날면 물을 건넌다', () => {
    const l = landing(poles[13]!, -Math.PI / 2, 1, walk, poles);
    expect(l).toEqual({ to: { x: 480, y: 950 }, bad: false, catch: null });
  });
  it('대나무·산삼·멧돼지의 자리는 모두 설 수 있는 곳이다', () => {
    for (const p of [...poles, ...ROOT_SPOTS, ...STOPS])
      expect(canStand(walk.def, p.x, p.y, 7)).toBe(true);
  });
  it('튕기면 날아갈 쪽 150px, 폭 50px만 맞는다', () => {
    const o = { x: 0, y: 0 };
    expect(whipHits(o, 0, { x: 140, y: 20 })).toBe(true);
    expect(whipHits(o, 0, { x: 160, y: 0 })).toBe(false);
    expect(whipHits(o, 0, { x: 80, y: 30 })).toBe(false);
    expect(whipHits(o, 0, { x: -20, y: 0 })).toBe(false);
  });

  it('겨눈 길에 대나무가 있으면 조금 더 당겨도 그것을 붙잡는다', () => {
    const [a, b] = [poles[7]!, poles[10]!];
    const aim = Math.atan2(b.y - a.y, b.x - a.x);
    const caught = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map(
      (k) => landing(a, aim, k, walk, poles).catch,
    );
    expect(caught).toEqual(caught.map(() => 10));
    // 끝까지 당기면 넘어간다
    expect(landing(a, aim, 1, walk, poles).catch).not.toBe(10);
  });
});
