/** 굵은 대나무를 껴안아 휘고, 놓으면 난다(M9-96). 순수 함수: 그림도 소리도 모른다 */
import { canStand, type Point } from '../../world/walk';
import type { FieldWalk } from '../field/map';
import type { Pole } from './forest';

export const LEAP = {
  /** 이만큼 안에서 잡는다 */
  grab: 34,
  /** 달려가 껴안는 동안(초) */
  hug: 0.12,
  /** 날 수 있는 때와 끝까지 휘는 때(초) */
  from: 0.35,
  full: 0.9,
  near: 180,
  far: 420,
  /** 뜬 시간(초)과 높이 */
  air: [0.55, 0.85],
  high: [84, 120],
  steer: 40,
  /** 떨어질 자리 둘레의 이만큼 안에 대나무가 있으면 붙잡는다 */
  catch: 28,
  /** 가는 길에 대나무가 있으면 이만큼 더 당겨도 그것을 붙잡는다: 놓을 틈이 0.13초에서 0.4초로 */
  past: 150,
  /** 이어 날 때마다 당기는 시간이 짧아진다 */
  quick: [1, 0.8, 0.64],
  stomp: 26,
  whip: { far: 150, half: 25 },
  hop: 30,
} as const;

const mix = ([a, b]: readonly [number, number], k: number) => a + (b - a) * k;
/** 휜 정도(0~1). 0보다 작으면 아직 못 난다 */
export const pullOf = (held: number, chain: number): number => {
  const quick = LEAP.quick[Math.min(chain, LEAP.quick.length - 1)]!;
  return Math.min(1, (held / quick - LEAP.from) / (LEAP.full - LEAP.from));
};
export const reachOf = (pull: number): number => mix([LEAP.near, LEAP.far], Math.max(0, pull));
export const airOf = (pull: number): number => mix(LEAP.air, pull);
export const highOf = (pull: number): number => mix(LEAP.high, pull);

/** 설 수 있는 가장 가까운 곳. 없으면 null */
export function standNear(walk: FieldWalk, p: Point, far = 260): Point | null {
  if (canStand(walk.def, p.x, p.y, walk.radius)) return p;
  for (let r = 6; r <= far; r += 6)
    for (let i = 0, n = Math.max(8, Math.ceil(r / 4)); i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const at = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
      if (canStand(walk.def, at.x, at.y, walk.radius)) return at;
    }
  return null;
}
export interface Landing {
  to: Point;
  /** 겨눈 곳에는 못 선다(옮겨진 자리가 to) */
  bad: boolean;
  /** 저절로 붙잡을 대나무 */
  catch: number | null;
}
/** 떨어질 자리 가까이의 다른 대나무 */
export function chained(
  to: Point,
  poles: readonly Pole[],
  from: number,
  far: number = LEAP.catch,
): number | null {
  let best: number | null = null;
  let least = far;
  for (const p of poles) {
    const d = Math.hypot(p.x - to.x, p.y - to.y);
    if (p.broken || p.id === from || d > least) continue;
    [best, least] = [p.id, d];
  }
  return best;
}
/** 날아가는 길에서 막 지나친 대나무 가운데 가장 먼 것 */
function passed(from: Pole, aim: number, far: number, poles: readonly Pole[]): number | null {
  let best: number | null = null;
  let most = Math.max(LEAP.near - LEAP.catch, far - LEAP.past);
  for (const p of poles) {
    if (p.broken || p.id === from.id) continue;
    const [dx, dy] = [p.x - from.x, p.y - from.y];
    const along = dx * Math.cos(aim) + dy * Math.sin(aim);
    const side = Math.abs(-dx * Math.sin(aim) + dy * Math.cos(aim));
    if (along > most && along <= far && side <= LEAP.catch) [best, most] = [p.id, along];
  }
  return best;
}
export function landing(
  from: Pole,
  aim: number,
  pull: number,
  walk: FieldWalk,
  poles: readonly Pole[],
  /** 뜬 채로 고치면 처음 거리의 범위를 벗어날 수도 있다 */
  loose = false,
): Landing {
  const far = loose ? LEAP.near + (LEAP.far - LEAP.near) * pull : reachOf(pull);
  const raw = { x: from.x + Math.cos(aim) * far, y: from.y + Math.sin(aim) * far };
  const next = chained(raw, poles, from.id) ?? passed(from, aim, far, poles);
  if (next !== null)
    return { to: { x: poles[next]!.x, y: poles[next]!.y }, bad: false, catch: next };
  const to = standNear(walk, raw) ?? { x: from.x, y: from.y };
  return { to, bad: to !== raw, catch: null };
}
/** 튕긴 대나무가 후려치는 곳: 휜 쪽의 반대(날아갈 쪽) 150px, 폭 50px */
export function whipHits(pole: Point, aim: number, at: Point): boolean {
  const [dx, dy] = [at.x - pole.x, at.y - pole.y];
  const along = dx * Math.cos(aim) + dy * Math.sin(aim);
  const side = Math.abs(-dx * Math.sin(aim) + dy * Math.cos(aim));
  return along >= 0 && along <= LEAP.whip.far && side <= LEAP.whip.half;
}
