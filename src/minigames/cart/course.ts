/** 수레가 지나는 길(M9-84): 숲마다 가운데 줄과 거침새. 좌표는 fields.json의 그 필드. 되짚어 오는 길은 뒤집어 쓴다 */
import type { Point } from '../../world/walk';

export interface Zone {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export interface Course {
  /** 길의 가운데 줄. 처음이 떠나는 곳 */
  route: readonly Point[];
  stones: readonly Point[];
  /** 널다리. 길을 따라 놓인 널을 밟는다 */
  bridges: readonly Zone[];
  mud: readonly Zone[];
  up: readonly Zone[];
  down: readonly Zone[];
  /** 삼 형제가 기다리는 자리 */
  raid: Point;
}

type Pair = readonly [number, number];
const points = (list: readonly Pair[]): Point[] => list.map(([x, y]) => ({ x, y }));
const zone = (x0: number, x1: number, y0: number, y1: number): Zone => ({ x0, x1, y0, y1 });

export const COURSES: Readonly<Record<string, Course>> = {
  'field.bamboo': {
    route: points([
      [480, 1440],
      [480, 425],
      [638, 425],
      [638, 60],
    ]),
    stones: points([
      [470, 1330],
      [494, 1262],
      [468, 1180],
    ]),
    bridges: [zone(448, 512, 1004, 1082)],
    mud: [zone(430, 530, 905, 960)],
    up: [zone(440, 520, 520, 640)],
    down: [zone(612, 664, 140, 380)],
    raid: { x: 480, y: 900 },
  },
  // 바위 마당을 지나 긴 내리막
  'field.flatrock': {
    route: points([
      [638, 1440],
      [638, 1225],
      [480, 1225],
      [480, 60],
    ]),
    stones: points([
      [492, 1050],
      [468, 900],
      [492, 760],
      [470, 330],
    ]),
    bridges: [],
    mud: [],
    up: [zone(612, 664, 1290, 1400)],
    down: [zone(440, 520, 480, 700)],
    raid: { x: 480, y: 990 },
  },
  // 물 위의 다리와 질척한 두 군데
  'field.mossbog': {
    route: points([
      [300, 1420],
      [300, 446],
      [974, 446],
      [974, 330],
      [1000, 330],
    ]),
    stones: points([
      [310, 700],
      [480, 438],
      [640, 456],
    ]),
    bridges: [zone(266, 334, 998, 1152)],
    mud: [zone(250, 350, 1250, 1320), zone(720, 800, 398, 494)],
    up: [zone(260, 340, 540, 640)],
    down: [],
    raid: { x: 300, y: 850 },
  },
  // 굽이가 많고 다리가 옆으로 놓였다
  'field.mudflat': {
    route: points([
      [1280, 330],
      [1080, 330],
      [1080, 526],
      [476, 526],
      [476, 256],
      [156, 256],
      [156, 60],
    ]),
    stones: points([
      [640, 516],
      [560, 536],
      [340, 248],
    ]),
    bridges: [zone(868, 958, 494, 558)],
    mud: [zone(980, 1050, 476, 576), zone(426, 526, 360, 430)],
    up: [],
    down: [],
    raid: { x: 760, y: 526 },
  },
  'field.pools': {
    route: points([
      [500, 1440],
      [500, 922],
      [426, 922],
      [426, 662],
      [740, 662],
      [740, 322],
      [820, 322],
      [820, 60],
    ]),
    stones: points([
      [510, 1340],
      [488, 1220],
      [560, 654],
      [640, 672],
    ]),
    bridges: [],
    mud: [zone(376, 476, 730, 790)],
    up: [zone(460, 540, 980, 1100)],
    down: [zone(700, 780, 420, 600)],
    raid: { x: 740, y: 560 },
  },
  // 가장 길다. 무너진 돌이 많고 끝에 긴 다리
  'field.gallery': {
    route: points([
      [240, 1380],
      [240, 1204],
      [862, 1204],
      [862, 924],
      [194, 924],
      [194, 334],
      [1060, 334],
    ]),
    stones: points([
      [400, 1194],
      [560, 1214],
      [700, 1196],
      [640, 914],
      [420, 934],
      [204, 560],
    ]),
    bridges: [zone(790, 1040, 300, 360)],
    mud: [zone(330, 410, 286, 382)],
    up: [zone(154, 234, 640, 750)],
    down: [zone(822, 902, 990, 1120)],
    raid: { x: 520, y: 924 },
  },
};

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** 되짚어 오는 길: 오르막이 내리막이 된다 */
export const turnBack = (c: Course): Course => ({
  ...c,
  route: [...c.route].reverse(),
  up: c.down,
  down: c.up,
});

export const longOf = (c: Course): number =>
  c.route.slice(1).reduce((sum, p, i) => sum + far(c.route[i]!, p), 0);

/** 길을 따라 d만큼 간 자리 */
export function onCourse({ route }: Course, d: number): Point {
  let left = d;
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1]!, route[i]!];
    const len = far(a, b);
    if (left <= len)
      return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len };
    left -= len;
  }
  return { ...route.at(-1)! };
}

/** 길에서 p와 가장 가까운 곳까지 간 거리와, 그 자리에서 길이 가는 쪽 */
export function alongOf({ route }: Course, p: Point): { d: number; dir: number; off: number } {
  let best = { d: 0, dir: 0, off: Infinity };
  let gone = 0;
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1]!, route[i]!];
    const len = far(a, b);
    const k = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len;
    const at = Math.min(len, Math.max(0, k));
    const off = far(p, { x: a.x + ((b.x - a.x) * at) / len, y: a.y + ((b.y - a.y) * at) / len });
    if (off < best.off) best = { d: gone + at, dir: Math.atan2(b.y - a.y, b.x - a.x), off };
    gone += len;
  }
  return best;
}
export const middle = (z: Zone): Point => ({ x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 });
/** 그 자리에서 길이 가는 쪽(rad) */
export const dirAt = (c: Course, z: Zone): number => alongOf(c, middle(z)).dir;
