/** 숲의 주인(M9-96)의 대숲: 굵은 대나무·산삼·멧돼지의 자리. 모두 대숲(field.bamboo) 지도에서 설 수 있는 곳이다 */
import type { Point } from '../../world/walk';

export interface Pole extends Point {
  id: number;
  broken: boolean;
}
const POLE_SPOTS = [
  [740, 220],
  [560, 330],
  [300, 290],
  [130, 440],
  [690, 460],
  [800, 720],
  [250, 700],
  [480, 800],
  [820, 930],
  [170, 930],
  [640, 900],
  [720, 1190],
  [260, 1190],
  [480, 1370],
] as const;
export const makePoles = (): Pole[] =>
  POLE_SPOTS.map(([x, y], id) => ({ id, x, y, broken: false }));

export const ROOT_SPOTS: readonly Point[] = [
  { x: 500, y: 200 },
  { x: 850, y: 190 },
  { x: 110, y: 300 },
];
/** 멧돼지의 하루: 밥 → 물 → 등 비비기 → 잠 */
export const STOPS = [
  { kind: 'eat', x: 800, y: 400 },
  { kind: 'mud', x: 330, y: 900 },
  { kind: 'rub', x: 610, y: 700 },
  { kind: 'nap', x: 172, y: 640 },
] as const;
export const NEST: Point = STOPS[3];
export const START: Point = { x: 480, y: 1400 };
/** 물 아래는 어귀, 비탈 위는 깊은 데 */
export const MOUTH_Y = 1070;
export const DEEP_Y = 520;
/** 멧돼지가 처음 나타나는 곳과 산삼이 운 뒤 막아서는 길목 */
export const ENTER: Point = { x: 625, y: 505 };
export const PASS: Point = { x: 485, y: 557 };
/** 산삼에서 어귀까지 날아가는 본보기 길 */
export const ESCAPE = [1, 4, 5, 8, 11] as const;
