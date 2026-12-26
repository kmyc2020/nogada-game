/** 볼링(WILD 4.1): 맞은 놈이 날아가며 다른 놈을 넘어뜨린다. 셋까지 이어진다. 그림도 소리도 모른다 */
import type { Point } from '../../world/walk';

export interface Bowl {
  vx: number;
  vy: number;
  /** 도는 빠르기(rad/s)와 돈 만큼 */
  spin: number;
  turned: number;
  /** 날아간 시간(ms) */
  age: number;
  /** 몇 번째로 이어진 것인가(처음이 0) */
  links: number;
  hit: Set<number>;
}

/** 이만큼에 걸쳐 멎는다(ms) */
export const BOWL_MS = 500;
const PASS_ON = 0.6;
const MAX_LINKS = 2;
const BODY = 10;

export const launch = (dir: number, speed = 520): Bowl => ({
  vx: Math.cos(dir) * speed,
  vy: Math.sin(dir) * speed,
  spin: (Math.cos(dir) < 0 ? -1 : 1) * Math.PI * 4,
  turned: 0,
  age: 0,
  links: 0,
  hit: new Set(),
});

/** 한 걸음 날린다. 닿은 몸마다 onHit(번호, 0.6배 빠르기의 새 Bowl). 아직 날고 있으면 참 */
export function roll(
  b: Bowl,
  at: Point,
  others: readonly (Point & { id: number; r: number })[],
  dt: number,
  onHit: (id: number, next: Bowl) => void,
  /** 몇 번째까지 넘겨주나. 바위 주먹이면 하나 더 */
  most = MAX_LINKS,
): boolean {
  const left = Math.max(0, 1 - b.age / BOWL_MS);
  at.x += (b.vx * left * dt) / 1000;
  at.y += (b.vy * left * dt) / 1000;
  b.turned += (b.spin * dt) / 1000;
  b.age += dt;
  if (b.links < most)
    for (const o of others) {
      if (b.hit.has(o.id) || Math.hypot(o.x - at.x, o.y - at.y) > o.r + BODY) continue;
      b.hit.add(o.id);
      const next = launch(Math.atan2(o.y - at.y, o.x - at.x), Math.hypot(b.vx, b.vy) * PASS_ON);
      next.links = b.links + 1;
      // 서로 되받아치지 않는다
      next.hit = b.hit;
      onHit(o.id, next);
    }
  return b.age < BOWL_MS;
}
