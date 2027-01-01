/** 서리 마을(M9-64c): 무엇이 어디에 있고 누가 어디에 서 있나. 지시서는 docs/design/jobs/rime.md */
import type { Look } from '../../data/schema';
import type { Land, Point } from '../../world/walk';

export const W = 720;
export const H = 760;
export const START: Point = { x: 360, y: 716 };

/** 집 여덟. 밟을 수 없는 몸통의 자리 */
export interface House extends Point {
  w: number;
  h: number;
}
const size = { w: 92, h: 54 };
export const HOUSES: readonly House[] = [
  { x: 110, y: 486, ...size },
  { x: 62, y: 210, ...size },
  { x: 186, y: 134, ...size },
  { x: 330, y: 118, ...size },
  { x: 572, y: 176, ...size },
  { x: 586, y: 318, ...size },
  { x: 560, y: 596, ...size },
  { x: 104, y: 640, ...size },
];
/** 꺼진 큰 화로 */
export const STOVE: House = { x: 352, y: 306, w: 76, h: 34 };
/** 얼어붙은 못. 위를 걸을 수 있다 */
export const POND = { x: 390, y: 464, rx: 128, ry: 68 } as const;
/** 강아지가 주저앉는 못가, 불을 피우는 자리 */
export const HEARTH: Point = { x: 390, y: 566 };
/** 서리댁이 서 있는 집 앞 */
export const HOME: Point = { x: 226, y: 560 };

export type Road = 'river' | 'cave' | 'ridge';
/** 길 셋의 어귀: 푯말과 그 앞의 나뭇가지 */
export const ROADS: readonly { id: Road; sign: Point; twig: Point }[] = [
  { id: 'cave', sign: { x: 48, y: 348 }, twig: { x: 84, y: 384 } },
  { id: 'ridge', sign: { x: 486, y: 62 }, twig: { x: 516, y: 104 } },
  { id: 'river', sign: { x: 672, y: 452 }, twig: { x: 640, y: 490 } },
];

export interface Person extends Point {
  id: 'gramps' | 'kid' | 'aunt' | 'jar';
  look: Look;
  k?: number;
}
export const PEOPLE: readonly Person[] = [
  { id: 'gramps', x: 322, y: 366, look: { shirt: '#77808f', hat: 'scarf', beard: true } },
  { id: 'kid', x: 246, y: 436, look: { shirt: '#9a8fb5', hat: 'none' }, k: 0.78 },
  { id: 'aunt', x: 470, y: 224, look: { shirt: '#8fa3a8', hat: 'scarf' } },
  { id: 'jar', x: 560, y: 424, look: { shirt: '#6f7f99', hat: 'horn' } },
];
export const LINES: Record<Person['id'], number> = { gramps: 2, kid: 2, aunt: 2, jar: 2 };

const edge = (n: number, at: (i: number) => Point) => Array.from({ length: n }, (_, i) => at(i));
/** 마을을 두른 솔. 길 셋과 들어온 길은 비워 둔다 */
export const PINES: readonly Point[] = [
  ...edge(15, (i) => ({ x: 12 + i * 50, y: 34 + (i % 3) * 9 })),
  ...edge(15, (i) => ({ x: 12 + i * 50, y: 738 + (i % 2) * 12 })),
  ...edge(14, (i) => ({ x: 14 + (i % 2) * 10, y: 84 + i * 48 })),
  ...edge(14, (i) => ({ x: 706 - (i % 2) * 10, y: 84 + i * 48 })),
].filter(
  (p) =>
    Math.abs(p.x - START.x) + Math.abs(p.y - START.y) * 0.5 > 62 &&
    ROADS.every((r) => Math.hypot(p.x - r.sign.x, p.y - r.sign.y) > 54),
);

const solid = (id: string, kind: 'house' | 'hearth', r: House) => ({ id, art: { ...r, kind } });
/** 걷는 데 필요한 땅만. 그림은 town.ts가 따로 그린다 */
export const LAND = {
  width: W,
  height: H,
  areas: [],
  places: [
    ...HOUSES.map((h, i) => solid(`rime.${i}`, 'house', h)),
    solid('rime.stove', 'hearth', STOVE),
  ],
  props: PINES.map((p) => ({ kind: 'pine', ...p })),
} as unknown as Land;
