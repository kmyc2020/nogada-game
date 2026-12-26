/** 도적 소굴의 자리들(M9-109, docs/design/jobs/mask.md §2). 땅은 숲 지도의 도적 소굴 그대로 */
import type { FieldDef } from '../../data/schema';
import { slide, type Point } from '../../world/walk';
import { fieldWalk, type FieldMap, type FieldWalk } from '../field/map';

export type Den = FieldMap & Pick<FieldDef, 'theme'>;
export const FOOT_R = 7;

export const START = { x: 900, y: 1310 } as const;
export const CLOTHES = { x: 800, y: 1290 } as const;
/** 빨랫줄이 걸린 두 기둥 */
export const LINE = { x0: 756, x1: 846, y: 1276 } as const;
export const GATE = { x: 500, y: 996, left: 400, right: 600, bar: 1014, sill: 984 } as const;
export const GUARDS = [
  { x: 450, y: 1050 },
  { x: 550, y: 1050 },
] as const;
/** 절하는 줄 아홉: 문에서 마당까지 길 양옆 */
export const ROW: readonly (Point & { side: -1 | 1 })[] = Array.from({ length: 9 }, (_, i) => ({
  x: 500 + (i % 2 ? 38 : -38),
  y: 944 - i * 21,
  side: i % 2 ? 1 : -1,
}));
/** 마당의 셋: 감자 깎기, 혼자 팔씨름, 고양이 쓰다듬기 */
export const IDLERS = [
  { x: 598, y: 758, job: 'potato' },
  { x: 604, y: 664, job: 'arm' },
  { x: 384, y: 752, job: 'cat' },
] as const;
export const FIRE = { x: 620, y: 720 } as const;
/** 삼 형제가 막아서는 자리: 막내, 둘째, 맏이 */
export const BROS = [
  { x: 446, y: 678 },
  { x: 554, y: 690 },
  { x: 500, y: 640 },
] as const;
export const HALL = { x: 500, y: 724 } as const;
/** 엉덩이에 밀려나 주저앉는 궤짝 */
export const SEAT = { x: HALL.x - 62, y: HALL.y + 6 } as const;
/** 안쪽 길목. 비탈 사이 */
export const NECK = { x: 340, y: 540, left: 240, right: 440 } as const;
export const CHIEF = { x: 500, y: 215 } as const;
/** 이 위로는 발끝으로 */
export const HUSH_Y = 400;
export const BOTTLES: readonly Point[] = [
  { x: 430, y: 380 },
  { x: 560, y: 360 },
  { x: 470, y: 310 },
  { x: 540, y: 280 },
  { x: 450, y: 250 },
];
export const HOME = { x: 940, y: 1310 } as const;
/** 문밖으로 던져져 떨어지는 자리 */
export const LAND = { x: 500, y: 1140 } as const;
/** 가림막 뒤에서 뛰쳐나오는 자리 */
export const HOLES: readonly Point[] = [
  { x: 420, y: 130 },
  { x: 460, y: 124 },
  { x: 500, y: 122 },
  { x: 540, y: 124 },
  { x: 580, y: 130 },
];

export function denOf(field: FieldDef): Den {
  const { width, height, areas, theme } = field;
  // 문 바로 안의 바위는 절하는 줄 한가운데라 뺀다
  const props = field.props.filter((p) => !(p.kind === 'rock' && p.x === 485 && p.y === 871));
  return { width, height, areas, props, ...(theme && { theme }) };
}
export const denWalk = (den: Den): FieldWalk => fieldWalk(den, FOOT_R);

/** 막아선 것: 닫힌 문이나 길목의 팔. 이 선을 못 넘는다 */
export interface Bar {
  y: number;
  left: number;
  right: number;
}
/** 한 걸음. 막대를 넘으려 하면 그 앞에 선다 */
export function walkOn(
  walk: FieldWalk,
  p: Point,
  dx: number,
  dy: number,
  bars: readonly Bar[] = [],
): Point {
  // 빨리 움직일 때도 벽을 뚫지 않게 잘라서 간다
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
  let at: Point = { x: p.x, y: p.y };
  for (let i = 0; i < n; i++) {
    const next = slide(walk, at, dx / n, dy / n);
    for (const b of bars) {
      if (next.x < b.left || next.x > b.right) continue;
      if (at.y >= b.y && next.y < b.y) next.y = b.y;
      else if (at.y < b.y && next.y >= b.y) next.y = b.y - 0.01;
    }
    at = next;
  }
  return at;
}
export const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
